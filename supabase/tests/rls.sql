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

-- Kinescope: токены школы закрыты для всех ролей приложения, читает их только Edge Function (service_role)
select t.denied('админ не читает токены Kinescope', 'select * from school_kinescope');
select t.denied('админ не пишет токены Kinescope', format($q$insert into school_kinescope (school_id, upload_token) values (%L, 'x')$q$, :'A'));
-- у видео ровно один источник, а у Kinescope есть статус
select t.denied('у видео не может быть два источника', format($q$update lesson_videos set kinescope_video_id = 'abcdefgh1234', kinescope_status = 'ready' where school_id = %L$q$, :'A'));
select t.denied('у видео Kinescope обязателен статус', format($q$update lesson_videos set video_url = null, kinescope_video_id = 'abcdefgh1234' where school_id = %L$q$, :'A'));
select t.denied('встраивание только с kinescope.io', format($q$update lesson_videos set video_url = null, kinescope_video_id = 'abcdefgh1234', kinescope_status = 'ready', kinescope_embed_url = 'https://evil.test/embed/x' where school_id = %L$q$, :'A'));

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
insert into lessons (id, school_id, module_id, title, video_provider)
  values (:'L1', :'A', :'M', 'Один', 'youtube'), (:'L2', :'A', :'M', 'Два', 'youtube');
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
insert into lessons (id, school_id, module_id, title, video_provider)
  values (:'L', :'A', :'M', 'Урок', 'youtube');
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

-- ── срок доступа и журнал (этап 1: только схема) ──
-- существующие назначения не меняются: бессрочно, не отозваны, выданы вручную
select t.check_count('срок: существующие назначения бессрочные и ручные',
  $q$select 1 from course_enrollments where expires_at is not null or revoked_at is not null or source <> 'manual'$q$, 0);
select t.denied('срок: неизвестный источник не принимается',
  format('update course_enrollments set source = %L', 'telegram'));

insert into streams (id, school_id, name) values ('50000000-0000-0000-0000-0000000000a1', :'A', 'Поток для проверки срока');
insert into stream_members (stream_id, school_id, user_id) values ('50000000-0000-0000-0000-0000000000a1', :'A', :'other');
select t.check_count('срок: участник потока по умолчанию бессрочный и ручной',
  $q$select 1 from stream_members where user_id = '10000000-0000-0000-0000-000000000003' and expires_at is null and revoked_at is null and source = 'manual'$q$, 1);

-- журнал: событие относится ровно к одному из курса и потока
select t.denied('журнал: событие без курса и потока',
  format('insert into access_events (school_id, user_id, action, source) values (%L, %L, %L, %L)', :'A', :'student', 'grant', 'manual'));
select t.denied('журнал: событие сразу и с курсом, и с потоком',
  format('insert into access_events (school_id, user_id, course_id, stream_id, action, source) values (%L, %L, %L, %L, %L, %L)',
    :'A', :'student', 'c0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-0000000000a1', 'grant', 'manual'));
select t.denied('журнал: курс другой школы не привязать',
  format('insert into access_events (school_id, user_id, course_id, action, source) values (%L, %L, %L, %L, %L)',
    :'A', :'student', 'c0000000-0000-0000-0000-000000000004', 'grant', 'manual'));
select t.denied('журнал: неизвестное действие',
  format('insert into access_events (school_id, user_id, course_id, action, source) values (%L, %L, %L, %L, %L)',
    :'A', :'student', 'c0000000-0000-0000-0000-000000000001', 'delete', 'manual'));

insert into access_events (school_id, user_id, course_id, action, source, external_ref)
  values (:'A', :'student', 'c0000000-0000-0000-0000-000000000001', 'grant', 'webhook', 'order-1');
insert into access_events (school_id, user_id, stream_id, action, source)
  values (:'A', :'other', '50000000-0000-0000-0000-0000000000a1', 'grant', 'manual');
-- тот же заказ с тем же действием — дубль; возврат по этому же заказу — отдельное событие
do $$ begin
  insert into access_events (school_id, user_id, course_id, action, source, external_ref)
    values ('aaaaaaaa-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'grant', 'webhook', 'order-1');
  raise exception 'FAIL журнал: повторный вебхук с тем же заказом создал второе событие';
exception when unique_violation then
  raise notice 'ok  журнал: повторный вебхук с тем же заказом не создаёт второе событие';
end $$;
insert into access_events (school_id, user_id, course_id, action, source, external_ref)
  values (:'A', :'student', 'c0000000-0000-0000-0000-000000000001', 'revoke', 'webhook', 'order-1');

-- журнал читает только админ своей школы и ничего не пишет напрямую
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('журнал: админ видит события своей школы', 'select * from access_events', 3);
select t.denied('журнал: админ не пишет в него напрямую',
  format('insert into access_events (school_id, user_id, course_id, action, source) values (%L, %L, %L, %L, %L)',
    :'A', :'student', 'c0000000-0000-0000-0000-000000000001', 'grant', 'manual'));
select t.denied('журнал: админ не правит события', 'update access_events set action = $$extend$$');
select t.denied('журнал: админ не удаляет события', 'delete from access_events');

-- ссылка «Продлить доступ»
update courses set renew_url = 'https://t.me/school_bot?start=renew' where id = 'c0000000-0000-0000-0000-000000000001';
select t.check_count('ссылка продления: админ задаёт её у курса',
  $q$select 1 from courses where id = 'c0000000-0000-0000-0000-000000000001' and renew_url = 'https://t.me/school_bot?start=renew'$q$, 1);
select t.denied('ссылка продления: не адрес сайта',
  $q$update courses set renew_url = 'javascript:alert(1)' where id = 'c0000000-0000-0000-0000-000000000001'$q$);
select t.denied('ссылка продления: слишком длинная',
  format('update courses set renew_url = %L where id = %L', 'https://a.test/' || repeat('x', 500), 'c0000000-0000-0000-0000-000000000001'));

select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('журнал: студент его не видит', 'select * from access_events', 0);
select t.denied('журнал: студент не пишет в него',
  format('insert into access_events (school_id, user_id, course_id, action, source) values (%L, %L, %L, %L, %L)',
    :'A', :'student', 'c0000000-0000-0000-0000-000000000001', 'grant', 'manual'));
select t.denied('ссылка продления: студент её не меняет',
  $q$update courses set renew_url = 'https://evil.test' where id = 'c0000000-0000-0000-0000-000000000001'$q$);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select t.check_count('журнал: админ другой школы его не видит', 'select * from access_events', 0);
reset role;

-- ── состояние доступа: активен, истёк, отозван (этап 2) ──
-- студента убираем из потоков предыдущих проверок: дальше доступ идёт только от личного назначения курса 1
delete from stream_members where user_id = :'student';
select t.check_count('состояние: активное назначение', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'active'$q$, :'student'), 1);
select t.check_count('состояние: нет назначения', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000003', %L) = 'none'$q$, :'student'), 1);

-- срок вышел
update course_enrollments set expires_at = now() - interval '1 day'
  where user_id = :'student' and course_id = 'c0000000-0000-0000-0000-000000000001';
select t.check_count('состояние: срок вышел', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'expired'$q$, :'student'), 1);

