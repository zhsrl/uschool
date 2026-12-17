\set ON_ERROR_STOP on
create schema t;
grant usage on schema t to public;
create function t.check_count(label text, query text, expected bigint) returns void language plpgsql as $$
declare actual bigint;
begin
  execute 'select count(*) from (' || query || ') q' into actual;
  if actual <> expected then raise exception 'FAIL %: ожидалось %, получено %', label, expected, actual; end if;
  raise notice 'ok  %', label;
end $$;
-- запрос обязан быть отклонён или не затронуть ни одной строки
create function t.denied(label text, query text) returns void language plpgsql as $$
declare affected bigint;
begin
  begin
    execute query;
    get diagnostics affected = row_count;
  exception when insufficient_privilege or foreign_key_violation or check_violation then
    raise notice 'ok  %', label; return;
  end;
  if affected > 0 then raise exception 'FAIL %: изменено строк: %', label, affected; end if;
  raise notice 'ok  %', label;
end $$;

-- отказ по тарифу: SQLSTATE US001
create function t.limited(label text, query text) returns void language plpgsql as $$
begin
  begin
    execute query;
  exception when sqlstate 'US001' then
    raise notice 'ok  %', label; return;
  end;
  raise exception 'FAIL %: тариф не остановил запрос', label;
end $$;

\set A 'aaaaaaaa-0000-0000-0000-000000000000'
\set B 'bbbbbbbb-0000-0000-0000-000000000000'
\set admin '10000000-0000-0000-0000-000000000001'
\set student '10000000-0000-0000-0000-000000000002'
\set other '10000000-0000-0000-0000-000000000003'

-- ── студент ──
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент видит только назначенный опубликованный курс', 'select * from courses', 1);
select t.check_count('модули черновика и чужих курсов скрыты', 'select * from modules', 1);
select t.check_count('уроки — только доступного курса', 'select * from lessons', 1);
select t.check_count('вложения — только доступного курса', 'select * from lesson_attachments', 1);
select t.check_count('ссылки на видео студенту не читаются', 'select * from lesson_videos', 0);
select t.check_count('видит только своё членство', 'select * from school_memberships', 1);
select t.check_count('видит только свой профиль', 'select * from profiles', 1);
select t.check_count('видит только свою школу', 'select * from schools', 1);
select t.check_count('приватные объекты Storage напрямую не читаются', 'select * from storage.objects', 0);
select t.denied('не может создать курс', $q$insert into courses (school_id, title) values ('aaaaaaaa-0000-0000-0000-000000000000', 'x')$q$);
select t.denied('не может опубликовать черновик', 'update courses set is_published = true');
select t.denied('не может назначить себе курс', $q$insert into course_enrollments values ('aaaaaaaa-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002')$q$);
select t.denied('не может подменить телефон в водяном знаке', $q$update school_memberships set phone = 'fake'$q$);
select t.denied('не может сделать себя админом', $q$update school_memberships set role = 'admin'$q$);
select t.denied('не может переименовать школу', $q$update schools set name = 'x'$q$);

-- ── другой студент без назначений ──
select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения курсов не видно', 'select * from courses', 0);
select t.check_count('без назначения уроков не видно', 'select * from lessons', 0);

-- ── админ школы A ──
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('админ видит все курсы своей школы и ни одного чужого', 'select * from courses', 3);
select t.check_count('участники только своей школы', 'select * from school_memberships', 3);
select t.check_count('Storage только своей школы', 'select * from storage.objects', 3);
select t.denied('не меняет чужую школу', format('update schools set name = %L where id = %L', 'x', :'B'));
select t.denied('не меняет slug своей школы', $q$update schools set slug = 'beta2'$q$);
select t.denied('не создаёт курс в чужой школе', format('insert into courses (school_id, title) values (%L, %L)', :'B', 'x'));
select t.denied('не цепляет модуль к чужому курсу', format('insert into modules (school_id, course_id, title) values (%L, %L, %L)', :'A', 'c0000000-0000-0000-0000-000000000004', 'x'));
select t.denied('не выдаёт своему студенту чужой курс', format('insert into course_enrollments values (%L, %L, %L)', :'A', 'c0000000-0000-0000-0000-000000000004', :'student'));
select t.denied('не добавляет участников в обход Edge Function', format('insert into school_memberships (school_id, user_id) values (%L, %L)', :'A', '10000000-0000-0000-0000-000000000004'));
select t.denied('не повышает студента до админа', $q$update school_memberships set role = 'admin' where role = 'student'$q$);
select t.denied('не удаляет администраторов', $q$delete from school_memberships where role = 'admin'$q$);
select t.denied('не привязывает чужой файл к своему уроку', format('insert into lesson_attachments (school_id, lesson_id, name, storage_path) values (%L, %L, %L, %L)', :'A', 'e0000000-0000-0000-0000-000000000001', 'x', :'B' || '/x/y'));
select t.denied('материал-ссылка только по https', format('insert into lesson_attachments (school_id, lesson_id, name, url, kind) values (%L, %L, %L, %L, %L)', :'A', 'e0000000-0000-0000-0000-000000000001', 'x', 'javascript:alert(1)', 'other'));
select t.denied('материал без ссылки и файла', format('insert into lesson_attachments (school_id, lesson_id, name) values (%L, %L, %L)', :'A', 'e0000000-0000-0000-0000-000000000001', 'x'));
select t.denied('неизвестный тип материала', format('insert into lesson_attachments (school_id, lesson_id, name, url, kind) values (%L, %L, %L, %L, %L)', :'A', 'e0000000-0000-0000-0000-000000000001', 'x', 'https://x.y/z', 'zip'));
select t.denied('не вешает ссылку на урок чужой школы', format('insert into lesson_attachments (school_id, lesson_id, name, url, kind) values (%L, %L, %L, %L, %L)', :'B', 'e0000000-0000-0000-0000-000000000001', 'x', 'https://x.y/z', 'other'));
select t.denied('не пишет в папку чужой школы в Storage', format('insert into storage.objects values (%L, %L)', 'lesson-files', :'B' || '/x/evil.pdf'));

-- ── логотип школы ──
update schools set logo_url = 'https://example.test/logo.png' where id = :'A';
select t.check_count('админ задаёт логотип своей школы', $q$select * from get_school_public('alpha') where logo_url is not null$q$, 1);
select t.denied('не задаёт логотип чужой школе', format('update schools set logo_url = %L where id = %L', 'x', :'B'));
update schools set logo_short_url = 'https://example.test/short.png' where id = :'A';
select t.check_count('админ задаёт короткий логотип своей школы', $q$select * from get_school_public('alpha') where logo_short_url is not null$q$, 1);
select t.denied('не задаёт короткий логотип чужой школе', format('update schools set logo_short_url = %L where id = %L', 'x', :'B'));
update schools set logo_light_url = 'https://example.test/light.png', logo_short_light_url = 'https://example.test/short-light.png' where id = :'A';
select t.check_count('админ задаёт светлые логотипы своей школы', $q$select * from get_school_public('alpha') where logo_light_url is not null and logo_short_light_url is not null$q$, 1);
select t.denied('не задаёт светлый логотип чужой школе', format('update schools set logo_light_url = %L where id = %L', 'x', :'B'));

