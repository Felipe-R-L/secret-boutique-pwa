# Seed local da Secret Boutique

Monta no Supabase **local** (`e2e/local-db`) uma loja parecida com a que os clientes veem: 66 produtos em 9 categorias, com fotos geradas, variantes, estoque, avaliações, pedidos em todos os status, equipe (admin e staff) e eventos de analytics. Os dados são inventados. Nada aqui lê o `.env` da pasta principal nem conecta na produção.

## Como rodar

```bash
# com o stack de e2e/local-db já de pé (Postgres 127.0.0.1:54322, API 127.0.0.1:54321)
e2e/seed/run.sh
```

O `run.sh` pode ser rodado quantas vezes quiser. Ele aborta se o alvo não for `127.0.0.1:54322` / `http://127.0.0.1:54321` ou se o banco não tiver os schemas `auth` e `storage`. Na ordem, ele:

1. apaga tudo do schema `public` (`reset.sql`; o schema e os grants do Supabase ficam);
2. aplica as migrations (`schema.sh`);
3. cria ou atualiza `admin@example.com` e `staff@example.com` no Auth local, pela API admin;
4. gera `seed.sql` e `images.json` (`generate.mjs`, determinístico, semente fixa);
5. desenha as imagens com ImageMagick e envia ao bucket `products` (`images.mjs`);
6. aplica `seed.sql`, que confere o estoque final e desfaz tudo se algo não bater.

Requisitos: `psql`, `pg_isready`, `node` 20+, `curl` e ImageMagick 7 (`magick`). Para não chamar o `npx supabase status` e usar direto as chaves padrão de demonstração, rode com `SEED_SKIP_CLI_STATUS=1`.

## Rodar o app contra o banco local

```bash
cp e2e/seed/.env.seed.example .env.local
pnpm dev
```

As imagens ficam em `http://127.0.0.1:54321/storage/v1/object/public/products/seed/...`. O `next.config.mjs` só libera `https://**.supabase.co` no `next/image`, então em dev ele vai **precisar** de:

```js
images: {
  remotePatterns: [
    { protocol: "https", hostname: "**.supabase.co" },
    { protocol: "http", hostname: "127.0.0.1", port: "54321" }, // só dev
  ],
  dangerouslyAllowLocalIP: true, // Next 16 bloqueia otimizar imagem de IP local; só dev
},
```

(O seed não altera o `next.config.mjs`.) O CSP em modo Report-Only também não lista `127.0.0.1:54321` em `img-src` e `connect-src`. Ele só gera aviso no console, sem bloquear nada.

## Credenciais de teste

| Uso | Valor |
| --- | --- |
| Painel ADMIN | `admin@example.com` / `seed-admin-123` |
| Painel STAFF | `staff@example.com` / `seed-admin-123` |
| CPF para o checkout Pix | `53937501029` (válido e fictício; também aparece no topo do `seed.sql`) |
| Clientes dos pedidos | `Cliente Teste NN`, `cliente.testeNN@example.com` |

## Ordem das migrations

`001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → migration_order_lifecycle → migration_inventory → 009 → 010 → … → 018`

A ordem saiu do `git log --follow` (data de criação de cada arquivo) e das dependências entre eles:

- `migration_order_lifecycle` (13/03, à noite) vem depois do 008 (13/03, de manhã) e precisa de `orders` (002).
- `migration_inventory` (28/03) cria `inventory_movements` e `stock_quantity`. O 011 (RLS), o 014 (variante e trigger) e o 018 (centavos) dependem dela.
- O 009 (29/03) vem depois dela e altera `order_items`.

O `schema.sh` anota em `seed_meta.applied_migrations` o que já aplicou e falha se aparecer uma migration nova fora da lista.

Contornos aplicados só no script (os arquivos de `supabase/` não foram editados):

- `migration_order_lifecycle` faz `ALTER PUBLICATION supabase_realtime ADD TABLE orders`, que não é idempotente. Antes dela, o script cria a publicação se não existir e tira `orders` dela se já estiver lá.
- O 001 cria policies sem `DROP ... IF EXISTS` e insere 10 produtos de exemplo com fotos do Unsplash. Por isso o `run.sh` reseta o `public` antes, e o `seed.sql` faz `TRUNCATE` desses produtos.
- Bucket e policies de storage (004/005) funcionaram com o usuário `postgres` local, sem contorno.

## O que tem no seed

- **Vitrine:** hero e ordem das 9 categorias em `store_settings`.
- **Produtos:**
  - Preços de R$ 4,90 a R$ 899,90, sempre em centavos.
  - 19 produtos livres (`is_adult = false`), 13 em destaque.
  - Nomes curtos ("Chá") e de 130 caracteres, um nome com acentos (`oleo-sensual-pessego-maca-verde`) e dois "Venda de Cetim" para testar a colisão de slug.
  - Descrições com quebras de linha, specs com chave longa e curadoria longa.
  - 4 produtos sem imagem (placeholder) e 23 sem avaliação.
  - Os IDs de `lib/room-kits.ts` existem, então o cardápio impresso funciona.
- **Variantes:**
  - Tamanho, cor, sabor, volume e fragrância.
  - Algumas têm preço diferente e algumas estão esgotadas.
  - O "Conjunto de Renda Aurora" tem 12 opções.
  - Algumas variantes têm foto própria.
- **Estoque:** produtos com 0, 1, 2, 3 e muitas unidades. Os movimentos (entrada com nota e custo, avaria, ajuste e venda de balcão) passam pelo trigger `update_product_stock`. As vendas confirmadas descontam o estoque como o app faz.
- **Pedidos:** 24 pedidos.
  - Status: PENDING, PAID, PREPARING, READY_FOR_PICKUP, COMPLETED, CANCELLED e EXPIRED.
  - Pagamento: PIX, CARD e CASH (com troco).
  - Entrega: quarto, retirada e domicílio nas 3 cidades, com frete e frete grátis.
  - Canais SITE e RECEPTION.
  - Pix pendente fica sem `mercadopago_order_id`, para o app não chamar a API do Mercado Pago.
- **Avaliações:** 114 anônimas com notas de 1 a 5 e textos curtos, longos ou vazios. Não existe coluna de aprovação, então todas são públicas.
- **Analytics e auditoria:** cerca de 640 eventos sintéticos de 90 visitantes nos últimos 14 dias e 5 linhas de `audit_logs`.
- **Imagens:** 119 imagens em JPEG e WebP, nas proporções 1:1, 4:5, 3:4, 16:9 e 1:2 e em 300 px. Cada uma tem no máximo cerca de 35 KB. O cache fica em `e2e/seed/.cache/` (ignorado pelo git).

As datas são relativas a `now()`, para o painel sempre ter pedidos de hoje e da semana.

## Arquivos

| Arquivo | Para quê |
| --- | --- |
| `run.sh` | executa tudo |
| `lib.sh` | trava de host local, `psql` e chaves locais |
| `reset.sql` | limpa o `public` |
| `schema.sh` | aplica as migrations em ordem |
| `catalog-data.mjs` | catálogo fictício (edite aqui) |
| `generate.mjs` | gera `seed.sql` e `images.json` |
| `images.mjs` | desenha (`magick`) e envia as imagens |
| `.env.seed.example` | variáveis do app para o banco local |