set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('истёк: курс виден', $q$select * from courses where id = 'c0000000-0000-0000-0000-000000000001'$q$, 1);
select t.check_count('истёк: ссылка продления читается', $q$select * from courses where id = 'c0000000-0000-0000-0000-000000000001' and renew_url is not null$q$, 1);
select t.check_count('истёк: модули закрыты', $q$select * from modules where course_id = 'c0000000-0000-0000-0000-000000000001'$q$, 0);
select t.check_count('истёк: уроки закрыты', $q$select * from lessons where module_id = 'd0000000-0000-0000-0000-000000000001'$q$, 0);
select t.check_count('истёк: вложения закрыты', 'select * from lesson_attachments', 0);
select t.check_count('истёк: курс не в списке открытых', format($q$select 1 from my_course_ids(%L) i where i = 'c0000000-0000-0000-0000-000000000001'$q$, :'A'), 0);
select t.check_count('истёк: курс в списке с состоянием expired', format($q$select 1 from my_courses(%L) where course_id = 'c0000000-0000-0000-0000-000000000001' and state = 'expired'$q$, :'A'), 1);
select t.check_count('истёк: состояние курса для страницы', $q$select 1 where my_course_state('c0000000-0000-0000-0000-000000000001') = 'expired'$q$, 1);
select t.check_count('истёк: список уроков без содержимого', $q$select * from expired_course_lessons('c0000000-0000-0000-0000-000000000001')$q$, 1);
select t.check_count('истёк: список уроков не для чужого курса', $q$select * from expired_course_lessons('c0000000-0000-0000-0000-000000000003')$q$, 0);
select t.check_count('истёк: упражнения закрыты', 'select * from exercises', 0);
select t.check_count('истёк: прогресс урока не пишется', $q$select track_lesson('e0000000-0000-0000-0000-000000000001', 10, 100, false)$q$, 1);

reset role;
select t.check_count('истёк: прогресс не записался', format('select * from lesson_progress where user_id = %L and position_seconds = 10', :'student'), 0);
-- сертификат при истёкшем сроке выдаётся только по полностью пройденному курсу: здесь урок не пройден
select t.check_count('истёк: сертификат без прохождения не выдан', format($q$select 1 where private.issue_certificate('c0000000-0000-0000-0000-000000000001', %L) = 0$q$, :'student'), 1);

-- админ видит курс как всегда
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.check_count('админ: состояние курса active', $q$select 1 where my_course_state('c0000000-0000-0000-0000-000000000001') = 'active'$q$, 1);
select t.check_count('админ: уроков для истёкших нет', $q$select * from expired_course_lessons('c0000000-0000-0000-0000-000000000001')$q$, 0);
reset role;

-- продлили: доступ вернулся
update course_enrollments set expires_at = now() + interval '30 days'
  where user_id = :'student' and course_id = 'c0000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('продлён: уроки открыты', $q$select * from lessons where module_id = 'd0000000-0000-0000-0000-000000000001'$q$, 1);
select t.check_count('продлён: курс в списке открытых', format($q$select 1 from my_course_ids(%L) i where i = 'c0000000-0000-0000-0000-000000000001'$q$, :'A'), 1);
select t.check_count('продлён: список уроков истёкшего пуст', $q$select * from expired_course_lessons('c0000000-0000-0000-0000-000000000001')$q$, 0);
reset role;

-- два источника: личное назначение истекло, но поток открыт — доступ активен
update course_enrollments set expires_at = now() - interval '1 day'
  where user_id = :'student' and course_id = 'c0000000-0000-0000-0000-000000000001';
insert into stream_courses (stream_id, school_id, course_id)
  values ('50000000-0000-0000-0000-0000000000a1', :'A', 'c0000000-0000-0000-0000-000000000001');
insert into stream_members (stream_id, school_id, user_id) values ('50000000-0000-0000-0000-0000000000a1', :'A', :'student');
select t.check_count('два источника: поток открыт при истёкшем личном', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'active'$q$, :'student'), 1);
-- поток тоже истёк: курс закрыт, но не скрыт
update stream_members set expires_at = now() - interval '1 hour' where user_id = :'student';
select t.check_count('два источника: оба истекли', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'expired'$q$, :'student'), 1);
-- поток отозван, личное истекло: остаётся «истёк», а не «отозван»
update stream_members set revoked_at = now() where user_id = :'student';
select t.check_count('два источника: отозванный поток не скрывает истёкшее личное', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'expired'$q$, :'student'), 1);

-- всё отозвано: курс скрыт
update course_enrollments set revoked_at = now()
  where user_id = :'student' and course_id = 'c0000000-0000-0000-0000-000000000001';
select t.check_count('отозван: состояние revoked', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'revoked'$q$, :'student'), 1);
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('отозван: курс скрыт', 'select * from courses', 0);
select t.check_count('отозван: курса нет в списке', format($q$select * from my_courses(%L) where course_id = 'c0000000-0000-0000-0000-000000000001'$q$, :'A'), 0);
select t.check_count('отозван: состояние revoked для страницы', $q$select 1 where my_course_state('c0000000-0000-0000-0000-000000000001') = 'revoked'$q$, 1);
select t.check_count('отозван: список уроков пуст', $q$select * from expired_course_lessons('c0000000-0000-0000-0000-000000000001')$q$, 0);
reset role;

-- возвращаем исходное состояние
delete from stream_members where user_id = :'student';
delete from stream_courses where stream_id = '50000000-0000-0000-0000-0000000000a1';
update course_enrollments set expires_at = null, revoked_at = null where user_id = :'student';
select t.check_count('после проверок: доступ как был', format($q$select 1 where private.course_access_state('c0000000-0000-0000-0000-000000000001', %L) = 'active'$q$, :'student'), 1);

-- ── выдача, продление и отзыв доступа (этап 3) ──
\set C9 'c0000000-0000-0000-0000-000000000009'
\set S2 '50000000-0000-0000-0000-0000000000a2'
insert into courses (id, school_id, title, is_published, sort_order) values (:'C9', :'A', 'Курс для выдачи доступа', true, 9);
insert into streams (id, school_id, name) values (:'S2', :'A', 'Поток для выдачи доступа');
insert into stream_courses (stream_id, school_id, course_id) values (:'S2', :'A', :'C9');

-- права: студент и чужой админ ничего не выдают, внешние функции закрыты для админа
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.denied('выдача: студент не выдаёт доступ', format('select grant_access(%L, %L)', :'other', :'C9'));
select t.denied('выдача: студент не отзывает доступ', format('select revoke_access(%L, %L)', :'other', :'C9'));
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select t.denied('выдача: админ чужой школы не выдаёт доступ', format('select grant_access(%L, %L)', :'other', :'C9'));
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('выдача: админ не вызывает внешнюю выдачу',
  format('select * from external_grant_access(%L, %L, %L, %L, %L)', :'A', :'other', 'webhook', 'x-1', :'C9'));
select t.denied('выдача: админ не вызывает внешний отзыв',
  format('select external_revoke_access(%L, %L, %L, %L, %L)', :'A', :'other', 'webhook', 'x-1', :'C9'));
