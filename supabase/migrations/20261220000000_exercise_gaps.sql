-- Шестой тип упражнения: перенести слова к пропуску (gaps).
-- content: {"text":"Я [люблю] тебя.","parts":["Я "," тебя."],"gaps":["люблю"]} — parts на один длиннее gaps.
-- Студент получает части текста и слова вперемешку. Проверка одна, по кнопке «Проверить».

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check
  check (type in ('quiz', 'words', 'sentences', 'pairs', 'columns', 'gaps'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words', content -> 'sentences',
    content -> 'pairs', content -> 'columns', content -> 'gaps')) = 'array');

create function public.get_gaps(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'parts', c.content -> 'parts',
    'options', private.shuffle(c.content -> 'gaps', e.id::text),
    -- после проверки: что студент поставил и верно ли; правильные слова не называем
    'result', (
      select jsonb_agg(jsonb_build_object('given', r ->> 'given', 'ok', (r ->> 'ok')::boolean) order by n)
      from jsonb_array_elements(s.review) with ordinality as x(r, n)
    )
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'gaps' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

-- p_answer: ["люблю", …] — по слову на каждый пропуск по порядку. Сравниваются сами слова,
-- поэтому одинаковые слова взаимозаменяемы. Студенту засчитывается первый ответ; админ проверяет без записи.
create function public.submit_gaps(p_exercise uuid, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_review jsonb;
  v_score integer;
  v_total integer;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'gaps' and private.can_access_lesson(e.lesson_id);
  if v_school is null or coalesce(jsonb_typeof(p_answer), '') <> 'array' or pg_column_size(p_answer) > 20000
    or jsonb_array_length(p_answer) <> jsonb_array_length(v_content -> 'gaps') then
    return null;
  end if;

  select jsonb_agg(jsonb_build_object('word', g.word, 'given', a.given, 'ok', coalesce(a.given = g.word, false)) order by g.n),
    count(*) filter (where a.given = g.word), count(*)
  into v_review, v_score, v_total
  from jsonb_array_elements_text(v_content -> 'gaps') with ordinality as g(word, n)
  join jsonb_array_elements_text(p_answer) with ordinality as a(given, n) using (n);

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, v_review, v_score, v_total)
    on conflict (exercise_id, user_id) do nothing;
    -- повторная отправка не меняет ответ
    select review into v_review from public.exercise_submissions
    where exercise_id = p_exercise and user_id = v_user;
  end if;

  return (
    select jsonb_agg(jsonb_build_object('given', r ->> 'given', 'ok', (r ->> 'ok')::boolean) order by n)
    from jsonb_array_elements(v_review) with ordinality as x(r, n)
  );
end $$;

revoke all on function public.get_gaps(uuid), public.submit_gaps(uuid, jsonb) from public, anon;
grant execute on function public.get_gaps(uuid), public.submit_gaps(uuid, jsonb) to authenticated, service_role;
