# Changelog dos testes E2E

Toda mudança em teste ou baseline visual fica registrada aqui: data, arquivo e motivo.
Um teste só pode mudar quando a mudança de comportamento ou de visual é intencional.
Teste não se enfraquece.

## 2026-12-08 · It6 (institucionais, menu, categoria na URL, esqueleto da sacola, 1ª dobra)

### Teste novo: `e2e/tests/vitrine/it6.spec.ts`
- **Menu lateral** (`@mobile-only @small`): tem Loja, Meus Pedidos, Como Funciona, Sobre Nós, Privacidade, WhatsApp e
  Instagram. Os links de contato são iguais aos do rodapé, têm 44px ou mais e registram `whatsapp_click` /
  `instagram_click` com `from: "menu"`. "Privacidade" navega e fecha o menu.
- **Categoria na URL**: a pílula grava `?categoria=<slug>` com replaceState (o `history.length` não muda), recarregar
  mantém o filtro e "Todos" limpa. Convive com `?q=`, e uma categoria que não existe é descartada. Uma categoria
  +18 no link espera a escolha do age gate (`@no-age-preset`).
- **Sacola**: o HTML de `/cart` já traz `data-testid="cart-skeleton"` e o texto de abertura. Depois da hidratação o
  esqueleto some, e a abertura fica com itens e sai com a sacola vazia.
- **Institucionais** (`@small`): `/como-funciona`, `/sobre` e `/privacidade` sem rolagem lateral, sem elemento do
  `main` além da borda, H1 em Fraunces, botões e perguntas do FAQ com 44px ou mais.
- **1ª dobra** (`@small`): o FAB do WhatsApp fica `full` ou `tab` na 1ª tela (antes sumia em 320×568), e a busca e as
  categorias entram na dobra em 320×568, 390×844 e 1440×900.
- **Título do hero** (desktop): o `min-height` reservado é igual ao número de linhas que o título ocupa na Fraunces.

### Teste alterado: `e2e/tests/vitrine/home.spec.ts` › "hero: indicadores e setas…"
- A checagem de `elementFromPoint` no centro do contador agora depende do projeto. No desktop o ponto tem de ser o
  contador, como antes (o card flutuante não o cobre). No celular tem de ser o **card do destaque**, porque o
  contador ficou `pointer-events-none` abaixo de 1024px (m10 da It4: o toque no canto não abria o destaque).
- A mudança é intencional e a asserção não ficou mais fraca: os dois casos têm um único valor aceito.

### Eventos `search` e `category_filter`: sem teste
- Não foram criados. A tabela `analytics_events` tem `CHECK (event IN (...))` (migration
  `supabase/017_analytics_events.sql`), então um nome novo seria aceito pela rota e descartado no insert. Pela regra da
  It6 (sem migration), parei aí. O clique do menu usa os eventos que já existem, com o novo valor `from: "menu"`.

### Baselines visuais atualizadas (`e2e/tests/visual/screens.visual.spec.ts-snapshots/`)
Motivo: restyle intencional das institucionais com a Direção B. Títulos em `text-h1`/`text-h2`, com a ênfase em `<em>`
(itálico vinho). Cartões em `rounded-card` com `shadow-paper` e ícones em arco pastel com traço vinho. Botões do kit,
sem altura ou raio próprios, e o secundário com contorno vinho no lugar do `outline`. Medida de leitura mais estreita
(`max-w-2xl` em Sobre e Privacidade), `px-safe` no `main` e chevron nas perguntas do FAQ. Na página Sobre, o ícone
Sparkles virou Flower2, porque a Direção B tira o Sparkles. O título do Sobre tem quebras fixas, e o do Como funciona
voltou a ter `<br>`: com quebra livre, a troca da fonte mudava o número de linhas (CLS de 0,11 no celular e 0,05 no
desktop). Os textos não mudaram. Regeneradas contra o build de produção em :3100, e a suíte inteira passou antes, com
só estas 8 diferenças:
- `como-funciona-mobile-linux.png`, `como-funciona-mobile-320-linux.png`, `como-funciona-desktop-linux.png`
- `sobre-mobile-linux.png`, `sobre-mobile-320-linux.png`, `sobre-desktop-linux.png`
- `privacidade-mobile-linux.png`, `privacidade-desktop-linux.png`

### Rodada de correção após a crítica It5+It6 (M1, m1, m2)
- **M1, FAB sobre a busca e as pílulas**: o FAB agora evita qualquer controle visível (botão, link, campo, `summary`,
  `[role=button]`), além de `[data-fab-avoid]`. A busca, a fila de pílulas e a fila "Benefícios da loja" do hero
  ganharam `data-fab-avoid`. Parado, ele procura a posição livre mais próxima da padrão (sobe até 200px, desce até
  120px, de 8 em 8px). Sem nenhuma, recolhe na aba de 24px (agora com 44px de altura, também deslocável). Se nem a aba
  couber, espera a próxima parada. Resultado na 1ª tela: inteiro em 360×640/660/700/740, 390×700, 393×727, 412×732,
  390×844 e 430×932; aba em 375×667; escondido em 320×568, 360×600, 375×548/600 e 390×664. Nesses casos não há faixa
  livre na borda direita, e o FAB volta ao rolar. Nenhum controle fica coberto, e a seta "Próximo destaque" também está
  livre em 375×548.
  - Teste novo em `it6.spec.ts` › "o WhatsApp nunca fica sobre um controle da 1ª tela" (`@mobile-only`). Em 360×640,
    375×667, 390×664, 412×732 e 320×568, nenhum controle visível cruza a parte visível do FAB (o retângulo da aba,
    quando recolhido), e nenhum ponto de uma grade de 8px sobre cada controle cai no FAB via `elementFromPoint`.
  - Teste alterado: "WhatsApp aparece na 1ª tela (inteiro ou como aba)…" virou "a busca e as categorias entram na
    dobra; no tamanho padrão o WhatsApp aparece inteiro". Antes aceitava `full|tab` em qualquer altura, inclusive
    320×568, onde a aba encostava na busca (x 296–304), que era justamente o defeito. Agora exige `full` nos celulares
    de 800px de altura ou mais (390×844). Nas telas baixas, a garantia passa a ser o teste novo, que é mais forte (não
    cobrir nada).
