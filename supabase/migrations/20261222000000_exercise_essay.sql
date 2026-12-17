-- Восьмой тип упражнения: сочинение (essay).
-- content: {"prompt": "…"} — необязательное описание задания.
-- Сочинение проверяет преподаватель: балл из 10 и комментарий. Пока не проверено, score пуст.
-- review: [{"text": "…", "comment": "…"}]

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check
  check (type in ('quiz', 'words', 'sentences', 'pairs', 'columns', 'gaps', 'truefalse', 'essay'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words', content -> 'sentences',
      content -> 'pairs', content -> 'columns', content -> 'gaps', content -> 'statements')) = 'array'
    or coalesce(jsonb_typeof(content -> 'prompt'), '') = 'string');
alter table public.exercise_submissions alter column score drop not null;

create function public.get_essay(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'prompt', c.content ->> 'prompt',
    'result', case when s.user_id is not null then jsonb_build_object(
      'text', s.review -> 0 ->> 'text', 'comment', s.review -> 0 ->> 'comment',
      'score', s.score, 'max', s.max_score) end
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'essay' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

-- Студенту засчитывается первая отправка; админ проверяет без записи.
create function public.submit_essay(p_exercise uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_result jsonb;
begin
  select e.school_id, m.role into v_school, v_role
  from public.exercises e
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'essay' and private.can_access_lesson(e.lesson_id);
  if v_school is null or coalesce(length(btrim(p_text, E' \n\r\t')), 0) = 0 or length(p_text) > 10000 then
    return null;
  end if;

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, jsonb_build_array(jsonb_build_object('text', p_text, 'comment', null)), null, 10)
    on conflict (exercise_id, user_id) do nothing;
    select jsonb_build_object('text', review -> 0 ->> 'text', 'comment', review -> 0 ->> 'comment',
      'score', score, 'max', max_score) into v_result
    from public.exercise_submissions where exercise_id = p_exercise and user_id = v_user;
    return v_result;
  end if;

  return jsonb_build_object('text', p_text, 'comment', null, 'score', null, 'max', 10);
end $$;

-- Оценка преподавателя. Её можно менять.
create function public.grade_essay(p_exercise uuid, p_user uuid, p_score integer, p_comment text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_score is null or p_score < 0 or p_score > 10 or length(p_comment) > 4000 then
    return false;
  end if;
  update public.exercise_submissions s set
    score = p_score,
    review = jsonb_set(s.review, '{0,comment}', coalesce(to_jsonb(nullif(btrim(p_comment, E' \n\r\t'), '')), 'null'))
  from public.exercises e
  where s.exercise_id = p_exercise and s.user_id = p_user and e.id = s.exercise_id and e.type = 'essay'
    and private.is_school_admin(s.school_id);
  return found;
end $$;

-- У сочинения одна отправка, поэтому оно всегда «сдано»; score пуст, пока не проверено.
create or replace function public.my_exercise_results(p_lesson uuid)
returns table (exercise_id uuid, score integer, max_score integer, done boolean)
language sql stable security definer set search_path = '' as $$
  select s.exercise_id, s.score, s.max_score,
    e.type = 'essay' or (jsonb_array_length(s.review) >= s.max_score and not s.review @> '[{"solved": false}]')
  from public.exercise_submissions s
  join public.exercises e on e.id = s.exercise_id
  where e.lesson_id = p_lesson and s.user_id = (select auth.uid()) and private.can_access_lesson(p_lesson);
$$;

revoke all on function public.get_essay(uuid), public.submit_essay(uuid, text), public.grade_essay(uuid, uuid, integer, text) from public, anon;
grant execute on function public.get_essay(uuid), public.submit_essay(uuid, text), public.grade_essay(uuid, uuid, integer, text) to authenticated, service_role;
