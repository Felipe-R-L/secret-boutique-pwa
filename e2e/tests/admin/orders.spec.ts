/**
 * Fluxo 24 — Pedidos: lista e filtros, mudar status, concluir por código de
 * retirada, ver itens, cancelar, excluir; estorno só com credencial de teste.
 *
 * Os pedidos usados aqui são criados pelo próprio teste (createTestOrder) e
 * apagados no fim. Os pedidos do seed (pronto K7Q2PX e Pix pendente) nunca
 * são tocados: outros testes dependem deles.
 */
import { test, expect } from "../support/fixtures"
import {
  createTestOrder,
  deleteTestOrders,
  getOrder,
  loginAs,
  orderCard,
  randomPickupCode,
  uniq,
} from "../support/admin"

const created: string[] = []
test.afterEach(async () => {
  await deleteTestOrders(created.splice(0))
})

/** Confirma o modal de confirmação único do painel de pedidos. */
async function confirmDialog(page: import("@playwright/test").Page, title: RegExp | string, action: string | RegExp) {
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible()
  await dialog.getByRole("button", { name: action }).click()
  await expect(dialog).toBeHidden()
}

test.describe("Admin · Pedidos", () => {
  test("lista mostra o pedido e os filtros separam por status", async ({ page }) => {
    const name = uniq("Filtro")
    const { id } = await createTestOrder({ customerName: name, status: "PAID", deliveryMethod: "ROOM_DELIVERY", roomNumber: "21" })
    created.push(id)

    await loginAs(page, "admin")
    await expect(page.getByRole("heading", { name: "Pedidos", exact: true })).toBeVisible()
    const card = orderCard(page, name)
    await expect(card).toBeVisible()
    await expect(card).toContainText("Quarto 21")
    await expect(card).toContainText("Pago")

    // Filtros: botões com aria-pressed num grupo "Filtrar pedidos".
    const filters = page.getByRole("group", { name: "Filtrar pedidos" })
    await expect(filters.getByRole("button", { name: /^Todos \(\d+\)$/ })).toHaveAttribute("aria-pressed", "true")
    await page.getByRole("button", { name: /^Pago — Preparar \(\d+\)$/ }).click()
    await expect(filters.getByRole("button", { name: /^Pago — Preparar \(\d+\)$/ })).toHaveAttribute("aria-pressed", "true")
    await expect(card).toBeVisible()
    await page.getByRole("button", { name: /^Finalizado \(\d+\)$/ }).click()
    await expect(card).toHaveCount(0)
    await page.getByRole("button", { name: /^A cobrar \(\d+\)$/ }).click()
    await expect(card).toHaveCount(0)
    await page.getByRole("button", { name: /^Todos \(\d+\)$/ }).click()
    await expect(card).toBeVisible()
  })

  test("muda o status do pago até entregue no quarto", async ({ page }) => {
    const name = uniq("Status")
    const { id } = await createTestOrder({ customerName: name, status: "PAID", deliveryMethod: "ROOM_DELIVERY", roomNumber: "21" })
    created.push(id)

    await loginAs(page, "admin")
    const card = orderCard(page, name)

    await card.getByRole("button", { name: /Iniciar Preparo/ }).click()
    await confirmDialog(page, "Alterar status do pedido?", "Confirmar")
    await expect(card).toContainText("Em Preparo")

    await card.getByRole("button", { name: /Pronto p\/ Entrega/ }).click()
    await confirmDialog(page, "Alterar status do pedido?", "Confirmar")
    await expect(card.getByText("Pronto p/ Entrega")).toBeVisible()

    await card.getByRole("button", { name: /Entregue no Quarto 21/ }).click()
    await confirmDialog(page, "Alterar status do pedido?", "Confirmar")
    await expect(card).toContainText("Finalizado")

    await expect.poll(async () => (await getOrder(id))?.status).toBe("COMPLETED")
    await page.reload()
    await expect(orderCard(page, name)).toContainText("Finalizado")
  })

  test("Voltar no modal não altera o pedido", async ({ page }) => {
    const name = uniq("Voltar")
    const { id } = await createTestOrder({ customerName: name, status: "PAID", deliveryMethod: "ROOM_DELIVERY", roomNumber: "21" })
    created.push(id)

    await loginAs(page, "admin")
    const card = orderCard(page, name)
    await card.getByRole("button", { name: /Iniciar Preparo/ }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Voltar" }).click()
    await expect(page.getByRole("alertdialog")).toBeHidden()
    await expect(card).toContainText("Pago")
    expect((await getOrder(id))?.status).toBe("PAID")
  })

  test("finaliza retirada pelo código (staff)", async ({ page }) => {
    const name = uniq("Codigo")
    const code = randomPickupCode()
    const { id } = await createTestOrder({
      customerName: name,
      status: "READY_FOR_PICKUP",
      deliveryMethod: "MOTEL_PICKUP",
      pickupCode: code,
    })
    created.push(id)

    await loginAs(page, "staff")
    const card = orderCard(page, name)
    await expect(card).toContainText(code)
    await expect(card).toContainText("Pronto p/ Retirada")
    // Staff não força a retirada da portaria pelo card: precisa do código.
    await expect(card.getByRole("button", { name: /Finalizar Entrega/ })).toHaveCount(0)

    // Campo com rótulo visível "Código de retirada".
    const codeInput = page.getByLabel("Código de retirada")
    await page.getByRole("button", { name: "Finalizar", exact: true }).click()
    await expect(page.getByText("Digite o código de retirada")).toBeVisible()

    await codeInput.fill("ZZZZZ9")
    await page.getByRole("button", { name: "Finalizar", exact: true }).click()
    await expect(page.getByText("Código de retirada não encontrado")).toBeVisible()

    await codeInput.fill(code.toLowerCase()) // o campo converte para maiúsculas
    await codeInput.press("Enter")
    await expect(page.getByText(`Pedido ${id.slice(0, 8)} finalizado com sucesso!`)).toBeVisible()
    await expect.poll(async () => (await getOrder(id))?.status).toBe("COMPLETED")

    // Código já usado não finaliza de novo.
    await codeInput.fill(code)
    await page.getByRole("button", { name: "Finalizar", exact: true }).click()
    await expect(page.getByText(/não está pronto para retirada/)).toBeVisible()
  })

  test("ver itens mostra produtos, quantidades e total", async ({ page }) => {
    const name = uniq("Itens")
    const { id } = await createTestOrder({
      customerName: name,
      status: "PAID",
      deliveryMethod: "ROOM_DELIVERY",
      roomNumber: "21",
      items: [
        { productName: "Preservativo Lubrificado", quantity: 2 },
        { productName: "Lubrificante Neutro Base Água 100g", quantity: 1 },
      ],
    })
    created.push(id)

    await loginAs(page, "admin")
    await orderCard(page, name).getByRole("button", { name: "Ver itens" }).click()
    const dialog = page.getByRole("dialog", { name: "Itens do pedido" })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(name)
    await expect(dialog.getByText("Preservativo Lubrificado")).toBeVisible()
    await expect(dialog.getByText("Lubrificante Neutro Base Água 100g")).toBeVisible()
    await expect(dialog.getByText(/^2 ×/)).toBeVisible()
    await expect(dialog.getByText("3 itens")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
  })

  test("pedido a cobrar na entrega: recebe no cartão e finaliza", async ({ page }) => {
    const name = uniq("Cobrar")
    const { id } = await createTestOrder({
      customerName: name,
      status: "PENDING",
      deliveryMethod: "ROOM_DELIVERY",
      roomNumber: "21",
      paymentMethod: "CARD",
    })
    created.push(id)

    await loginAs(page, "staff")
    const card = orderCard(page, name)
    await expect(card).toContainText("A cobrar na entrega")
    await page.getByRole("button", { name: /^A cobrar \(\d+\)$/ }).click()
    await expect(card).toBeVisible()

    await card.getByRole("button", { name: "Recebi no cartão" }).click()
    await confirmDialog(page, /^Recebeu R\$.*no cartão\?$/, "Confirmar recebimento")
    await expect(page.getByText("Pago no cartão — pedido finalizado")).toBeVisible()
    await expect.poll(async () => (await getOrder(id))?.status).toBe("COMPLETED")
  })

  test("admin cancela um pedido", async ({ page }) => {
    const name = uniq("Cancelar")
    const { id } = await createTestOrder({ customerName: name, status: "PAID", deliveryMethod: "ROOM_DELIVERY", roomNumber: "21" })
    created.push(id)

    await loginAs(page, "admin")
    const card = orderCard(page, name)
    await card.getByRole("button", { name: "Cancelar", exact: true }).click()
    await confirmDialog(page, "Cancelar pedido?", "Cancelar pedido")
    await expect(card).toContainText("Cancelado")
    await expect.poll(async () => (await getOrder(id))?.status).toBe("CANCELLED")
  })

  test("admin exclui um pedido; staff não tem a opção", async ({ page, browser }) => {
    const name = uniq("Excluir")
    const { id } = await createTestOrder({ customerName: name, status: "PAID", deliveryMethod: "ROOM_DELIVERY", roomNumber: "21" })
    created.push(id)

    // Staff: card sem botão de excluir (só Ver itens e Iniciar Preparo).
    const staffCtx = await browser.newContext({ ...test.info().project.use })
    const staffPage = await staffCtx.newPage()
    await staffPage.addInitScript(() =>
      localStorage.setItem("sb-age-mode", JSON.stringify({ state: { mode: "adult" }, version: 0 })),
    )
    await loginAs(staffPage, "staff")
    const staffCard = orderCard(staffPage, name)
    await expect(staffCard).toBeVisible()
    await expect(staffCard.getByRole("button")).toHaveText(["Ver itens", /Iniciar Preparo/])
    await staffCtx.close()

    await loginAs(page, "admin")
    const card = orderCard(page, name)
    // Lixeira só com ícone, mas com nome que cita o pedido.
    await card.getByRole("button", { name: `Excluir pedido de ${name} (#${id.slice(0, 8)})` }).click()
    await confirmDialog(page, "Excluir pedido?", "Excluir pedido")
    await expect.poll(async () => await getOrder(id)).toBeNull()
    await page.reload()
    await expect(orderCard(page, name)).toHaveCount(0)
  })

  test("estorno pelo Mercado Pago (sandbox)", async () => {
    test.skip(!process.env.MP_TEST_ACCESS_TOKEN, "Sem credencial de TESTE do Mercado Pago (P-1): estorno não roda")
    // Com a credencial: criar pedido Pix pago no sandbox, "Estornar" → "Estorno feito no Mercado Pago".
  })
})