select t.denied('выдача: курс чужой школы', format('select grant_access(%L, %L)', :'other', 'c0000000-0000-0000-0000-000000000004'));
select t.denied('выдача: не указаны ни курс, ни поток', format('select grant_access(%L)', :'other'));
select t.denied('выдача: указаны и курс, и поток', format('select grant_access(%L, %L, %L)', :'other', :'C9', :'S2'));
select t.denied('выдача: срок в прошлом', format('select grant_access(%L, %L, null, now() - interval $$1 day$$)', :'other', :'C9'));
select t.denied('выдача: админу доступ не выдают', format('select grant_access(%L, %L)', :'admin', :'C9'));
select t.denied('продление: доступа ещё нет', format('select extend_access(%L, %L, null, interval $$1 month$$)', :'other', :'C9'));
select t.denied('отзыв: доступа ещё нет', format('select revoke_access(%L, %L)', :'other', :'C9'));

-- выдача на 30 дней
select grant_access(:'other', :'C9', null, now() + interval '30 days');
reset role;
select t.check_count('выдача: срок и источник записаны',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L and source = 'manual'
    and granted_by = %L and revoked_at is null and expires_at between now() + interval '29 days' and now() + interval '31 days'$q$, :'C9', :'other', :'admin'), 1);
select t.check_count('выдача: событие в журнале',
  format($q$select 1 from access_events where course_id = %L and user_id = %L and action = 'grant' and source = 'manual' and actor = %L$q$, :'C9', :'other', :'admin'), 1);
select t.check_count('выдача: доступ активен', format($q$select 1 where private.course_access_state(%L, %L) = 'active'$q$, :'C9', :'other'), 1);

-- продление на месяц считается от текущего срока
select expires_at::text as exp1 from course_enrollments where course_id = :'C9' and user_id = :'other' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select extend_access(:'other', :'C9', null, interval '1 month');
reset role;
select t.check_count('продление: месяц от текущего срока',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L
    and expires_at between %L::timestamptz + interval '28 days' and %L::timestamptz + interval '32 days'$q$, :'C9', :'other', :'exp1', :'exp1'), 1);

-- срок вышел: продление считается от сегодня
update course_enrollments set expires_at = now() - interval '5 days' where course_id = :'C9' and user_id = :'other';
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select extend_access(:'other', :'C9', null, interval '3 months');
reset role;
select t.check_count('продление: после просрочки считается от сегодня',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L
    and expires_at between now() + interval '87 days' and now() + interval '93 days'$q$, :'C9', :'other'), 1);

-- продление до даты, затем бессрочно
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('продление: не указан срок', format('select extend_access(%L, %L)', :'other', :'C9'));
select t.denied('продление: указаны и интервал, и дата',
  format('select extend_access(%L, %L, null, interval $$1 month$$, now() + interval $$5 days$$)', :'other', :'C9'));
select t.denied('продление: дата в прошлом', format('select extend_access(%L, %L, null, null, now() - interval $$1 day$$)', :'other', :'C9'));
select t.denied('продление: отрицательный интервал', format('select extend_access(%L, %L, null, interval $$-1 month$$)', :'other', :'C9'));
select extend_access(:'other', :'C9', null, null, now() + interval '10 days');
select grant_access(:'other', :'C9');
select t.denied('продление: бессрочный доступ продлевать нечего', format('select extend_access(%L, %L, null, interval $$1 month$$)', :'other', :'C9'));
reset role;
select t.check_count('выдача: бессрочно — срока нет',
  format('select 1 from course_enrollments where course_id = %L and user_id = %L and expires_at is null', :'C9', :'other'), 1);

-- отзыв: курс скрыт, строка и история остаются; повторный отзыв журнал не раздувает
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select revoke_access(:'other', :'C9');
select revoke_access(:'other', :'C9');
reset role;
select t.check_count('отзыв: состояние revoked', format($q$select 1 where private.course_access_state(%L, %L) = 'revoked'$q$, :'C9', :'other'), 1);
select t.check_count('отзыв: строка осталась', format('select 1 from course_enrollments where course_id = %L and user_id = %L and revoked_at is not null', :'C9', :'other'), 1);
select t.check_count('отзыв: в журнале одно событие', format($q$select 1 from access_events where course_id = %L and user_id = %L and action = 'revoke'$q$, :'C9', :'other'), 1);
-- продление отозванного возвращает доступ от сегодняшнего дня
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select extend_access(:'other', :'C9', null, interval '1 month');
reset role;
select t.check_count('продление: отозванный доступ возвращается',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L and revoked_at is null
    and expires_at between now() + interval '27 days' and now() + interval '32 days'$q$, :'C9', :'other'), 1);

-- поток: доступ к курсам потока даёт строка участника со сроком
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select grant_access(:'student', null, :'S2', now() + interval '10 days');
reset role;
select t.check_count('поток: участник создан со сроком',
  format($q$select 1 from stream_members where stream_id = %L and user_id = %L and expires_at is not null and source = 'manual'$q$, :'S2', :'student'), 1);
select t.check_count('поток: курс потока открыт', format($q$select 1 where private.course_access_state(%L, %L) = 'active'$q$, :'C9', :'student'), 1);
update stream_members set expires_at = now() - interval '1 day' where stream_id = :'S2' and user_id = :'student';
select t.check_count('поток: срок вышел — курс истёк', format($q$select 1 where private.course_access_state(%L, %L) = 'expired'$q$, :'C9', :'student'), 1);

-- внешняя оплата
select t.denied('внешняя выдача: неизвестный источник',
  format('select * from external_grant_access(%L, %L, %L, %L, %L)', :'A', :'student', 'telegram', 'o-0', :'C9'));
select t.denied('внешняя выдача: нет номера заказа',
  format('select * from external_grant_access(%L, %L, %L, %L, %L)', :'A', :'student', 'webhook', '', :'C9'));
select t.denied('внешняя выдача: и дата, и длительность',
  format('select * from external_grant_access(%L, %L, %L, %L, %L, null, now() + interval $$5 days$$, interval $$1 month$$)', :'A', :'student', 'webhook', 'o-0', :'C9'));
select t.denied('внешняя выдача: курс чужой школы',
  format('select * from external_grant_access(%L, %L, %L, %L, %L)', :'A', :'student', 'webhook', 'o-0', 'c0000000-0000-0000-0000-000000000004'));
select t.denied('внешняя выдача: пользователь не студент школы',
  format('select * from external_grant_access(%L, %L, %L, %L, %L)', :'A', :'boss', 'webhook', 'o-0', :'C9'));

set role service_role;
select t.check_count('внешняя выдача: первый заказ создаёт доступ',
  format($q$select * from external_grant_access(%L, %L, %L, %L, %L, null, null, interval '1 month')
    where result = 'restored' or result = 'created'$q$, :'A', :'student', 'webhook', 'o-1', :'C9'), 1);
reset role;
select expires_at::text as exp2 from course_enrollments where course_id = :'C9' and user_id = :'student' \gset
select t.check_count('внешняя выдача: срок около месяца',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L and source = 'webhook' and granted_by is null
    and expires_at between now() + interval '27 days' and now() + interval '32 days'$q$, :'C9', :'student'), 1);