- **m1, aba ativa do painel cortada**: `components/admin/admin-nav.tsx` agora rola a fila para um ponto de snap (início
  de uma aba mais o `scroll-padding` de 16px) em que a aba ativa cabe inteira. Antes, o `scrollLeft` calculado caía
  fora de um ponto de snap, e o snap realinhava a fila, cortando a aba de novo.
  - Teste novo em `e2e/tests/admin/mobile.spec.ts` › "painel · aba ativa inteira na tela" (`@small`, roda em 390,
    320 e 1440). Em todas as 9 páginas do painel, a aba `aria-current=page` fica entre as bordas da fila depois que a
    rolagem para.
- **m2, LCP da sacola vazia (2,2 s)**: o parágrafo de abertura do servidor fica nos dois estados, com itens e vazia.
  Mudança de texto intencional: "Confira tudo com calma e escolha como receber. Embalagem discreta, sem cadastro." virou
  "Sem cadastro e em embalagem discreta, do jeito que você preferir receber.", que vale para os dois casos. O estado
  vazio perdeu a descrição ("Escolha com calma. A gente entrega no quarto…"): ela era maior que a abertura e virava o
  LCP na hidratação. Ficaram o título e o botão "Explorar catálogo". Medido no build de produção, 4G + CPU 4×: LCP da
  sacola vazia em 1,14 s (era 2,2 s) em 320, 390 e 1440, sempre o parágrafo do servidor, com CLS ≤ 0,002.
  - Teste alterado em `it6.spec.ts` › sacola: o seletor passou para o texto novo (constante `INTRO`). No caso vazio,
    a expectativa se inverteu: antes exigia que a abertura sumisse; agora exige que ela continue visível e que o título
    do estado vazio tenha área menor que ela, para não roubar o LCP.

## 2026-12-08 · It5 (painel no celular: cabeçalho, Pedidos, Recepção, Dashboard, Cardápio)

### Teste novo
- `admin/mobile.spec.ts` (todos `@small`, rodam também em 320×568):
  - Nenhuma tela do painel rola para o lado (as 9 rotas + Recepção com 1 item e "cobrar na entrega"), comparando o
    `scrollWidth` com a largura real da tela.
  - Cabeçalho compacto: altura total ≤ 120px (barra de 56px + fila de abas de 44px; antes 357–509px no celular),
    título dentro de 64px, as 9 áreas em `<nav aria-label="Seções do painel">`, fila com `overflow-x: auto` e
    `scroll-snap-type` em x, aba atual com `aria-current="page"` e visível ao abrir `/admin/audit` (a última), alvos ≥ 44px.
  - Pedidos: card nomeado pelo cliente (`role=article` com `aria-labelledby`), selo do kit
    (`[data-slot=status-badge]`, `data-status="PAID"`, `data-tone="info"`, texto "Pago — Preparar"), lixeira com nome
    "Excluir pedido de <cliente> (#<id>)", todos os controles do card e dos filtros com ≥ 44×44, campo com rótulo
    "Código de retirada".
  - Recepção: produto com opções tem `aria-haspopup="dialog"` e abre `role=dialog` com o nome do produto, Esc fecha
    sem adicionar; a linha do pedido é um item da lista "Itens do pedido" com grupo "Quantidade de …"; Entrega/Pagamento
    com `aria-pressed`; alvos ≥ 44px no resumo do pedido; atalho "Revisar pedido" no celular leva ao resumo.

### Testes alterados (mudança intencional; nenhuma asserção ficou mais fraca)
- `admin/reception.spec.ts`:
  - `cartLine`: saiu o "div mais interno + botões por posição" (TODO(redesign)); agora usa a lista "Itens do pedido" e
    os botões pelo nome: "Diminuir quantidade de X", "Aumentar quantidade de X", "Remover X".
  - Seletor de variante: o texto "Escolha a variante:" virou um dialog acessível (bottom sheet no celular) nomeado pelo
    produto, com a descrição "Escolha a opção:" (vocabulário único "opção", como na vitrine). O teste espera o
    `role=dialog` aparecer e sumir; a linha da variante é conferida dentro do item da lista.
  - Campos agora com rótulo visível: `getByPlaceholder("Número do quarto" | "Nome do cliente (opcional)" | /Troco para
    quanto/)` → `getByLabel(...)`. Os placeholders viraram exemplos ("Ex.: 21", "Ex.: Ana", "Ex.: 50,00").