-- ── успеваемость ──
select set_config('request.jwt.claim.sub', :'student', false);
select track_lesson('e0000000-0000-0000-0000-000000000001', 30, 100);
select t.check_count('студент записывает свой прогресс', $q$select * from lesson_progress where position_seconds = 30 and completed_at is null$q$, 1);
select track_lesson('e0000000-0000-0000-0000-000000000001');
select t.check_count('открытие урока не сбрасывает позицию', $q$select * from lesson_progress where position_seconds = 30$q$, 1);
select track_lesson('e0000000-0000-0000-0000-000000000001', 95, 100);
select track_lesson('e0000000-0000-0000-0000-000000000001', 5, 100);
select t.check_count('пройденный урок остаётся пройденным', $q$select * from lesson_progress where completed_at is not null and position_seconds = 5$q$, 1);
select track_lesson('e0000000-0000-0000-0000-000000000003', 10, 100);
select track_lesson('e0000000-0000-0000-0000-000000000004', 10, 100);
select t.check_count('прогресс по недоступным урокам не пишется', 'select * from lesson_progress', 1);
select t.denied('не пишет прогресс напрямую', 'update lesson_progress set completed_at = now()');
select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('чужой прогресс студенту не виден', 'select * from lesson_progress', 0);
select set_config('request.jwt.claim.sub', :'admin', false);
select track_lesson('e0000000-0000-0000-0000-000000000001', 1, 100);
select t.check_count('админ видит прогресс школы, свой не пишется', 'select * from lesson_progress', 1);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select t.check_count('админ чужой школы прогресс не видит', 'select * from lesson_progress', 0);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── публикация и открытие урока по дате ──
reset role;
select m.course_id as course from modules m join lessons l on l.module_id = m.id where l.id = 'e0000000-0000-0000-0000-000000000001' \gset
update lessons set is_published = false where id = 'e0000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('неопубликованный урок скрыт', 'select * from lessons', 0);
select t.check_count('черновика нет и среди закрытых', format('select * from locked_lessons(%L)', :'course'), 0);
select t.check_count('материалы неопубликованного урока скрыты', 'select * from lesson_attachments', 0);
reset role;
update lessons set is_published = true, available_from = now() + interval '1 day' where id = 'e0000000-0000-0000-0000-000000000001';
set role authenticated;
select t.check_count('урок до даты открытия скрыт', 'select * from lessons', 0);
select t.check_count('но виден в списке под замком', format('select * from locked_lessons(%L) where available_from > now()', :'course'), 1);
select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения курса закрытые уроки не видны', format('select * from locked_lessons(%L)', :'course'), 0);
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('материалы до даты открытия скрыты', 'select * from lesson_attachments', 0);
select track_lesson('e0000000-0000-0000-0000-000000000001', 77, 100);
select t.check_count('прогресс по закрытому уроку не записывается', 'select * from lesson_progress where position_seconds = 77', 0);
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('админ видит закрытый урок', 'select * from lessons', 3);
reset role;
update lessons set available_from = now() - interval '1 minute' where id = 'e0000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('после даты открытия урок виден', 'select * from lessons', 1);
select t.check_count('и замок снят', format('select * from locked_lessons(%L)', :'course'), 0);
select t.check_count('и его материалы тоже', 'select * from lesson_attachments', 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── упражнения ──
select set_config('request.jwt.claim.sub', :'admin', false);
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Тест',
  '{"questions":[{"id":"q1","text":"1","options":[{"id":"a","text":"a","correct":true},{"id":"b","text":"b","correct":false}]},
                 {"id":"q2","text":"2","options":[{"id":"c","text":"c","correct":true},{"id":"d","text":"d","correct":true}]}]}') as exercise \gset
select t.check_count('админ создаёт тест своей школы', 'select * from exercise_contents', 1);
select t.check_count('админ проходит тест без записи работы',
  format('select submit_quiz(%L, %L) r where submit_quiz(%L, %L) ->> %L = %L', :'exercise', '{}', :'exercise', '{}', 'score', '0'), 1);
select t.check_count('работа админа не сохраняется', 'select * from exercise_submissions', 0);

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент видит упражнение своего урока', 'select * from exercises', 1);
select t.check_count('правильные ответы студенту не читаются', 'select * from exercise_contents', 0);
select t.check_count('в тесте для студента нет отметок о правильности',
  format('select 1 where get_quiz(%L)::text not like %L', :'exercise', '%"correct"%'), 1);
select t.denied('не может изменить тест', format('select save_exercise(%L, %L, %L, %L)',
  'e0000000-0000-0000-0000-000000000001', :'exercise', 'x', '{"questions":[]}'));
select t.check_count('балл только за точное совпадение',
  format('select 1 where submit_quiz(%L, %L) ->> %L = %L', :'exercise', '{"q1":["a"],"q2":["c"]}', 'score', '1'), 1);
select t.check_count('повторная отправка не меняет оценку',
  format('select 1 where submit_quiz(%L, %L) ->> %L = %L', :'exercise', '{"q1":["a"],"q2":["c","d"]}', 'score', '1'), 1);
select t.check_count('студент видит свою оценку', $q$select * from my_exercise_results('e0000000-0000-0000-0000-000000000001') where score = 1 and max_score = 2$q$, 1);
select t.check_count('саму работу с правильными ответами не читает', 'select * from exercise_submissions', 0);
select t.denied('не может сбросить свою работу', 'delete from exercise_submissions');

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения тест не открывается', format('select 1 where get_quiz(%L) is null and submit_quiz(%L, %L) is null', :'exercise', :'exercise', '{}'), 1);

select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('админ видит работу студента', 'select * from exercise_submissions', 1);

-- ── слова из букв ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Слова',
  '{"words":[{"id":"w1","hint":"","word":"cat"},{"id":"w2","hint":"пёс","word":"dog"}]}', 'words') as words \gset
select t.check_count('админ проверяет слово без записи работы',
  format('select 1 where submit_word(%L, %L, %L) ->> %L = %L', :'words', 'w1', 'cat', 'ok', 'true'), 1);