-- повтор того же заказа ничего не меняет
set role service_role;
select t.check_count('внешняя выдача: повтор заказа — duplicate',
  format($q$select * from external_grant_access(%L, %L, %L, %L, %L, null, null, interval '1 month') where result = 'duplicate'$q$,
    :'A', :'student', 'webhook', 'o-1', :'C9'), 1);
reset role;
select t.check_count('внешняя выдача: повтор не сдвинул срок',
  format('select 1 from course_enrollments where course_id = %L and user_id = %L and expires_at = %L::timestamptz', :'C9', :'student', :'exp2'), 1);
select t.check_count('внешняя выдача: в журнале один заказ',
  format($q$select 1 from access_events where school_id = %L and external_ref = 'o-1' and action = 'grant'$q$, :'A'), 1);

-- новый заказ продлевает от текущего срока
set role service_role;
select * from external_grant_access(:'A', :'student', 'webhook', 'o-2', :'C9', null, null, interval '1 month');
reset role;
select t.check_count('внешняя выдача: второй заказ продлевает от срока',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L
    and expires_at between %L::timestamptz + interval '28 days' and %L::timestamptz + interval '32 days'$q$, :'C9', :'student', :'exp2', :'exp2'), 1);

-- дата не сокращает, бессрочный не сокращается
set role service_role;
select * from external_grant_access(:'A', :'student', 'webhook', 'o-3', :'C9', null, now() + interval '2 days', null);
reset role;
select t.check_count('внешняя выдача: более ранняя дата срок не сокращает',
  format($q$select 1 from course_enrollments where course_id = %L and user_id = %L and expires_at > now() + interval '50 days'$q$, :'C9', :'student'), 1);
set role service_role;
select * from external_grant_access(:'A', :'student', 'mcp', 'o-4', :'C9');
select * from external_grant_access(:'A', :'student', 'webhook', 'o-5', :'C9', null, null, interval '1 month');
reset role;
select t.check_count('внешняя выдача: бессрочный остаётся бессрочным',
  format('select 1 from course_enrollments where course_id = %L and user_id = %L and expires_at is null and revoked_at is null', :'C9', :'student'), 1);

-- возврат оплаты
set role service_role;
select t.check_count('внешний отзыв: заказ отзывает доступ',
  format($q$select 1 where external_revoke_access(%L, %L, %L, %L, %L) = 'revoked'$q$, :'A', :'student', 'webhook', 'r-1', :'C9'), 1);
select t.check_count('внешний отзыв: повтор — duplicate',
  format($q$select 1 where external_revoke_access(%L, %L, %L, %L, %L) = 'duplicate'$q$, :'A', :'student', 'webhook', 'r-1', :'C9'), 1);
select t.check_count('внешний отзыв: у студента без доступа — not_found',
  format($q$select 1 where external_revoke_access(%L, %L, %L, %L, %L) = 'not_found'$q$, :'A', :'student', 'webhook', 'r-2', 'c0000000-0000-0000-0000-000000000003'), 1);
reset role;
select t.check_count('внешний отзыв: курс закрыт (поток студента тоже истёк)',
  format($q$select 1 where private.course_access_state(%L, %L) = 'expired'$q$, :'C9', :'student'), 1);
select t.check_count('внешний отзыв: личное назначение отозвано',
  format('select 1 from course_enrollments where course_id = %L and user_id = %L and revoked_at is not null', :'C9', :'student'), 1);
select t.check_count('внешний отзыв: событие записано',
  format($q$select 1 from access_events where school_id = %L and external_ref = 'r-1' and action = 'revoke'$q$, :'A'), 1);

-- чистим за собой
delete from stream_members where stream_id = :'S2';
delete from course_enrollments where course_id = :'C9';

-- ── прямая запись в назначения закрыта (этап 4): выдаёт только функция доступа ──
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('назначения: админ не вставляет строку напрямую',
  format('insert into course_enrollments (school_id, course_id, user_id) values (%L, %L, %L)', :'A', 'c0000000-0000-0000-0000-000000000003', :'other'));
select t.denied('назначения: админ не удаляет строки напрямую', 'delete from course_enrollments');
select t.check_count('назначения: админ по-прежнему читает', format('select * from course_enrollments where user_id = %L', :'student'), 2);
reset role;

-- ── API-ключи школы (этап 6) ──
\set HASH1 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
\set HASH2 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
set role authenticated;
select set_config('request.jwt.claim.sub', :'student', false);
select t.denied('ключи: студент не создаёт ключ', format('select create_api_key(%L, %L, %L, %L, %L)', :'A', 'Бот', 'webhook', :'HASH1', 'abcd'));
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select t.denied('ключи: админ чужой школы не создаёт ключ', format('select create_api_key(%L, %L, %L, %L, %L)', :'A', 'Бот', 'webhook', :'HASH1', 'abcd'));
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('ключи: неизвестный источник', format('select create_api_key(%L, %L, %L, %L, %L)', :'A', 'Бот', 'telegram', :'HASH1', 'abcd'));
select t.denied('ключи: хеш не sha-256', format('select create_api_key(%L, %L, %L, %L, %L)', :'A', 'Бот', 'webhook', 'short', 'abcd'));
select t.denied('ключи: пустое имя', format('select create_api_key(%L, %L, %L, %L, %L)', :'A', '   ', 'webhook', :'HASH1', 'abcd'));
select create_api_key(:'A', 'Телеграм-бот', 'webhook', :'HASH1', 'abcd');
select t.check_count('ключи: админ видит список', 'select id, name, source, key_hint, revoked_at from school_api_keys', 1);
select t.denied('ключи: хеш админу не отдаётся', 'select key_hash from school_api_keys');
select t.denied('ключи: select * закрыт из-за хеша', 'select * from school_api_keys');
select t.denied('ключи: прямая вставка закрыта', format('insert into school_api_keys (school_id, name, key_hash, key_hint) values (%L, %L, %L, %L)', :'A', 'x', :'HASH2', 'zzzz'));
select t.denied('ключи: проверка ключа админу недоступна', format('select * from verify_api_key(%L)', :'HASH1'));
select t.check_count('ключи: у школы Б чужих ключей не видно', 'select id from school_api_keys where school_id = ' || quote_literal(:'B'), 0);
select set_config('request.jwt.claim.sub', :'student', false);
select t.check_count('ключи: студент список не видит', 'select id from school_api_keys', 0);
reset role;

-- проверка ключа: школа и источник, обновление времени, отзыв и блокировка школы
select t.check_count('ключи: верный хеш даёт школу и источник', format('select * from verify_api_key(%L) where school_id = %L and source = $$webhook$$', :'HASH1', :'A'), 1);
select t.check_count('ключи: неверный хеш — пусто', format('select * from verify_api_key(%L)', :'HASH2'), 0);
select t.check_count('ключи: время использования записано', 'select 1 from school_api_keys where last_used_at is not null', 1);

set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select t.denied('ключи: чужой ключ не отозвать (другая школа)', format($q$select revoke_api_key(%L)$q$, gen_random_uuid()));
reset role;
select id as key_id from school_api_keys where key_hash = :'HASH1' \gset

