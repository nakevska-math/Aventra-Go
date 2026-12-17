-- =====================================================================
-- 004_grants.sql – основни дозволи (GRANT) за улогите anon и authenticated
-- Се пушта рачно во Supabase SQL Editor, пред да се тестира сајтот.
--
-- GRANT кажува КОИ операции улогата воопшто смее да ги проба.
-- RLS правилата и тригерите (002_security.sql) потоа одлучуваат
-- КОИ редови и КОИ промени се дозволени. Без GRANT, Supabase враќа
-- "permission denied for table" уште пред да ги провери RLS правилата.
-- Може да се пушти повеќе пати без проблем.
-- =====================================================================

grant usage on schema public to anon, authenticated;

-- Дестинации и тури: сите читаат; менувањето го ограничува RLS само на админ
grant select on public.destinations, public.tours to anon, authenticated;
grant insert, update, delete on public.destinations, public.tours to authenticated;

-- Профили: најавениот корисник го чита и менува својот (RLS);
-- улогата не може да се смени (тригер prevent_role_change)
grant select, update on public.profiles to authenticated;

-- Резервации: само најавени корисници; RLS ги ограничува на своите,
-- тригерот handle_booking_change ги штити status и admin_comment
grant select, insert, update, delete on public.bookings to authenticated;

-- Функцијата is_admin() ја користат RLS правилата
grant execute on function public.is_admin() to anon, authenticated;
