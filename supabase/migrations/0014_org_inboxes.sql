-- Each organization can connect its own Gmail inbox through its own Composio account.
-- Server-only (RLS on, no policies): the API key never reaches a browser.
create table if not exists public.org_inboxes (
  org_id                uuid primary key references public.organizations (id) on delete cascade,
  email                 text not null,
  composio_api_key      text not null,
  connected_account_id  text not null,
  composio_user_id      text not null,
  last_internal_date    bigint not null default 0,
  last_synced_at        timestamptz,
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now()
);
alter table public.org_inboxes enable row level security;
