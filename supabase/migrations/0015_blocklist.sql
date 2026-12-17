-- Senders an organization never wants tickets from: one address, or a whole domain written as @domain.com.
create table if not exists public.blocked_senders (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org() references public.organizations (id) on delete cascade,
  pattern     text not null check (pattern = lower(pattern) and pattern ~ '^[^\s@]*@[^\s@]+\.[^\s@]+$'),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (org_id, pattern)
);
alter table public.blocked_senders enable row level security;
drop policy if exists blocked_senders_select on public.blocked_senders;
create policy blocked_senders_select on public.blocked_senders for select to authenticated using (true);
drop policy if exists blocked_senders_admin on public.blocked_senders;
create policy blocked_senders_admin on public.blocked_senders for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists blocked_senders_org on public.blocked_senders;
create policy blocked_senders_org on public.blocked_senders as restrictive for all to authenticated
  using (org_id = public.current_org()) with check (org_id = public.current_org());
