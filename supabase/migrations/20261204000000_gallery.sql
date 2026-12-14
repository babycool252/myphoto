begin;
create table public.gallery_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.gallery_admins enable row level security;
revoke all on public.gallery_admins from public, anon, authenticated;

create function public.is_gallery_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select from public.gallery_admins where user_id = auth.uid()) $$;
revoke all on function public.is_gallery_admin() from public, anon;
grant execute on function public.is_gallery_admin() to authenticated;

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 250),
  category text not null default '其他',
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  status text not null default 'draft' check (status in ('draft','published','hidden')),
  legacy_url text unique,
  storage_key text unique,
  check (num_nonnulls(legacy_url, storage_key) = 1),
  check (legacy_url ~ '^images/atelier-[0-9]{4}[.]webp$'),
  check (storage_key = id::text || '/full.webp')
);
create index photos_display on public.photos(status, sort_order, id);
alter table public.photos enable row level security;
revoke all on public.photos from public, anon, authenticated;
grant select on public.photos to anon, authenticated;
grant insert, update on public.photos to authenticated;
grant all on public.photos to service_role;
create policy published on public.photos for select to anon, authenticated
  using (status = 'published');
create policy administrators on public.photos for all to authenticated
  using ((select public.is_gallery_admin())) with check ((select public.is_gallery_admin()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('gallery-images','gallery-images',true,4194304,array['image/webp']);
create policy gallery_upload on storage.objects for insert to authenticated
with check (bucket_id = 'gallery-images' and (select public.is_gallery_admin())
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(full|thumb)[.]webp$');
commit;
