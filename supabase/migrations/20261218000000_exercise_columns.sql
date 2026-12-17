-- Пятый тип упражнения: отсортировать слова по колонкам (columns).
-- content: {"columns":[{"id","title","words":[{"id","text"}]}]}. Слова студент получает перемешанными,
-- без связи с колонками. Каждое перетаскивание проверяется сразу; балл даётся только за слово,
-- положенное верно с первой попытки.

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check
  check (type in ('quiz', 'words', 'sentences', 'pairs', 'columns'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words', content -> 'sentences',
    content -> 'pairs', content -> 'columns')) = 'array');

create function public.get_columns(p_exercise uuid) returns jsonb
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
          -- колонку называем, только когда слово уже лежит на месте
          select jsonb_build_object('ok', (r ->> 'ok')::boolean,
            'column', case when (r ->> 'solved')::boolean then col ->> 'id' end)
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

-- Одна попытка положить слово в колонку. Админ проверяет без записи.
create function public.submit_column(p_exercise uuid, p_word text, p_column text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_text text;
  v_home jsonb;
  v_chosen text;
  v_total integer;
  v_review jsonb;
  v_item jsonb;
  v_ok boolean;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'columns' and private.can_access_lesson(e.lesson_id);

  select w ->> 'text', col into v_text, v_home
  from jsonb_array_elements(v_content -> 'columns') col, jsonb_array_elements(col -> 'words') w
  where w ->> 'id' = p_word;
  select col ->> 'title' into v_chosen
  from jsonb_array_elements(v_content -> 'columns') col where col ->> 'id' = p_column;
  if v_text is null or v_chosen is null then
    return null;
  end if;
  v_ok := p_column = v_home ->> 'id';

  if v_role = 'student' then
    select count(*) into v_total
    from jsonb_array_elements(v_content -> 'columns') col, jsonb_array_elements(col -> 'words') w;
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, '[]', 0, v_total)
    on conflict (exercise_id, user_id) do nothing;
    select review into v_review from public.exercise_submissions
    where exercise_id = p_exercise and user_id = v_user for update;
    select r into v_item from jsonb_array_elements(v_review) r where r ->> 'id' = p_word;

    if v_item is null then
      -- первая попытка определяет балл; given — колонка, которую студент выбрал сначала
      update public.exercise_submissions set
        review = v_review || jsonb_build_object('id', p_word, 'word', v_text, 'column', v_home ->> 'title',
          'given', v_chosen, 'ok', v_ok, 'solved', v_ok, 'tries', 1),
        score = score + v_ok::integer,
        max_score = greatest(v_total, jsonb_array_length(v_review) + 1)
      where exercise_id = p_exercise and user_id = v_user;
    elsif not (v_item ->> 'solved')::boolean then
      update public.exercise_submissions set review = (
        select jsonb_agg(
          case when r ->> 'id' = p_word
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

revoke all on function public.get_columns(uuid), public.submit_column(uuid, text, text) from public, anon;
grant execute on function public.get_columns(uuid), public.submit_column(uuid, text, text) to authenticated, service_role;
