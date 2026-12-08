/**
 * Apoio dos testes do painel: login, preparo de dados via API REST do
 * Supabase LOCAL (service role das chaves de demonstração) e utilidades.
 *
 * O preparo direto no banco existe só para estados que o painel não consegue
 * criar sem o Mercado Pago (ex.: pedido de retirada PAGO, pronto para
 * retirada). Tudo o que é criado aqui tem "Teste E2E" no nome e é apagado
 * pelo próprio teste. Nunca toca nos pedidos do seed que outros testes usam.
 */
import fs from "node:fs"
import path from "node:path"
import { expect, type Page } from "@playwright/test"
import { SEED, login } from "./fixtures"

function readEnvLocal(): Record<string, string> {
  const file = path.resolve(__dirname, "../../../.env.local")
  const out: Record<string, string> = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "")
  }
  return out
}

const env = { ...readEnvLocal(), ...process.env } as Record<string, string | undefined>
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? "http://127.0.0.1:54321"
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY ?? ""

function assertLocal() {
  const host = new URL(SUPABASE_URL).hostname
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Recusado: Supabase não é local (${SUPABASE_URL})`)
  }
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente no .env.local do worktree")
}

async function rest<T = unknown>(method: string, pathAndQuery: string, body?: unknown): Promise<T> {
  assertLocal()
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
    method,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`Supabase ${method} ${pathAndQuery}: ${res.status} ${text}`)
  return (text ? JSON.parse(text) : null) as T
}

export const ADMIN = SEED.admin
export const STAFF = SEED.staff

/** Pedidos do seed que outros testes usam: nunca alterar. */
export const PROTECTED_ORDER_IDS = [SEED.readyOrderId, SEED.pendingPixOrderId]

export function uniq(label: string) {
  return `Teste E2E ${label} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
}

/** Código de retirada aleatório (6 caracteres, como o do app). */
export function randomPickupCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  let code = ""
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)]
  return code
}

type ProductRow = { id: string; name: string; price_cents: number; stock_quantity: number }

export async function findProduct(name: string): Promise<ProductRow> {
  const rows = await rest<ProductRow[]>(
    "GET",
    `products?select=id,name,price_cents,stock_quantity&name=eq.${encodeURIComponent(name)}`,
  )
  if (!rows[0]) throw new Error(`Produto do seed não encontrado: ${name}`)
  return rows[0]
}

export type SeedOrderInput = {
  customerName: string
  status: "PENDING" | "PAID" | "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED"
  deliveryMethod: "MOTEL_PICKUP" | "ROOM_DELIVERY"
  paymentMethod?: "PIX" | "CARD" | "CASH"
  roomNumber?: string
  pickupCode?: string
  /** Itens; se vazio, entra 1 "Preservativo Lubrificado". */
  items?: Array<{ productName: string; quantity: number }>
}

/** Cria um pedido de teste direto no banco local e devolve o id. */
export async function createTestOrder(input: SeedOrderInput): Promise<{ id: string; totalCents: number }> {
  const items = input.items?.length ? input.items : [{ productName: "Preservativo Lubrificado", quantity: 1 }]
  const resolved = await Promise.all(
    items.map(async (item) => ({ ...item, product: await findProduct(item.productName) })),
  )
  const totalCents = resolved.reduce((sum, i) => sum + i.product.price_cents * i.quantity, 0)
  const [order] = await rest<Array<{ id: string }>>("POST", "orders", {
    customer_name: input.customerName,
    customer_email: null,
    delivery_method: input.deliveryMethod,
    room_number: input.deliveryMethod === "ROOM_DELIVERY" ? (input.roomNumber ?? "21") : null,
    payment_method: input.paymentMethod ?? "PIX",
    status: input.status,
    total_cents: totalCents,
    pickup_code: input.pickupCode ?? null,
    channel: "RECEPTION",
  })
  await rest("POST", "order_items", resolved.map((i) => ({
    order_id: order.id,
    product_id: i.product.id,
    quantity: i.quantity,
    unit_price_cents: i.product.price_cents,
  })))
  return { id: order.id, totalCents }
}

export async function getOrder(id: string) {
  const rows = await rest<Array<{ id: string; status: string; payment_method: string }>>(
    "GET",
    `orders?select=id,status,payment_method&id=eq.${id}`,
  )
  return rows[0] ?? null
}

export async function findOrdersByCustomer(customerName: string) {
  return rest<Array<{ id: string; status: string; pickup_code: string | null; total_cents: number }>>(
    "GET",
    `orders?select=id,status,pickup_code,total_cents&customer_name=eq.${encodeURIComponent(customerName)}`,
  )
}

/** Limpeza: apaga pedidos de teste (recusa os protegidos do seed). */
export async function deleteTestOrders(ids: string[]) {
  const safe = ids.filter((id) => id && !PROTECTED_ORDER_IDS.includes(id as never))
  if (!safe.length) return
  const list = safe.join(",")
  await rest("DELETE", `order_items?order_id=in.(${list})`)
  await rest("DELETE", `orders?id=in.(${list})`)
}

/** Limpeza: apaga produtos de teste pelo prefixo "Teste E2E". */
export async function deleteTestProductsByName(name: string) {
  if (!name.startsWith("Teste E2E")) throw new Error("Só apaga produtos de teste")
  await rest("DELETE", `products?name=eq.${encodeURIComponent(name)}`)
}

export async function loginAs(page: Page, who: "admin" | "staff") {
  await login(page, who === "admin" ? ADMIN : STAFF)
}

/** Card de um pedido na lista (cada pedido é um <article>). */
export function orderCard(page: Page, customerName: string) {
  return page.getByRole("article").filter({ hasText: customerName })
}

/** "R$ 1.234,56" → 123456 (centavos). */
export function brlToCents(text: string): number {
  const m = text.replace(/ /g, " ").match(/R\$\s*([\d.]+,\d{2})/)
  if (!m) throw new Error(`Sem valor em reais: ${text}`)
  return Number(m[1].replace(/\./g, "").replace(",", ""))
}

/** 123456 → regex que casa "R$ 1.234,56" com espaço normal ou não separável. */
export function centsRegex(cents: number): RegExp {
  const reais = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  const c = String(cents % 100).padStart(2, "0")
  return new RegExp(`R\\$\\s*${reais.replace(/\./g, "\\.")},${c}`)
}

/** Navega dentro do painel pelo link do menu do painel. */
export async function gotoAdmin(page: Page, linkName: string | RegExp, url: RegExp) {
  await page.getByRole("link", { name: linkName, exact: typeof linkName === "string" }).first().click()
  await expect(page).toHaveURL(url)
}
