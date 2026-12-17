-- =====================================================================
-- 005_lock_booking_price.sql – вкупната цена не се менува по резервацијата
-- Ја заменува функцијата handle_booking_change од 002_security.sql.
-- Тригерот on_booking_change останува ист и ја користи новата верзија.
-- Се пушта рачно во Supabase SQL Editor. Може да се пушти повеќе пати.
--
-- Ново правило: total_price се пресметува (цена на турата × патници)
-- само при INSERT, или при UPDATE што ги менува travelers или tour_id.
-- При секоја друга промена (статус, коментар, телефон, белешка)
-- се задржува старата вкупна цена, дури и ако цената на турата
-- е сменета или некој прати друга total_price од конзолата.
-- =====================================================================

create or replace function public.handle_booking_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tour_price numeric;
  recalculate boolean;
begin
  -- Дали треба нова пресметка на цената?
  -- (old се чита само при UPDATE: при INSERT нема стар ред)
  if tg_op = 'INSERT' then
    recalculate := true;
  else
    recalculate := new.travelers is distinct from old.travelers
                   or new.tour_id is distinct from old.tour_id;
  end if;

  if recalculate then
    -- Вкупна цена = сегашна цена на турата × број на патници
    select price into tour_price
    from public.tours
    where id = new.tour_id;

    new.total_price := tour_price * new.travelers;
  else
    -- Ништо што влијае на цената не е сменето: старата цена останува
    new.total_price := old.total_price;
  end if;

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
