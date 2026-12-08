import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { expect, type Page } from "@playwright/test"

/**
 * Helpers do checkout (fluxos 10–17). Seletores por papel/rótulo/texto em
 * português, para sobreviver ao redesign. O checkout hoje vive em /cart
 * (CheckoutForm em 3 etapas); se mudar de rota, ajuste só `openCheckout`.
 */

/** Produtos do seed usados no checkout. Preços em centavos. */
export const P = {
  /** R$ 4,90, 120 un. Abaixo do pedido mínimo do motoboy. */
  condom: {
    id: "a14e12a4-2889-40ff-9210-84c36e69ed43",
    name: "Preservativo Lubrificado",
    path: "/produto/preservativo-lubrificado",
    priceCents: 490,
    category: "Géis e Lubrificantes",
    adult: true,
  },
  /** R$ 24,90, 60 un. Sem variantes. */
  lube: {
    id: "0e97a296-c148-44ff-b1c5-b5c8a8285165",
    name: "Lubrificante Neutro Base Água 100g",
    path: "/produto/lubrificante-neutro-base-agua-100g",
    priceCents: 2490,
    category: "Géis e Lubrificantes",
    adult: true,
  },
  /** R$ 24,90, só 1 un. em estoque (para o erro de estoque no envio). */
  lowStock: {
    id: "055daf09-1539-5710-a5af-639bc40ccae2",
    name: "Sabonete Íntimo Neutro",
    path: "/produto/sabonete-intimo-neutro",
    priceCents: 2490,
    category: "Bem-estar",
    adult: false,
  },
  /** in_stock = false: fica fora do catálogo. */
  soldOut: {
    name: "Pluma para Carícias",
    path: "/produto/pluma-para-caricias",
  },
} as const

export type SeedProduct = (typeof P)["condom" | "lube" | "lowStock"]

export const CART_KEY = "secret-boutique-cart"

export const brl = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100)

/** Regex que casa o valor formatado, tolerando o espaço não separável do Intl. */
export const brlRe = (cents: number) =>
  new RegExp(brl(cents).replace(/\s/g, "\\s").replace(/\$/g, "\\$").replace(/\./g, "\\."))

/** Número de quarto único por teste: o checkout recusa o 3º pedido em aberto do mesmo quarto (anti-trote). */
export function uniqueRoom() {
  return String(10_000 + (Date.now() % 90_000))
}

/** Adiciona pela página do produto (caminho real do usuário). */
export async function addFromProductPage(page: Page, product: { path: string; name: string }, qty = 1) {
  await page.goto(product.path)
  await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible()
  const inc = page.getByRole("button", { name: "Aumentar quantidade" })
  for (let i = 1; i < qty; i++) await inc.click()
  await page.getByRole("main").getByRole("button", { name: /^Pôr na sacola/ }).click()
  await expect(page.getByText("Guardado na sacola").first()).toBeVisible()
}

/**
 * Só para preparar o cenário: grava o carrinho persistido (zustand, sessionStorage)
 * e recarrega. Os fluxos principais usam a UI (addFromProductPage).
 */
export async function seedCart(page: Page, items: Array<{ product: SeedProduct; quantity: number }>) {
  if (!/^https?:/.test(page.url())) await page.goto("/como-funciona")
  const state = {
    state: {
      items: items.map(({ product, quantity }) => ({
        product: {
          id: product.id,
          name: product.name,
          price_cents: product.priceCents,
          description: "",
          category: product.category,
          in_stock: true,
          inStock: true,
          is_adult: product.adult,
        },
        quantity,
      })),
    },
    version: 1,
  }
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [CART_KEY, JSON.stringify(state)] as const)
}

/** Abre o checkout (hoje: /cart) e espera a etapa 1. */
export async function openCheckout(page: Page) {
  await page.goto("/cart")
  await expect(deliveryOption(page, "pickup")).toBeVisible()
}

/** Tela do Pix em erro (sem credenciais do MP): mensagem amigável + saídas. */
export const pixErrorState = (page: Page) => page.getByTestId("pix-error")
export const otherPaymentLink = (page: Page) => page.getByRole("link", { name: "Escolher outra forma de pagamento" })

/** Opções de entrega: rádios (ChoiceCardGroup "Forma de entrega", role=radio + aria-checked). */
export function deliveryOption(page: Page, kind: "pickup" | "room" | "home") {
  const name = { pickup: /Retirar na recepção/i, room: /Entrega no quarto/i, home: /Entrega por motoboy/i }[kind]
  return page.getByRole("radiogroup", { name: "Forma de entrega" }).getByRole("radio", { name })
}

/** Opções de pagamento: rádios (ChoiceCardGroup "Forma de pagamento"). */
export function paymentOption(page: Page, kind: "card" | "cash" | "pix") {
  const name = { card: /Cartão na entrega/i, cash: /Dinheiro na entrega/i, pix: /Pix agora/i }[kind]
  return page.getByRole("radio", { name })
}

/**
 * CTA da etapa ("Continuar para pagamento" na 1, "Revisar pedido" na 2). No celular ele mora no dock (o do formulário só aparece com o
 * teclado aberto); no desktop, no formulário. Só um fica exposto por vez.
 */
export const continueBtn = (page: Page) =>
  page.getByRole("button", { name: /^(Continuar para pagamento|Revisar pedido)$/ })