-- школа заблокирована: ключ не работает; разблокирована — работает; отозван — не работает
insert into school_blocks (school_id) values (:'A');
select t.check_count('ключи: заблокированная школа — ключ не проходит', format('select * from verify_api_key(%L)', :'HASH1'), 0);
delete from school_blocks where school_id = :'A';
select t.check_count('ключи: после разблокировки снова проходит', format('select * from verify_api_key(%L)', :'HASH1'), 1);
set role authenticated;
select set_config('request.jwt.claim.sub', :'admin', false);
select revoke_api_key(:'key_id');
reset role;
select t.check_count('ключи: отозванный не проходит', format('select * from verify_api_key(%L)', :'HASH1'), 0);
select t.check_count('ключи: отзыв записан', 'select 1 from school_api_keys where revoked_at is not null', 1);

-- ── команда: права сотрудников ──
-- отдельная школа, чтобы не зависеть от состояния предыдущих проверок
reset role;
\set T 'cccccccc-0000-0000-0000-000000000000'
\set boss '30000000-0000-0000-0000-000000000001'
\set method '30000000-0000-0000-0000-000000000002'
\set curator '30000000-0000-0000-0000-000000000003'
\set manager '30000000-0000-0000-0000-000000000004'
\set pupil '30000000-0000-0000-0000-000000000005'
\set pupil2 '30000000-0000-0000-0000-000000000006'
\set TC 'c3000000-0000-0000-0000-000000000001'
\set TM 'd3000000-0000-0000-0000-000000000001'
\set TL 'e3000000-0000-0000-0000-000000000001'
\set TS '53000000-0000-0000-0000-000000000001'
insert into auth.users (id, email, password) values
  (:'boss', 'boss@c.test', 'x'), (:'method', 'method@c.test', 'x'), (:'curator', 'curator@c.test', 'x'),
  (:'manager', 'manager@c.test', 'x'), (:'pupil', 'pupil@c.test', 'x'), (:'pupil2', 'pupil2@c.test', 'x');
insert into schools (id, slug, name) values (:'T', 'gamma', 'Школа Гамма');
insert into school_memberships (school_id, user_id, role, permissions, full_name) values
  (:'T', :'boss', 'admin', '{}', 'Админ'),
  (:'T', :'method', 'staff', '{content}', 'Методист'),
  (:'T', :'curator', 'staff', '{students}', 'Куратор'),
  (:'T', :'manager', 'staff', '{access}', 'Менеджер'),
  (:'T', :'pupil', 'student', '{}', 'Ученик'),
  (:'T', :'pupil2', 'student', '{}', 'Второй');
insert into courses (id, school_id, title, is_published) values (:'TC', :'T', 'Курс Гаммы', true);
insert into modules (id, school_id, course_id, title) values (:'TM', :'T', :'TC', 'Модуль');
insert into lessons (id, school_id, module_id, title, video_provider, is_published) values (:'TL', :'T', :'TM', 'Черновик урока', 'youtube', false);
insert into lesson_videos (lesson_id, school_id, video_url) values (:'TL', :'T', 'https://youtu.be/aqz-KE-bpKQ');
insert into streams (id, school_id, name) values (:'TS', :'T', 'Поток Гаммы');
insert into school_secrets (school_id, initial_password) values (:'T', 'Start-2026');
insert into course_enrollments (school_id, course_id, user_id) values (:'T', :'TC', :'pupil');
insert into storage.objects values ('school-assets', :'T' || '/logo/a.png'), ('school-assets', :'T' || '/courses/c.png'),
  ('lesson-files', :'T' || '/' || :'TL' || '/n.pdf');

select t.denied('команда: права только у сотрудника', format('update school_memberships set permissions = %L where user_id = %L', '{content}', :'pupil'));
select t.denied('команда: сотрудник без прав не бывает', format('update school_memberships set permissions = %L where user_id = %L', '{}', :'method'));
select t.denied('команда: неизвестное право', format('update school_memberships set permissions = %L where user_id = %L', '{admin}', :'method'));

-- методист
set role authenticated;
select set_config('request.jwt.claim.sub', :'method', false);
select t.check_count('методист: видит черновой урок и видео', 'select 1 from lessons l join lesson_videos v on v.lesson_id = l.id', 1);
insert into courses (school_id, title) values (:'T', 'Новый курс');
select t.check_count('методист: создаёт курс', format('select * from courses where school_id = %L', :'T'), 2);
select save_exercise(:'TL', null, 'Тест', '{"questions":[{"id":"q","text":"?","options":[{"id":"a","text":"1","correct":true}]}]}');
select t.check_count('методист: создаёт упражнение', 'select * from exercise_contents where school_id = ' || quote_literal(:'T'), 1);
select save_agreement(:'TC', false, 'Текст договора');
select t.check_count('методист: пишет договор', 'select * from agreement_versions where school_id = ' || quote_literal(:'T'), 1);
update courses set certificate_director = 'Директор' where id = :'TC';
select t.check_count('методист: настраивает сертификат', 'select 1 from courses where certificate_director = $$Директор$$', 1);
select t.check_count('методист: Storage — обложки и файлы уроков, без логотипа', 'select * from storage.objects where name like ' || quote_literal(:'T' || '%'), 2);
select t.denied('методист: не пишет логотип в Storage', format('insert into storage.objects values (%L, %L)', 'school-assets', :'T' || '/logo/evil.png'));
select t.check_count('методист: видит студентов, но не команду', 'select * from school_memberships where school_id = ' || quote_literal(:'T'), 3);
select t.denied('методист: не правит студента', format('update school_memberships set is_active = false where user_id = %L', :'pupil'));
select t.denied('методист: не выдаёт доступ', format('select grant_access(%L, %L)', :'pupil2', :'TC'));
select t.denied('методист: не создаёт поток', format('insert into streams (school_id, name) values (%L, %L)', :'T', 'x'));
select t.denied('методист: не видит начальный пароль', 'select 1 from school_secrets where school_id = ' || quote_literal(:'T') || ' for update');
select t.check_count('методист: начальный пароль не читает', 'select * from school_secrets', 0);
select t.denied('методист: не переименовывает школу', format('update schools set name = %L where id = %L', 'x', :'T'));
select t.check_count('методист: тариф и ключи не читает', 'select 1 from school_plans union all select 1 from school_api_keys', 0);
select t.check_count('методист: расход лимитов читает', format('select * from school_usage(%L)', :'T'), 1);
select t.denied('методист: не назначает себя админом', format('select set_staff(%L, %L, %L, null, %L)', :'T', :'method', 'admin', 'x'));
select t.denied('методист: не меняет свои права напрямую', format('update school_memberships set permissions = %L where user_id = %L', '{content,students,access}', :'method'));
select t.denied('методист: чужая школа закрыта', format('insert into courses (school_id, title) values (%L, %L)', 'aaaaaaaa-0000-0000-0000-000000000000', 'x'));

