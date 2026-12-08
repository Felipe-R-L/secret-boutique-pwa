import { test, expect, SEED } from "../support/fixtures"
import {
  P,
  addFromProductPage,
  apiOrderStatus,
  brlRe,
  continueBtn,
  createPixOrderViaUi,
  deliveryOption,
  expectStepBlocked,
  fillPixPayer,
  openCheckout,
  otherPaymentLink,
  patchOwnOrderLocal,
  paymentOption,
  pixErrorState,
  readCartItems,
  seedCart,
  stepBlockedAlert,
  stepHeading,
  submitBtn,
} from "../support/checkout"
import type { Page, Request } from "@playwright/test"

// Fluxo 13 — Pix. Sem credenciais do Mercado Pago (MELI_ACCESS_TOKEN vazio no
// app), o pedido é criado mas a geração do QR em /checkout/[id] falha. O
// caminho feliz completo só roda com credenciais de TESTE (sandbox).
// Comportamento novo (aprovado): a sacola NÃO é esvaziada ao criar o pedido Pix;
// só quando o Pix é confirmado (ou na página de sucesso). O erro aparece em
// linguagem de gente (nunca "Missing MELI_ACCESS_TOKEN") e o polling para.

const HAS_MP = Boolean(process.env.MP_TEST_ACCESS_TOKEN)

async function toPixStep(page: Page) {
  await openCheckout(page)
  await deliveryOption(page, "pickup").click()
  await continueBtn(page).click()
  await paymentOption(page, "pix").click()
  await expect(page.getByLabel("CPF", { exact: true })).toBeVisible()
}

const pixQr = (page: Page) => page.getByRole("img", { name: /QR Code do Pix/i })
const TECHNICAL = /MELI_|ACCESS_TOKEN|Missing|Could not|Order not found|undefined/i

/** Requisições de status do Pix: server action (POST com Next-Action) e a API de status. */
function isStatusRequest(r: Request, orderId: string) {
  if (r.url().includes(`/api/orders/${orderId}/status`)) return true
  return r.method() === "POST" && !!r.headers()["next-action"]
}

