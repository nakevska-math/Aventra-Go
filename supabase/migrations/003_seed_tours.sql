-- =====================================================================
-- 003_seed_tours.sql – примерни дестинации и тури за Aventra Go
-- Се пушта рачно во Supabase SQL Editor.
-- Може да се пушти повеќе пати: "where not exists" не внесува дупликати.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Дестинации (исти како картичките на почетната страница)
-- ---------------------------------------------------------------------
insert into public.destinations (name, country)
select v.name, v.country
from (values
  ('Santorini',  'Greece'),
  ('Kyoto',      'Japan'),
  ('Bali',       'Indonesia'),
  ('Swiss Alps', 'Switzerland'),
  ('Marrakech',  'Morocco'),
  ('Patagonia',  'Argentina')
) as v(name, country)
where not exists (
  select 1 from public.destinations d
  where d.name = v.name and d.country = v.country
);


-- ---------------------------------------------------------------------
-- 2. Тури
-- destination_id се наоѓа според името на дестинацијата.
-- Турата без дестинација (null) се прикажува како "Other".
-- ---------------------------------------------------------------------
insert into public.tours (title, description, destination_id, price, start_date, days)
select v.title, v.description, d.id, v.price, v.start_date, v.days
from (values
  ('Santorini Sunset Escape',
   'Whitewashed villages, volcanic beaches and a sunset cruise around the caldera. Hotel with sea view and daily breakfast included.',
   'Santorini', 1190, date '2027-06-12', 7),
  ('Kyoto Temples & Tea',
   'Temples, tea houses and lantern-lit streets in Japan''s old capital, with a local guide and a traditional tea ceremony.',
   'Kyoto', 2450, date '2027-04-03', 9),
  ('Kyoto Autumn Colours',
   'See the maple leaves turn red in the temple gardens of Kyoto, with a day trip to Nara and its friendly deer.',
   'Kyoto', 2690, date '2027-11-08', 9),
  ('Bali Island Retreat',
   'Rice terraces, jungle waterfalls and quiet beaches. Yoga mornings and a boutique villa with a private pool.',
   'Bali', 1680, date '2027-05-20', 10),
  ('Swiss Alps Hiking Week',
   'Guided hikes between alpine lakes and glaciers, scenic train rides and cosy mountain lodges.',
   'Swiss Alps', 1950, date '2027-07-15', 6),
  ('Marrakech Medina Weekend',
   'Souks, riads and rooftop dinners in the Red City, plus a day trip to the Atlas Mountains.',
   'Marrakech', 890, date '2027-03-18', 5),
  ('Patagonia Glacier Trek',
   'Trek to the Perito Moreno glacier and the peaks of Fitz Roy in a small group with an expert guide.',
   'Patagonia', 3200, date '2027-01-22', 12),
  ('Santorini Island Hopping',
   'Sail from Santorini to Ios and Naxos, with time for swimming, local food and quiet village walks.',
   'Santorini', 1540, date '2027-09-05', 8),
  ('Mystery Weekend Getaway',
   'A short surprise trip to a nearby city or coastline. We tell you the destination one week before you leave.',
   null, 450, date '2027-10-01', 3)
) as v(title, description, destination_name, price, start_date, days)
left join public.destinations d on d.name = v.destination_name
where not exists (
  select 1 from public.tours t
  where t.title = v.title
);
