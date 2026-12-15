alter table public.inventory add column sheet_qty integer, add column sheet_date date;
create table public.product_photos(
 sku text primary key references public.products(sku) on delete cascade,
 jpeg text not null check(length(jpeg) between 12 and 240000 and jpeg like '/9j/%' and jpeg ~ '^[A-Za-z0-9+/]+=*$'),
 changed_at timestamptz not null default now()
);
alter table public.product_photos enable row level security;
revoke all on public.product_photos from public, anon, authenticated;
grant select,insert,update,delete on public.product_photos to authenticated;
create policy photo_read on public.product_photos for select to authenticated using ((select sv_private.allowed()));
create policy photo_add on public.product_photos for insert to authenticated with check ((select sv_private.allowed(null,array['admin'])));
create policy photo_change on public.product_photos for update to authenticated using ((select sv_private.allowed(null,array['admin']))) with check ((select sv_private.allowed(null,array['admin'])));
create policy photo_remove on public.product_photos for delete to authenticated using ((select sv_private.allowed(null,array['admin'])));
