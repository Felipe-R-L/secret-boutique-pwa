#!/usr/bin/env bash
# Aplica as migrations de supabase/*.sql no Supabase LOCAL, na ordem que
# reconstrói o schema atual. Idempotente: cada arquivo aplicado fica anotado em
# seed_meta.applied_migrations e não roda de novo (run.sh limpa essa anotação
# junto com o reset do schema public).
#
# Ordem (ver README): os numerados de 001 a 008, depois os dois avulsos
# (migration_order_lifecycle -> migration_inventory) e então 009 a 019.
#  - migration_order_lifecycle (mar/13 22h) vem depois do 008 (mar/13 10h) e
#    precisa de orders (002); o 015+ não dependem dele, mas o painel sim
#    (pickup_code, completed_at, status PREPARING/READY_FOR_PICKUP/COMPLETED).
#  - migration_inventory (mar/28) cria inventory_movements/stock_quantity, que o
#    011 (RLS), o 014 (variant_id + trigger) e o 018 (centavos) alteram.
#  - 009 (mar/29) mexe em order_items (002) e products.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
assert_local

MIGRATIONS=(
  001_create_products_table.sql
  002_phase1_schema_update.sql
  003_add_store_categories.sql
  004_storage_products_bucket.sql
  005_fix_admin_rls_recursion.sql
  006_add_curatorship_and_anonymous_reviews.sql
  007_reviews_rate_limit_by_ip.sql
  008_products_multi_images_native.sql
  migration_order_lifecycle.sql
  migration_inventory.sql
  009_add_product_variants_json.sql
  010_add_products_is_adult.sql
  011_role_based_rls.sql
  012_push_subscriptions.sql
  013_audit_logs.sql
  014_inventory_variants.sql
  015_home_delivery.sql
  016_pay_in_person.sql
  017_analytics_events.sql
  018_money_in_cents.sql
  019_analytics_search_events.sql
)

# Confere que nenhuma migration nova ficou de fora da lista.
for f in "$MIGRATIONS_DIR"/*.sql; do
  name=$(basename "$f")
  [[ " ${MIGRATIONS[*]} " == *" $name "* ]] || die "migration $name não está na lista ordenada do schema.sh"
done

psqlq <<'SQL'
create schema if not exists seed_meta;
revoke all on schema seed_meta from public;
create table if not exists seed_meta.applied_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
SQL

pre_hook() {
  case "$1" in
    migration_order_lifecycle.sql)
      # Faz ALTER PUBLICATION supabase_realtime ADD TABLE orders, que falha se a
      # publicação não existir (realtime desligado) ou se orders já estiver nela.
      psqlq <<'SQL'
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime drop table public.orders;
  end if;
end $$;
SQL
      ;;
  esac
}

for name in "${MIGRATIONS[@]}"; do
  done_already=$(psqlq -Atc "select 1 from seed_meta.applied_migrations where name = '$name'")
  if [[ "$done_already" == "1" ]]; then
    echo "   = $name (já aplicada)"
    continue
  fi
  pre_hook "$name"
  echo "   + $name"
  # search_path explícito: alguns arquivos não qualificam com public.
  if ! out=$( { echo "set search_path = public, extensions;"; cat "$MIGRATIONS_DIR/$name"; } | psqlq 2>&1 ); then
    echo "$out" >&2
    die "falhou ao aplicar $name"
  fi
  grep -v '^$' <<<"$out" | grep -viE '^(NOTICE|WARNING):.*(does not exist, skipping|already exists, skipping)' | sed 's/^/     /' || true
  psqlq -c "insert into seed_meta.applied_migrations(name) values ('$name') on conflict do nothing"
done
log "schema aplicado"