test.describe("checkout · Pix", () => {
  test("validação por campo de nome, CPF, telefone e e-mail; sem confirmação de e-mail @small", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await toPixStep(page)
    const heading = "Como você quer pagar?"
    // O campo "Confirme o email" não existe mais (aprovado: top-10 #5).
    await expect(page.getByLabel(/Confirme o e-?mail/i)).toHaveCount(0)

    // Tocar em Continuar vazio: a etapa não muda e cada campo diz o que falta.
    await expectStepBlocked(page, heading, /nome, sobrenome, CPF, e-mail/)
    const first = page.getByLabel("Nome", { exact: true })
    const last = page.getByLabel("Sobrenome", { exact: true })
    const cpf = page.getByLabel("CPF", { exact: true })
    const email = page.getByLabel("Email", { exact: true })
    for (const field of [first, last, cpf, email]) await expect(field).toHaveAttribute("aria-invalid", "true")
    // O foco vai para o 1º campo com erro.
    await expect(first).toBeFocused()

    await fillPixPayer(page)
    await expect(stepBlockedAlert(page)).toHaveCount(0)
    for (const field of [first, last, cpf, email]) await expect(field).not.toHaveAttribute("aria-invalid", "true")

    // Nome e sobrenome precisam de 2+ letras (erro ligado ao campo por aria-describedby).
    await first.fill("T")
    await expect(first).toHaveAttribute("aria-invalid", "true")
    await expect(page.getByText("Escreva seu nome.")).toBeVisible()
    await first.fill("Teste")
    await expect(first).not.toHaveAttribute("aria-invalid", "true")
    await last.fill("")
    await expect(last).toHaveAttribute("aria-invalid", "true")
    await last.fill("E2E")
    await expect(last).not.toHaveAttribute("aria-invalid", "true")

    // CPF: máscara e 11 dígitos. (Hoje só o tamanho é conferido, não os dígitos verificadores.)
    await cpf.fill("539375")
    await expect(cpf).toHaveAttribute("aria-invalid", "true")
    await expect(page.getByText("O CPF tem 11 números.")).toBeVisible()
    await cpf.fill(SEED.cpf)
    await expect(cpf).toHaveValue("539.375.010-29")
    await expect(cpf).not.toHaveAttribute("aria-invalid", "true")

    // Celular é opcional e ganha máscara.
    const phone = page.getByLabel(/Celular/)
    await phone.fill("16999990000")
    await expect(phone).toHaveValue("(16) 99999-0000")
    await phone.fill("")
    await expect(phone).not.toHaveAttribute("aria-invalid", "true")

    // E-mail: precisa de @.
    await email.fill("sem-arroba")
    await expect(email).toHaveAttribute("aria-invalid", "true")
    await expectStepBlocked(page, heading, /e-mail/)

    await fillPixPayer(page)
    await continueBtn(page).click()
    await expect(stepHeading(page, "Revise e confirme")).toBeVisible()
    await expect(page.getByText(/Cliente:\s*Teste E2E/)).toBeVisible()
    await expect(page.getByText(/Email:\s*teste\.e2e@example\.com/)).toBeVisible()
    await expect(submitBtn(page)).toHaveText(/Gerar Pix/i)
  })

  test("sem credenciais do MP: pedido criado, erro amigável, polling parado e a sacola continua @small", async ({ page }) => {
    test.skip(HAS_MP, "com credenciais o QR é gerado; ver o caminho feliz")
    await addFromProductPage(page, P.lube)
    const requests: string[] = []
    let orderId = ""
    page.on("request", (r) => {
      if (orderId && isStatusRequest(r, orderId)) requests.push(`${r.method()} ${r.url()}`)
    })
    orderId = await createPixOrderViaUi(page)

    await expect(page.getByRole("heading", { level: 1, name: "Pagamento Pix" })).toBeVisible()
    await expect(pixErrorState(page)).toBeVisible({ timeout: 20_000 })
    await expect(pixErrorState(page)).toContainText("Não deu para gerar o Pix")
    await expect(pixErrorState(page)).toContainText(/carrinho continua salvo/i)
    await expect(pixQr(page)).toHaveCount(0)
    // Nenhum texto técnico na tela.
    await expect(page.locator("main")).not.toContainText(TECHNICAL)
    // Valor e número do pedido no topo.
    await expect(page.getByTestId("pix-amount")).toHaveText(brlRe(P.lube.priceCents))
    await expect(page.getByTestId("pix-payment")).toContainText(`Pedido #${orderId.slice(0, 8)}`)

    // Em erro o polling para: nenhuma consulta de status em 7s.
    requests.length = 0
    await page.waitForTimeout(7_000)
    expect(requests, "consultas de status depois do erro").toEqual([])

    const order = await apiOrderStatus(page, orderId)
    expect(order).toMatchObject({ status: "PENDING", paymentMethod: "PIX", totalCents: P.lube.priceCents })

    // Saídas com 48px: tentar de novo e escolher outra forma de pagamento.
    const retry = page.getByRole("button", { name: /Tentar de novo/i })
    for (const target of [retry, otherPaymentLink(page)]) {
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    }

    // "Escolher outra forma de pagamento" volta à sacola intacta.
    await otherPaymentLink(page).click()
    await expect(page).toHaveURL(/\/cart$/)
    await expect(page.getByRole("article", { name: `Item: ${P.lube.name}` })).toBeVisible()
    expect((await readCartItems(page)).map((i) => [i.product.id, i.quantity])).toEqual([[P.lube.id, 1]])
    // E oferece retomar o mesmo pedido em vez de criar outro.
    const resume = page.getByRole("link", { name: `Retomar pagamento do pedido #${orderId.slice(0, 8)}` })
    await expect(resume).toHaveAttribute("href", `/checkout/${orderId}`)
    // O aviso não pode alargar a página (em 320 isso empurrava o dock para fora da tela).
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    // Pagar na entrega a partir daqui continua possível (outro pedido, não o Pix).
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await expect(paymentOption(page, "card")).toBeVisible()
  })

  test("volta à sacola com um Pix em aberto: oferece 'Retomar pagamento' e não duplica o pedido", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    const orderId = await createPixOrderViaUi(page)
    await expect(pixErrorState(page).or(pixQr(page))).toBeVisible({ timeout: 20_000 })

    // Recarregar o /cart com a mesma sacola.
    await page.goto("/cart")
    const short = orderId.slice(0, 8)
    await expect(page.getByRole("region", { name: "Pix em aberto" })).toContainText(`#${short}`)

    // Tentar criar o Pix de novo, com a mesma sacola: o envio é segurado.
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await paymentOption(page, "pix").click()
    await fillPixPayer(page)
    await continueBtn(page).click()
    await submitBtn(page).click()
    const prompt = page.getByRole("alert").filter({ hasText: "Este Pix já foi gerado" })
    await expect(prompt).toBeVisible()
    await page.waitForTimeout(1_500)
    await expect(page).toHaveURL(/\/cart$/)

    // Retomar leva ao MESMO pedido.
    await prompt.getByRole("link", { name: `Retomar pagamento do pedido #${short}` }).click()
    await expect(page).toHaveURL(new RegExp(`/checkout/${orderId}$`))
    // A sacola continua lá (só esvazia quando o Pix for pago).
    expect((await readCartItems(page)).length).toBe(1)
  })

  test("Pix pendente → pagamento confirmado → sucesso com código e sacola esvaziada", async ({ page }) => {
    // Sem o MP, simula o efeito do webhook (status PAID) no pedido criado por
    // este teste, no Supabase local. Em erro a tela não consulta mais sozinha;
    // "Tentar de novo" consulta o status antes de gerar o Pix e leva ao sucesso.
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    const orderId = await createPixOrderViaUi(page)
    await expect(pixErrorState(page).or(pixQr(page))).toBeVisible({ timeout: 20_000 })
    expect((await readCartItems(page)).length).toBe(1)

    await patchOwnOrderLocal(orderId, { status: "PAID" })
    if (await pixErrorState(page).isVisible()) await page.getByRole("button", { name: /Tentar de novo/i }).click()
    await page.waitForURL(new RegExp(`/checkout/success\\?orderId=${orderId}`), { timeout: 15_000 })
    await expect(page.getByRole("heading", { name: /Pedido confirmado/i })).toBeVisible()
    const { pickupCode } = await apiOrderStatus(page, orderId)
    expect(pickupCode).toBeTruthy()
    await expect(page.getByRole("region", { name: "Código de retirada" })).toContainText(pickupCode!)
    await expect(page.getByText(pickupCode!)).toBeVisible()
    // Pago: a sacola deste pedido foi esvaziada.
    await expect.poll(async () => (await readCartItems(page)).length).toBe(0)
  })

  test("caminho feliz no sandbox: QR e copia-e-cola", async ({ page, context }) => {
    test.skip(!HAS_MP, "needs MP sandbox creds")
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await addFromProductPage(page, P.lube)
    await toPixStep(page)
    await fillPixPayer(page, { phone: "16999990000" })
    await continueBtn(page).click()
    await submitBtn(page).click()
    await page.waitForURL(/\/checkout\/[0-9a-f-]{36}$/, { timeout: 20_000 })

    await expect(page.getByTestId("pix-copy")).toBeVisible({ timeout: 30_000 })
    await expect(page.getByLabel(/Código Pix copia e cola/i)).toBeVisible()
    await page.getByRole("button", { name: /Copiar código Pix/i }).click()
    await expect(page.getByRole("button", { name: /Código copiado/i })).toBeVisible()
    // Pagar no sandbox (conta de teste) leva ao sucesso; o status é consultado a cada 3s.
    // A aprovação em si depende da conta de teste do MP e fica fora deste teste.
  })

  test("/checkout/[id] do pedido Pix pendente do seed mostra valor, pedido e área do Pix", async ({ page }) => {
    const seeded = await apiOrderStatus(page, SEED.pendingPixOrderId)
    await page.goto(`/checkout/${SEED.pendingPixOrderId}`)
    await expect(page.getByRole("heading", { level: 1, name: "Pagamento Pix" })).toBeVisible()
    // Com MP: QR/copia-e-cola; sem MP: mensagem amigável com saídas.
    await expect(page.getByTestId("pix-copy").or(pixErrorState(page))).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId("pix-amount")).toHaveText(brlRe(seeded.totalCents))
    await expect(page.getByTestId("pix-payment")).toContainText(`Pedido #${SEED.pendingPixOrderId.slice(0, 8)}`)
    await expect(page.locator("main")).not.toContainText(TECHNICAL)
    await expect(page.getByRole("link", { name: /Voltar ao catálogo/i })).toBeVisible()
  })
})