- `admin/orders.spec.ts`:
  - Filtros: além do clique, confere `aria-pressed` em "Todos" e no filtro escolhido (o TODO pedia tab/pressed; ficou
    `aria-pressed` num grupo "Filtrar pedidos").
  - Código de retirada: `getByPlaceholder("Ex: A3F7K2")` → `getByLabel("Código de retirada")` (fecha o TODO).
  - Excluir: `getByRole("button").last()` → botão pelo nome "Excluir pedido de <cliente> (#<id curto>)" (fecha o TODO).
  - "admin cancela um pedido": o botão "Cancelar" passa a ser buscado com `exact: true`, porque o nome da lixeira cita
    o cliente e o cliente de teste se chama "Teste E2E Cancelar …" (dava dois botões).
- `visual/screens.visual.spec.ts` › métricas: a máscara `getByRole("list")` passa a ser `main` › list. A fila de abas
  do cabeçalho virou um `<ul>` e ficaria toda mascarada; agora ela aparece na referência (mais cobertura).

### Baselines visuais atualizadas (só `admin-*`)
- `admin-{produtos,estoque,dashboard,metricas,auditoria,cardapio,configuracoes}-{mobile,desktop}`, `admin-configuracoes-mobile-320`.
  Motivo: cabeçalho novo do painel (barra de 56px + fila de abas que rola, aba ativa rosa em vez de preta), e no
  dashboard os cartões de KPI e rankings com tokens (sem gradientes de cor crua); nas métricas, abas de período de 44px.
  `admin-configuracoes-desktop` passava dentro da tolerância de 2% com o cabeçalho antigo; foi regravada de propósito
  (`--update-snapshots=all`) para a referência não guardar o cabeçalho velho.
- Métricas continua com o recorte de 420px no topo: os dados vêm do servidor (relatório calculado com a hora do
  servidor sobre eventos que os próprios E2E gravam), então `page.clock` não os fixa. Ver o relatório da It5.

## 2026-12-08 · It4, 3ª rodada (M1 CLS do hero, m7 contador coberto, m8 "+18" sozinho)
- `vitrine/home.spec.ts` › hero: **verificação nova**, a asserção ficou mais forte. Depois de ir ao destaque 2, o teste
  confere com `document.elementFromPoint` no centro do contador (`data-testid="hero-counter"`) que o próprio contador
  está no topo. Motivo: m7, no desktop (≥1024) o contador ficava inteiro atrás do card flutuante da direita. No
  componente, o contador passou para a fila de controles no desktop e perdeu o `pointer-events-none`, que fazia o
  `elementFromPoint` ignorá-lo. Nenhuma asserção existente mudou.
- Sem mudança de teste: M1 (a fila de controles, com altura fixa de `h-11`, e as setas agora saem no HTML do servidor;
  só os pontos e o contador esperam o modo 18+) e m8 (no age gate, "sem itens +18" fica num span `whitespace-nowrap`; o
  nome acessível continua "Modo discreto · sem itens +18" e os specs com nome exato passam sem alteração).
- `home.spec` com `--repeat-each=5` em mobile e desktop: 20 de 20 passaram.

## 2026-12-07 · It4, rodada de correção após a crítica (M1, m2, m3, m6)

- `vitrine/home.spec.ts` › "hero: indicadores e setas…" (M1, intermitente): contava os pontos antes de o modo
  18+ reidratar (4 destaques livres viravam 8) e procurava "2/4" com a tela em "2/8". Agora espera um item +18
  na grade e uma contagem estável, que bate com o contador "1/N", antes de navegar. As asserções de navegação são
  as mesmas. No componente, pontos e contador só aparecem depois de lido o modo salvo (`useAgeModeHydrated`),
  sem piscar a contagem errada. Validado com `--repeat-each=5` nos 3 projetos.
- `vitrine/age-gate.spec.ts`, `vitrine/gestures-home.spec.ts`: botão do portão "Modo discreto · só itens livres" →
  "Modo discreto · sem itens +18" (m3: "livres" podia ser lido como "grátis"). Seletor por nome exato.
- Sem mudança de teste: nota do hero em pt-BR, "3,9 · 107 avaliações" (m2). Cada ponto do carrossel agora é um
  botão de 24×44 com o ponto visual pequeno no meio (m6). O contador "N/M" foi para o canto do card, para a fila
  setas + pontos caber em 320px.

## 2026-12-07 · It4 (home, categoria, entrega, age gate, cabeçalho, menu, rodapé)