select t.check_count('работа админа по словам не сохраняется', format('select * from exercise_submissions where exercise_id = %L', :'words'), 0);
select t.check_count('тестовая проверка не срабатывает на словах', format('select 1 where submit_quiz(%L, %L) is null and get_quiz(%L) is null', :'words', '{}', :'words'), 1);

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студенту отдаются буквы, а не слова',
  format('select 1 where get_words(%L)::text not like %L and get_words(%L)::text not like %L', :'words', '%"cat"%', :'words', '%"word"%'), 1);
select t.check_count('буквы перемешаны', format('select 1 where get_words(%L) #>> %L <> %L', :'words', '{words,0,letters}', '["c", "a", "t"]'), 1);
select t.check_count('неверный ответ', format('select 1 where submit_word(%L, %L, %L) ->> %L = %L', :'words', 'w1', 'act', 'ok', 'false'), 1);
select t.check_count('засчитывается только первый ответ', format('select 1 where submit_word(%L, %L, %L) ->> %L = %L', :'words', 'w1', 'cat', 'ok', 'false'), 1);
select t.check_count('пока не все слова проверены', format('select * from my_exercise_results(%L) where exercise_id = %L and not done and score = 0', 'e0000000-0000-0000-0000-000000000001', :'words'), 1);
select t.check_count('второе слово верно', format('select 1 where submit_word(%L, %L, %L) ->> %L = %L', :'words', 'w2', 'dog', 'ok', 'true'), 1);
select t.check_count('итог 1 из 2', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score = 1 and max_score = 2', 'e0000000-0000-0000-0000-000000000001', :'words'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения слова не открываются', format('select 1 where get_words(%L) is null and submit_word(%L, %L, %L) is null', :'words', :'words', 'w1', 'cat'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── предложение из слов ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Предложения',
  '{"sentences":[{"id":"s1","words":["I","love","you"]}]}', 'sentences') as sentences \gset
select t.check_count('админ проверяет предложение без записи работы',
  format('select 1 where submit_sentence(%L, %L, %L) ->> %L = %L', :'sentences', 's1', '["I","love","you"]', 'ok', 'true'), 1);

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('слова предложения перемешаны',
  format('select 1 where get_sentences(%L) #> %L <> %L::jsonb', :'sentences', '{sentences,0,words}', '["I","love","you"]'), 1);
select t.check_count('неверный порядок слов',
  format('select 1 where submit_sentence(%L, %L, %L) ->> %L = %L', :'sentences', 's1', '["you","love","I"]', 'ok', 'false'), 1);
select t.check_count('предложение проверяется один раз',
  format('select 1 where submit_sentence(%L, %L, %L) ->> %L = %L', :'sentences', 's1', '["I","love","you"]', 'ok', 'false'), 1);
select t.check_count('итог 0 из 1', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score = 0 and max_score = 1', 'e0000000-0000-0000-0000-000000000001', :'sentences'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения предложения не открываются', format('select 1 where get_sentences(%L) is null and submit_sentence(%L, %L, %L) is null', :'sentences', :'sentences', 's1', '[]'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── сопоставить слова ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Пары',
  '{"pairs":[{"id":"p1","left":"cat","right":"кот"},{"id":"p2","left":"dog","right":"пёс"}]}', 'pairs') as pairs \gset

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('правые слова перемешаны и не привязаны к левым',
  format('select 1 where get_pairs(%L) #> %L = %L::jsonb and get_pairs(%L)::text not like %L', :'pairs', '{options}', '["пёс","кот"]', :'pairs', '%"right": "%'), 1);
select t.check_count('неверная пара', format('select 1 where submit_pair(%L, %L, %L) ->> %L = %L', :'pairs', 'p1', 'пёс', 'ok', 'false'), 1);
select t.check_count('можно попробовать ещё раз', format('select 1 where submit_pair(%L, %L, %L) ->> %L = %L', :'pairs', 'p1', 'кот', 'ok', 'true'), 1);
select t.check_count('пока не все пары собраны', format('select * from my_exercise_results(%L) where exercise_id = %L and not done', 'e0000000-0000-0000-0000-000000000001', :'pairs'), 1);
select t.check_count('вторая пара с первой попытки', format('select 1 where submit_pair(%L, %L, %L) ->> %L = %L', :'pairs', 'p2', 'пёс', 'ok', 'true'), 1);
select t.check_count('балл только за пару с первой попытки', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score = 1 and max_score = 2', 'e0000000-0000-0000-0000-000000000001', :'pairs'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения пары не открываются', format('select 1 where get_pairs(%L) is null and submit_pair(%L, %L, %L) is null', :'pairs', :'pairs', 'p1', 'кот'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── слова по колонкам ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Колонки',
  '{"columns":[{"id":"c1","title":"Еда","words":[{"id":"w1","text":"плов"}]},{"id":"c2","title":"Животные","words":[{"id":"w2","text":"кот"}]}]}', 'columns') as columns \gset

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('слова не привязаны к колонкам',
  format('select 1 where jsonb_array_length(get_columns(%L) -> %L) = 2 and get_columns(%L)::text not like %L', :'columns', 'words', :'columns', '%"column": "c%'), 1);
select t.check_count('не все слова разложены — не проверяем',
  format('select 1 where submit_columns(%L, %L) is null', :'columns', '{"w1":"c1"}'), 1);
select t.check_count('неизвестная колонка — не проверяем',
  format('select 1 where submit_columns(%L, %L) is null', :'columns', '{"w1":"c1","w2":"c9"}'), 1);
select t.check_count('проверка по кнопке: одно слово не на месте',
  format('select 1 from jsonb_array_elements(submit_columns(%L, %L)) r where not (r ->> %L)::boolean', :'columns', '{"w1":"c2","w2":"c2"}', 'ok'), 1);
select t.check_count('повторная отправка не меняет ответ',
  format('select 1 from jsonb_array_elements(submit_columns(%L, %L)) r where not (r ->> %L)::boolean', :'columns', '{"w1":"c1","w2":"c2"}', 'ok'), 1);
select t.check_count('балл за верные слова', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score = 1 and max_score = 2', 'e0000000-0000-0000-0000-000000000001', :'columns'), 1);
select t.check_count('после проверки виден свой выбор',
  format('select 1 from jsonb_array_elements(get_columns(%L) -> %L) w where w ->> %L = %L and w -> %L ->> %L = %L', :'columns', 'words', 'id', 'w1', 'result', 'column', 'c2'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения колонки не открываются', format('select 1 where get_columns(%L) is null and submit_columns(%L, %L) is null', :'columns', :'columns', '{"w1":"c1","w2":"c2"}'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── слова к пропускам ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Пропуски',
  '{"text":"Я [люблю] тебя и [кота].","parts":["Я "," тебя и ","."],"gaps":["люблю","кота"]}', 'gaps') as gaps \gset

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('пропуски приходят без ответов, слова перемешаны',
  format('select 1 where get_gaps(%L) -> %L = %L::jsonb and jsonb_array_length(get_gaps(%L) -> %L) = 3 and get_gaps(%L)::text not like %L', :'gaps', 'options', '["кота","люблю"]', :'gaps', 'parts', :'gaps', '%[люблю]%'), 1);
select t.check_count('заполнены не все пропуски — не проверяем', format('select 1 where submit_gaps(%L, %L) is null', :'gaps', '["люблю"]'), 1);
select t.check_count('одно слово не на месте',
  format('select 1 from jsonb_array_elements(submit_gaps(%L, %L)) r where (r ->> %L)::boolean', :'gaps', '["люблю","люблю"]', 'ok'), 1);
select t.check_count('повторная отправка не меняет ответ',
  format('select 1 from jsonb_array_elements(submit_gaps(%L, %L)) r where (r ->> %L)::boolean', :'gaps', '["люблю","кота"]', 'ok'), 1);
select t.check_count('балл за верные пропуски', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score = 1 and max_score = 2', 'e0000000-0000-0000-0000-000000000001', :'gaps'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения пропуски не открываются', format('select 1 where get_gaps(%L) is null and submit_gaps(%L, %L) is null', :'gaps', :'gaps', '["люблю","кота"]'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── ложь или истина ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Истина',
  '{"statements":[{"id":"t1","text":"Земля круглая?","answer":true},{"id":"t2","text":"Снег чёрный?","answer":false}]}', 'truefalse') as tf \gset

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('утверждения приходят без ответов',
  format('select 1 where jsonb_array_length(get_truefalse(%L) -> %L) = 2 and get_truefalse(%L)::text not like %L', :'tf', 'statements', :'tf', '%answer%'), 1);
select t.check_count('отвечено не на всё — не проверяем', format('select 1 where submit_truefalse(%L, %L) is null', :'tf', '{"t1":true}'), 1);
select t.check_count('один ответ неверный',
  format('select 1 from jsonb_array_elements(submit_truefalse(%L, %L)) r where (r ->> %L)::boolean', :'tf', '{"t1":true,"t2":true}', 'ok'), 1);
select t.check_count('повторная отправка не меняет ответ',
  format('select 1 from jsonb_array_elements(submit_truefalse(%L, %L)) r where (r ->> %L)::boolean', :'tf', '{"t1":true,"t2":false}', 'ok'), 1);
select t.check_count('балл за верные ответы', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score = 1 and max_score = 2', 'e0000000-0000-0000-0000-000000000001', :'tf'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения утверждения не открываются', format('select 1 where get_truefalse(%L) is null and submit_truefalse(%L, %L) is null', :'tf', :'tf', '{"t1":true,"t2":false}'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── сочинение ──
select save_exercise('e0000000-0000-0000-0000-000000000001', null, 'Сочинение', '{"prompt":"Моё лето"}', 'essay') as essay \gset

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('задание открывается', format('select 1 where get_essay(%L) ->> %L = %L and get_essay(%L) ->> %L is null', :'essay', 'prompt', 'Моё лето', :'essay', 'result'), 1);
select t.check_count('пустой текст не принимается', format('select 1 where submit_essay(%L, %L) is null', :'essay', '   '), 1);
select t.check_count('сочинение отправлено без балла', format('select 1 where submit_essay(%L, %L) ->> %L is null', :'essay', 'Первый текст', 'score'), 1);
select t.check_count('повторная отправка не меняет текст', format('select 1 where submit_essay(%L, %L) ->> %L = %L', :'essay', 'Другой', 'text', 'Первый текст'), 1);
select t.check_count('сдано и ждёт проверки', format('select * from my_exercise_results(%L) where exercise_id = %L and done and score is null and max_score = 10', 'e0000000-0000-0000-0000-000000000001', :'essay'), 1);
select t.check_count('студент не ставит себе оценку', format('select 1 where not grade_essay(%L, %L, 10, %L)', :'essay', :'student', 'сам'), 1);

select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('балл вне шкалы не принимается', format('select 1 where not grade_essay(%L, %L, 11, %L)', :'essay', :'student', ''), 1);
select t.check_count('преподаватель ставит балл', format('select 1 where grade_essay(%L, %L, 8, %L)', :'essay', :'student', 'Хорошо'), 1);

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент видит балл и комментарий', format('select 1 where get_essay(%L) -> %L ->> %L = %L and get_essay(%L) -> %L ->> %L = %L', :'essay', 'result', 'score', '8', :'essay', 'result', 'comment', 'Хорошо'), 1);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('без назначения сочинение не открывается', format('select 1 where get_essay(%L) is null and submit_essay(%L, %L) is null', :'essay', :'essay', 'текст'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── потоки и начальный пароль ──
\set adminB '10000000-0000-0000-0000-000000000004'
insert into streams (school_id, name) values (:'A', 'Поток 1');
select id as stream from streams where name = 'Поток 1' \gset
select t.check_count('код потока XXXX-XXXX без похожих символов', format('select 1 from streams where id = %L and code ~ %L', :'stream', '^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'), 1);
select t.denied('админ не меняет код потока', format('update streams set code = %L where id = %L', 'AAAA-AAAA', :'stream'));
select t.check_count('код потока не менялся', format('select 1 from streams where id = %L and code <> %L', :'stream', 'AAAA-AAAA'), 1);
insert into stream_courses (stream_id, school_id, course_id) values (:'stream', :'A', 'c0000000-0000-0000-0000-000000000003');
select t.denied('курс чужой школы в поток не добавить',
  format('insert into stream_courses (stream_id, school_id, course_id) values (%L, %L, %L)', :'stream', :'A', 'c0000000-0000-0000-0000-000000000004'));

-- список email: существующие аккаунты попадают в поток сразу, остальные ждут регистрации
select t.check_count('сохранение списка добавляет существующие аккаунты',
  format('select 1 where save_stream_invites(%L, array[%L, %L, %L, %L]) = 2', :'stream', 'Student@A.test', ' other@a.test', 'new@a.test', 'OTHER@a.test'), 1);
select t.check_count('дубли и регистр схлопнуты: три приглашения', format('select * from stream_invites where stream_id = %L', :'stream'), 3);
select t.check_count('в потоке два студента', format('select * from stream_members where stream_id = %L', :'stream'), 2);
select t.check_count('одно приглашение ждёт регистрации', format('select * from stream_invites where stream_id = %L and accepted_at is null', :'stream'), 1);
select t.denied('некорректный email отклоняется', format('select save_stream_invites(%L, array[%L])', :'stream', 'не-email'));

-- убранного вручную студента повторное сохранение не возвращает; chip убирает только приглашение
delete from stream_members where stream_id = :'stream' and user_id = :'other';
select t.check_count('повторное сохранение не возвращает убранного студента',
  format('select 1 where save_stream_invites(%L, array[%L, %L, %L]) = 0', :'stream', 'student@a.test', 'other@a.test', 'new@a.test'), 1);
select t.check_count('убранный студент остался вне потока', format('select * from stream_members where stream_id = %L', :'stream'), 1);
select save_stream_invites(:'stream', array['student@a.test', 'other@a.test']);
select t.check_count('chip убрали: приглашение удалено', format('select * from stream_invites where stream_id = %L', :'stream'), 2);
select t.check_count('chip убрали: студент в потоке остался', format('select * from stream_members where stream_id = %L', :'stream'), 1);
select save_stream_invites(:'stream', array['student@a.test', 'other@a.test', 'new@a.test']);

-- доступ к курсам: назначения ∪ курсы потока
select t.check_count('курс потока виден студенту потока', 'select * from courses where id = ''c0000000-0000-0000-0000-000000000003''', 1);
select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('студент без потока не видит курс потока', 'select * from courses', 0);
select t.check_count('кабинет: у студента без потока курсов нет', format('select * from my_course_ids(%L)', :'A'), 0);
select t.denied('студент не создаёт приглашения', format('select save_stream_invites(%L, array[%L])', :'stream', 'x@a.test'));
select t.check_count('студент не видит потоки', 'select * from streams', 0);
select t.check_count('студент не видит приглашения', 'select * from stream_invites', 0);
select t.check_count('студент не видит начальный пароль', 'select * from school_secrets', 0);
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('кабинет: два назначенных курса и курс потока', format('select * from my_course_ids(%L)', :'A'), 3);
select set_config('request.jwt.claim.sub', :'adminB', false);
select t.check_count('админ другой школы не видит потоки', 'select * from streams', 0);
select t.denied('админ другой школы не меняет чужой список', format('select save_stream_invites(%L, array[%L])', :'stream', 'x@b.test'));
select set_config('request.jwt.claim.sub', :'admin', false);

-- начальный пароль школы читает и меняет только админ
insert into school_secrets (school_id, initial_password) values (:'A', 'Start-2026');
select t.check_count('админ читает начальный пароль', 'select * from school_secrets', 1);
select t.denied('короткий начальный пароль отклоняется', format('insert into school_secrets (school_id, initial_password) values (%L, %L)', :'B', 'short'));
select set_config('request.jwt.claim.sub', :'adminB', false);
select t.check_count('админ другой школы не видит начальный пароль', 'select * from school_secrets', 0);
select t.denied('админ другой школы не пишет чужой пароль', format('insert into school_secrets (school_id, initial_password) values (%L, %L)', :'A', 'Hacked-2026'));
select set_config('request.jwt.claim.sub', :'admin', false);

-- регистрация по коду: сервис применяет приглашения к новому аккаунту
reset role;
insert into auth.users (id, email, password) values ('10000000-0000-0000-0000-000000000009', 'new@a.test', 'x');
select t.check_count('приглашение применено к новому аккаунту', format('select 1 where public.apply_invites(%L) = 1', '10000000-0000-0000-0000-000000000009'), 1);
select t.check_count('новый аккаунт стал студентом школы', format('select * from school_memberships where user_id = %L and school_id = %L and role = ''student''', '10000000-0000-0000-0000-000000000009', :'A'), 1);
select t.check_count('новый аккаунт в потоке', format('select * from stream_members where user_id = %L', '10000000-0000-0000-0000-000000000009'), 1);
select t.check_count('повторное применение ничего не делает', format('select 1 where public.apply_invites(%L) = 0', '10000000-0000-0000-0000-000000000009'), 1);
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('apply_invites недоступна пользователям', format('select public.apply_invites(%L)', :'student'));

-- до смены начального пароля школа закрыта, кроме страницы смены пароля
reset role;
update profiles set must_change_password = true where id = :'student';
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент с начальным паролем не видит курсов', 'select * from courses', 0);
select t.check_count('студент с начальным паролем не видит уроков', 'select * from lessons', 0);
select t.check_count('кабинет закрыт до смены пароля', format('select * from my_course_ids(%L)', :'A'), 0);
select t.check_count('своё членство читается (страница смены пароля)', 'select * from school_memberships', 1);
select t.check_count('своя запись профиля читается', 'select * from profiles where must_change_password', 1);
select t.denied('студент сам не снимает флаг', format('update profiles set must_change_password = false where id = %L', :'student'));
select t.check_count('флаг остался', 'select * from profiles where must_change_password', 1);
reset role;
update profiles set must_change_password = false where id = :'student';
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);

-- история входов
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент записывает свой вход', format('select public.record_login(%L, %L, %L)', :'A', '203.0.113.5', 'Mozilla/5.0'), 1);
select t.check_count('студент не читает историю входов', 'select * from login_events', 0);
select t.denied('студент не пишет в историю напрямую', format('insert into login_events (school_id, user_id) values (%L, %L)', :'A', :'student'));
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000099', false);
select t.denied('чужой аккаунт не записывает вход в школу', format('select public.record_login(%L, %L, %L)', :'A', '203.0.113.6', 'x'));
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('админ видит входы студента', 'select * from login_events', 1);

-- ── тарифы ──
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('новая школа получает пробный Pro', format('select * from school_usage(%L) where plan = %L and is_trial and state = %L', :'A', 'pro', 'active'), 1);
select t.denied('админ сам не меняет тариф', $q$update school_plans set plan = 'white_label'$q$);
select t.denied('админ не вызывает включение тарифа', $q$select set_school_plan('alpha', 'pro', 'forever')$q$);
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент не видит тариф', 'select * from school_plans', 0);
select t.check_count('студент не видит расход лимитов', format('select * from school_usage(%L)', :'A'), 0);
reset role;
select set_school_plan('alpha', 'lite', 'month');
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('Lite: лимиты 100 и 3', format('select * from school_usage(%L) where student_limit = 100 and course_limit = 3 and not has_pro', :'A'), 1);
select t.check_count('Lite: логотип скрыт', $q$select * from get_school_public('alpha') where logo_url is null and logo_short_url is null$q$, 1);
select t.limited('Lite: новый логотип не ставится', format('update schools set logo_url = %L where id = %L', 'https://example.test/new.png', :'A'));
select t.check_count('Lite: светлые логотипы скрыты', $q$select * from get_school_public('alpha') where logo_light_url is null and logo_short_light_url is null$q$, 1);
select t.limited('Lite: новый светлый логотип не ставится', format('update schools set logo_light_url = %L where id = %L', 'https://example.test/new.png', :'A'));
update schools set logo_short_url = null where id = :'A';
select t.limited('Lite: четвёртый курс не создаётся', format('insert into courses (school_id, title) values (%L, %L)', :'A', 'x'));
reset role;
-- добиваем школу до 100 активных студентов
insert into auth.users (id, email, password)
  select ('20000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'bulk' || n || '@a.test', 'x' from generate_series(1, 101) n;
insert into school_memberships (school_id, user_id)
  select :'A', ('20000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
  from generate_series(1, 100 - (select count(*)::int from school_memberships where school_id = :'A' and role = 'student' and is_active)) n;
select t.limited('Lite: 101-й студент не добавляется', format('insert into school_memberships (school_id, user_id) values (%L, %L)', :'A', '20000000-0000-0000-0000-000000000101'));
insert into school_memberships (school_id, user_id) values (:'A', :'student') on conflict do nothing;
update school_memberships set is_active = false where school_id = :'A' and user_id = '20000000-0000-0000-0000-000000000001';
insert into school_memberships (school_id, user_id) values (:'A', '20000000-0000-0000-0000-000000000101');
select t.limited('Lite: приостановленного нельзя вернуть сверх лимита', format('update school_memberships set is_active = true where school_id = %L and user_id = %L', :'A', '20000000-0000-0000-0000-000000000001'));
insert into stream_invites (stream_id, school_id, email) values (:'stream', :'A', 'bulk100@a.test');
select t.check_count('полная школа: приглашение ждёт, ошибки нет', format('select 1 where public.apply_invites(%L) = 0', '20000000-0000-0000-0000-000000000100'), 1);
select t.check_count('приглашение осталось непринятым', $q$select * from stream_invites where email = 'bulk100@a.test' and accepted_at is null$q$, 1);

select set_school_plan('alpha', 'pro', 'month');
select t.check_count('продление прибавляется к остатку', $q$select 1 where set_school_plan('alpha', 'pro', 'month') > now() + interval '55 days'$q$, 1);
select t.check_count('Pro: логотип снова виден', $q$select * from get_school_public('alpha') where logo_url is not null$q$, 1);
update school_memberships set is_active = true where school_id = :'A' and user_id = '20000000-0000-0000-0000-000000000001';

update school_plans set paid_until = now() - interval '3 days' where school_id = :'A';
insert into courses (school_id, title) values (:'A', 'в отсрочке');
select t.check_count('отсрочка: функции Pro работают', $q$select * from get_school_public('alpha') where logo_url is not null$q$, 1);
update school_plans set paid_until = now() - interval '8 days' where school_id = :'A';
select t.limited('срок истёк: курс не создаётся', format('insert into courses (school_id, title) values (%L, %L)', :'A', 'x'));
select t.check_count('срок истёк: логотип скрыт', $q$select * from get_school_public('alpha') where logo_url is null$q$, 1);
select set_school_plan('alpha', 'pro', 'forever');
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── оплата тарифа ──
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('админ сам не заводит счёт', format('select create_plan_payment(%L, %L, %L, %L, %L)', :'A', :'admin', 'pro', 'month', '+77001234567'));
select t.denied('админ сам не подтверждает оплату', $q$select settle_plan_payment(gen_random_uuid(), 'x', 'completed', 1)$q$);
reset role;
select t.limited('бессрочный тариф не оплачивают', format('select create_plan_payment(%L, %L, %L, %L, %L)', :'A', :'admin', 'pro', 'month', '+77001234567'));
select t.denied('счёт только от админа своей школы', format('select create_plan_payment(%L, %L, %L, %L, %L)', :'A', :'student', 'pro', 'month', '+77001234567'));

update school_plans set plan = 'pro', is_trial = true, paid_until = now() + interval '10 days' where school_id = :'A';
select order_id as o1 from create_plan_payment(:'A', :'admin', 'pro', 'month', '+77001234567') \gset
select t.check_count('цену назначает база', format('select 1 from plan_payments where id = %L and amount = 19990', :'o1'), 1);
select t.check_count('новый счёт ждёт оплаты', format($q$select 1 from plan_payments where id = %L and status = 'pending'$q$, :'o1'), 1);
do $$ begin
  perform public.settle_plan_payment((select id from public.plan_payments limit 1), 'p1', 'completed', 10);
  raise exception 'FAIL: принята чужая сумма';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok  оплата с другой суммой отклонена';
end $$;
select t.check_count('оплата проходит', format($q$select 1 where settle_plan_payment(%L, 'p1', 'completed', 19990) = 'completed'$q$, :'o1'), 1);
select t.check_count('остаток пробного прибавлен', format($q$select 1 from school_plans where school_id = %L and plan = 'pro' and not is_trial and paid_until between now() + interval '37 days' and now() + interval '42 days'$q$, :'A'), 1);
select paid_until as until1 from school_plans where school_id = :'A' \gset
select t.check_count('повторный вебхук ничего не меняет', format($q$select 1 where settle_plan_payment(%L, 'p1', 'completed', 19990) = 'completed' and (select paid_until from school_plans where school_id = %L) = %L$q$, :'o1', :'A', :'until1'), 1);
select t.limited('с оплаченного Pro на Lite раньше срока нельзя', format('select create_plan_payment(%L, %L, %L, %L, %L)', :'A', :'admin', 'lite', 'month', '+77001234567'));
select t.check_count('возврат принят', format($q$select 1 where settle_plan_payment(%L, 'p1', 'refunded', 19990) = 'refunded'$q$, :'o1'), 1);
select t.check_count('возврат снимает купленный месяц', format($q$select 1 from school_plans where school_id = %L and paid_until between now() + interval '9 days' and now() + interval '11 days'$q$, :'A'), 1);

update school_plans set plan = 'lite', is_trial = false, paid_until = now() + interval '15 days' where school_id = :'A';
select order_id as o2 from create_plan_payment(:'A', :'admin', 'pro', 'month', '+77001234567', 10) \gset
select t.check_count('тестовая цена', format('select 1 from plan_payments where id = %L and amount = 10', :'o2'), 1);
select settle_plan_payment(:'o2', 'p2', 'completed', 10);
select t.check_count('остаток Lite пересчитан в дни Pro', format($q$select 1 from plan_payments where id = %L and granted_from between now() + interval '7 days' and now() + interval '8 days'$q$, :'o2'), 1);

select order_id as o3 from create_plan_payment(:'A', :'admin', 'pro', 'year', '+77001234567') \gset
select settle_plan_payment(:'o3', 'p3', 'expired', 167916);
select t.check_count('поздняя оплата просроченного счёта засчитывается', format($q$select 1 where settle_plan_payment(%L, 'p3', 'completed', 167916) = 'completed'$q$, :'o3'), 1);
select create_plan_payment(:'A', :'admin', 'pro', 'month', '+77001234567');
select create_plan_payment(:'A', :'admin', 'pro', 'month', '+77001234567');
select t.limited('не больше 5 счетов в час', format('select create_plan_payment(%L, %L, %L, %L, %L)', :'A', :'admin', 'pro', 'month', '+77001234567'));
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('админ видит счета школы', 'select * from plan_payments', 5);
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('студент не видит счета', 'select * from plan_payments', 0);
reset role;
select set_school_plan('alpha', 'pro', 'forever');
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);

-- ── своё имя ──
select set_config('request.jwt.claim.sub', :'student', false);
select set_my_name(:'A', '  Новое   имя ');
select t.check_count('студент меняет своё имя, пробелы схлопнуты', $q$select 1 from school_memberships where full_name = 'Новое имя'$q$, 1);
select t.denied('пустое имя не принимается', format('select set_my_name(%L, %L)', :'A', '   '));
select t.denied('в чужой школе имя не меняется', format('select set_my_name(%L, %L)', :'B', 'x'));
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('чужая строка не задета', format($q$select 1 from school_memberships where user_id = %L and full_name = 'Новое имя'$q$, :'admin'), 0);

-- Дальше проверки сертификата ждут прежнее имя.
update school_memberships set full_name = 'Айгерим Студент' where user_id = :'student';

-- ── приостановленный студент ──
update school_memberships set is_active = false where user_id = :'student';
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('приостановленный не видит курсов', 'select * from courses', 0);
select t.check_count('приостановленный не видит уроков', 'select * from lessons', 0);
select t.denied('приостановленный не меняет имя', format('select set_my_name(%L, %L)', :'A', 'x'));
select set_config('request.jwt.claim.sub', :'admin', false);
update school_memberships set is_active = true where user_id = :'student';

-- ── аноним ──
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select t.check_count('вывеска школы доступна для страницы входа', $q$select * from get_school_public('alpha')$q$, 1);
select t.denied('аноним не читает курсы', 'select * from courses');
select t.denied('аноним не читает участников', 'select * from school_memberships');
reset role;

-- ── сертификаты ──
reset role;
select set_school_plan('alpha', 'pro', 'forever');
\set C 'c9000000-0000-0000-0000-000000000001'
\set M 'd9000000-0000-0000-0000-000000000001'
\set L1 'e9000000-0000-0000-0000-000000000001'
\set L2 'e9000000-0000-0000-0000-000000000002'
insert into courses (id, school_id, title, is_published, certificate_enabled, certificate_director)
  values (:'C', :'A', 'Курс с сертификатом', true, true, 'Директор Школы');
insert into modules (id, school_id, course_id, title) values (:'M', :'A', :'C', 'Модуль');
insert into lessons (id, school_id, module_id, title, video_type, video_provider)
  values (:'L1', :'A', :'M', 'Один', 'url', 'youtube'), (:'L2', :'A', :'M', 'Два', 'url', 'youtube');
insert into course_enrollments (school_id, course_id, user_id) values (:'A', :'C', :'student'), (:'A', :'C', :'other');
update profiles set must_change_password = false where id in (:'student', :'other');
update school_memberships set is_active = true where user_id in (:'student', :'other');

set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select track_lesson(:'L1', p_completed => true);
select t.check_count('не все уроки: сертификата нет', 'select * from certificates', 0);
select track_lesson(:'L2', p_completed => true);
select t.check_count('все уроки: сертификат выдан сам', $q$select * from certificates where student_name = 'Айгерим Студент' and director_name = 'Директор Школы'$q$, 1);
select t.denied('студент не выписывает сертификат сам', format('insert into certificates (school_id, student_name, course_title, language, director_name) values (%L, %L, %L, %L, %L)', :'A', 'x', 'x', 'ru', 'x'));
select t.denied('студент не удаляет сертификат', 'delete from certificates');
select set_config('request.jwt.claim.sub', :'other', false);
select track_lesson(:'L1', p_completed => true);
select track_lesson(:'L2', p_completed => true);
select t.check_count('без имени не выдаётся, чужой не виден', 'select * from certificates', 0);

select set_config('request.jwt.claim.sub', :'admin', false);
select id as cert from certificates where course_id = :'C' \gset
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select t.check_count('проверка по номеру доступна всем', format('select * from get_certificate(%L)', :'cert'), 1);
select t.denied('аноним не читает список сертификатов', 'select * from certificates');

reset role;
update school_memberships set full_name = 'Второй Студент' where user_id = :'other';
select set_school_plan('alpha', 'lite', 'month');
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select sync_certificates(:'C');
select t.check_count('Lite: новые не выдаются', 'select * from certificates where course_id = ' || quote_literal(:'C'), 1);
reset role;
select set_school_plan('alpha', 'pro', 'forever');
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select sync_certificates(:'C');
select t.check_count('админ выдаёт прошедшим раньше', 'select * from certificates where course_id = ' || quote_literal(:'C'), 2);
delete from certificates where id = :'cert';
select sync_certificates(:'C');
select t.check_count('перевыпуск после удаления', 'select * from certificates where course_id = ' || quote_literal(:'C'), 2);
delete from courses where id = :'C';
select t.check_count('курс удалён: сертификаты остаются', $q$select * from certificates where course_title = 'Курс с сертификатом'$q$, 2);
reset role;

-- ── договор курса ──
reset role;
select set_school_plan('alpha', 'pro', 'forever');
\set C 'c8000000-0000-0000-0000-000000000001'
\set M 'd8000000-0000-0000-0000-000000000001'
\set L 'e8000000-0000-0000-0000-000000000001'
insert into courses (id, school_id, title, is_published) values (:'C', :'A', 'Курс с договором', true);
insert into modules (id, school_id, course_id, title) values (:'M', :'A', :'C', 'Модуль');
insert into lessons (id, school_id, module_id, title, video_type, video_provider)
  values (:'L', :'A', :'M', 'Урок', 'url', 'youtube');
insert into course_enrollments (school_id, course_id, user_id) values (:'A', :'C', :'student');
update profiles set must_change_password = false where id in (:'student', :'other');
update school_memberships set is_active = true where user_id in (:'student', :'other');

set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.denied('студент не настраивает договор', format('select save_agreement(%L, false, %L)', :'C', 'x'));

select set_config('request.jwt.claim.sub', :'admin', false);
select save_agreement(:'C', true, 'Я, {ФИО}, курс «{курс}», школа {школа}.', 'new');
select t.check_count('админ видит уроки без принятия', format('select * from lessons where id = %L', :'L'), 1);
reset role;
-- доступ появился после включения
insert into course_enrollments (school_id, course_id, user_id) values (:'A', :'C', :'other');

set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('уже учившийся при «только новые» не подписывает', format('select * from lessons where id = %L', :'L'), 1);
select t.check_count('ему договор не показывается', format('select * from pending_agreement(%L)', :'C'), 0);

select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('новый: урок закрыт до принятия', format('select * from lessons where id = %L', :'L'), 0);
select t.check_count('новый: курс и модуль видны', format('select * from modules where course_id = %L', :'C'), 1);
select t.check_count('новый: договор показывается', format('select * from pending_agreement(%L)', :'C'), 1);
select t.denied('тексты договора напрямую не читаются', 'select * from agreement_versions');
select t.denied('принятие нельзя записать в обход функции', format('insert into agreement_acceptances (school_id, course_id, user_id, version, student_name, course_title, body) values (%L, %L, %L, 1, %L, %L, %L)', :'A', :'C', :'other', 'x', 'x', 'x'));
select version_id as v1 from pending_agreement(:'C') \gset
select accept_agreement(:'C', :'v1', '  Второй   Студент ');
select t.check_count('после принятия урок открыт', format('select * from lessons where id = %L', :'L'), 1);
select t.check_count('текст сохранён с подстановками', $q$select * from agreement_acceptances where body = 'Я, Второй Студент, курс «Курс с договором», школа Школа Альфа.'$q$, 1);
select t.denied('студент не меняет принятый договор', $q$update agreement_acceptances set body = 'x'$q$);
select t.denied('студент не удаляет принятый договор', 'delete from agreement_acceptances');
select t.denied('второй раз принять нельзя', format('select accept_agreement(%L, %L, %L)', :'C', :'v1', 'Другое Имя'));
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('чужой договор не виден', 'select * from agreement_acceptances', 0);

-- перевключение «для всех»
select set_config('request.jwt.claim.sub', :'admin', false);
select save_agreement(:'C', false, 'Новый текст для {ФИО}');
select save_agreement(:'C', true, 'Новый текст для {ФИО}', 'all');
select t.check_count('правка текста создаёт версию', format('select * from agreement_versions where course_id = %L', :'C'), 2);
select t.denied('админ не удаляет принятые договоры', 'delete from agreement_acceptances');
select set_config('request.jwt.claim.sub', :'other', false);
select t.check_count('принявший старую версию заново не подписывает', format('select * from lessons where id = %L', :'L'), 1);
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('«для всех»: уже учившийся тоже подписывает', format('select * from lessons where id = %L', :'L'), 0);
do $$
begin
  perform public.accept_agreement('c8000000-0000-0000-0000-000000000001', gen_random_uuid(), 'Айгерим Студент');
  raise exception 'FAIL принята устаревшая версия';
exception when sqlstate 'US002' then raise notice 'ok  устаревшую версию принять нельзя';
end $$;

reset role;
select set_school_plan('alpha', 'lite', 'month');
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('без Pro договор не требуется', format('select * from lessons where id = %L', :'L'), 1);
select set_config('request.jwt.claim.sub', :'admin', false);
select t.limited('без Pro договор не включить', format('select save_agreement(%L, true, %L)', :'C', 'x'));
delete from courses where id = :'C';
select t.check_count('курс удалён: принятые договоры остаются', $q$select * from agreement_acceptances where course_title = 'Курс с договором'$q$, 1);
reset role;
select set_school_plan('alpha', 'pro', 'forever');

-- ── super: панель платформы и блокировка школы ──
reset role;
\set A 'aaaaaaaa-0000-0000-0000-000000000000'
\set B 'bbbbbbbb-0000-0000-0000-000000000000'
\set boss '10000000-0000-0000-0000-000000000099'
insert into auth.users (id, email) values (:'boss', 'boss@uschool.test');
insert into platform_admins (user_id) values (:'boss');
update profiles set must_change_password = false;
update school_memberships set is_active = true;
select t.denied('адрес super занят платформой', $q$insert into schools (slug, name) values ('super', 'x')$q$);

set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('админ школы не видит список школ платформы', 'select * from platform_schools()');
select t.denied('админ школы не меняет тариф', $q$select platform_set_plan('alpha', 'pro', 'forever')$q$);
select t.denied('админ школы не блокирует школы', format('select platform_set_blocked(%L, true)', :'B'));
select t.denied('админ школы не видит список super', 'select * from platform_admins');
select t.denied('нельзя назначить себя super', format('insert into platform_admins (user_id) values (%L)', :'admin'));
select t.denied('админ школы не снимает блокировку напрямую', 'delete from school_blocks');

select set_config('request.jwt.claim.sub', :'boss', false);
select t.check_count('super видит все школы', 'select * from platform_schools()', 2);
select t.check_count('super не читает курсы школ', 'select * from courses', 0);
select t.check_count('super не читает участников школ', 'select * from school_memberships', 0);
select platform_set_plan('beta', 'lite', 'month');
select t.check_count('super меняет тариф', $q$select * from platform_schools() where slug = 'beta' and plan = 'lite'$q$, 1);
select platform_set_plan('beta', 'pro', 'forever');
select platform_set_blocked(:'A', true);
select t.check_count('блокировка видна в панели', 'select * from platform_blocked()', 1);

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('заблокированная школа: студент не видит курсов', 'select * from courses', 0);
select t.check_count('заблокированная школа: уроков нет', 'select * from lessons', 0);
select t.check_count('заблокированная школа: список курсов пуст', 'select * from my_course_ids(' || quote_literal(:'A') || ')', 0);
select t.denied('заблокированная школа: имя не меняется', format('select set_my_name(%L, %L)', :'A', 'x'));
select t.limited('заблокированная школа: вход не записывается', format('select record_login(%L, %L, %L)', :'A', '1.1.1.1', 'x'));
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('заблокированная школа: админ не видит курсов', 'select * from courses', 0);
select t.check_count('заблокированная школа: Storage закрыт', 'select * from storage.objects', 0);
select t.check_count('заблокированная школа: тариф скрыт', format('select * from school_usage(%L)', :'A'), 0);
select t.denied('заблокированная школа: курс не создать', format('insert into courses (school_id, title) values (%L, %L)', :'A', 'x'));
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select t.check_count('соседняя школа работает', 'select * from courses', 1);

reset role;
select t.limited('заблокированная школа: участника не добавить', format('insert into school_memberships (school_id, user_id) values (%L, %L)', :'A', :'boss'));
set role authenticated;
select set_config('request.jwt.claim.sub', :'boss', false);
select platform_set_blocked(:'A', false);
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('после разблокировки доступ возвращается', 'select 1 from schools', 1);
reset role;
