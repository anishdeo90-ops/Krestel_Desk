-- Private bucket for files kept from Freshdesk (opened through /api/messages/:id/files/:n with short-lived links).
insert into storage.buckets (id, name, public, file_size_limit) values ('attachments', 'attachments', false, 26214400) on conflict (id) do nothing;