/** Envio final: "Confirmar pedido · R$ X" (pagar na entrega) ou "Gerar Pix · R$ X". */
export const submitBtn = (page: Page) => page.getByRole("button", { name: /^(Confirmar pedido|Gerar Pix)/i })

/** Resumo de erros da etapa (role=alert) que aparece ao tentar avançar com campo faltando. */
export const stepBlockedAlert = (page: Page) => page.getByRole("alert").filter({ hasText: /^Para continuar/ })

/** Título da etapa atual (h3 que recebe o foco na troca de etapa). */
export const stepHeading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 3, name })

/**
 * Toca em "Continuar" com a etapa incompleta: a etapa não muda, o resumo de
 * erros aparece e o campo com problema fica aria-invalid com a mensagem.
 * (Antes o botão ficava desativado em silêncio.)
 */
export async function expectStepBlocked(page: Page, heading: string | RegExp, missing?: RegExp) {
  await continueBtn(page).click()
  await expect(stepBlockedAlert(page)).toBeVisible()
  if (missing) await expect(stepBlockedAlert(page)).toContainText(missing)
  await expect(stepHeading(page, heading)).toBeVisible()
}

/** Envia e espera a página de sucesso (pagamento na entrega). Devolve o orderId. */
export async function submitAndExpectSuccess(page: Page) {
  await submitBtn(page).click()
  await page.waitForURL(/\/checkout\/success\?orderId=/, { timeout: 20_000 })
  const orderId = new URL(page.url()).searchParams.get("orderId")!
  expect(orderId).toMatch(/^[0-9a-f-]{36}$/)
  return orderId
}

/** Dados do pagador Pix. Sem "Confirme o email" (campo removido, aprovado). */
export async function fillPixPayer(
  page: Page,
  p: { first?: string; last?: string; cpf?: string; phone?: string; email?: string } = {},
) {
  const email = p.email ?? "teste.e2e@example.com"
  await page.getByLabel("Nome", { exact: true }).fill(p.first ?? "Teste")
  await page.getByLabel("Sobrenome", { exact: true }).fill(p.last ?? "E2E")
  await page.getByLabel("CPF", { exact: true }).fill(p.cpf ?? "53937501029")
  if (p.phone !== undefined) await page.getByLabel(/Celular/).fill(p.phone)
  await page.getByLabel("Email", { exact: true }).fill(email)
}

/** Lê a sacola persistida (sessionStorage). */
export async function readCartItems(page: Page) {
  const raw = await page.evaluate((k) => sessionStorage.getItem(k), CART_KEY)
  return ((raw ? JSON.parse(raw).state.items : []) as Array<{ product: { id: string; name: string }; quantity: number }>)
}

/**
 * Cria um pedido Pix pela interface (retirada + Pix) e espera a tela do Pix.
 * Sem credenciais do MP a geração do QR falha; devolve o orderId.
 */
export async function createPixOrderViaUi(page: Page) {
  await openCheckout(page)
  await deliveryOption(page, "pickup").click()
  await continueBtn(page).click()
  await paymentOption(page, "pix").click()
  await fillPixPayer(page)
  await continueBtn(page).click()
  await submitBtn(page).click()
  await page.waitForURL(/\/checkout\/[0-9a-f-]{36}$/, { timeout: 20_000 })
  return page.url().split("/").pop()!
}

/** Status atual do pedido pela API pública que a própria loja usa. */
export async function apiOrderStatus(page: Page, orderId: string) {
  const res = await page.request.get(`/api/orders/${orderId}/status`)
  expect(res.ok()).toBeTruthy()
  return (await res.json()).data as {
    status: string
    pickupCode: string | null
    totalCents: number
    paymentMethod: string
    deliveryMethod: string
    roomNumber: string | null
    cashChangeForCents: number | null
  }
}

/**
 * Altera um pedido CRIADO PELO PRÓPRIO TESTE no Supabase local (simula o que o
 * webhook do Mercado Pago faria). Aborta se o alvo não for 127.0.0.1.
 */
export async function patchOwnOrderLocal(orderId: string, patch: Record<string, unknown>) {
  const env = readFileSync(resolve(process.cwd(), ".env.local"), "utf8")
  const get = (k: string) => env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]?.trim().replace(/^"|"$/g, "")
  const url = process.env.E2E_SUPABASE_URL ?? get("NEXT_PUBLIC_SUPABASE_URL") ?? ""
  const key = process.env.E2E_SERVICE_ROLE_KEY ?? get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`Supabase não é local: ${url}`)
  const res = await fetch(`${url}/rest/v1/orders?id=eq.${orderId}`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(patch),
  })
  if (!res.ok) throw new Error(`PATCH orders falhou: ${res.status} ${await res.text()}`)
}

/**
 * Captura os eventos do /api/track pelo roteamento (pega sendBeacon, que o
 * `collectTrack` das fixtures não enxerga: o corpo Blob do beacon não aparece
 * em request.postData()). Repassa ao servidor e guarda o status da resposta.
 */
export async function captureTrack(page: Page) {
  const events: Array<Record<string, unknown> & { event: string; props?: Record<string, unknown> }> = []
  const statuses: number[] = []
  await page.route("**/api/track", async (route) => {
    const req = route.request()
    if (req.method() === "POST") {
      try {
        const raw = req.postDataBuffer()?.toString("utf8")
        if (raw) events.push(JSON.parse(raw))
      } catch {}
    }
    const res = await route.fetch()
    statuses.push(res.status())
    await route.fulfill({ response: res })
  })
  return { events, statuses }
}
