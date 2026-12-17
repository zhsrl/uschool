-- Упражнения урока. Первый тип — тест (quiz).
-- Правильные ответы лежат отдельно и читаются только админом: студент получает вопросы без отметок,
-- а проверяет ответы база.

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  lesson_id uuid not null,
  type text not null default 'quiz' check (type in ('quiz')),
  title text not null check (length(title) between 1 and 160),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (lesson_id, school_id) references public.lessons (id, school_id) on delete cascade
);
create index on public.exercises (lesson_id, sort_order);

-- content: {"questions":[{"id","text","options":[{"id","text","correct"}]}]}
create table public.exercise_contents (
  exercise_id uuid primary key,
  school_id uuid not null,
  content jsonb not null check (jsonb_typeof(content -> 'questions') = 'array'),
  foreign key (exercise_id, school_id) references public.exercises (id, school_id) on delete cascade
);

-- Одна сданная работа на студента. review — вопросы и отметки на момент сдачи, чтобы правка теста
-- не меняла уже полученные ответы.
create table public.exercise_submissions (
  exercise_id uuid not null,
  school_id uuid not null,
  user_id uuid not null,
  review jsonb not null,
  score integer not null,
  max_score integer not null,
  created_at timestamptz not null default now(),
  primary key (exercise_id, user_id),
  foreign key (exercise_id, school_id) references public.exercises (id, school_id) on delete cascade,
  foreign key (school_id, user_id) references public.school_memberships (school_id, user_id) on delete cascade
);

alter table public.exercises enable row level security;
alter table public.exercise_contents enable row level security;
alter table public.exercise_submissions enable row level security;

create policy exercises_select on public.exercises for select to authenticated
  using (private.is_school_admin(school_id) or private.can_access_lesson(lesson_id));
create policy exercises_write on public.exercises for all to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy exercise_contents_admin on public.exercise_contents for all to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
-- Студент не читает свою работу напрямую: в review есть правильные ответы. Оценку отдают функции ниже.
create policy exercise_submissions_select on public.exercise_submissions for select to authenticated
  using (private.is_school_admin(school_id));
create policy exercise_submissions_delete on public.exercise_submissions for delete to authenticated
  using (private.is_school_admin(school_id));

revoke all on public.exercises, public.exercise_contents, public.exercise_submissions from anon, authenticated;
grant select, insert, update, delete on public.exercises, public.exercise_contents to authenticated;
grant select, delete on public.exercise_submissions to authenticated;
grant all on public.exercises, public.exercise_contents, public.exercise_submissions to service_role;

-- Название и вопросы сохраняются вместе. security invoker: права проверяет RLS.
create function public.save_exercise(p_lesson uuid, p_exercise uuid, p_title text, p_content jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_school uuid;
  v_id uuid := p_exercise;
begin
  select school_id into v_school from public.lessons where id = p_lesson;
  if v_id is null then
    insert into public.exercises (school_id, lesson_id, title, sort_order)
    values (v_school, p_lesson, p_title,
      (select coalesce(max(sort_order), 0) + 1 from public.exercises where lesson_id = p_lesson))
    returning id into v_id;
  else
    update public.exercises set title = p_title where id = v_id and lesson_id = p_lesson;
    if not found then
      raise exception 'Упражнение не найдено' using errcode = 'insufficient_privilege';
    end if;
  end if;
  insert into public.exercise_contents (exercise_id, school_id, content) values (v_id, v_school, p_content)
  on conflict (exercise_id) do update set content = excluded.content;
  return v_id;
end $$;

-- Тест для прохождения: вопросы без отметок о правильности и оценка, если уже сдан.
create function public.get_quiz(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_quiz jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q ->> 'id',
        'text', q ->> 'text',
        'multiple', (select count(*) from jsonb_array_elements(q -> 'options') o where (o ->> 'correct')::boolean) > 1,
        'options', (
          select jsonb_agg(jsonb_build_object('id', o ->> 'id', 'text', o ->> 'text') order by n)
          from jsonb_array_elements(q -> 'options') with ordinality as x(o, n)
        )
      ) order by i)
      from jsonb_array_elements(c.content -> 'questions') with ordinality as y(q, i)
    ), '[]'::jsonb),
    'result', (
      select jsonb_build_object('score', s.score, 'max', s.max_score)
      from public.exercise_submissions s where s.exercise_id = e.id and s.user_id = v_user
    )
  ) into v_quiz
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  where e.id = p_exercise and private.can_access_lesson(e.lesson_id);
  return v_quiz;
end $$;

-- p_answers: {"<id вопроса>": ["<id варианта>", …]}. Балл за вопрос — только за точное совпадение.
-- Работа сохраняется у студента один раз; админ, проверяя тест, получает оценку без записи.
create function public.submit_quiz(p_exercise uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_review jsonb;
  v_score integer;
  v_max integer;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and private.can_access_lesson(e.lesson_id);
  if v_school is null then
    return null;
  end if;

  with questions as (
    select i, q ->> 'text' as text,
      (select jsonb_agg(
         jsonb_build_object(
           'text', o ->> 'text',
           'correct', (o ->> 'correct')::boolean,
           'chosen', coalesce(p_answers -> (q ->> 'id') ? (o ->> 'id'), false)
         ) order by n)
       from jsonb_array_elements(q -> 'options') with ordinality as x(o, n)) as options
    from jsonb_array_elements(v_content -> 'questions') with ordinality as y(q, i)
  ), checked as (
    select i, text, options,
      not exists (select 1 from jsonb_array_elements(options) o where o ->> 'correct' <> o ->> 'chosen') as ok
    from questions
  )
  select coalesce(jsonb_agg(jsonb_build_object('text', text, 'ok', ok, 'options', options) order by i), '[]'::jsonb),
    count(*) filter (where ok), count(*)
  into v_review, v_score, v_max
  from checked;

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, v_review, v_score, v_max)
    on conflict (exercise_id, user_id) do nothing;
    -- повторная отправка не меняет оценку
    select score, max_score into v_score, v_max
    from public.exercise_submissions where exercise_id = p_exercise and user_id = v_user;
  end if;

  return jsonb_build_object('score', v_score, 'max', v_max);
end $$;

-- Свои оценки по упражнениям урока.
create function public.my_exercise_results(p_lesson uuid)
returns table (exercise_id uuid, score integer, max_score integer)
language sql stable security definer set search_path = '' as $$
  select s.exercise_id, s.score, s.max_score
  from public.exercise_submissions s
  join public.exercises e on e.id = s.exercise_id
  where e.lesson_id = p_lesson and s.user_id = (select auth.uid()) and private.can_access_lesson(p_lesson);
$$;

revoke all on function public.save_exercise(uuid, uuid, text, jsonb), public.get_quiz(uuid),
  public.submit_quiz(uuid, jsonb), public.my_exercise_results(uuid) from public, anon;
grant execute on function public.save_exercise(uuid, uuid, text, jsonb), public.get_quiz(uuid),
  public.submit_quiz(uuid, jsonb), public.my_exercise_results(uuid) to authenticated, service_role;
