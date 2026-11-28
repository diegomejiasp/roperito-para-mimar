-- Ejecutar una sola vez en un proyecto nuevo. Crear primero la cuenta de Jacky en Authentication.
-- El UUID corresponde a la cuenta administradora creada para Jacky.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table private.admins enable row level security;
insert into private.admins (user_id) values ('5dc0001b-08ef-495e-9e62-d316264a8075');
create function public.is_store_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to authenticated;
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  size text not null check (char_length(trim(size)) between 1 and 80),
  category text not null check (category in ('bebé', 'niños', 'adultos')),
  price integer not null check (price between 0 and 100000000),
  image_path text check (image_path ~ '^[a-zA-Z0-9-]+\.(jpg|png|webp)$'),
  created_at timestamptz not null default now()
);
alter table public.products enable row level security;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
create policy "read products" on public.products for select to anon, authenticated using (true);
create policy "admin insert" on public.products for insert to authenticated with check ((select public.is_store_admin()));
create policy "admin update" on public.products for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
create policy "admin delete" on public.products for delete to authenticated using ((select public.is_store_admin()));
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy "admin upload" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and (select public.is_store_admin()));
create policy "admin read images" on storage.objects for select to authenticated using (bucket_id = 'product-images' and (select public.is_store_admin()));
create policy "admin delete images" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and (select public.is_store_admin()));