### Teste novo
- `vitrine/gestures-home.spec.ts`:
  - Pílulas de categoria (`@small`): fila com `scroll-snap-type` em x e `overscroll-behavior-x: contain`, 1ª pílula a
    16px ou mais da borda (gesto de voltar do iOS), página sem rolagem lateral, arrasto real no celular e setas no
    desktop, toque filtra e marca `aria-pressed`.
  - Busca: sem acento ("geis" = "géis"), combina com a categoria, `?q=` na URL (replaceState) e mantido ao
    recarregar, contagem em `role=status`, vazio "Nenhum produto encontrado" com "Limpar busca". Com o modo SFW
    (`@no-age-preset`) a busca, inclusive por `/?q=`, nunca mostra item +18.
  - 1ª dobra (só `mobile`, 390×844): o topo do 1º card fica abaixo de 844px, com e sem a faixa "Entregamos no quarto N"
    (`/?quarto=21`).
  - Cabeçalho (`@small`): alvos de 44px, `<nav aria-label="Principal">` no desktop, sem rolagem lateral, e o botão
    "Modo discreto" (`aria-pressed`) liga o mesmo modo SFW (chave `sb-age-mode`); desligar reabre a escolha 18+.
  - Menu lateral (`@mobile-only @small`): arrastar para a esquerda fecha; "Fechar menu" com 44×44.
  - Age gate (`@no-age-preset`): em 844×390 e 568×320 o cartão rola por dentro, cabe na tela, título, botões e link
    ficam alcançáveis e a página de trás não rola; não aparece em `/auth/login` nem em `/admin` (aprovado).

### Testes alterados (mudança intencional)
- `vitrine/category-city.spec.ts`: saiu o `test.fail` de "entrega/[cidade]". Causa do 404: a página tinha
  `dynamicParams = false`; qualquer `revalidatePath("/", "layout")` (avaliação nova em `lib/actions/reviews.ts`,
  produto salvo no admin) expira a tag do layout, o cache em arquivo do `next start` passa a devolver "sem entrada"
  para as cidades e o Next, sem fallback, joga `NoFallbackError` (404) em toda requisição até reiniciar o servidor.
  Por isso o 404 dependia da ordem dos testes (o de avaliações roda antes). Reproduzido: 200 → roda
  `reviews.spec.ts` → 404. Corrigido com `dynamicParams = true` (cidade desconhecida continua 404 pelo `notFound()`).
  Na Vercel o cache de ISR é outro, por isso produção dava 200.
- `vitrine/age-gate.spec.ts`: textos da Direção B. Diálogo "Escolha de catálogo" → nome pelo título "Só para maiores
  de 18."; "…18 anos ou mais…" → "Tenho 18+ · ver tudo"; "Ver apenas produtos livres (SFW)" → "Modo discreto · só
  itens livres". As asserções de comportamento são as mesmas.
- `vitrine/home.spec.ts`: o TODO das pílulas virou asserção: grupo "Filtrar por categoria" e `aria-pressed` em
  "Todos" e na categoria escolhida (teste mais forte).
- `vitrine/product-card.spec.ts`: o rótulo visível do botão sem estoque passa de "Tudo já na sacola" (truncava) para
  "Na sacola" com ícone de check; o nome acessível longo continua igual. Entraram: o selo vira "Você pegou as
  últimas" e um toque real no botão desativado não abre o detalhe rápido (o toque vazava para o link do card).
- `checkout/analytics.spec.ts` › age_gate_choice: o botão passa de "Tenho 18 anos ou mais" para "Tenho 18+ · ver tudo"
  (texto da Direção B). O evento e o payload (`choice: "adult"`) são os mesmos e continuam verificados.
- `vitrine/navigation.spec.ts`: sem mudança (o regex do fechar já aceitava "Fechar menu").

### Baselines visuais atualizadas (só institucionais; nenhuma do painel)
- `como-funciona-{mobile,mobile-320,desktop}`, `sobre-{mobile,mobile-320,desktop}`, `privacidade-{mobile,desktop}`.
  Motivo: cabeçalho novo (faixa do topo numa linha, sem Sparkles; barra de 56px no celular e 72px no desktop; lupa
  e olho do modo discreto). Conferência: com o deslocamento do cabeçalho compensado (−8px no celular, −12px no
  desktop, −24px em 320 com a faixa que antes quebrava em 2 linhas), o conteúdo abaixo bate. Nos celulares com
  baseline da It1 a sobra é < 0,7%; em 320 é a imagem de fundo do hero da página, que acompanha o deslocamento.
  As referências de desktop e de `privacidade-mobile` ainda eram de antes da It1 (Playfair, botão vinho) e só
  passavam porque a diferença ficava abaixo dos 2% de tolerância; a atualização absorve também essa diferença
  antiga de tipografia/token, já aprovada na It1. Nenhum baseline `admin-*` mudou.

## 2026-12-07 · It3, rodada de correção após a crítica (M1, M2, m1–m6)

### Testes alterados
- `support/checkout.ts`: `continueBtn` passa de "Continuar" para `/^(Continuar para pagamento|Revisar pedido)$/`. O CTA
  agora diz o destino (m3). No dock compacto o texto visível é curto ("Continuar"/"Revisar"), mas o nome acessível
  continua o completo.
- `mechanics.spec.ts` › "CTAs do checkout com 48px": também exige os nomes "Continuar para pagamento" (etapa 1) e
  "Revisar pedido" (etapa 2).
- `analytics.spec.ts` › funil: sem mudança. `payment_selected` agora sai no `onValueChange`, uma vez por troca real.
  Cartão → Dinheiro → Cartão continua gerando os dois eventos.

### Testes novos
- `mechanics.spec.ts`: "teclado aberto / tela baixa W×H: CTA do dock inteiro na tela, com o total" (`@small`).
  - Roda em 320×268, 390×500 e 844×390.
  - Foca o CEP e encolhe a altura, como fazem os navegadores que reduzem o layout ao abrir o teclado.
  - O CTA tem que ficar inteiro na tela (`toBeInViewport({ratio: 1})`), terminar antes da borda direita e ter ≥ 48px.
    O total fica ao lado. O mesmo vale para o CTA final "Gerar Pix · R$".
  - Pulado no desktop (lá não há dock). Pega o M1: antes o CTA ia de x 315 a 539.
