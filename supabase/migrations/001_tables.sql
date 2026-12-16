-- 1. Дестинации
create table destinations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text
);

-- 2. Профили на корисници
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

-- 3. Тури
create table tours (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  destination_id uuid references destinations(id),
  price numeric not null check (price >= 0),
  start_date date,
  days integer check (days >= 1),
  created_at timestamptz not null default now()
);

-- 4. Резервации
create table bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  tour_id uuid not null references tours(id),
  travelers integer not null check (travelers >= 1),
  phone text not null,
  note text,
  total_price numeric,
  status text not null default 'Pending' check (status in ('Pending', 'Confirmed', 'Cancelled')),
  admin_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Вклучи ја безбедноста на секоја табела
alter table destinations enable row level security;
alter table profiles enable row level security;
alter table tours enable row level security;
alter table bookings enable row level security;