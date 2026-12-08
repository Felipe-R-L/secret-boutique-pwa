import { test, expect, SEED, ORDERS_KEY } from "../support/fixtures"
import { apiOrderStatus, brlRe } from "../support/checkout"
import type { Page } from "@playwright/test"

// Fluxo 14 — "Meus pedidos" (/pedidos): histórico salvo NESTE dispositivo
// (localStorage), com o status atualizado pela API ao abrir e no "Atualizar".
// Outros testes (admin) podem mudar o status dos pedidos do seed, então o
// esperado vem da própria API no momento do teste, não de constantes.
// Obs.: SEED.readyPickupCode (K7Q2PX) não bate com o seed atual; não é usado.

const LABEL: Record<string, RegExp> = {
  PENDING: /Aguardando Pagamento/i,
  PAID: /Pagamento Confirmado/i,
  PREPARING: /Em Preparo/i,
  READY_FOR_PICKUP: /Pronto p\/ Retirada/i,
  COMPLETED: /Finalizado/i,
  CANCELLED: /Cancelado/i,
  EXPIRED: /Expirado/i,
}

async function seedHistory(page: Page, orders: Array<Record<string, unknown>>) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem("__e2e_orders_seeded")) {
        localStorage.setItem(key, value)
        sessionStorage.setItem("__e2e_orders_seeded", "1")
      }
    },
    [ORDERS_KEY, JSON.stringify({ state: { orders }, version: 1 })] as const,
  )
}

// Cada pedido é um <article> com nome acessível "Pedido #abcd1234".
const orderCard = (page: Page, orderId: string) =>
  page.getByRole("article", { name: `Pedido #${orderId.slice(0, 8)}` })

test.describe("Meus pedidos", () => {
  test("vazio: convida a explorar o catálogo @small", async ({ page }) => {
    await page.goto("/pedidos")
    await expect(page.getByRole("heading", { name: /Meus Pedidos/i })).toBeVisible()
    await expect(page.getByText(/Nenhum pedido ainda/i)).toBeVisible()
    await page.getByRole("link", { name: /Explorar Catálogo/i }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test("lista local com status atualizado pela API e pedido Pix pendente", async ({ page }) => {
    const ready = await apiOrderStatus(page, SEED.readyOrderId)
    const pix = await apiOrderStatus(page, SEED.pendingPixOrderId)
    const old = new Date(Date.now() - 3600_000).toISOString()

    // Estado local desatualizado de propósito: status antigo e total zerado.
    await seedHistory(page, [
      { orderId: SEED.readyOrderId, pickupCode: null, email: "", totalCents: 0, date: old, status: "PENDING", paymentMethod: "CASH", deliveryMethod: "MOTEL_PICKUP" },
      { orderId: SEED.pendingPixOrderId, pickupCode: null, email: "", totalCents: 0, date: old, status: "PENDING", paymentMethod: "PIX" },
    ])
    await page.goto("/pedidos")
    await expect(page.getByText(/Histórico salvo neste dispositivo/i)).toBeVisible()

    const readyCard = orderCard(page, SEED.readyOrderId)
    await expect(readyCard).toContainText(brlRe(ready.totalCents))
    if (ready.pickupCode && !["COMPLETED", "CANCELLED", "EXPIRED"].includes(ready.status)) {
      await expect(readyCard).toContainText(ready.pickupCode)
    }
    if (ready.status !== "PENDING") await expect(readyCard).toContainText(LABEL[ready.status])

    const pixCard = orderCard(page, SEED.pendingPixOrderId)
    await expect(pixCard).toContainText(brlRe(pix.totalCents))
    await expect(pixCard).toContainText(LABEL[pix.status])
    // Selo de status do kit (OrderStatusBadge, público cliente).
    await expect(pixCard.locator('[data-slot="status-badge"]')).toHaveAttribute("data-status", pix.status)

    // A atualização persiste no aparelho.
    await expect
      .poll(async () => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), ORDERS_KEY))!).state.orders.find((o: { orderId: string }) => o.orderId === SEED.readyOrderId).totalCents)
      .toBe(ready.totalCents)
  })

  test("botão Atualizar busca o status de novo", async ({ page }) => {
    await seedHistory(page, [
      { orderId: SEED.pendingPixOrderId, pickupCode: null, email: "", totalCents: 0, date: new Date().toISOString(), status: "PENDING", paymentMethod: "PIX" },
    ])
    await page.goto("/pedidos")
    const card = orderCard(page, SEED.pendingPixOrderId)
    await expect(card).toBeVisible()

    const req = page.waitForRequest((r) => r.url().includes(`/api/orders/${SEED.pendingPixOrderId}/status`))
    await card.getByRole("button", { name: /Atualizar/i }).click()
    await req
    await expect(card.getByRole("button", { name: /Atualizar/i })).toBeEnabled()
  })

  test("pedido finalizado não é reconsultado; links do cabeçalho", async ({ page }) => {
    const fakeId = "00000000-0000-4000-8000-00000000e2e0"
    await seedHistory(page, [
      { orderId: fakeId, pickupCode: "ABC234", email: "", totalCents: 1990, date: new Date().toISOString(), status: "COMPLETED", paymentMethod: "CARD", deliveryMethod: "MOTEL_PICKUP" },
    ])
    let refetched = false
    page.on("request", (r) => {
      if (r.url().includes(`/api/orders/${fakeId}/status`)) refetched = true
    })
    await page.goto("/pedidos")
    await expect(orderCard(page, fakeId)).toContainText(/Finalizado/i)
    await expect(orderCard(page, fakeId)).toContainText(brlRe(1990))
    expect(refetched).toBe(false)

    // Pedido finalizado: link para ver o pedido; nada de "Pagar com Pix".
    await expect(orderCard(page, fakeId).getByRole("link", { name: `Ver pedido #${fakeId.slice(0, 8)}` })).toHaveAttribute(
      "href",
      `/checkout/success?orderId=${fakeId}&ver=1`,
    )
    await expect(orderCard(page, fakeId).getByRole("link", { name: /Pagar com Pix/i })).toHaveCount(0)

    // Voltar à loja (AppBar: botão de 44px; entrou direto, então vai para a home).
    await page.getByRole("button", { name: "Voltar" }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test("Pix pendente tem 'Pagar com Pix' que leva de volta ao QR do pedido @small", async ({ page }) => {
    const pix = await apiOrderStatus(page, SEED.pendingPixOrderId)
    test.skip(pix.status !== "PENDING", "o pedido Pix do seed já não está pendente")
    await seedHistory(page, [
      { orderId: SEED.pendingPixOrderId, pickupCode: "ABC234", email: "", totalCents: 0, date: new Date().toISOString(), status: "PENDING", paymentMethod: "PIX" },
    ])
    await page.goto("/pedidos")
    const card = orderCard(page, SEED.pendingPixOrderId)
    const pay = card.getByRole("link", { name: "Pagar com Pix" })
    await expect(pay).toHaveAttribute("href", `/checkout/${SEED.pendingPixOrderId}`)
    expect((await pay.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    // Pix ainda não pago não mostra código de retirada.
    await expect(card.getByRole("region", { name: "Código de retirada" })).toHaveCount(0)
    await pay.click()
    await expect(page).toHaveURL(new RegExp(`/checkout/${SEED.pendingPixOrderId}$`))
    await expect(page.getByRole("heading", { level: 1, name: "Pagamento Pix" })).toBeVisible()
  })
})
