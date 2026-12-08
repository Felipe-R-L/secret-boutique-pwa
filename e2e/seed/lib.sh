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
# der, lê do .env.local do worktree, mas só se ele apontar para o Supabase local.
# Nenhuma chave fica no repositório.
load_local_keys() {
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
      local envf="$REPO_DIR/.env.local" url
      [[ -f "$envf" ]] || die "sem chaves locais: rode 'npx supabase status -o env' em e2e/local-db ou crie .env.local a partir de e2e/seed/.env.seed.example."
      url=$(sed -n 's/^NEXT_PUBLIC_SUPABASE_URL=//p' "$envf" | tr -d '"')
      [[ "$url" == "$SEED_API_URL" ]] || die ".env.local não aponta para o Supabase local ($SEED_API_URL); recusando usar as chaves dele."
      LOCAL_ANON_KEY=$(sed -n 's/^NEXT_PUBLIC_SUPABASE_ANON_KEY=//p' "$envf" | tr -d '"')
      LOCAL_SERVICE_ROLE_KEY=$(sed -n 's/^SUPABASE_SERVICE_ROLE_KEY=//p' "$envf" | tr -d '"')
      [[ -n "$LOCAL_ANON_KEY" && -n "$LOCAL_SERVICE_ROLE_KEY" ]] || die ".env.local sem NEXT_PUBLIC_SUPABASE_ANON_KEY/SUPABASE_SERVICE_ROLE_KEY."
      log "chaves lidas do .env.local (Supabase local)"
    fi
  fi
  export LOCAL_ANON_KEY LOCAL_SERVICE_ROLE_KEY SEED_API_URL
}
