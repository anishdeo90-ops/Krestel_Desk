-- Kestrel Desk — companies + knowledge base (additive; safe to re-run). Applied 2026-12-15.
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(), name text not null, domain text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index if not exists idx_companies_name on public.companies (lower(name));
drop trigger if exists trg_companies_updated on public.companies;
create trigger trg_companies_updated before update on public.companies for each row execute function public.set_updated_at();
alter table public.contacts add column if not exists company_id uuid references public.companies (id) on delete set null;
alter table public.contacts add column if not exists title text;
alter table public.contacts add column if not exists is_vip boolean not null default false;
create index if not exists idx_contacts_company on public.contacts (company_id);
insert into public.companies (name) select distinct on (lower(trim(company))) trim(company) from public.contacts
  where coalesce(trim(company), '') <> '' on conflict do nothing;
update public.contacts c set company_id = co.id from public.companies co
  where c.company_id is null and coalesce(trim(c.company), '') <> '' and lower(trim(c.company)) = lower(co.name);
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null default '', folder text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  author_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists idx_articles_status on public.articles (status, updated_at desc);
drop trigger if exists trg_articles_updated on public.articles;
create trigger trg_articles_updated before update on public.articles for each row execute function public.set_updated_at();
alter table public.companies enable row level security;
alter table public.articles enable row level security;
drop policy if exists companies_select on public.companies; create policy companies_select on public.companies for select to authenticated using (true);
drop policy if exists companies_insert on public.companies; create policy companies_insert on public.companies for insert to authenticated with check (true);
drop policy if exists companies_update on public.companies; create policy companies_update on public.companies for update to authenticated using (true) with check (true);
drop policy if exists companies_delete on public.companies; create policy companies_delete on public.companies for delete to authenticated using (public.is_admin());
drop policy if exists articles_select on public.articles; create policy articles_select on public.articles for select to authenticated using (true);
drop policy if exists articles_insert on public.articles; create policy articles_insert on public.articles for insert to authenticated with check (true);
drop policy if exists articles_update on public.articles; create policy articles_update on public.articles for update to authenticated using (true) with check (true);
drop policy if exists articles_delete on public.articles; create policy articles_delete on public.articles for delete to authenticated using (public.is_admin());
