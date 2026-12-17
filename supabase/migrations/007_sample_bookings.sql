-- =====================================================================
-- 007_sample_bookings.sql – 12 примерни резервации за Aventra Go
-- Се пушта рачно во Supabase SQL Editor, по 006.
-- Може да се пушти повеќе пати: нема да внесе дупликати.
--
-- Пред да ја пуштите:
--   * мора да постојат турите од 003_seed_tours.sql;
--   * мора да има барем 1 клиент (customer) во profiles. Подобро е 4 или
--     повеќе, регистрирани преку signup.html, за резервациите да бидат
--     поделени на различни луѓе. Проверка:
--       select count(*) from public.profiles where role = 'customer';
--
-- Како работи:
--   1. INSERT: тригерот on_booking_change ја пресметува total_price и
--      секоја нова резервација ја става на Pending, без коментар.
--   2. UPDATE: потоа ги поставуваме статусите и коментарите на админот.
--      SQL Editor работи како postgres (не како клиент), па тригерот
--      ова го дозволува.
-- Клиентите се делат по ред (round-robin): 1-та резервација на 1-от
-- клиент, 2-та на 2-от итн., и пак од почеток.
-- Секоја примерна резервација има белешка што почнува со "[demo N]".
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. Проверка: има ли клиенти?
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from public.profiles where role = 'customer') then
    raise exception 'No customer profiles yet. Sign up at least 1 (better 4) demo customers on signup.html, then run this file again.';
  end if;
end;
$$;


-- ---------------------------------------------------------------------
-- 1. Примерните податоци (привремена табела, се брише на крајот)
-- ---------------------------------------------------------------------
drop table if exists pg_temp.demo_bookings;

create temp table demo_bookings as
select *
from (values
  ( 1, 'Santorini Sunset Escape',  2, '+389 70 111 201', 'Anniversary trip, a quiet room please.',     40, 'Confirmed', 'Paid in full. Sea-view room confirmed.'),
  ( 2, 'Kyoto Temples & Tea',      1, '+389 71 222 302', 'First time in Japan.',                       35, 'Confirmed', null),
  ( 3, 'Bali Island Retreat',      2, '+389 72 333 403', 'Vegetarian meals for both of us.',           32, 'Cancelled', 'Cancelled by the customer, refund sent.'),
  ( 4, 'Swiss Alps Hiking Week',   4, '+389 75 444 504', 'Two adults and two teenagers.',              28, 'Confirmed', 'Family group, 2 rooms booked.'),
  ( 5, 'Marrakech Medina Weekend', 3, '+389 76 555 605', 'Friends trip.',                              24, 'Confirmed', 'Airport pickup added.'),
  ( 6, 'Patagonia Glacier Trek',   1, '+389 77 666 706', 'Do I need my own hiking boots?',             20, 'Cancelled', 'Tour full on these dates, offered next season.'),
  ( 7, 'Santorini Island Hopping', 2, '+389 78 777 807', 'Honeymoon.',                                 17, 'Confirmed', 'Welcome gift arranged with the hotel.'),
  ( 8, 'Kyoto Autumn Colours',     2, '+389 70 888 908', 'Can we add one extra night in Osaka?',       14, 'Cancelled', 'Customer could not get a visa in time.'),
  ( 9, 'Bali Island Retreat',      3, '+389 71 999 109', 'Travelling with my parents.',                10, 'Pending',   'Waiting for passport copies.'),
  (10, 'Patagonia Glacier Trek',   2, '+389 72 101 210', 'We are experienced hikers.',                  6, 'Pending',   null),
  (11, 'Swiss Alps Hiking Week',   1, '+389 75 202 311', null,                                          3, 'Pending',   null),
  (12, 'Kyoto Temples & Tea',      2, '+389 76 303 412', 'Is the tea ceremony suitable for children?',  1, 'Pending',   'Called the customer, waiting for a reply.')
) as v(k, tour_title, travelers, phone, note_text, days_ago, status, admin_comment);

-- Целосната белешка: "[demo N] текст" (по неа ја препознаваме резервацијата)
alter table demo_bookings add column note text;
update demo_bookings
set note = trim(format('[demo %s] %s', k, coalesce(note_text, '')));


-- ---------------------------------------------------------------------
-- 2. INSERT: нови резервации (само оние што уште не постојат)
-- ---------------------------------------------------------------------
with customers as (
  select id,
         row_number() over (order by created_at, id) - 1 as rn,
         count(*) over () as total
  from public.profiles
  where role = 'customer'
)
insert into public.bookings (user_id, tour_id, travelers, phone, note, created_at)
select c.id,
       t.id,
       d.travelers,
       d.phone,
       d.note,
       now() - make_interval(days => d.days_ago)
from demo_bookings d
join public.tours t on t.title = d.tour_title
join customers c   on c.rn = (d.k - 1) % c.total
where not exists (
  select 1 from public.bookings b where b.note = d.note
);


-- ---------------------------------------------------------------------
-- 3. UPDATE: статус и коментар на админот
-- Само за примерни резервации што се уште Pending без коментар,
-- за да не се пребрише она што админот подоцна го сменил.
-- ---------------------------------------------------------------------
update public.bookings b
set status        = d.status,
    admin_comment = d.admin_comment
from demo_bookings d
where b.note = d.note
  and b.status = 'Pending'
  and b.admin_comment is null
  and (d.status <> 'Pending' or d.admin_comment is not null);


-- ---------------------------------------------------------------------
-- 4. Чистење и преглед на резултатот
-- ---------------------------------------------------------------------
drop table if exists pg_temp.demo_bookings;

select b.note,
       p.full_name,
       t.title as tour,
       dst.name as destination,
       b.travelers,
       b.total_price,
       b.status,
       b.admin_comment,
       b.created_at::date as created
from public.bookings b
join public.profiles p          on p.id = b.user_id
join public.tours t             on t.id = b.tour_id
left join public.destinations dst on dst.id = t.destination_id
where b.note like '[demo %'
order by b.created_at;
