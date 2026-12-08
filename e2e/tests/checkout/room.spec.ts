import { test, expect } from "../support/fixtures"
import {
  P,
  addFromProductPage,
  apiOrderStatus,
  continueBtn,
  deliveryOption,
  expectStepBlocked,
  openCheckout,
  paymentOption,
  seedCart,
  stepHeading,
  submitAndExpectSuccess,
  uniqueRoom,
} from "../support/checkout"

// Fluxo 11 — entrega no quarto.
// O servidor recusa o 3º pedido presencial em aberto do mesmo quarto em 3h
// (anti-trote), então cada teste usa um número de quarto único em vez do 21.
// Comportamento novo (aprovado): o quarto do QR fica salvo na sessão e
// sobrevive a recargas (antes o RoomParamCapture apagava o sb-room em toda
// carga sem ?quarto=). Quarto do QR não pede o diálogo de confirmação; quarto
// digitado à mão continua pedindo.

const confirmDialog = (page: import("@playwright/test").Page) =>
  page.getByRole("alertdialog", { name: /Confirme o quarto/i })

test.describe("checkout · entrega no quarto", () => {
  test("quarto digitado, com diálogo de confirmação → sucesso @small", async ({ page }) => {
    const room = uniqueRoom()
    await addFromProductPage(page, P.lube)
    await openCheckout(page)

    await deliveryOption(page, "room").click()
    await expect(deliveryOption(page, "room")).toHaveAttribute("aria-checked", "true")
    const roomInput = page.getByLabel("Número do quarto")
    // Sem número: a etapa não avança e o campo diz o que falta.
    await expectStepBlocked(page, "Como você quer receber?", /número do quarto/)
    await expect(roomInput).toHaveAttribute("aria-invalid", "true")
    await expect(page.getByText("Informe o número do quarto.")).toBeVisible()
    await roomInput.fill(room)
    await continueBtn(page).click()

    // "Corrigir número" fecha o diálogo e mantém na etapa 1.
    await expect(confirmDialog(page)).toBeVisible()
    await expect(confirmDialog(page)).toContainText(room)
    await confirmDialog(page).getByRole("button", { name: /Corrigir número/i }).click()
    await expect(confirmDialog(page)).toBeHidden()
    await expect(roomInput).toHaveValue(room)

    await continueBtn(page).click()
    await confirmDialog(page).getByRole("button", { name: /Sim, é esse/i }).click()

    await paymentOption(page, "card").click()
    await expect(page.getByText(/Na porta do quarto/i).first()).toBeVisible()
    await continueBtn(page).click()
    await expect(page.getByText(new RegExp(`Entrega:.*Quarto.*${room}`, "i"))).toBeVisible()

    const orderId = await submitAndExpectSuccess(page)
    await expect(page.getByRole("heading", { name: /Pedido recebido/i })).toBeVisible()
    await expect(page.getByText(new RegExp(`quarto ${room}`, "i")).first()).toBeVisible()
    await expect(page.getByText(/Pague na entrega/i)).toBeVisible()
    // Entrega no quarto paga na porta dispensa código de retirada.
    await expect(page.getByText(/Código de retirada/i)).toHaveCount(0)

    const order = await apiOrderStatus(page, orderId)
    expect(order).toMatchObject({ deliveryMethod: "ROOM_DELIVERY", paymentMethod: "CARD", status: "PENDING" })
    expect(order.roomNumber).toBe(room)

    await page.getByRole("link", { name: /Meus Pedidos/i }).first().click()
    await expect(page.getByText(`#${orderId.slice(0, 8)}`)).toBeVisible()
    await expect(page.getByText(/Pagar na entrega/i)).toBeVisible()
  })

  test("QR do quarto (?quarto=N): pré-seleciona, tira o parâmetro da URL, sem diálogo → sucesso", async ({ page }) => {
    const room = uniqueRoom()
    // Preparação: carrinho já com um item.
    await seedCart(page, [{ product: P.lube, quantity: 1 }])

    await page.goto(`/?quarto=${room}`)
    await expect(page).not.toHaveURL(/quarto=/)
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("sb-room"))).toBe(room)

    // Navegação dentro do app até o checkout (sem recarregar).
    await page.getByRole("link", { name: /Ver (carrinho|sacola)/i }).first().click()
    await expect(page).toHaveURL(/\/cart/)

    // "Entregamos no quarto N" na sacola e na opção de entrega.
    await expect(page.getByText(`Entregamos no quarto ${room}`).first()).toBeVisible()
    await expect(deliveryOption(page, "room")).toHaveAttribute("aria-checked", "true")
    await expect(deliveryOption(page, "room")).toContainText(`Entregamos no quarto ${room}`)
    const roomInput = page.getByLabel("Número do quarto")
    await expect(roomInput).toHaveValue(room)
    await expect(page.getByText(/identificado pelo QR Code/i)).toBeVisible()

    // O QR já confirmou o quarto: vai direto ao pagamento.
    await continueBtn(page).click()
    await expect(confirmDialog(page)).toHaveCount(0)
    await expect(stepHeading(page, "Como você quer pagar?")).toBeVisible()
    await paymentOption(page, "cash").click()
    await continueBtn(page).click()

    const orderId = await submitAndExpectSuccess(page)
    await expect(page.getByText(new RegExp(`quarto ${room}`, "i")).first()).toBeVisible()
    const order = await apiOrderStatus(page, orderId)
    expect(order).toMatchObject({ deliveryMethod: "ROOM_DELIVERY", paymentMethod: "CASH" })
  })

  test("o quarto do QR sobrevive a recargas e pode ser esquecido @small", async ({ page }) => {
    const room = uniqueRoom()
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await page.goto(`/?quarto=${room}`)
    await expect(page).not.toHaveURL(/quarto=/)
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("sb-room"))).toBe(room)

    // Carga completa de outra página sem ?quarto= e depois recarga do /cart.
    await page.goto("/como-funciona")
    await page.goto("/cart")
    await page.reload()
    expect(await page.evaluate(() => sessionStorage.getItem("sb-room"))).toBe(room)
    await expect(page.getByText(`Entregamos no quarto ${room}`).first()).toBeVisible()
    await expect(deliveryOption(page, "room")).toHaveAttribute("aria-checked", "true")
    await expect(page.getByLabel("Número do quarto")).toHaveValue(room)

    // A pessoa pode trocar: "Não é o meu quarto" esquece o quarto salvo.
    await page.getByRole("button", { name: "Não é o meu quarto" }).click()
    await expect(page.getByLabel("Número do quarto")).toHaveValue("")
    expect(await page.evaluate(() => sessionStorage.getItem("sb-room"))).toBeNull()
    await page.reload()
    await expect(page.getByText(/Entregamos no quarto/)).toHaveCount(0)
    await expect(deliveryOption(page, "pickup")).toHaveAttribute("aria-checked", "true")
  })

  test("QR com valor inválido é descartado e removido da URL", async ({ page }) => {
    await page.goto("/?quarto=%3Cscript%3E")
    await expect(page).not.toHaveURL(/quarto=/)
    expect(await page.evaluate(() => sessionStorage.getItem("sb-room"))).toBeNull()
  })
})
