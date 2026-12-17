-- Слова по колонкам: проверка не на каждом перетаскивании, а одна, по кнопке «Проверить».
-- review: [{"id","word","column","given","to","ok"}] — column и given названия колонок
-- (правильной и выбранной), to — id выбранной. Ответы, данные по прежним правилам, остаются.

create or replace function public.get_columns(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'columns', coalesce((
      select jsonb_agg(jsonb_build_object('id', col ->> 'id', 'title', col ->> 'title') order by i)
      from jsonb_array_elements(c.content -> 'columns') with ordinality as y(col, i)
    ), '[]'::jsonb),
    'words', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w ->> 'id',
        'text', w ->> 'text',
        'result', (
          -- только куда положил сам студент; правильную колонку не называем
          select jsonb_build_object('ok', (r ->> 'ok')::boolean,
            'column', coalesce(r ->> 'to', case when (r ->> 'solved')::boolean then col ->> 'id' end))
          from jsonb_array_elements(s.review) r where r ->> 'id' = w ->> 'id'
        )
      ) order by md5(e.id::text || (w ->> 'id')))
      from jsonb_array_elements(c.content -> 'columns') col, jsonb_array_elements(col -> 'words') w
    ), '[]'::jsonb)
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'columns' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

drop function public.submit_column(uuid, text, text);

-- p_answer: {"<id слова>": "<id колонки>"} — все слова сразу. Студенту засчитывается первый ответ;
-- админ проверяет без записи.
create function public.submit_columns(p_exercise uuid, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_review jsonb;
  v_score integer;
  v_total integer;
  v_placed integer;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'columns' and private.can_access_lesson(e.lesson_id);
  if v_school is null or coalesce(jsonb_typeof(p_answer), '') <> 'object' or pg_column_size(p_answer) > 20000 then
    return null;
  end if;

  select
    jsonb_agg(jsonb_build_object('id', w ->> 'id', 'word', w ->> 'text', 'column', home ->> 'title',
      'given', chosen ->> 'title', 'to', chosen ->> 'id', 'ok', chosen ->> 'id' = home ->> 'id') order by i, n),
    count(*) filter (where chosen ->> 'id' = home ->> 'id'),
    count(*),
    count(chosen)
  into v_review, v_score, v_total, v_placed
  from jsonb_array_elements(v_content -> 'columns') with ordinality as x(home, i)
  cross join jsonb_array_elements(home -> 'words') with ordinality as y(w, n)
  left join jsonb_array_elements(v_content -> 'columns') chosen on chosen ->> 'id' = p_answer ->> (w ->> 'id');
  -- проверяем только полностью разложенный ответ
  if v_placed <> v_total then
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
    select jsonb_agg(jsonb_build_object('id', r ->> 'id', 'column', r ->> 'to', 'ok', (r ->> 'ok')::boolean))
    from jsonb_array_elements(v_review) r
  );
end $$;

revoke all on function public.submit_columns(uuid, jsonb) from public, anon;
grant execute on function public.submit_columns(uuid, jsonb) to authenticated, service_role;
