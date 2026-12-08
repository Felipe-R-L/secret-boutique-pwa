import { test, expect, mockViaCep } from "../support/fixtures"
import {
  P,
  addFromProductPage,
  brlRe,
  continueBtn,
  deliveryOption,
  expectStepBlocked,
  fillPixPayer,
  openCheckout,
  paymentOption,
  seedCart,
  stepHeading,
  submitBtn,
} from "../support/checkout"
import type { Page } from "@playwright/test"

// Fluxo 12 — entrega por motoboy. Frete por faixa de CEP (lib/delivery-zones.ts):
// Pitangueiras R$ 5 (grátis a partir de R$ 60 em produtos), Viradouro R$ 10,
// Bebedouro R$ 15. Pedido mínimo R$ 20. Só Pix. ViaCEP sempre simulada.

const VIACEP = {
  "14750000": { logradouro: "Rua Teste E2E", bairro: "Centro", localidade: "Pitangueiras", uf: "SP" },
  "14740000": { logradouro: "Avenida Teste E2E", bairro: "Jardim", localidade: "Viradouro", uf: "SP" },
  "14700000": { logradouro: "Travessa Teste E2E", bairro: "Vila", localidade: "Bebedouro", uf: "SP" },
  "01001000": { logradouro: "Praça da Sé", bairro: "Sé", localidade: "São Paulo", uf: "SP" },
  // CEP dentro da faixa de Pitangueiras que a ViaCEP "não conhece": fora da
  // área, o aviso de área tem prioridade sobre o erro da ViaCEP.
  "14750999": "error" as const,
}

const cepInput = (page: Page) => page.getByLabel("CEP", { exact: true })
// Frete do CEP: role=status (aria-live), anunciado quando muda.
const feeLine = (page: Page) => page.getByRole("status").filter({ hasText: /Frete para/i })

async function chooseHome(page: Page) {
  await deliveryOption(page, "home").click()
  await expect(cepInput(page)).toBeVisible()
}

