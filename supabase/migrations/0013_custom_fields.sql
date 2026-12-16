-- Custom ticket fields: each organization defines its own (e.g. Employee ID, Department), shown on tickets and usable as filters.
create table if not exists public.ticket_fields (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org() references public.organizations (id) on delete cascade,
  label       text not null,
  kind        text not null check (kind in ('text', 'dropdown', 'number', 'date', 'checkbox')),
  options     text[] not null default '{}',   -- dropdown choices
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create unique index if not exists idx_ticket_fields_org_label on public.ticket_fields (org_id, lower(label));
alter table public.ticket_fields enable row level security;
drop policy if exists ticket_fields_select on public.ticket_fields;
create policy ticket_fields_select on public.ticket_fields for select to authenticated using (true);
drop policy if exists ticket_fields_admin on public.ticket_fields;
create policy ticket_fields_admin on public.ticket_fields for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists ticket_fields_org on public.ticket_fields;
create policy ticket_fields_org on public.ticket_fields as restrictive for all to authenticated
  using (org_id = public.current_org()) with check (org_id = public.current_org());

-- Values live on the ticket, keyed by field id.
alter table public.tickets add column if not exists custom jsonb not null default '{}';
create index if not exists idx_tickets_custom on public.tickets using gin (custom);
