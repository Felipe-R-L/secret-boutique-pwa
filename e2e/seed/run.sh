#!/usr/bin/env bash
# Recria do zero os dados do app no Supabase LOCAL:
#   1. confere que o alvo é 127.0.0.1:54322 / 127.0.0.1:54321 (senão aborta)
#   2. apaga tudo do schema public (reset.sql)
#   3. aplica as migrations (schema.sh)
#   4. cria/atualiza admin@example.com e staff@example.com no Auth local
#   5. gera seed.sql + images.json (generate.mjs), desenha e envia as imagens
#   6. aplica seed.sql e confere o estoque esperado
# Idempotente: pode rodar quantas vezes quiser.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

assert_local
load_local_keys

log "reset do schema public (banco local $SEED_DB_HOST:$SEED_DB_PORT)"
psqlq -f "$SEED_DIR/reset.sql"

log "aplicando migrations"
"$SEED_DIR/schema.sh"

log "usuários do Auth local"
SEED_PASSWORD="seed-admin-123"
for email in admin@example.com staff@example.com; do
  uid=$(psqlq -Atc "select id from auth.users where email = '$email'")
  if [[ -z "$uid" ]]; then
    code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$SEED_API_URL/auth/v1/admin/users" \
      -H "apikey: $LOCAL_SERVICE_ROLE_KEY" -H "Authorization: Bearer $LOCAL_SERVICE_ROLE_KEY" \
      -H 'Content-Type: application/json' \
      -d "{\"email\":\"$email\",\"password\":\"$SEED_PASSWORD\",\"email_confirm\":true,\"user_metadata\":{\"seed\":true}}")
    [[ "$code" == "200" || "$code" == "201" ]] || die "não consegui criar $email no Auth local (HTTP $code)"
    echo "   + $email criado"
  else
    code=$(curl -sS -o /dev/null -w '%{http_code}' -X PUT "$SEED_API_URL/auth/v1/admin/users/$uid" \
      -H "apikey: $LOCAL_SERVICE_ROLE_KEY" -H "Authorization: Bearer $LOCAL_SERVICE_ROLE_KEY" \
      -H 'Content-Type: application/json' \
      -d "{\"password\":\"$SEED_PASSWORD\",\"email_confirm\":true}")
    [[ "$code" == "200" ]] || die "não consegui atualizar $email no Auth local (HTTP $code)"
    echo "   = $email já existia (senha redefinida)"
  fi
done

log "gerando seed.sql e images.json"
node "$SEED_DIR/generate.mjs"

log "imagens (ImageMagick -> Storage local)"
command -v magick >/dev/null || die "ImageMagick 7 (magick) não encontrado"
node "$SEED_DIR/images.mjs"

log "aplicando seed.sql (aborta se o estoque final divergir do esperado)"
psqlq -f "$SEED_DIR/seed.sql"

psqlq -Atc "select 'produtos: ' || count(*) || ', pedidos: ' || (select count(*) from orders) || ', avaliações: ' || (select count(*) from reviews) || ', movimentos: ' || (select count(*) from inventory_movements) || ', eventos: ' || (select count(*) from analytics_events) || ', equipe: ' || (select count(*) from admin_users) from products"

log "pronto. Login do painel: admin@example.com / staff@example.com, senha $SEED_PASSWORD"