test.describe("checkout · entrega por motoboy", () => {
  test.beforeEach(async ({ page }) => {
    await mockViaCep(page, VIACEP)
  })

  test("frete por cidade do CEP e endereço preenchido pela ViaCEP", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }]) // R$ 24,90: acima do mínimo, abaixo do frete grátis
    await openCheckout(page)
    await chooseHome(page)

    const cases = [
      { cep: "14750000", city: "Pitangueiras", fee: 500, street: "Rua Teste E2E" },
      { cep: "14740000", city: "Viradouro", fee: 1000, street: "Avenida Teste E2E" },
      { cep: "14700000", city: "Bebedouro", fee: 1500, street: "Travessa Teste E2E" },
    ]
    for (const c of cases) {
      await cepInput(page).fill(c.cep)
      await expect(cepInput(page)).toHaveValue(`${c.cep.slice(0, 5)}-${c.cep.slice(5)}`)
      await expect(feeLine(page)).toContainText(c.city)
      await expect(feeLine(page)).toContainText(brlRe(c.fee))
      await expect(page.getByLabel("Rua / Logradouro")).toHaveValue(c.street)
      await expect(page.getByLabel("Cidade", { exact: true })).toHaveValue(c.city)
      await expect(page.getByLabel("UF", { exact: true })).toHaveValue("SP")
    }
    // Pitangueiras informa a partir de quanto o frete é grátis.
    await cepInput(page).fill("14750000")
    await expect(feeLine(page)).toContainText(/grátis a partir de R\$\s60,00/i)
  })

  test("frete grátis em Pitangueiras a partir de R$ 60 em produtos (só lá)", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 3 }]) // R$ 74,70
    await openCheckout(page)
    await chooseHome(page)

    await cepInput(page).fill("14750000")
    await expect(feeLine(page)).toContainText(/Pitangueiras:\s*grátis/i)

    await cepInput(page).fill("14740000")
    await expect(feeLine(page)).toContainText(brlRe(1000))
  })

  test("etapa 1 já mostra 'só Pix', pedido mínimo e o frete de cada cidade @small", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await openCheckout(page)
    // Antes de escolher o motoboy e de digitar CEP: as regras estão no próprio cartão.
    const home = deliveryOption(page, "home")
    await expect(home).toContainText("Só Pix")
    await expect(home).toContainText(brlRe(2000))
    await expect(home).toContainText(/Pitangueiras: R\$\s5,00 \(grátis acima de R\$\s60,00\)/)
    await expect(home).toContainText(/Viradouro: R\$\s10,00/)
    await expect(home).toContainText(/Bebedouro: R\$\s15,00/)
    await expect(deliveryOption(page, "pickup")).toContainText("Grátis")
    await expect(deliveryOption(page, "room")).toContainText("Grátis")
  })

  test("CEP fora da área é recusado", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await openCheckout(page)
    await chooseHome(page)

    await cepInput(page).fill("01001000")
    await expect(page.getByText(/Ainda não entregamos nesse CEP/i)).toBeVisible()
    await expect(page.getByText(/Pitangueiras, Viradouro e Bebedouro/).first()).toBeVisible()
    await page.getByLabel("Número", { exact: true }).fill("100")
    await expectStepBlocked(page, "Como você quer receber?", /CEP/)
    await expect(cepInput(page)).toHaveAttribute("aria-invalid", "true")
  })

  test("pedido abaixo do mínimo não avança", async ({ page }) => {
    await seedCart(page, [{ product: P.condom, quantity: 1 }]) // R$ 4,90
    await openCheckout(page)
    await chooseHome(page)

    await expect(page.getByText(/Pedido mínimo para entrega por motoboy/i)).toContainText(brlRe(2000))
    await cepInput(page).fill("14750000")
    await expect(page.getByLabel("Rua / Logradouro")).toHaveValue("Rua Teste E2E")
    await page.getByLabel("Número", { exact: true }).fill("100")
    await expectStepBlocked(page, "Como você quer receber?", /pedido mínimo do motoboy/)
  })

  test("erro da ViaCEP aparece e o endereço pode ser digitado à mão", async ({ page }) => {
    await seedCart(page, [{ product: P.lube, quantity: 1 }])
    await openCheckout(page)
    await chooseHome(page)

    await cepInput(page).fill("14750999")
    await expect(page.getByText(/CEP não encontrado/i)).toBeVisible()
    await expect(page.getByLabel("Rua / Logradouro")).toHaveValue("")

    // Falha de rede da ViaCEP também vira mensagem, sem travar o formulário.
    await page.unroute("**/viacep.com.br/ws/**")
    await page.route("**/viacep.com.br/ws/**", (r) => r.fulfill({ status: 500, body: "" }))
    await cepInput(page).fill("14750000")
    await expect(page.getByText(/Não foi possível consultar o CEP/i)).toBeVisible()
    // CEP na área: o frete ainda é calculado pela faixa e dá para digitar o endereço.
    await page.getByLabel("Rua / Logradouro").fill("Rua Digitada E2E")
    await page.getByLabel("Número", { exact: true }).fill("10")
    await page.getByLabel("Bairro").fill("Centro")
    await page.getByLabel("Cidade", { exact: true }).fill("Pitangueiras")
    await page.getByLabel("UF", { exact: true }).fill("sp")
    await expect(page.getByLabel("UF", { exact: true })).toHaveValue("SP")
    await continueBtn(page).click()
    await expect(stepHeading(page, "Seus dados para o Pix")).toBeVisible()
  })

  test("motoboy exige Pix: sem opção de pagar na entrega, pede dados do pagador @small", async ({ page }) => {
    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await chooseHome(page)

    await cepInput(page).fill("14740000")
    await expect(page.getByLabel("Rua / Logradouro")).toHaveValue("Avenida Teste E2E")
    // Falta o número: a etapa não avança e o campo é marcado.
    await expectStepBlocked(page, "Como você quer receber?", /número/)
    await expect(page.getByLabel("Número", { exact: true })).toHaveAttribute("aria-invalid", "true")
    await page.getByLabel("Número", { exact: true }).fill("123")
    await page.getByLabel(/Complemento/).fill("Apto 1")
    await continueBtn(page).click()

    await expect(page.getByText(/pagas online, via Pix/i)).toBeVisible()
    await expect(paymentOption(page, "card")).toHaveCount(0)
    await expect(paymentOption(page, "cash")).toHaveCount(0)
    await expectStepBlocked(page, "Seus dados para o Pix", /nome/)

    await fillPixPayer(page)
    await continueBtn(page).click()

    await expect(page.getByText(/Entrega:.*motoboy.*Viradouro/i)).toBeVisible()
    await expect(page.getByText(/Avenida Teste E2E, 123 - Apto 1/)).toBeVisible()
    await expect(page.getByText(/Pix \(pagamento online\)/i)).toBeVisible()
    // Subtotal + frete = total.
    await expect(page.getByText(brlRe(1000)).first()).toBeVisible()
    await expect(page.getByText(brlRe(P.lube.priceCents + 1000)).first()).toBeVisible()
    await expect(submitBtn(page)).toBeEnabled()
    // O envio (Pix) é coberto em pix.spec.ts.
  })
})
