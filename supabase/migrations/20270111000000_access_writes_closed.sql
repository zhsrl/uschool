-- Личные назначения курсов (course_enrollments) пишут только функции доступа (этап 3) и Edge Function manage-students.
-- Админка выдаёт, продлевает и отзывает доступ через grant_access / extend_access / revoke_access, поэтому прямые
-- insert и delete у роли authenticated больше не нужны: иначе выдача мимо функций не попала бы в журнал и могла бы
-- обойти правила срока и отзыва. Чтение (в том числе свои строки студента) не меняется.
-- stream_members не трогаем: убрать студента из потока админ по-прежнему может напрямую.

drop policy enrollments_insert on public.course_enrollments;
drop policy enrollments_delete on public.course_enrollments;
revoke insert, delete on public.course_enrollments from authenticated;
