-- Второй тип упражнения: составить слово из букв (words).
-- content: {"words":[{"id","hint","word"}]}. Само слово студенту не отдаётся — только перемешанные буквы.
-- Каждое слово проверяется отдельно и один раз; работа копится в одной строке exercise_submissions.

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check check (type in ('quiz', 'words'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words')) = 'array');

drop function public.save_exercise(uuid, uuid, text, jsonb);
create function public.save_exercise(
  p_lesson uuid, p_exercise uuid, p_title text, p_content jsonb, p_type text default 'quiz'
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_school uuid;
  v_id uuid := p_exercise;
begin
  select school_id into v_school from public.lessons where id = p_lesson;
  if v_id is null then
    insert into public.exercises (school_id, lesson_id, type, title, sort_order)
    values (v_school, p_lesson, p_type, p_title,
      (select coalesce(max(sort_order), 0) + 1 from public.exercises where lesson_id = p_lesson))
    returning id into v_id;
  else
    update public.exercises set title = p_title where id = v_id and lesson_id = p_lesson and type = p_type;
    if not found then
      raise exception 'Упражнение не найдено' using errcode = 'insufficient_privilege';
    end if;
  end if;
  insert into public.exercise_contents (exercise_id, school_id, content) values (v_id, v_school, p_content)
  on conflict (exercise_id) do update set content = excluded.content;
  return v_id;
end $$;

-- Буквы в перемешанном, но постоянном порядке; если вышло само слово — задом наперёд.
create function private.scramble(p_word text, p_seed text) returns jsonb
language sql immutable set search_path = '' as $$
  with mixed as (
    select array_agg(letter order by md5(p_seed || n::text)) as letters
    from regexp_split_to_table(p_word, '') with ordinality as x(letter, n)
  )
  select case
    when array_to_string(letters, '') = p_word
      then (select jsonb_agg(letter order by n desc) from unnest(letters) with ordinality as y(letter, n))
    else to_jsonb(letters)
  end
  from mixed;
$$;
revoke all on function private.scramble(text, text) from public;

create function public.get_words(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'words', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w ->> 'id',
        'hint', w ->> 'hint',
        'letters', private.scramble(w ->> 'word', w ->> 'id'),
        'result', (
          select jsonb_build_object('ok', (r ->> 'ok')::boolean, 'given', r ->> 'given')
          from jsonb_array_elements(s.review) r where r ->> 'id' = w ->> 'id'
        )
      ) order by i)
      from jsonb_array_elements(c.content -> 'words') with ordinality as y(w, i)
    ), '[]'::jsonb)
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'words' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

-- Проверка одного слова. Студенту засчитывается первый ответ; админ проверяет без записи.
create function public.submit_word(p_exercise uuid, p_word text, p_answer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_word jsonb;
  v_review jsonb;
  v_item jsonb;
  v_ok boolean;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'words' and private.can_access_lesson(e.lesson_id);
  select w into v_word from jsonb_array_elements(v_content -> 'words') w where w ->> 'id' = p_word;
  if v_word is null then
    return null;
  end if;
  v_ok := coalesce(p_answer = v_word ->> 'word', false);

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, '[]', 0, jsonb_array_length(v_content -> 'words'))
    on conflict (exercise_id, user_id) do nothing;
    -- блокировка строки: два слова, проверенные одновременно, не затрут друг друга
    select review into v_review from public.exercise_submissions
    where exercise_id = p_exercise and user_id = v_user for update;
    select r into v_item from jsonb_array_elements(v_review) r where r ->> 'id' = p_word;
    if v_item is not null then
      return jsonb_build_object('ok', (v_item ->> 'ok')::boolean, 'given', v_item ->> 'given');
    end if;
    update public.exercise_submissions set
      review = v_review || jsonb_build_object('id', p_word, 'hint', v_word ->> 'hint', 'word', v_word ->> 'word',
        'given', left(p_answer, 100), 'ok', v_ok),
      score = score + v_ok::integer,
      max_score = greatest(jsonb_array_length(v_content -> 'words'), jsonb_array_length(v_review) + 1)
    where exercise_id = p_exercise and user_id = v_user;
  end if;

  return jsonb_build_object('ok', v_ok, 'given', left(p_answer, 100));
end $$;

-- Тестовые функции не должны срабатывать на упражнениях другого типа.
create or replace function public.submit_quiz(p_exercise uuid, p_answers jsonb) returns jsonb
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
  where e.id = p_exercise and e.type = 'quiz' and private.can_access_lesson(e.lesson_id);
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
    select score, max_score into v_score, v_max
    from public.exercise_submissions where exercise_id = p_exercise and user_id = v_user;
  end if;

  return jsonb_build_object('score', v_score, 'max', v_max);
end $$;

create or replace function public.get_quiz(p_exercise uuid) returns jsonb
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
  where e.id = p_exercise and e.type = 'quiz' and private.can_access_lesson(e.lesson_id);
  return v_quiz;
end $$;

-- done = false, пока проверены не все слова.
drop function public.my_exercise_results(uuid);
create function public.my_exercise_results(p_lesson uuid)
returns table (exercise_id uuid, score integer, max_score integer, done boolean)
language sql stable security definer set search_path = '' as $$
  select s.exercise_id, s.score, s.max_score, jsonb_array_length(s.review) >= s.max_score
  from public.exercise_submissions s
  join public.exercises e on e.id = s.exercise_id
  where e.lesson_id = p_lesson and s.user_id = (select auth.uid()) and private.can_access_lesson(p_lesson);
$$;

revoke all on function public.save_exercise(uuid, uuid, text, jsonb, text), public.get_words(uuid),
  public.submit_word(uuid, text, text), public.my_exercise_results(uuid) from public, anon;
grant execute on function public.save_exercise(uuid, uuid, text, jsonb, text), public.get_words(uuid),
  public.submit_word(uuid, text, text), public.my_exercise_results(uuid) to authenticated, service_role;
