create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id text not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (group_id, name)
);

create table if not exists public.records (
  id bigint generated always as identity primary key,
  group_id text not null,
  member_id uuid not null references public.members(id) on delete cascade,
  record_date date not null,
  status text not null check (status in ('proof', 'rest', 'missing')),
  note text not null default '',
  photo_url text not null default '',
  updated_at timestamptz not null default now(),
  unique (group_id, member_id, record_date)
);

create index if not exists members_group_id_idx on public.members(group_id);
create index if not exists records_group_date_idx on public.records(group_id, record_date);
create index if not exists records_group_member_date_idx on public.records(group_id, member_id, record_date);

alter table public.members enable row level security;
alter table public.records enable row level security;

drop policy if exists "study group members can be read" on public.members;
drop policy if exists "study group members can be inserted" on public.members;
drop policy if exists "study group members can be deleted" on public.members;
drop policy if exists "study group records can be read" on public.records;
drop policy if exists "study group records can be written" on public.records;
drop policy if exists "study group records can be updated" on public.records;
drop policy if exists "study group records can be deleted" on public.records;

create policy "study group members can be read"
on public.members for select
to anon
using (true);

create policy "study group members can be inserted"
on public.members for insert
to anon
with check (true);

create policy "study group members can be deleted"
on public.members for delete
to anon
using (true);

create policy "study group records can be read"
on public.records for select
to anon
using (true);

create policy "study group records can be written"
on public.records for insert
to anon
with check (true);

create policy "study group records can be updated"
on public.records for update
to anon
using (true)
with check (true);

create policy "study group records can be deleted"
on public.records for delete
to anon
using (true);

insert into storage.buckets (id, name, public)
values ('proof-photos', 'proof-photos', true)
on conflict (id) do nothing;

drop policy if exists "proof photos can be read" on storage.objects;
drop policy if exists "proof photos can be uploaded" on storage.objects;
drop policy if exists "proof photos can be updated" on storage.objects;
drop policy if exists "proof photos can be deleted" on storage.objects;

create policy "proof photos can be read"
on storage.objects for select
to anon
using (bucket_id = 'proof-photos');

create policy "proof photos can be uploaded"
on storage.objects for insert
to anon
with check (bucket_id = 'proof-photos');

create policy "proof photos can be updated"
on storage.objects for update
to anon
using (bucket_id = 'proof-photos')
with check (bucket_id = 'proof-photos');

create policy "proof photos can be deleted"
on storage.objects for delete
to anon
using (bucket_id = 'proof-photos');
