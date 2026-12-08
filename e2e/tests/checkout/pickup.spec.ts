import { test, expect } from "../support/fixtures"
import {
  P,
  addFromProductPage,
  brlRe,
  continueBtn,
  deliveryOption,
  expectStepBlocked,
  openCheckout,
  paymentOption,
  stepBlockedAlert,
  stepHeading,
  submitAndExpectSuccess,
} from "../support/checkout"

// Fluxo 10 — retirada na recepção, pagamento na retirada (cartão ou dinheiro).
// Mecânica do checkout no celular (título da etapa na tela, CTAs de 48px,
// teclado) fica em mechanics.spec.ts.

test.describe("checkout · retirada na recepção", () => {
  test("cartão: pedido criado → sucesso com código de retirada → aparece em Meus pedidos @small", async ({ page }) => {
    await addFromProductPage(page, P.lube)
    await openCheckout(page)

    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()

    await paymentOption(page, "card").click()
    // Pagamento na entrega não pede dados pessoais.
    await expect(page.getByLabel("CPF", { exact: true })).toHaveCount(0)
    await continueBtn(page).click()

    await expect(page.getByText(/Entrega:\s*Retirar na recepção/)).toBeVisible()
    await expect(page.getByText(/Cartão na retirada/)).toBeVisible()
    const orderId = await submitAndExpectSuccess(page)

    await expect(page.getByRole("heading", { name: /Pedido recebido/i })).toBeVisible()
    await expect(page.getByText(/Pague na retirada/i)).toBeVisible()
    await expect(page.getByText(brlRe(P.lube.priceCents)).first()).toBeVisible()
    await expect(page.getByText(/Código de retirada/i)).toBeVisible()
    // O código tem rótulo associado: região "Código de retirada" (aria-labelledby).
    const code = page.getByRole("region", { name: "Código de retirada" }).getByText(/^[A-HJ-NP-Z2-9]{6}$/)
    await expect(code).toBeVisible()
    const pickupCode = (await code.textContent())!.trim()

    // O carrinho foi esvaziado após o pedido presencial.
    await page.getByRole("link", { name: /Meus Pedidos/i }).first().click()
    await expect(page).toHaveURL(/\/pedidos$/)
    await expect(page.getByText(`#${orderId.slice(0, 8)}`)).toBeVisible()
    await expect(page.getByText(pickupCode)).toBeVisible()
    await expect(page.getByText(/Pagar na retirada/i)).toBeVisible()

    // A sacola foi esvaziada ao chegar na página de sucesso.
    await page.goto("/cart")
    await expect(page.getByRole("heading", { name: "Sacola vazia, por enquanto." })).toBeVisible()
  })

  test("dinheiro com troco válido → sucesso mostra o troco", async ({ page }) => {
    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()

    await paymentOption(page, "cash").click()
    await page.getByLabel(/Troco para quanto/i).fill("50")
    await expect(page.getByLabel(/Troco para quanto/i)).not.toHaveAttribute("aria-invalid", "true")
    await continueBtn(page).click()
    await expect(page.getByText(/Dinheiro na retirada.*troco para R\$\s50,00/i)).toBeVisible()

    const orderId = await submitAndExpectSuccess(page)
    await expect(page.getByRole("heading", { name: /Pedido recebido/i })).toBeVisible()
    await expect(page.getByText(/troco p\/ R\$\s50,00/i)).toBeVisible()
    await expect(page.getByText(/^[A-HJ-NP-Z2-9]{6}$/)).toBeVisible()

    const local = await page.evaluate(() => localStorage.getItem("secret-boutique-orders"))
    expect(local).toContain(orderId)
  })

  test("dinheiro sem troco (valor exato) também é aceito", async ({ page }) => {
    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await paymentOption(page, "cash").click()
    await continueBtn(page).click()
    await expect(page.getByText(/Dinheiro na retirada.*sem troco/i)).toBeVisible()
    await submitAndExpectSuccess(page)
    await expect(page.getByText(/Dinheiro.*sem troco/i)).toBeVisible()
  })

  test("dinheiro com troco menor que o total bloqueia o avanço", async ({ page }) => {
    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await paymentOption(page, "cash").click()

    const troco = page.getByLabel(/Troco para quanto/i)
    await troco.fill("10")
    await expect(page.getByText(/precisa ser maior que o total/i)).toBeVisible()
    await expect(page.getByText(/precisa ser maior que o total/i)).toContainText(brlRe(P.lube.priceCents))
    await expect(troco).toHaveAttribute("aria-invalid", "true")
    await expectStepBlocked(page, "Como você quer pagar?", /troco/)

    // Corrigindo o valor, libera.
    await troco.fill("100,00")
    await expect(page.getByText(/precisa ser maior que o total/i)).toHaveCount(0)
    await expect(stepBlockedAlert(page)).toHaveCount(0)
    await continueBtn(page).click()
    await expect(stepHeading(page, "Revise e confirme")).toBeVisible()
  })

  test("pagar na entrega: se o sucesso não abrir, a sacola já foi esvaziada e não dá para duplicar o pedido", async ({ page }) => {
    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await paymentOption(page, "card").click()
    await continueBtn(page).click()

    // Queda de rede ao abrir a página de sucesso (o pedido já foi criado).
    await page.route(/\/checkout\/success/, (route) => route.abort())
    const successRequest = page.waitForRequest(/\/checkout\/success/)
    await page.getByRole("button", { name: /^Confirmar pedido/ }).click()
    await successRequest
    await page.waitForTimeout(1_000)
    await page.unroute(/\/checkout\/success/)

    // De volta à sacola: vazia, então não há como confirmar de novo.
    await page.goto("/cart")
    await expect(page.getByRole("heading", { name: "Sacola vazia, por enquanto." })).toBeVisible()
    await expect(page.getByRole("button", { name: /^Confirmar pedido/ })).toHaveCount(0)
    // O pedido ficou em "Meus pedidos", uma vez só.
    const history = await page.evaluate(() => JSON.parse(localStorage.getItem("secret-boutique-orders") ?? "{}"))
    const orders = (history.state?.orders ?? []) as Array<{ orderId: string; paymentMethod?: string }>
    expect(orders.filter((o) => o.paymentMethod === "CARD")).toHaveLength(1)
  })
})