- `pickup.spec.ts`: "pagar na entrega: se o sucesso não abrir, a sacola já foi esvaziada e não dá para duplicar o
  pedido".
  - Aborta a rota `/checkout/success` depois de confirmar.
  - Ao voltar a /cart: "Sacola vazia", nenhum "Confirmar pedido", e um único pedido CARD em "Meus pedidos".
  - Pega o M2.
- `analytics.spec.ts`: "payment_selected também com as setas do teclado, uma vez por troca, sem duplicar".
  - Clique em Dinheiro → 1 evento.
  - Setas Dinheiro → Pix → Cartão → +2 eventos.
  - Clicar de novo na opção já marcada → nenhum evento.
  - Valida o contrato do payload.
  - Revelou que as setas só moviam o foco sem marcar a opção. O Radix 1.2 detecta a seta num listener do `document`,
    e o foco itinerante chega depois. Corrigido no `ChoiceCardGroup` do kit.

### Baselines
- Nenhuma mudou.

## 2026-12-07 · It3 (sacola, checkout, Pix, sucesso, Meus pedidos)

### Helpers (`e2e/tests/support/checkout.ts`)
- `deliveryOption` / `paymentOption`: de `button` para `radio` (ChoiceCardGroup "Forma de entrega" / "Forma de
  pagamento", com `aria-checked`). Resolve os TODO(redesign).
- `submitBtn`: `/^(Confirmar pedido|Gerar Pix)/i` (o CTA final agora diz a ação e o total, ex.: "Gerar Pix · R$ 24,90").
- `fillPixPayer`: sem "Confirme o email" (campo removido, aprovado).
- Novos: `expectStepBlocked` (toca em Continuar com a etapa incompleta e exige o resumo role=alert "Para continuar,
  confira: …" + a etapa não muda), `stepBlockedAlert`, `stepHeading`, `readCartItems`, `createPixOrderViaUi`,
  `pixErrorState`, `otherPaymentLink`.
- O "Continuar" não fica mais desativado em silêncio: as asserções `toBeDisabled()` viraram `expectStepBlocked` + o
  campo com `aria-invalid="true"` e a mensagem. É mais forte: além de não avançar, confere que a pessoa vê o porquê.

### Testes alterados
- `checkout/pix.spec.ts`
  - Validação: sem o campo de confirmação de e-mail (agora assere que ele NÃO existe); cada campo ganha
    `aria-invalid` + mensagem; o foco vai para o 1º campo com erro; CTA final "Gerar Pix".
  - Erro sem credenciais do MP: antes esperava o título "Pagamento via PIX" e o link "Voltar ao carrinho"; agora
    exige h1 "Pagamento Pix", "Não deu para gerar o Pix" com "carrinho continua salvo", nenhum texto técnico
    (`MELI_|ACCESS_TOKEN|Missing…`), valor e "Pedido #…" visíveis, saídas com 48px, **polling parado** (zero
    consultas de status em 7s) e **sacola intacta** ao tocar "Escolher outra forma de pagamento" (bug antigo: a
    sacola era esvaziada ao criar o pedido Pix). De volta à sacola, exige "Retomar pagamento do pedido #…" e que a
    página não ganhe rolagem lateral (em 320 o botão do aviso alargava a página e tirava o dock da tela).
  - PAID → sucesso: antes o polling seguia em erro; agora o polling para em erro, então o teste toca "Tentar de novo"
    (que consulta o status antes de gerar) e exige o sucesso, o código na região "Código de retirada" e a sacola
    esvaziada (só depois de pago).
  - Pedido do seed: "Aguardando pagamento" + "Voltar ao catálogo" → valor, "Pedido #…", área do Pix ou erro amigável,
    nenhum texto técnico e "Voltar ao catálogo".
  - QR: nome acessível "QR Code do Pix" (kit).
- `checkout/room.spec.ts`
  - Digitado: Continuar desativado → `expectStepBlocked` + "Informe o número do quarto." O diálogo de confirmação
    continua exigido para quarto digitado.
  - QR: o quarto vindo do QR **não** abre mais o diálogo (o QR já confirma); o teste assere que o diálogo não aparece,
    "Entregamos no quarto N" na sacola e na opção, e a dica "identificado pelo QR Code".
- `checkout/pickup.spec.ts`: o código de retirada agora é achado dentro da região nomeada "Código de retirada"
  (resolve o TODO); "Carrinho vazio" → "Sacola vazia, por enquanto."; troco abaixo do total: `toBeDisabled` →
  `aria-invalid` + `expectStepBlocked`, e com o valor certo avança até a revisão.
- `checkout/home-delivery.spec.ts`: a linha do frete é `role=status` (resolve o TODO); os `toBeDisabled` viraram
  `expectStepBlocked` (CEP fora da área, pedido mínimo do motoboy, número faltando, dados do Pix) e o "liberado"
  virou avançar de fato para "Seus dados para o Pix".
- `checkout/stock.spec.ts`: o erro do envio por estoque é procurado como `role=alert` (resolve o TODO) e a sacola já
  mostra "Só 1 disponível" antes do envio.
- `checkout/my-orders.spec.ts`: o cartão é `article` "Pedido #xxxxxxxx" (resolve o TODO); o selo do Pix pendente é o
  `OrderStatusBadge` com `data-status`; "Voltar" é o botão da AppBar; pedido finalizado tem "Ver pedido #…" (href
  `/checkout/success?orderId=…&ver=1`; o `ver=1` evita contar `purchase` de novo ao abrir pelo histórico) e não tem
  "Pagar com Pix".
- `vitrine/cart.spec.ts`: resumo "N item(ns) · R$" agora conta **unidades** (antes contava linhas) e fica em
  `data-testid="bag-summary"`; botões citam o produto ("Aumentar quantidade de X", "Remover X da sacola"); itens
  são `article` "Item: X". Comportamento decidido: o "−" **para em 1** (desativado, resistente a clique forçado) e o
  item sai pelo botão de remover, com "Desfazer". Antes o teste exigia que "−" em 1 removesse. Cross-sell:
  `/^Adicionar .+ ao carrinho$/` → `/^Pôr .+ na sacola$/`. Vazio: "Sacola vazia, por enquanto.".
- `vitrine/cart-bar.spec.ts`: h1 do /cart "Carrinho" → "Sacola".

### Testes novos
- `room.spec.ts`: "o quarto do QR sobrevive a recargas e pode ser esquecido" (`@small`). Bug antigo: o
  RoomParamCapture apagava o `sb-room` em toda carga sem `?quarto=`.
- `pix.spec.ts`: "volta à sacola com um Pix em aberto: oferece 'Retomar pagamento' e não duplica o pedido".
- `my-orders.spec.ts`: "Pix pendente tem 'Pagar com Pix' que leva de volta ao QR do pedido" (`@small`, 48px).
- `stock.spec.ts`: "no /cart o '+' para no estoque e avisa 'Só N disponíveis'" (`@small`).
- `home-delivery.spec.ts`: "etapa 1 já mostra 'só Pix', pedido mínimo e o frete de cada cidade" (`@small`).
- `checkout/mechanics.spec.ts` (novo arquivo, todos `@small`, rodam em 390, 320 e 1440):
  - título da etapa entre a AppBar e o dock e com foco depois de "Continuar" (rolado até o fim antes do toque);
    etapas concluídas clicáveis;
  - CTAs ≥ 48px em todas as etapas (Continuar, Voltar, Confirmar/Gerar Pix com o total);
  - `autocomplete`/`name`/`inputmode`/`enterkeyhint`/`type` dos campos de endereço e do Pix; Enter avança a etapa;
  - total sempre à vista (dock no celular, resumo fixo no desktop) e frete em região `aria-live`.

### Baselines
- Nenhuma baseline visual mudou (o visual.spec cobre só admin e institucionais).

## 2026-12-07 · It2, 2ª rodada de correção (M2b: estoque no "Pôr na sacola" do card)

### Teste novo
- `e2e/tests/vitrine/product-card.spec.ts`: "'Pôr na sacola' do card não passa do estoque" (`@small`, roda em 390,
  320 e 1440). O Estimulador Bichinho tem 2 un. no seed: dois toques põem 2; o botão fica desativado com o texto
  "Tudo já na sacola" e o nome acessível "Tudo já na sacola: <produto>". Um 3º toque forçado não soma, e o carrinho
  termina com 2.
- Nenhum teste existente mudou. O seletor `/^(Pôr .+ na sacola|Ver opções de .+)$/` do teste de selos continua
  casando, porque o card só muda de rótulo quando a sacola já tem o estoque todo.

## 2026-12-07 · It2, rodada de correção após a crítica (Tamanho/Cor, limite de estoque)

### Testes alterados
- `e2e/tests/checkout/stock.spec.ts`
  - "variante esgotada não pode ser adicionada". A Aurora agora mostra dois grupos de rádio, Tamanho e Cor, em vez
    de 12 pílulas "P / Vinho…". O teste segue verificando a padrão marcada (M + Vinho), uma combinação esgotada
    desativada com "esgotado" e resistente a clique forçado (M + Preto), e o CTA liberado ao trocar e voltar. O
    exemplo de esgotada mudou de "P / Rosé" para "Preto com M marcado" porque a disponibilidade da cor depende do
    tamanho escolhido.
  - "quantidade acima do estoque gera erro no envio". Antes chegava a 5 unidades pelo "+" da página; agora o "+"
    para no estoque. O intento continua o mesmo (o servidor recusa no envio, o pedido não é criado e a pessoa fica no
    checkout): a sacola com 5 un. do Sabonete (estoque 1) é montada com `seedCart` (sessionStorage), que simula o
    estoque cair depois de pôr na sacola.

### Testes novos
- `stock.spec.ts`: "Tamanho e Cor: trocar para combinação esgotada escolhe a 1ª cor com estoque…" (`@small`).
  Verifica 4 tamanhos e 3 cores, todos os tamanhos disponíveis, GG levando a cor para Preto (Vinho e Rosé
  desativadas) e o carrinho com o rótulo "GG / Preto".
- `stock.spec.ts`: "CTA da página na 1ª tela com Tamanho e Cor (390px)".
- `stock.spec.ts`: "o '+' para no estoque e avisa 'Só N disponíveis'" (`@small`). P / Vinho (2 un.): o "+" desativa em
  2 e aparece "Só 2 disponíveis". Com 1 na sacola, sobra "Só mais 1 disponível". Com as 2 na sacola, o CTA trava como
  "Tudo já na sacola".
- `quick-view.spec.ts`: "Tamanho e Cor em dois grupos; nenhuma pílula some atrás do rodapé" (`@small`). Cada rádio,
  rolado até a tela, recebe o toque (`elementFromPoint`). GG leva a Preto e o carrinho fica com "GG / Preto".

## 2026-12-07 · It2 (produto: detalhe rápido, página, card, dock, WhatsApp)

Mudanças intencionais de copy/estrutura aprovadas na Direção B e no top 10 de conversão. Nenhuma asserção foi removida;
onde o comportamento antigo deixou de existir, a checagem foi trocada por uma equivalente ou mais forte.

### Teste novo
- `e2e/tests/vitrine/gestures-produto.spec.ts`. Cobre: swipe torto na galeria do sheet troca a foto sem mover o sheet
  (deslocamento < 4px); dedo pousado pausa o autoplay de 5s; voltar do navegador fecha o detalhe e fica na página (sem
  entrada sobrando no histórico); arrastar a alça fecha; CTA do rodapé inteiro na tela e sem nada por cima em 320×568
  (`@small`), 390×844, 844×390 e 1440; girar o tablet mantém o produto aberto; lightbox da página com pinça, toque duplo
  e voltar; barra de compra da página aparece quando o CTA sai da tela e compra; o WhatsApp não intercepta toques nos
  CTAs durante e depois de rolar (elementFromPoint no centro de cada CTA); o toast não cobre o WhatsApp.

### Seletores e textos atualizados
- `support/vitrine.ts`: `cardActions` passa de "Adicionar X ao carrinho" para "Pôr X na sacola"; `cartBar` de
  "Ver carrinho · N itens" para "Ver sacola · N itens"; `addedToast` de "Adicionado ao carrinho" para "Guardado na
  sacola"; `openQuickViewFromCard` clica no link com o nome do produto dentro do `article` (o card deixou de ser
  role=button); `addFromProductPage` usa o CTA dentro do `<main>`. Novo helper `productPageCta` (o dock repete a ação
  fora do `<main>`). **`robustClick` removido**: todos os usos viraram clique comum. O CTA do sheet não sai mais da tela
  e o WhatsApp não fica por cima dos botões, então o clique real passa.
- `support/checkout.ts` (`addFromProductPage`): o botão agora é "Pôr na sacola", escopado ao `<main>`, e o toast é
  "Guardado na sacola".
- `vitrine/home.spec.ts`, `vitrine/age-gate.spec.ts`: o nome do botão do card muda para `Pôr <produto> na sacola`. As
  mesmas asserções de visível e de contagem 0 continuam.
- `vitrine/product-card.spec.ts`: títulos e nomes "Pôr na sacola". O teste de selo e nota agora procura em
  `article`s. A nota virou `Rating` (role=img, "Nota 4,5 de 5, N avaliações"), mais forte que o texto "4.5 (N)". Também
  passou a conferir que o card tem nome acessível curto (só o nome do produto).
- `vitrine/cart-bar.spec.ts`: o toast "Ver Carrinho" virou o link "Ver sacola". "Continuar Comprando" virou o botão
  "Fechar aviso" (a asserção continua: o toast some e a página fica). Os cliques são comuns.
- `vitrine/quick-view.spec.ts`:
  - Galeria: as miniaturas (desktop) e os pontos (celular) são "Ver foto N de M" e ganharam checagem de
    `aria-current`.
  - As setas passam a "Próxima foto" e "Foto anterior", em pt-BR. Sem loop, então na 1ª foto o "anterior" fica
    desativado. Só aparecem com mouse; no toque, o swipe é coberto pelo spec novo.
  - O botão fechar é exatamente "Fechar produto".
  - Variação pré-selecionada (aprovado). A checagem "sem variante o CTA fica desativado" virou "a 1ª com estoque já
    vem marcada e o CTA compra". A esgotada é um rádio desativado com "esgotado" escrito, em vez de "clicar e ver
    Sem estoque".
  - O "−" em 1 fica desativado. Antes era um clique sem efeito.
  - "Produtos Relacionados" rola até a seção antes de checar.
- `vitrine/product-page.spec.ts`:
  - A foto principal passa de `name: <produto>` para `<produto> - imagem 1`. Vale nos dois testes (visível no modo
    18+; 0 no SFW borrado).
  - Miniaturas e pontos "Ver foto N de M" dentro da região "Fotos de <produto>", com `aria-current`.
  - Variação pré-selecionada e esgotada desativada, como no quick-view. O "−" em 1 fica desativado.
- `vitrine/reviews.spec.ts`: o detalhe rápido do desktop não tem mais abas. As avaliações ficam no corpo, como no
  celular, então o clique na aba "Avaliações" saiu. As 3 asserções de conteúdo continuam.
- `checkout/stock.spec.ts`:
  - Produto esgotado: as checagens de contagem 0 usam "Pôr na sacola". Entrou também uma checagem de que a grade
    carregou, para o 0 não passar vazio.
  - Variante esgotada: a padrão com estoque (M / Vinho) vem marcada. P / Rosé é um rádio desativado com "esgotado";
    nem um clique forçado a marca. Trocar de variação e voltar mantém o CTA liberado.

### Baselines visuais
- Nenhuma atualizada. `admin-metricas-desktop` oscila conforme os dados de analytics acumulados no banco, não
  conforme o código, e falhou aqui com 4% a 8% de diferença. Os cards de diagnóstico são mascarados, mas mudam de
  altura quando o texto muda de faixa. A legenda do gráfico ganha "Mostrando os N mais recentes de M" quando os
  visitantes passam do limite, e aí a máscara de dígitos cobre a linha. As duas coisas mudam com os eventos que os
  próprios E2E gravam e com o `now()` do seed. Nada do painel foi alterado nesta iteração. Sugestão para a It5:
  mascarar a legenda e os cards por região fixa, ou congelar a data no teste.

## 2026-12-07 · It1 (fundação), rodada de correção após a crítica

### Teste novo
- `e2e/tests/kit/toaster.spec.ts` (`@small`, roda em 320, 390 e 1440). Garante que o toast com ação fica dentro da
  viewport, com 16px de cada lado no celular; que a página não ganha largura com o toast aberto (antes ia de 320 para 357);
  e que a ação "Desfazer" tem pelo menos 44px de área de toque. Cobre o item #4 da crítica.

### Testes que não mudaram
- `e2e/tests/kit/gestures.spec.ts:92` ("Esc fecha e o foco fica preso dentro do sheet"). Agora passa no mobile.
  A correção foi no componente: `autoFocus` no vaul, em `components/ui/responsive-sheet.tsx`.

### Baselines visuais atualizadas (`e2e/tests/visual/screens.visual.spec.ts-snapshots/`)
Motivo comum: mudanças intencionais de token e de tipografia da Direção B. Fraunces entra nos títulos, com ênfase em
itálico vinho; Inter vai para o corpo; o primário passa a ser rosa com rótulo vinho; botões e campos ficam com 44px; e
font-mono passa a ser a mono do sistema. Classificação do crítico: "update-baseline", sem overflow.
- `como-funciona-mobile-linux.png`, `como-funciona-mobile-320-linux.png`
- `sobre-mobile-linux.png`, `sobre-mobile-320-linux.png`
- `admin-configuracoes-mobile-linux.png`, `admin-configuracoes-mobile-320-linux.png`, `admin-configuracoes-desktop-linux.png`
- `admin-estoque-mobile-linux.png`, `admin-estoque-desktop-linux.png`
- `admin-metricas-mobile-linux.png`, `admin-metricas-desktop-linux.png`
- `admin-auditoria-mobile-linux.png`, `admin-auditoria-desktop-linux.png`
- `admin-dashboard-mobile-linux.png`. Só a tipografia mudou. O overflow de 464px é anterior a esta iteração (H-18, It5).
- `admin-cardapio-mobile-linux.png`, `admin-cardapio-desktop-linux.png`. Só a barra de ferramentas mudou. A folha
  impressa é idêntica, descontado o deslocamento de 4px.
- `admin-produtos-mobile-linux.png`. Só foi atualizada depois de corrigida a regressão #6: o cabeçalho de produtos agora
  quebra linha e usa `size="sm"`, e a página já não passa de 390px. O baseline desktop (1440) continuou batendo e não foi
  alterado.

## 2026-12-07 — visual/admin-metricas (orquestrador)
- `screens.visual.spec.ts` › métricas: a referência passou a cobrir só a faixa superior (clip de 420px: cabeçalho, período, filtros). A altura dos cards de diagnóstico e a legenda do gráfico dependem dos eventos que os próprios E2E gravam e quebravam o teste de forma intermitente (diagnóstico do worker e do crítico da It2). Baselines mobile e desktop regeneradas.

## 2026-12-07 — kit/gestures › toque duplo (orquestrador)
- O 2º toque duplo (voltar a 1×) falhou 1 vez sob a suíte inteira: o intervalo real entre os taps do Playwright passou da janela de 300 ms. O gesto de volta agora é repetido com `toPass` (até 8 s). A asserção continua a mesma (escala 1 depois do toque duplo); só o tempo do gesto sintético ficou tolerante.

## 2026-12-08 — painel: Sair, Voltar para a loja e confirmação ao excluir produto
- `admin/auth.spec.ts` › "botão Sair encerra a sessão": saiu de `test.fixme`, porque o painel agora tem o botão Sair (server action `signOutAdmin` com escopo local).
- `admin/auth.spec.ts` › "Voltar para a loja leva à vitrine com rótulo visível": teste novo. No celular o atalho mostrava só o ícone; agora mostra "Loja" (e "Voltar para a loja" do `sm` para cima).
- `admin/smoke.spec.ts` › excluir produto: deixa de esperar a exclusão imediata. Agora confere o diálogo "Excluir produto?", testa que "Voltar" mantém o produto e só então confirma.
- Baselines `admin-*` (15) regeneradas com `--update-snapshots=all`. Só a barra do topo mudou (Loja e Sair com rótulo); a diferença ficava abaixo dos 2% de tolerância, mas a referência passa a mostrar o cabeçalho atual.
