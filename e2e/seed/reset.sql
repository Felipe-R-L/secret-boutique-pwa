-- Apaga tudo o que o app criou no schema public do banco LOCAL, mantendo o
-- schema em si (dono pg_database_owner) e os default privileges do Supabase.
-- Chamado pelo run.sh só depois de conferir host/porta locais.
do $$
declare r record;
begin
  for r in
    select c.oid::regclass::text as obj, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('v', 'm')
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('drop %s if exists %s cascade',
      case r.relkind when 'v' then 'view' else 'materialized view' end, r.obj);
  end loop;

  for r in
    select c.oid::regclass::text as obj
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'f')
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('drop table if exists %s cascade', r.obj);
  end loop;

  for r in
    select c.oid::regclass::text as obj
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'S'
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('drop sequence if exists %s cascade', r.obj);
  end loop;

  for r in
    select p.oid::regprocedure::text as obj, p.prokind
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('drop %s if exists %s cascade',
      case r.prokind when 'p' then 'procedure' when 'a' then 'aggregate' else 'function' end, r.obj);
  end loop;

  for r in
    select t.oid::regtype::text as obj
    from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype in ('e', 'd', 'c')
      and (t.typtype <> 'c' or (select relkind from pg_class where oid = t.typrelid) = 'c')
      and not exists (select 1 from pg_depend d where d.objid = t.oid and d.deptype = 'e')
  loop
    execute format('drop type if exists %s cascade', r.obj);
  end loop;
end $$;

create schema if not exists seed_meta;
create table if not exists seed_meta.applied_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
truncate seed_meta.applied_migrations;
