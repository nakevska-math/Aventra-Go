-- =====================================================================
-- 006_destination_cards.sql – слика за секоја дестинација
-- Се пушта рачно во Supabase SQL Editor, по 005.
-- Може да се пушти повеќе пати без проблем.
--
-- Нова колона image_url: линк до сликата на картичката на почетната
-- страница. Постојните RLS правила важат и за неа: сите читаат,
-- само админ менува.
-- =====================================================================

alter table public.destinations
  add column if not exists image_url text;

-- Истите слики што почетната страница ги користеше досега.
-- "image_url is null": не ја пребришува сликата ако админот веќе ја сменил.
update public.destinations d
set image_url = v.image_url
from (values
  ('Santorini',  'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=800&q=70'),
  ('Kyoto',      'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=800&q=70'),
  ('Bali',       'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=70'),
  ('Swiss Alps', 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=800&q=70'),
  ('Marrakech',  'https://images.unsplash.com/photo-1597212618440-806262de4f6b?auto=format&fit=crop&w=800&q=70'),
  ('Patagonia',  'https://images.unsplash.com/photo-1478827387698-1527781a4887?auto=format&fit=crop&w=800&q=70')
) as v(name, image_url)
where d.name = v.name
  and d.image_url is null;
