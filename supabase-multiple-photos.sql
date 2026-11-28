-- Ejecutar en SQL Editor antes de publicar el nuevo panel. Conserva las fotos actuales.
begin;
alter table public.products add column if not exists image_paths text[] not null default '{}';
alter table public.products add constraint products_image_paths_valid check (
  cardinality(image_paths) <= 8
  and array_position(image_paths, null) is null
  and (cardinality(image_paths) = 0 or array_to_string(image_paths, ',') ~ '^[a-zA-Z0-9-]+\.(jpg|png|webp)(,[a-zA-Z0-9-]+\.(jpg|png|webp))*$')
);
commit;
