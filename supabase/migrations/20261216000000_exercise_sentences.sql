-- Третий тип упражнения: предложение из слов (sentences).
-- content: {"sentences":[{"id","words":["We","moved",…]}]}. Студент получает слова перемешанными.
-- Как и со словами из букв: каждое предложение проверяется отдельно и один раз.

alter table public.exercises drop constraint exercises_type_check;
alter table public.exercises add constraint exercises_type_check check (type in ('quiz', 'words', 'sentences'));
alter table public.exercise_contents drop constraint exercise_contents_content_check;
alter table public.exercise_contents add constraint exercise_contents_content_check
  check (jsonb_typeof(coalesce(content -> 'questions', content -> 'words', content -> 'sentences')) = 'array');

-- Слова в перемешанном, но постоянном порядке; если вышло само предложение — задом наперёд.
create function private.shuffle(p_words jsonb, p_seed text) returns jsonb
language sql immutable set search_path = '' as $$
  with mixed as (
    select jsonb_agg(word order by md5(p_seed || n::text)) as words
    from jsonb_array_elements(p_words) with ordinality as x(word, n)
  )
  select case
    when words = p_words then (select jsonb_agg(word order by n desc) from jsonb_array_elements(words) with ordinality as y(word, n))
    else words
  end
  from mixed;
$$;
revoke all on function private.shuffle(jsonb, text) from public;

create function public.get_sentences(p_exercise uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_result jsonb;
begin
  select jsonb_build_object(
    'title', e.title,
    'sentences', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q ->> 'id',
        'words', private.shuffle(q -> 'words', q ->> 'id'),
        'result', (
          select jsonb_build_object('ok', (r ->> 'ok')::boolean, 'given', r -> 'given')
          from jsonb_array_elements(s.review) r where r ->> 'id' = q ->> 'id'
        )
      ) order by i)
      from jsonb_array_elements(c.content -> 'sentences') with ordinality as y(q, i)
    ), '[]'::jsonb)
  ) into v_result
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  left join public.exercise_submissions s on s.exercise_id = e.id and s.user_id = v_user
  where e.id = p_exercise and e.type = 'sentences' and private.can_access_lesson(e.lesson_id);
  return v_result;
end $$;

-- p_answer: ["We","moved",…]. Студенту засчитывается первый ответ; админ проверяет без записи.
create function public.submit_sentence(p_exercise uuid, p_sentence text, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_role public.member_role;
  v_content jsonb;
  v_sentence jsonb;
  v_review jsonb;
  v_item jsonb;
  v_ok boolean;
begin
  select e.school_id, m.role, c.content into v_school, v_role, v_content
  from public.exercises e
  join public.exercise_contents c on c.exercise_id = e.id
  join public.school_memberships m on m.school_id = e.school_id and m.user_id = v_user and m.is_active
  where e.id = p_exercise and e.type = 'sentences' and private.can_access_lesson(e.lesson_id);
  select q into v_sentence from jsonb_array_elements(v_content -> 'sentences') q where q ->> 'id' = p_sentence;
  if v_sentence is null or coalesce(jsonb_typeof(p_answer), '') <> 'array' or pg_column_size(p_answer) > 4000 then
    return null;
  end if;
  v_ok := p_answer = v_sentence -> 'words';

  if v_role = 'student' then
    insert into public.exercise_submissions (exercise_id, school_id, user_id, review, score, max_score)
    values (p_exercise, v_school, v_user, '[]', 0, jsonb_array_length(v_content -> 'sentences'))
    on conflict (exercise_id, user_id) do nothing;
    select review into v_review from public.exercise_submissions
    where exercise_id = p_exercise and user_id = v_user for update;
    select r into v_item from jsonb_array_elements(v_review) r where r ->> 'id' = p_sentence;
    if v_item is not null then
      return jsonb_build_object('ok', (v_item ->> 'ok')::boolean, 'given', v_item -> 'given');
    end if;
    update public.exercise_submissions set
      review = v_review || jsonb_build_object('id', p_sentence, 'words', v_sentence -> 'words', 'given', p_answer, 'ok', v_ok),
      score = score + v_ok::integer,
      max_score = greatest(jsonb_array_length(v_content -> 'sentences'), jsonb_array_length(v_review) + 1)
    where exercise_id = p_exercise and user_id = v_user;
  end if;

  return jsonb_build_object('ok', v_ok, 'given', p_answer);
end $$;

revoke all on function public.get_sentences(uuid), public.submit_sentence(uuid, text, jsonb) from public, anon;
grant execute on function public.get_sentences(uuid), public.submit_sentence(uuid, text, jsonb) to authenticated, service_role;
