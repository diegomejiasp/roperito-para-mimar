-- Auditoría de solo lectura: ejecutar en el SQL Editor de Supabase.
-- No modifica productos, usuarios, permisos ni fotografías.
select 'administradores' as revision,
  coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'email', u.email)), '[]'::jsonb) as resultado
from private.admins a left join auth.users u on u.id = a.user_id
union all
select 'proteccion_tablas', jsonb_agg(jsonb_build_object(
  'tabla', n.nspname || '.' || c.relname, 'rls', c.relrowsecurity))
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where (n.nspname, c.relname) in (('public', 'products'), ('private', 'admins'), ('storage', 'objects'))
union all
select 'politicas_activas', coalesce(jsonb_agg(jsonb_build_object(
  'tabla', schemaname || '.' || tablename, 'nombre', policyname,
  'roles', roles, 'operacion', cmd, 'tipo', permissive,
  'condicion', qual, 'validacion', with_check)), '[]'::jsonb)
from pg_policies
where (schemaname, tablename) in (('public', 'products'), ('private', 'admins'), ('storage', 'objects'))
union all
select 'acceso_administradores', jsonb_agg(jsonb_build_object(
  'rol', r.rolname,
  'uso_schema_privado', has_schema_privilege(r.rolname, 'private', 'USAGE'),
  'leer_admins', has_table_privilege(r.rolname, 'private.admins', 'SELECT'),
  'agregar_admins', has_table_privilege(r.rolname, 'private.admins', 'INSERT'),
  'modificar_admins', has_table_privilege(r.rolname, 'private.admins', 'UPDATE'),
  'eliminar_admins', has_table_privilege(r.rolname, 'private.admins', 'DELETE')))
from pg_roles r where r.rolname in ('anon', 'authenticated')
union all
select 'funciones_publicas_privilegiadas', coalesce(jsonb_agg(jsonb_build_object(
  'funcion', p.oid::regprocedure::text,
  'definicion', pg_get_functiondef(p.oid),
  'ejecuta_anon', has_function_privilege('anon', p.oid, 'EXECUTE'),
  'ejecuta_authenticated', has_function_privilege('authenticated', p.oid, 'EXECUTE'))), '[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef and p.prokind = 'f';
