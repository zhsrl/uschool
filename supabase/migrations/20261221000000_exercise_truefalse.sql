-- Седьмой тип упражнения: ложь или истина (truefalse).
-- content: {"statements":[{"id","text","answer":true|false}]}. Студент получает утверждения без ответов.
-- Проверка одна, по кнопке «Проверить».

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check
  check (type in ('quiz', 'words', 'sentences', 'pairs', 'columns', 'gaps', 'truefalse'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words', content -> 'sentences',
    content -> 'pairs', content -> 'columns', content -> 'gaps', content -> 'statements')) = 'array');

create function public.get_truefalse(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'statements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q ->> 'id',
        'text', q ->> 'text',
        'result', (
          select jsonb_build_object('given', (r ->> 'given')::boolean, 'ok', (r ->> 'ok')::boolean)
          from jsonb_array_elements(s.review) r where r ->> 'id' = q ->> 'id'
        )
      ) order by i)
      from jsonb_array_elements(c.content -> 'statements') with ordinality as y(q, i)
    ), '[]'::jsonb)
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'truefalse' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

-- p_answer: {"<id утверждения>": true|false} — по всем сразу.
-- Студенту засчитывается первый ответ; админ проверяет без записи.
create function public.submit_truefalse(p_exercise uuid, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_review jsonb;
  v_score integer;
  v_total integer;
  v_answered integer;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'truefalse' and private.can_access_lesson(e.lesson_id);
  if v_school is null or coalesce(jsonb_typeof(p_answer), '') <> 'object' or pg_column_size(p_answer) > 20000 then
    return null;
  end if;

  select
    jsonb_agg(jsonb_build_object('id', q ->> 'id', 'text', q ->> 'text', 'answer', q -> 'answer',
      'given', p_answer -> (q ->> 'id'), 'ok', p_answer -> (q ->> 'id') = q -> 'answer') order by i),
    count(*) filter (where p_answer -> (q ->> 'id') = q -> 'answer'),
    count(*),
    count(*) filter (where jsonb_typeof(p_answer -> (q ->> 'id')) = 'boolean')
  into v_review, v_score, v_total, v_answered
  from jsonb_array_elements(v_content -> 'statements') with ordinality as y(q, i);
  if v_answered <> v_total then
    return null;
  end if;

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, v_review, v_score, v_total)
    on conflict (exercise_id, user_id) do nothing;
    -- повторная отправка не меняет ответ
    select review into v_review from public.exercise_submissions
    where exercise_id = p_exercise and user_id = v_user;
  end if;

  return (
    select jsonb_agg(jsonb_build_object('id', r ->> 'id', 'given', (r ->> 'given')::boolean, 'ok', (r ->> 'ok')::boolean))
    from jsonb_array_elements(v_review) r
  );
end $$;

revoke all on function public.get_truefalse(uuid), public.submit_truefalse(uuid, jsonb) from public, anon;
grant execute on function public.get_truefalse(uuid), public.submit_truefalse(uuid, jsonb) to authenticated, service_role;
