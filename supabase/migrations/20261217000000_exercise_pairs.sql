-- Четвёртый тип упражнения: сопоставить слова (pairs).
-- content: {"pairs":[{"id","left","right"}]}. Правые слова студент получает перемешанными, без связи с левыми.
-- Студент подбирает пару, пока не угадает; балл даётся только за пару, угаданную с первой попытки.

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check check (type in ('quiz', 'words', 'sentences', 'pairs'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words', content -> 'sentences', content -> 'pairs')) = 'array');

create function public.get_pairs(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'pairs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q ->> 'id',
        'left', q ->> 'left',
        'result', (
          -- правое слово называем, только когда студент его уже подобрал
          select jsonb_build_object('ok', (r ->> 'ok')::boolean, 'right', case when (r ->> 'solved')::boolean then r ->> 'right' end)
          from jsonb_array_elements(s.review) r where r ->> 'id' = q ->> 'id'
        )
      ) order by i)
      from jsonb_array_elements(c.content -> 'pairs') with ordinality as y(q, i)
    ), '[]'::jsonb),
    'options', private.shuffle(
      (select jsonb_agg(q -> 'right' order by i) from jsonb_array_elements(c.content -> 'pairs') with ordinality as y(q, i)),
      e.id::text
    )
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'pairs' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

-- Одна попытка соединить пару. Админ проверяет без записи.
create function public.submit_pair(p_exercise uuid, p_pair text, p_answer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_pair jsonb;
  v_review jsonb;
  v_item jsonb;
  v_ok boolean;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'pairs' and private.can_access_lesson(e.lesson_id);
  select q into v_pair from jsonb_array_elements(v_content -> 'pairs') q where q ->> 'id' = p_pair;
  if v_pair is null then
    return null;
  end if;
  v_ok := coalesce(p_answer = v_pair ->> 'right', false);

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, '[]', 0, jsonb_array_length(v_content -> 'pairs'))
    on conflict (exercise_id, user_id) do nothing;
    select review into v_review from public.exercise_submissions
    where exercise_id = p_exercise and user_id = v_user for update;
    select r into v_item from jsonb_array_elements(v_review) r where r ->> 'id' = p_pair;

    if v_item is null then
      -- первая попытка определяет балл; given — то, что студент выбрал сначала
      update public.exercise_submissions set
        review = v_review || jsonb_build_object('id', p_pair, 'left', v_pair ->> 'left', 'right', v_pair ->> 'right',
          'given', left(p_answer, 100), 'ok', v_ok, 'solved', v_ok, 'tries', 1),
        score = score + v_ok::integer,
        max_score = greatest(jsonb_array_length(v_content -> 'pairs'), jsonb_array_length(v_review) + 1)
      where exercise_id = p_exercise and user_id = v_user;
    elsif not (v_item ->> 'solved')::boolean then
      update public.exercise_submissions set review = (
        select jsonb_agg(
          case when r ->> 'id' = p_pair
            then r || jsonb_build_object('solved', v_ok, 'tries', (r ->> 'tries')::integer + 1)
            else r end
          order by n)
        from jsonb_array_elements(v_review) with ordinality as x(r, n)
      )
      where exercise_id = p_exercise and user_id = v_user;
    end if;
  end if;

  return jsonb_build_object('ok', v_ok);
end $$;

-- done = false, пока проверены не все пункты или какая-то пара ещё не подобрана.
create or replace function public.my_exercise_results(p_lesson uuid)
returns table (exercise_id uuid, score integer, max_score integer, done boolean)
language sql stable security definer set search_path = '' as $$
  select s.exercise_id, s.score, s.max_score,
    jsonb_array_length(s.review) >= s.max_score and not s.review @> '[{"solved": false}]'
  from public.exercise_submissions s
  join public.exercises e on e.id = s.exercise_id
  where e.lesson_id = p_lesson and s.user_id = (select auth.uid()) and private.can_access_lesson(p_lesson);
$$;

revoke all on function public.get_pairs(uuid), public.submit_pair(uuid, text, text) from public, anon;
grant execute on function public.get_pairs(uuid), public.submit_pair(uuid, text, text) to authenticated, service_role;