-- куратор
select set_config('request.jwt.claim.sub', :'curator', false);
select t.check_count('куратор: видит названия курсов', 'select * from courses where school_id = ' || quote_literal(:'T'), 2);
select t.check_count('куратор: уроки, видео и модули закрыты', 'select id from lessons union all select lesson_id from lesson_videos union all select id from modules', 0);
select t.check_count('куратор: названия уроков для прогресса', format('select * from lesson_outline(%L)', :'T'), 1);
select t.check_count('куратор: читает упражнения и ответы', 'select 1 from exercises e join exercise_contents c on c.exercise_id = e.id', 1);
select t.denied('куратор: не меняет упражнения', 'update exercises set title = $$x$$');
select t.denied('куратор: не создаёт курс', format('insert into courses (school_id, title) values (%L, %L)', :'T', 'x'));
select t.denied('куратор: не удаляет курс', format('delete from courses where id = %L', :'TC'));
select t.check_count('куратор: Storage закрыт', 'select * from storage.objects', 0);
insert into streams (school_id, name) values (:'T', 'Поток куратора');
insert into stream_courses (stream_id, school_id, course_id) values (:'TS', :'T', :'TC');
select t.check_count('куратор: создаёт поток', format('select * from streams where school_id = %L', :'T'), 2);
select t.check_count('куратор: приглашает в поток', format('select 1 where save_stream_invites(%L, array[%L, %L]) = 1', :'TS', 'pupil2@c.test', 'method@c.test'), 1);
select t.check_count('куратор: сотрудник в состав потока не попадает', format('select * from stream_members where stream_id = %L', :'TS'), 1);
update school_memberships set full_name = 'Ученица' where user_id = :'pupil';
select t.check_count('куратор: правит студента', 'select * from school_memberships where full_name = $$Ученица$$', 1);
select t.denied('куратор: не делает студента админом', format('update school_memberships set role = %L where user_id = %L', 'admin', :'pupil'));
select t.denied('куратор: не трогает сотрудников и админа', 'delete from school_memberships where role <> $$student$$');
select t.denied('куратор: не выдаёт доступ по сроку', format('select grant_access(%L, %L)', :'pupil2', :'TC'));
select t.denied('куратор: не отзывает доступ', format('select revoke_access(%L, %L)', :'pupil', :'TC'));
select t.check_count('куратор: видит доступы студентов', 'select * from course_enrollments where school_id = ' || quote_literal(:'T'), 1);
select t.check_count('куратор: журнал доступа не видит', 'select * from access_events', 0);
select t.check_count('куратор: начальный пароль напрямую не читает', 'select * from school_secrets', 0);
delete from school_memberships where user_id = :'pupil2';
select t.check_count('куратор: удаляет студента', 'select * from school_memberships where school_id = ' || quote_literal(:'T') || ' and role = $$student$$', 1);

-- менеджер доступа
select set_config('request.jwt.claim.sub', :'manager', false);
select grant_access(:'pupil', :'TC', null, now() + interval '5 days');
select t.check_count('менеджер: выдаёт доступ и видит журнал', 'select * from access_events where school_id = ' || quote_literal(:'T'), 1);
select revoke_access(:'pupil', :'TC');
select t.check_count('менеджер: отзывает доступ', 'select * from course_enrollments where revoked_at is not null and school_id = ' || quote_literal(:'T'), 1);
select t.check_count('менеджер: видит курсы, потоки и студента', 'select id from courses where id = ' || quote_literal(:'TC') || ' union all select id from streams where id = ' || quote_literal(:'TS') || ' union all select user_id from school_memberships where role = $$student$$', 3);
select t.check_count('менеджер: уроки, работы, входы и приглашения закрыты', 'select id from lessons union all select exercise_id from exercise_submissions union all select user_id from login_events union all select stream_id from stream_invites', 0);
select t.check_count('менеджер: названий уроков нет', format('select * from lesson_outline(%L)', :'T'), 0);
select t.denied('менеджер: не правит студента', format('update school_memberships set is_active = false where user_id = %L', :'pupil'));
select t.denied('менеджер: не меняет поток', format('delete from streams where id = %L', :'TS'));
select create_api_key(:'T', 'Бот менеджера', 'webhook', repeat('c', 64), 'abcd') as staff_key \gset
select t.check_count('менеджер: создаёт и видит API-ключ', 'select id from school_api_keys where school_id = ' || quote_literal(:'T'), 1);
select set_config('request.jwt.claim.sub', :'curator', false);
select t.check_count('куратор: API-ключи не видит', 'select id from school_api_keys', 0);
select t.denied('куратор: не создаёт API-ключ', format('select create_api_key(%L, %L, %L, %L, %L)', :'T', 'x', 'webhook', repeat('d', 64), 'abcd'));
select t.denied('куратор: не отзывает API-ключ', format('select revoke_api_key(%L)', :'staff_key'));
select set_config('request.jwt.claim.sub', :'manager', false);
select revoke_api_key(:'staff_key');
select t.check_count('менеджер: отзывает API-ключ', 'select id from school_api_keys where revoked_at is not null and school_id = ' || quote_literal(:'T'), 1);
select t.check_count('менеджер: has_permission только своё', format('select 1 where has_permission(%L, %L) and not has_permission(%L, %L) and not has_permission(%L, %L)', :'T', 'access', :'T', 'students', :'T', 'admin'), 1);

-- отключённый сотрудник, временный пароль и заблокированная школа
reset role;
update profiles set must_change_password = true where id in (:'method', :'boss');
set role authenticated;
select set_config('request.jwt.claim.sub', :'method', false);
select t.check_count('временный пароль: сотрудник прав не имеет', 'select * from lessons', 0);
select set_config('request.jwt.claim.sub', :'boss', false);
select t.check_count('временный пароль: админ прав не имеет', 'select * from school_secrets', 0);
reset role;
update profiles set must_change_password = false where id in (:'method', :'boss');
insert into school_blocks (school_id) values (:'T');
set role authenticated;
select set_config('request.jwt.claim.sub', :'method', false);
select t.check_count('блокировка школы закрывает сотрудника', 'select * from lessons', 0);
reset role;
delete from school_blocks where school_id = :'T';

-- управление командой
set role authenticated;
select set_config('request.jwt.claim.sub', :'boss', false);
select t.check_count('админ видит всю команду', 'select * from school_memberships where school_id = ' || quote_literal(:'T') || ' and role <> $$student$$', 4);
select t.denied('админ не меняет свою роль', format('select set_staff(%L, %L, %L, %L, %L)', :'T', :'boss', 'staff', '{content}', 'x'));
select t.denied('админ не отключает себя', format('select set_staff_active(%L, %L, false)', :'T', :'boss'));
select t.denied('админ не удаляет себя', format('select remove_staff(%L, %L)', :'T', :'boss'));
select t.denied('студента через команду не повысить', format('select set_staff(%L, %L, %L, null, %L)', :'T', :'pupil', 'admin', 'x'));
select t.denied('сотрудника не сделать студентом', format('select set_staff(%L, %L, %L, null, %L)', :'T', :'method', 'student', 'x'));
select t.denied('сотрудник без разделов не сохраняется', format('select set_staff(%L, %L, %L, %L, %L)', :'T', :'method', 'staff', '{}', 'x'));
select t.denied('команда чужой школы недоступна', format('select remove_staff(%L, %L)', 'aaaaaaaa-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000001'));
select set_staff(:'T', :'method', 'staff', '{students,content,content}', 'Методист и куратор');
select t.check_count('свой набор прав без дублей', format('select 1 from school_memberships where user_id = %L and permissions = %L', :'method', '{content,students}'), 1);
select set_staff(:'T', :'curator', 'admin', null, 'Второй админ');
select t.check_count('админ назначает второго админа', format('select 1 from school_memberships where user_id = %L and role = %L and permissions = %L', :'curator', 'admin', '{}'), 1);
select set_config('request.jwt.claim.sub', :'curator', false);
select set_staff_active(:'T', :'boss', false);
select t.check_count('другой админ отключает первого', format('select 1 from school_memberships where user_id = %L and not is_active', :'boss'), 1);
select set_config('request.jwt.claim.sub', :'boss', false);
select t.denied('отключённый админ командой не управляет', format('select remove_staff(%L, %L)', :'T', :'curator'));
select set_config('request.jwt.claim.sub', :'curator', false);
select remove_staff(:'T', :'manager');
select t.check_count('сотрудник удалён из школы', format('select 1 from school_memberships where user_id = %L', :'manager'), 0);
reset role;

