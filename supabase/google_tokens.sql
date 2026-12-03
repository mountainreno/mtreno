-- Private table: only the google-calendar Edge Function (service role) can read it.
create table if not exists public.google_tokens (
  owner uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);
alter table public.google_tokens enable row level security;
revoke all on public.google_tokens from anon, authenticated;
