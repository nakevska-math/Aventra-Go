-- =====================================================================
-- 002_security.sql – функции, тригери и RLS правила за Aventra Go
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. is_admin() – дали најавениот корисник е админ
-- security definer: ја чита profiles без RLS, за да нема бесконечна јамка
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;


-- ---------------------------------------------------------------------
-- 2. Нов корисник -> нов профил со улога customer
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, new.raw_user_meta_data ->> 'full_name', 'customer');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------
-- 3. Резервации: цена, време на промена, статус и коментар
-- Без security definer: current_user е 'authenticated' или 'anon' кога
-- барањето доаѓа од апликацијата, а 'postgres' во Supabase dashboard.
-- ---------------------------------------------------------------------
create or replace function public.handle_booking_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tour_price numeric;
begin
  -- Вкупна цена = цена на турата × број на патници
  select price into tour_price
  from public.tours
  where id = new.tour_id;

  new.total_price := tour_price * new.travelers;

  if tg_op = 'INSERT' then
    -- Секоја нова резервација почнува како Pending, без коментар
    new.status := 'Pending';
    new.admin_comment := null;
  else
    -- Секоја промена го освежува updated_at
    new.updated_at := now();

    -- Клиент (не-админ) од апликацијата не смее да менува статус и коментар
    if current_user in ('authenticated', 'anon')
       and not public.is_admin()
       and (new.status is distinct from old.status
            or new.admin_comment is distinct from old.admin_comment) then
      raise exception 'Only an admin can change status and admin_comment';
    end if;
  end if;

  return new;
end;
$$;

create trigger on_booking_change
  before insert or update on public.bookings
  for each row execute function public.handle_booking_change();


-- ---------------------------------------------------------------------
-- 4. Профили: улогата не се менува преку апликацијата
-- (рачно во Supabase dashboard сè уште може)
-- ---------------------------------------------------------------------
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon')
     and new.role is distinct from old.role then
    raise exception 'You cannot change the role';
  end if;
  return new;
end;
$$;

create trigger on_profile_role_change
  before update on public.profiles
  for each row execute function public.prevent_role_change();


-- ---------------------------------------------------------------------
-- 5. RLS правила
-- ---------------------------------------------------------------------

-- Дестинации: сите читаат, само админи менуваат
create policy "Anyone can read destinations"
  on public.destinations for select
  to anon, authenticated
  using (true);

create policy "Admins can insert destinations"
  on public.destinations for insert
  to authenticated
  with check (public.is_admin());

create policy "Admins can update destinations"
  on public.destinations for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete destinations"
  on public.destinations for delete
  to authenticated
  using (public.is_admin());

-- Тури: сите читаат, само админи менуваат
create policy "Anyone can read tours"
  on public.tours for select
  to anon, authenticated
  using (true);

create policy "Admins can insert tours"
  on public.tours for insert
  to authenticated
  with check (public.is_admin());

create policy "Admins can update tours"
  on public.tours for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete tours"
  on public.tours for delete
  to authenticated
  using (public.is_admin());

-- Профили: секој го чита и менува својот, админите ги читаат сите
create policy "Users can read own profile"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Admins can read all profiles"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Резервации: клиентот работи само со своите
create policy "Customers can read own bookings"
  on public.bookings for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Customers can create own bookings"
  on public.bookings for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- Клиентот менува и брише само додека резервацијата е Pending
create policy "Customers can update own pending bookings"
  on public.bookings for update
  to authenticated
  using (user_id = (select auth.uid()) and status = 'Pending')
  with check (user_id = (select auth.uid()) and status = 'Pending');

create policy "Customers can delete own pending bookings"
  on public.bookings for delete
  to authenticated
  using (user_id = (select auth.uid()) and status = 'Pending');

-- Админите ги читаат и менуваат сите резервации
create policy "Admins can read all bookings"
  on public.bookings for select
  to authenticated
  using (public.is_admin());

create policy "Admins can update all bookings"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- ---------------------------------------------------------------------
-- 6. Профили за корисниците што веќе постојат
-- on conflict do nothing: ако профилот веќе постои, не се менува
-- ---------------------------------------------------------------------
insert into public.profiles (id, full_name, role)
select id, raw_user_meta_data ->> 'full_name', 'customer'
from auth.users
on conflict (id) do nothing;