-- ── MCP: агент от имени админа (тот же человек, но в токене есть client_id) ──
select t.check_count('MCP: триггер agent_guard есть на каждой таблице public', $q$select 1 from pg_tables p where p.schemaname = 'public'
  and not exists (select 1 from pg_trigger g where g.tgrelid = format('public.%I', p.tablename)::regclass and g.tgname = 'agent_guard')$q$, 0);
insert into school_memberships (school_id, user_id, role, full_name) values (:'T', :'pupil2', 'student', 'Второй');
set role authenticated;
select set_config('request.jwt.claim.sub', :'curator', false);
select set_config('request.jwt.claims', '{"client_id":"test-agent"}', false);
select t.check_count('MCP: курсы и студентов агент читает', format('select 1 from courses where id = %L union all select 1 from school_memberships where user_id = %L', :'TC', :'pupil'), 2);
select t.check_count('MCP: секреты и файлы скрыты', 'select school_id::text from school_secrets union all select id::text from school_api_keys
  union all select lesson_id::text from lesson_videos union all select exercise_id::text from exercise_contents
  union all select name from storage.objects', 0);
insert into courses (id, school_id, title) values ('c3000000-0000-0000-0000-0000000000aa', :'T', 'Курс агента');
insert into modules (id, school_id, course_id, title) values ('d3000000-0000-0000-0000-0000000000aa', :'T', 'c3000000-0000-0000-0000-0000000000aa', 'Модуль агента');
insert into lessons (id, school_id, module_id, title, is_published) values ('e3000000-0000-0000-0000-0000000000aa', :'T', 'd3000000-0000-0000-0000-0000000000aa', 'Урок агента', false);
update lessons set is_published = true where id = 'e3000000-0000-0000-0000-0000000000aa';
update courses set is_published = true where id = 'c3000000-0000-0000-0000-0000000000aa';
select t.check_count('MCP: создаёт черновики и публикует', $q$select 1 from courses c join modules m on m.course_id = c.id join lessons l on l.module_id = m.id
  where c.id = 'c3000000-0000-0000-0000-0000000000aa' and c.is_published and l.is_published$q$, 1);
insert into streams (school_id, name) values (:'T', 'Поток агента');
select t.denied('MCP: курс только черновиком', format('insert into courses (school_id, title, is_published) values (%L, %L, true)', :'T', 'x'));
select t.denied('MCP: урок только черновиком', format('insert into lessons (school_id, module_id, title) values (%L, %L, %L)', :'T', :'TM', 'x'));
select t.denied('MCP: не переименовывает курс', format('update courses set title = %L where id = %L', 'x', :'TC'));
update courses set is_published = false where id = 'c3000000-0000-0000-0000-0000000000aa';
update courses set is_published = true where id = 'c3000000-0000-0000-0000-0000000000aa';
select t.denied('MCP: не удаляет курс', format('delete from courses where id = %L', :'TC'));
select t.denied('MCP: не удаляет урок', format('delete from lessons where id = %L', :'TL'));
select t.denied('MCP: не удаляет студента', format('delete from school_memberships where user_id = %L', :'pupil'));
select t.denied('MCP: не правит студента', format('update school_memberships set full_name = %L where user_id = %L', 'x', :'pupil'));
select t.denied('MCP: не меняет школу', format('update schools set name = %L where id = %L', 'x', :'T'));
select t.denied('MCP: не трогает команду', format('select set_staff(%L, %L, %L, null, %L)', :'T', :'method', 'admin', 'x'));
select t.denied('MCP: не создаёт API-ключ', format('select create_api_key(%L, %L, %L, %L, %L)', :'T', 'x', 'mcp', repeat('e', 64), 'abcd'));
select t.denied('MCP: не выдаёт доступ в обход функций', format('insert into course_enrollments (school_id, course_id, user_id) values (%L, %L, %L)', :'T', :'TC', :'pupil2'));
select grant_access(:'pupil2', :'TC', null, now() + interval '5 days');
select extend_access(:'pupil2', :'TC', null, interval '1 month');
select revoke_access(:'pupil2', :'TC');
select t.check_count('MCP: выдаёт, продлевает и отзывает с источником mcp', format('select 1 from access_events where user_id = %L and source = %L', :'pupil2', 'mcp'), 3);
select t.check_count('MCP: в строке доступа источник mcp', format('select 1 from course_enrollments where user_id = %L and source = %L and revoked_at is not null', :'pupil2', 'mcp'), 1);
select t.denied('MCP: видео только YouTube', format('select set_lesson_youtube(%L, %L)', 'e3000000-0000-0000-0000-0000000000aa', 'https://evil.test/watch?v=dQw4w9WgXcQ'));
select set_lesson_youtube('e3000000-0000-0000-0000-0000000000aa', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
select t.check_count('MCP: добавляет видео в урок без видео', $q$select 1 from lessons where id = 'e3000000-0000-0000-0000-0000000000aa' and video_provider = 'youtube'$q$, 1);
select t.denied('MCP: не заменяет видео опубликованного урока', $q$select set_lesson_youtube('e3000000-0000-0000-0000-0000000000aa', 'https://youtu.be/aaaaaaaaaaa')$q$);
insert into lessons (id, school_id, module_id, title, is_published) values ('e3000000-0000-0000-0000-0000000000bb', :'T', 'd3000000-0000-0000-0000-0000000000aa', 'Черновик агента', false);
select set_lesson_youtube('e3000000-0000-0000-0000-0000000000bb', 'https://youtu.be/aaaaaaaaaaa');
select set_lesson_youtube('e3000000-0000-0000-0000-0000000000bb', 'https://youtu.be/bbbbbbbbbbb');
select t.denied('MCP: провайдер видео напрямую не меняется', $q$update lessons set video_provider = null where id = 'e3000000-0000-0000-0000-0000000000bb'$q$);
select t.check_count('MCP: ссылку на видео не читает', 'select 1 from lesson_videos', 0);
select set_config('request.jwt.claims', '', false);
reset role;
select t.check_count('MCP: замена в черновике записала новую ссылку', $q$select 1 from lesson_videos where lesson_id = 'e3000000-0000-0000-0000-0000000000bb' and video_url = 'https://youtu.be/bbbbbbbbbbb'$q$, 1);
update lessons set video_provider = 'kinescope' where id = 'e3000000-0000-0000-0000-0000000000bb';
set role authenticated;
select set_config('request.jwt.claim.sub', :'curator', false);
select set_config('request.jwt.claims', '{"client_id":"test-agent"}', false);
select t.denied('MCP: не заменяет загруженное видео', $q$select set_lesson_youtube('e3000000-0000-0000-0000-0000000000bb', 'https://youtu.be/aaaaaaaaaaa')$q$);
select set_config('request.jwt.claim.sub', :'pupil', false);
select t.denied('MCP: агент студента не добавляет видео', $q$select set_lesson_youtube('e3000000-0000-0000-0000-0000000000aa', 'https://youtu.be/aaaaaaaaaaa')$q$);
select set_config('request.jwt.claim.sub', :'curator', false);
insert into streams (school_id, name) values (:'T', 'Поток агента 2');
select id as agent_stream from streams where name = 'Поток агента 2' \gset
insert into stream_courses (school_id, stream_id, course_id) values (:'T', :'agent_stream', :'TC') on conflict do nothing;
select t.check_count('MCP: добавляет курс в поток', format('select 1 from stream_courses where stream_id = %L', :'agent_stream'), 1);
select add_stream_invites(:'agent_stream', array['later@c.test']);
select add_stream_invites(:'agent_stream', array[(select email from profiles where id = :'pupil2'), 'later@c.test']);
select t.check_count('MCP: дополняет список email', format('select 1 from stream_invites where stream_id = %L', :'agent_stream'), 2);
select t.check_count('MCP: существующий аккаунт сразу в потоке', format('select 1 from stream_members where stream_id = %L and user_id = %L and source = %L', :'agent_stream', :'pupil2', 'mcp'), 1);
select t.denied('MCP: не добавляет сотрудника в команду', format('select set_staff(%L, gen_random_uuid(), %L, null, %L)', :'T', 'admin', 'x'));
select set_config('request.jwt.claim.sub', :'pupil', false);
select t.denied('MCP: агент студента не приглашает', format('select add_stream_invites(%L, array[%L])', :'agent_stream', 'x@c.test'));
select t.denied('MCP: агент студента не убирает email', format('select remove_stream_invites(%L, array[%L])', :'agent_stream', 'later@c.test'));
select set_config('request.jwt.claim.sub', :'curator', false);
select remove_stream_invites(:'agent_stream', array['later@c.test']);
select t.check_count('MCP: убирает email из списка', format('select 1 from stream_invites where stream_id = %L', :'agent_stream'), 1);
delete from stream_courses where stream_id = :'agent_stream';
select t.check_count('MCP: убирает курс из потока', format('select 1 from stream_courses where stream_id = %L', :'agent_stream'), 0);
select set_config('request.jwt.claim.sub', :'pupil', false);
select t.denied('MCP: агент студента не переименовывает поток', format('update streams set name = %L where id = %L', 'x', :'agent_stream'));
select t.denied('MCP: агент студента не убирает из потока', format('delete from stream_members where stream_id = %L', :'agent_stream'));
select set_config('request.jwt.claim.sub', :'curator', false);
update streams set name = 'Новое имя' where id = :'agent_stream';
select t.check_count('MCP: переименовывает поток', format('select 1 from streams where id = %L and name = %L', :'agent_stream', 'Новое имя'), 1);
delete from stream_members where stream_id = :'agent_stream' and user_id = :'pupil2';
select t.check_count('MCP: убирает студента из потока', format('select 1 from stream_members where stream_id = %L', :'agent_stream'), 0);
-- удаление потока с участниками, курсами и email: всё уходит каскадом
select grant_access(:'pupil2', null, :'agent_stream', null);
insert into stream_courses (school_id, stream_id, course_id) values (:'T', :'agent_stream', :'TC');
select set_config('request.jwt.claim.sub', :'pupil', false);
select t.denied('MCP: агент студента не удаляет поток', format('delete from streams where id = %L', :'agent_stream'));
select set_config('request.jwt.claim.sub', :'curator', false);
delete from streams where id = :'agent_stream';
select t.check_count('MCP: удаляет поток вместе с участниками, курсами и email', format('select 1 from streams where id = %L union all
  select 1 from stream_members where stream_id = %L union all select 1 from stream_courses where stream_id = %L union all
  select 1 from stream_invites where stream_id = %L', :'agent_stream', :'agent_stream', :'agent_stream', :'agent_stream'), 0);
select remove_lesson_youtube('e3000000-0000-0000-0000-0000000000aa');
select t.check_count('MCP: убирает видео YouTube', $q$select 1 from lessons where id = 'e3000000-0000-0000-0000-0000000000aa' and video_provider is null$q$, 1);
select t.denied('MCP: не убирает загруженное видео', $q$select remove_lesson_youtube('e3000000-0000-0000-0000-0000000000bb')$q$);
select set_config('request.jwt.claim.sub', :'method', false);
select t.denied('MCP: права роли действуют и для агента', format('select grant_access(%L, %L)', :'pupil2', :'TC'));
select set_config('request.jwt.claim.sub', :'method', false);
select t.denied('MCP: не админ не убирает из команды', format('select remove_staff(%L, %L)', :'T', :'curator'));
select t.check_count('MCP: без раздела «Студенты» входы закрыты', 'select 1 from login_events', 0);
select set_config('request.jwt.claim.sub', :'curator', false);
select t.denied('MCP: студента через команду не убирает', format('select remove_staff(%L, %L)', :'T', :'pupil'));
select t.denied('MCP: себя из команды не убирает', format('select remove_staff(%L, %L)', :'T', :'curator'));
select t.denied('MCP: не отключает сотрудника', format('select set_staff_active(%L, %L, false)', :'T', :'method'));
select t.denied('MCP: не пишет в историю входов', format('insert into login_events (school_id, user_id) values (%L, %L)', :'T', :'pupil'));
select set_config('request.jwt.claims', '', false);
reset role;
insert into login_events (school_id, user_id, ip) values (:'T', :'pupil', '10.0.0.1'), (:'T', :'method', '10.0.0.2');
set role authenticated;
select set_config('request.jwt.claim.sub', :'curator', false);
select set_config('request.jwt.claims', '{"client_id":"test-agent"}', false);
select t.check_count('MCP: читает входы студента', format('select 1 from login_events where user_id = %L and ip = %L', :'pupil', '10.0.0.1'), 1);
select remove_staff(:'T', :'method');
select t.check_count('MCP: убирает сотрудника', format('select 1 from school_memberships where user_id = %L and school_id = %L', :'method', :'T'), 0);
select set_config('request.jwt.claim.sub', :'pupil', false);
select t.denied('MCP: агент студента не меняет даже своё имя', format('select set_my_name(%L, %L)', :'T', 'x'));
select t.denied('MCP: агент студента не создаёт курс', format('insert into courses (school_id, title) values (%L, %L)', :'T', 'x'));
select set_config('request.jwt.claims', '', false);
reset role;
