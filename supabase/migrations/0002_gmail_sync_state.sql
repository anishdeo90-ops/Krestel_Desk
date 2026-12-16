-- =====================================================================
-- Gmail ingestion checkpoint (Milestone 3)
-- Single-row table tracking how far the inbox poller has synced.
-- last_internal_date = epoch milliseconds of the newest email processed.
-- Only the service_role (ingestion backend) touches this table.
-- =====================================================================

create table if not exists public.gmail_sync_state (
  id                 integer primary key default 1,
  last_internal_date bigint not null default 0,
  last_history_id    text,
  last_synced_at     timestamptz,
  constraint gmail_sync_singleton check (id = 1)
);

alter table public.gmail_sync_state enable row level security;
-- No policies: only the service_role (which bypasses RLS) may read/write.

-- Seed the singleton row with the checkpoint set to "now", so ONLY email
-- that arrives after this migration becomes tickets (no backfill).
insert into public.gmail_sync_state (id, last_internal_date, last_synced_at)
values (1, (extract(epoch from now()) * 1000)::bigint, now())
on conflict (id) do nothing;
