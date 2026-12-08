# Funções comuns dos scripts de seed. Use com: source "$(dirname "$0")/lib.sh"
# Tudo aqui só aceita o Supabase LOCAL (127.0.0.1:54322 / 127.0.0.1:54321).

SEED_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SEED_DIR/../.." && pwd)"
MIGRATIONS_DIR="$REPO_DIR/supabase"

SEED_DB_HOST="${SEED_DB_HOST:-127.0.0.1}"
SEED_DB_PORT="${SEED_DB_PORT:-54322}"
SEED_API_URL="${SEED_API_URL:-http://127.0.0.1:54321}"

# Não herda PGHOST/PGDATABASE/DATABASE_URL de nenhum .env: só o local.
unset PGHOST PGPORT PGDATABASE PGUSER PGSERVICE DATABASE_URL POSTGRES_URL
export PGPASSWORD=postgres
export PGOPTIONS="-c client_min_messages=warning"

die() { echo "ERRO: $*" >&2; exit 1; }
log() { echo "==> $*"; }

assert_local() {
  [[ "$SEED_DB_HOST" == "127.0.0.1" ]] || die "host do banco precisa ser 127.0.0.1 (veio '$SEED_DB_HOST'). Este seed só roda no Supabase local."
  [[ "$SEED_DB_PORT" == "54322" ]] || die "porta do banco precisa ser 54322 (veio '$SEED_DB_PORT')."
  [[ "$SEED_API_URL" == "http://127.0.0.1:54321" ]] || die "API precisa ser http://127.0.0.1:54321 (veio '$SEED_API_URL')."
  pg_isready -q -h "$SEED_DB_HOST" -p "$SEED_DB_PORT" || die "Postgres local não responde em $SEED_DB_HOST:$SEED_DB_PORT (suba o stack em e2e/local-db)."
  # Confirma que é mesmo um Supabase (schemas auth/storage) e não outro Postgres qualquer.
  local ok
  ok=$(psqlq -Atc "select count(*) from pg_namespace where nspname in ('auth','storage')") || die "não consegui consultar o banco local."
  [[ "$ok" == "2" ]] || die "o banco em $SEED_DB_HOST:$SEED_DB_PORT não parece um Supabase local (faltam schemas auth/storage)."
}

psqlq() {
  psql -X -q -v ON_ERROR_STOP=1 -h "$SEED_DB_HOST" -p "$SEED_DB_PORT" -U postgres -d postgres "$@"
}

# Chaves locais: tenta o `supabase status` do stack de e2e/local-db; se não
# der, usa as chaves de demonstração padrão do Supabase CLI (públicas, só dev).
load_local_keys() {
  local DEFAULT_ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0"
  local DEFAULT_SERVICE="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU"
  if [[ -z "${LOCAL_ANON_KEY:-}" || -z "${LOCAL_SERVICE_ROLE_KEY:-}" ]]; then
    local status=""
    if [[ "${SEED_SKIP_CLI_STATUS:-0}" != "1" ]] && command -v npx >/dev/null; then
      status=$(cd "$REPO_DIR/e2e/local-db" && timeout 90 npx -y supabase@latest status -o env 2>/dev/null || true)
    fi
    local api anon service
    api=$(sed -n 's/^API_URL="\(.*\)"$/\1/p' <<<"$status")
    anon=$(sed -n 's/^ANON_KEY="\(.*\)"$/\1/p' <<<"$status")
    service=$(sed -n 's/^SERVICE_ROLE_KEY="\(.*\)"$/\1/p' <<<"$status")
    if [[ -n "$anon" && -n "$service" && "$api" == "$SEED_API_URL" ]]; then
      LOCAL_ANON_KEY="$anon"; LOCAL_SERVICE_ROLE_KEY="$service"
      log "chaves lidas do 'supabase status' local"
    else
      LOCAL_ANON_KEY="$DEFAULT_ANON"; LOCAL_SERVICE_ROLE_KEY="$DEFAULT_SERVICE"
      log "usando chaves de demonstração padrão do Supabase CLI"
    fi
  fi
  export LOCAL_ANON_KEY LOCAL_SERVICE_ROLE_KEY SEED_API_URL
}
