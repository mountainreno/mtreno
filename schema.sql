-- Mountain Renovation and Repair · Estimates app
-- Run this once in Supabase: SQL Editor → New query → paste → Run.

create table if not exists public.records (
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  kind       text not null,               -- 'settings' | 'cust' | 'est' | 'inv'
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

drop index if exists records_token_idx;
create index if not exists records_token_idx2 on public.records ((data->>'token')) where kind in ('est','co','inv');

alter table public.records enable row level security;
grant select, insert, update, delete on table public.records to authenticated;
grant select, update on table public.records to service_role;  -- alerts function (super-handler) reads settings and marks viewed/notified

drop policy if exists "own rows" on public.records;
create policy "own rows" on public.records
  for all to authenticated
  using (owner = auth.uid())
  with check (owner = auth.uid());

-- Public page: a customer with the secret link can read that one estimate, change order or invoice
create or replace function public.get_public_estimate(t text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'estimate', e.data - 'notesInternal',
    'customer', (select c.data->>'name' from records c where c.owner = e.owner and c.id = e.data->>'cust'),
    'company',  coalesce((select case when e.kind = 'inv' then s.data else s.data - 'payInfo' end
                            - 'notifyEmail' - 'notifyPhone' - 'notifyCarrier' - 'notifySms' - 'googleClientId'
                          from records s where s.owner = e.owner and s.id = 'settings'), '{}'::jsonb),
    'parent',   case when e.kind = 'co' then (select p.data - 'signature' - 'token' from records p where p.owner = e.owner and p.id = e.data->>'estId') end,
    'priorChanges', case when e.kind = 'co' then (select coalesce(jsonb_agg(o.data - 'signature' - 'token'), '[]'::jsonb) from records o
        where o.owner = e.owner and o.kind = 'co' and o.data->>'estId' = e.data->>'estId' and o.id <> e.id and o.data->>'status' = 'Approved') end
  )
  from records e
  where e.kind in ('est','co','inv') and length(t) >= 20 and e.data->>'token' = t
  limit 1;
$$;

-- Customer approves (with typed name + drawn signature) or declines
create or replace function public.respond_to_estimate(t text, decision text, signer text, signature text, message text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  if length(t) < 20 or decision not in ('Approved','Declined') then return false; end if;
  if signature is not null and length(signature) > 200000 then return false; end if;
  update records set
    data = data || jsonb_build_object(
      'status', decision,
      'approved', case when decision = 'Approved' then to_char(now() at time zone 'America/Denver','YYYY-MM-DD') else data->>'approved' end,
      'signedBy', left(coalesce(signer,''), 120),
      'signature', case when decision = 'Approved' then signature else null end,
      'respondedAt', now(),
      'customerMessage', left(coalesce(message,''), 2000)
    ),
    updated_at = now()
  where kind in ('est','co') and data->>'token' = t and coalesce(data->>'status','') in ('Draft','Sent');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.get_public_estimate(text) from public;
revoke all on function public.respond_to_estimate(text,text,text,text,text) from public;
grant execute on function public.get_public_estimate(text) to anon, authenticated;
grant execute on function public.respond_to_estimate(text,text,text,text,text) to anon, authenticated;
