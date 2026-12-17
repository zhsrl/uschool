-- Две школы: A и B.  ids: 1xxx — люди, aaaa/bbbb — школы.
insert into auth.users (id, email, password) values
  ('10000000-0000-0000-0000-000000000001', 'admin@a.test',   'test-password-1'),
  ('10000000-0000-0000-0000-000000000002', 'student@a.test', 'test-password-1'),
  ('10000000-0000-0000-0000-000000000003', 'other@a.test',   'test-password-1'),
  ('10000000-0000-0000-0000-000000000004', 'admin@b.test',   'test-password-1');
insert into public.schools (id, slug, name, description) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'alpha', 'Школа Альфа', 'Курсы по дизайну и маркетингу'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'beta', 'Школа Бета', '');
insert into public.school_memberships (school_id, user_id, role, full_name, phone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000001', 'admin', 'Админ Альфы', ''),
  ('aaaaaaaa-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000002', 'student', 'Айгерим Студент', '+7 700 000 00 00'),
  ('aaaaaaaa-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000003', 'student', '', ''),
  ('bbbbbbbb-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000004', 'admin', '', '');
insert into public.courses (id, school_id, title, is_published, sort_order) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Основы дизайна', true, 1),
  ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'Черновик курса', false, 2),
  ('c0000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'Не назначенный курс', true, 3),
  ('c0000000-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000000', 'Курс школы Бета', true, 1);
insert into public.modules (id, school_id, course_id, title, description, sort_order)
  select ('d' || substr(id::text, 2))::uuid, school_id, id, 'Введение', 'Первые шаги', 1 from public.courses;
insert into public.lessons (id, school_id, module_id, title, description, assignment, video_type, video_provider, sort_order)
  select ('e' || substr(id::text, 2))::uuid, school_id, id, 'Первый урок', 'Что такое композиция.', 'Соберите мудборд.', 'url', 'youtube', 1
  from public.modules;
insert into public.lesson_videos (lesson_id, school_id, video_url)
  select id, school_id, 'https://youtu.be/aqz-KE-bpKQ' from public.lessons;
insert into public.lesson_attachments (id, school_id, lesson_id, name, storage_path, size_bytes)
  select ('f' || substr(id::text, 2))::uuid, school_id, id, 'Конспект.pdf', school_id || '/' || id || '/notes.pdf', 20480
  from public.lessons;
insert into storage.objects (bucket_id, name) select 'lesson-files', storage_path from public.lesson_attachments;
insert into public.course_enrollments (school_id, course_id, user_id) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002');
