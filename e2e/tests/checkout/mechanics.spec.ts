import { test, expect, mockViaCep } from "../support/fixtures"
import {
  P,
  continueBtn,
  deliveryOption,
  fillPixPayer,
  openCheckout,
  paymentOption,
  seedCart,
  stepHeading,
  submitBtn,
} from "../support/checkout"
import type { Locator, Page } from "@playwright/test"

// Mecânica do checkout (It3): etapas nomeadas, título da etapa na tela e com
// foco depois de "Continuar" (antes ficava 101px acima da tela), CTAs de 48px,
// autocomplete/inputMode/enterKeyHint, Enter avança e total sempre à vista.

const VIACEP = {
  "14750000": { logradouro: "Rua Teste E2E", bairro: "Centro", localidade: "Pitangueiras", uf: "SP" },
}

/** "R$ 24,90" com ou sem espaço (o <Price> separa o símbolo por margem). */
const money = (cents: number) =>
  new RegExp(`R\\$\\s*${Math.floor(cents / 100).toLocaleString("pt-BR")},${String(cents % 100).padStart(2, "0")}`)

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024

async function scrollToBottom(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
}

/** Elemento inteiro entre a barra do topo e o dock do rodapé. */
async function expectInView(page: Page, target: Locator) {
  const vh = page.viewportSize()!.height
  await expect
    .poll(
      async () => {
        const box = await target.boundingBox()
        const bar = await page.getByTestId("app-bar").boundingBox()
        const dock = page.getByTestId("checkout-dock")
        const dockBox = (await dock.isVisible()) ? await dock.boundingBox() : null
        if (!box || !bar) return false
        const top = bar.y + bar.height
        const bottom = dockBox ? dockBox.y : vh
        return box.y >= top - 1 && box.y + box.height <= bottom + 1
      },
      { timeout: 4_000 },
    )
    .toBe(true)
}

async function expectHeight48(target: Locator) {
  await expect(target).toBeVisible()
  expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(48)
}

