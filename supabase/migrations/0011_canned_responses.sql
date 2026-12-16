-- Canned responses (Freshdesk's preset replies). Placeholders like {{contact.first_name}} are filled in the composer.
create table if not exists public.canned_responses (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org() references public.organizations (id) on delete cascade,
  title       text not null,
  body        text not null,
  is_default  boolean not null default false,   -- pre-filled when an agent opens Reply
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists idx_canned_org on public.canned_responses (org_id);
alter table public.canned_responses enable row level security;
drop policy if exists canned_select on public.canned_responses;
create policy canned_select on public.canned_responses for select to authenticated using (true);
drop policy if exists canned_write on public.canned_responses;
create policy canned_write on public.canned_responses for all to authenticated using (true) with check (true);
drop policy if exists canned_responses_org on public.canned_responses;
create policy canned_responses_org on public.canned_responses as restrictive for all to authenticated
  using (org_id = public.current_org()) with check (org_id = public.current_org());

-- TRUEREVO's standard reply, as Freshdesk pre-filled it.
insert into public.canned_responses (org_id, title, body, is_default)
select o.id, 'Standard reply', E'Hi {{contact.first_name}},\n\nThank you for writing to TRUEREVO''s helpdesk. We are happy to help.\n\n\n\nRegards,\nTeam TRUEREVO', true
from public.organizations o where o.name ilike 'TRUEREVO%'
and not exists (select 1 from public.canned_responses c where c.org_id = o.id);
