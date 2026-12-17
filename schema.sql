create table public.oma_books (
 owner_id uuid not null references auth.users(id),
 revision integer not null check (revision > 0),
 companies jsonb not null check (jsonb_typeof(companies) = 'array'),
 operation text not null,
 recorded_at timestamptz not null default now(),
 primary key(owner_id, revision)
);
alter table public.oma_books enable row level security;
revoke all on public.oma_books from public, anon, authenticated, service_role;
grant select, insert on public.oma_books to service_role;
create table public.oma_access (
  singleton boolean primary key default true check (singleton),
  user_id uuid unique not null references auth.users(id)
);
alter table public.oma_access enable row level security;
revoke all on public.oma_access from public, anon, authenticated, service_role;
grant select on public.oma_access to service_role;
create policy oma_access_block on public.oma_access for all to anon, authenticated using (false) with check (false);
create policy oma_books_block on public.oma_books for all to anon, authenticated using (false) with check (false);