test.describe("checkout · mecânica", () => {
  test("título da etapa fica na tela e recebe o foco depois de Continuar @small", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 2 }])
    await openCheckout(page)
    await expect(page.getByRole("navigation", { name: "Etapas do pedido" })).toContainText("Etapa 1 de 3")

    await deliveryOption(page, "pickup").click()
    await scrollToBottom(page)
    await continueBtn(page).click()
    const payment = stepHeading(page, "Como você quer pagar?")
    await expect(payment).toBeFocused()
    await expectInView(page, payment)
    await expect(page.getByRole("navigation", { name: "Etapas do pedido" })).toContainText("Etapa 2 de 3")

    await paymentOption(page, "card").click()
    await scrollToBottom(page)
    await continueBtn(page).click()
    const review = stepHeading(page, "Revise e confirme")
    await expect(review).toBeFocused()
    await expectInView(page, review)

    // Etapas concluídas viram botões para voltar.
    await page.getByRole("navigation", { name: "Etapas do pedido" }).getByRole("button", { name: /Entrega/ }).click()
    await expect(stepHeading(page, "Como você quer receber?")).toBeFocused()
  })

  test("CTAs do checkout com 48px em todas as etapas @small", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await openCheckout(page)
    await expectHeight48(continueBtn(page))
    // Rótulo diz o destino (prévia): etapa 1 → pagamento, etapa 2 → revisão.
    await expect(continueBtn(page)).toHaveAccessibleName("Continuar para pagamento")
    await continueBtn(page).click()
    await expectHeight48(continueBtn(page))
    await expect(continueBtn(page)).toHaveAccessibleName("Revisar pedido")
    await expectHeight48(page.getByRole("button", { name: "Voltar à entrega" }))
    await continueBtn(page).click()
    await expectHeight48(submitBtn(page))
    await expect(submitBtn(page)).toContainText(money(P.lube.priceCents))
    await expectHeight48(page.getByRole("button", { name: "Voltar ao pagamento" }))
  })

  test("campos com autocomplete, name, inputMode e enterKeyHint; Enter avança @small", async ({ page }) => {
    await mockViaCep(page, VIACEP)
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await openCheckout(page)
    await deliveryOption(page, "home").click()

    const attrs = async (label: string | RegExp, exact = true) => {
      const el = page.getByLabel(label, { exact })
      return el.evaluate((input: HTMLInputElement) => ({
        autocomplete: input.getAttribute("autocomplete"),
        name: input.getAttribute("name"),
        inputmode: input.getAttribute("inputmode"),
        enterkeyhint: input.getAttribute("enterkeyhint"),
        type: input.getAttribute("type"),
      }))
    }
    expect(await attrs("CEP")).toMatchObject({ autocomplete: "postal-code", name: "postal-code", inputmode: "numeric", enterkeyhint: "next" })
    expect(await attrs("Rua / Logradouro")).toMatchObject({ autocomplete: "address-line1", enterkeyhint: "next" })
    // Número aceita "12A" e "S/N": teclado de texto.
    expect(await attrs("Número")).toMatchObject({ inputmode: "text", enterkeyhint: "next" })
    expect(await attrs(/Complemento/, false)).toMatchObject({ autocomplete: "address-line2" })
    expect(await attrs("Bairro")).toMatchObject({ autocomplete: "address-level3" })
    expect(await attrs("Cidade")).toMatchObject({ autocomplete: "address-level2" })
    expect(await attrs("UF")).toMatchObject({ autocomplete: "address-level1", enterkeyhint: "done" })

    await page.getByLabel("CEP", { exact: true }).fill("14750000")
    await expect(page.getByLabel("Rua / Logradouro")).toHaveValue("Rua Teste E2E")
    await page.getByLabel("Número", { exact: true }).fill("12A")
    // Enter no último campo avança a etapa (o formulário é um <form> de verdade).
    await page.getByLabel("UF", { exact: true }).press("Enter")
    await expect(stepHeading(page, "Seus dados para o Pix")).toBeVisible()

    expect(await attrs("Nome")).toMatchObject({ autocomplete: "given-name", name: "given-name", enterkeyhint: "next" })
    expect(await attrs("Sobrenome")).toMatchObject({ autocomplete: "family-name", name: "family-name" })
    expect(await attrs("CPF")).toMatchObject({ inputmode: "numeric", enterkeyhint: "next" })
    expect(await attrs("Email")).toMatchObject({ autocomplete: "email", type: "email", inputmode: "email" })
    expect(await attrs(/Celular/, false)).toMatchObject({ autocomplete: "tel-national", type: "tel", enterkeyhint: "done" })
    await expect(page.getByLabel(/Confirme o e-?mail/i)).toHaveCount(0)

    await fillPixPayer(page)
    await page.getByLabel("Email", { exact: true }).press("Enter")
    await expect(stepHeading(page, "Revise e confirme")).toBeVisible()
  })

  test("total sempre à vista: dock no celular, resumo fixo no desktop; frete anunciado @small", async ({ page }) => {
    await mockViaCep(page, VIACEP)
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await openCheckout(page)
    const vh = page.viewportSize()!.height

    const summary = isDesktop(page)
      ? page.getByRole("complementary", { name: "Resumo do pedido" })
      : page.getByTestId("checkout-dock")
    await expect(summary).toBeVisible()
    await expect(summary).toContainText("Total")
    await expect(summary).toContainText(money(P.lube.priceCents))

    // Motoboy: frete "a calcular" até o CEP; depois o valor, numa região aria-live.
    await deliveryOption(page, "home").click()
    await expect(summary).toContainText(/a calcular/)
    await page.getByLabel("CEP", { exact: true }).fill("14750000")
    await expect(summary.locator("[aria-live=polite]")).toContainText(money(500))
    await expect(summary).toContainText(money(P.lube.priceCents + 500))

    // Rolando até o fim, o total continua dentro da tela.
    await scrollToBottom(page)
    await expect
      .poll(async () => {
        const box = await summary.boundingBox()
        return !!box && box.y >= 0 && box.y < vh
      })
      .toBe(true)
  })

  // Navegadores que encolhem o layout com o teclado (Firefox/Samsung Internet,
  // webviews, PWA) e celular deitado: o dock vira uma linha (altura ≤ 500px).
  // O CTA tem que caber inteiro na tela, com o total ao lado.
  for (const [w, h] of [
    [320, 268],
    [390, 500],
    [844, 390],
  ] as const) {
    test(`teclado aberto / tela baixa ${w}×${h}: CTA do dock inteiro na tela, com o total @small`, async ({ page }) => {
      test.skip(isDesktop(page), "no desktop não há dock")
      await mockViaCep(page, VIACEP)
      await seedCart(page, [{ product: P.lube, quantity: 1 }])
      await openCheckout(page)
      await deliveryOption(page, "home").click()
      // Foco num campo e a altura encolhe como se o teclado abrisse.
      await page.getByLabel("CEP", { exact: true }).focus()
      await page.setViewportSize({ width: w, height: h })
      const dock = page.getByTestId("checkout-dock")
      const cta = dock.getByRole("button", { name: "Continuar para pagamento" })
      await expect(cta).toBeInViewport({ ratio: 1 })
      await expect(dock).toContainText(money(P.lube.priceCents))
      const box = (await cta.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(w)
      expect(box.height).toBeGreaterThanOrEqual(48)

      // Etapa 3 (rótulo final, o mais longo) também cabe.
      await page.getByLabel("CEP", { exact: true }).fill("14750000")
      await expect(page.getByLabel("Rua / Logradouro")).toHaveValue("Rua Teste E2E")
      await page.getByLabel("Número", { exact: true }).fill("10")
      await cta.click()
      await fillPixPayer(page)
      await dock.getByRole("button", { name: "Revisar pedido" }).click()
      const final = dock.getByRole("button", { name: /^Gerar Pix · R\$/ })
      await expect(final).toBeInViewport({ ratio: 1 })
      expect((await final.boundingBox())!.x + (await final.boundingBox())!.width).toBeLessThanOrEqual(w)
    })
  }
})
