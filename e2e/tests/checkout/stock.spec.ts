import { test, expect, SEED } from "../support/fixtures"
import {
  CART_KEY,
  P,
  seedCart,
  continueBtn,
  deliveryOption,
  openCheckout,
  paymentOption,
  submitBtn,
} from "../support/checkout"

// Fluxo 17 — estoque.
// Hoje um produto esgotado (in_stock = false) sai do catálogo inteiro: a
// página dele dá 404 e ele não aparece na vitrine. No produto, o "+" para no
// estoque menos o que já está na sacola; o servidor ainda recusa no envio se a
// sacola passar do estoque (ex.: estoque caiu depois).

test.describe("estoque", () => {
  test("produto esgotado não pode ser adicionado", async ({ page }) => {
    const res = await page.goto(P.soldOut.path)
    expect(res?.status()).toBe(404)
    await expect(page.getByRole("button", { name: /Pôr na sacola/i })).toHaveCount(0)

    await page.goto("/")
    // A grade carregou (há botões de compra), mas não o do produto esgotado.
    await expect(page.getByRole("button", { name: /^Pôr .+ na sacola$/ }).first()).toBeVisible()
    await expect(page.getByRole("button", { name: new RegExp(`Pôr ${P.soldOut.name}`, "i") })).toHaveCount(0)
  })

  test("variante esgotada não pode ser adicionada; a disponível sim @small", async ({ page }) => {
    await page.goto(SEED.productWithVariants)
    const main = page.getByRole("main")
    const add = main.getByRole("button", { name: /^(Pôr na sacola|Escolha uma|Sem estoque)/ })
    // Aurora: Tamanho e Cor viram dois grupos de rádio; a padrão com estoque (M / Vinho) já vem marcada.
    const size = main.getByRole("radiogroup", { name: /^Tamanho/ })
    const color = main.getByRole("radiogroup", { name: /^Cor/ })
    await expect(size.getByRole("radio", { name: /^M\b/ })).toBeChecked()
    await expect(color.getByRole("radio", { name: /^Vinho\b/ })).toBeChecked()
    await expect(add).toBeEnabled()

    // M / Preto está esgotada: com M escolhido, "Preto" fica desativado com "esgotado" escrito; nem um clique forçado marca.
    const preto = color.getByRole("radio", { name: /^Preto\b/ })
    await expect(preto).toBeDisabled()
    await expect(preto).toContainText(/esgotado/i)
    await preto.click({ force: true })
    await expect(preto).not.toBeChecked()
    await expect(color.getByRole("radio", { name: /^Vinho\b/ })).toBeChecked()
    await expect(page.getByText(/Indisponível no momento/i)).toHaveCount(0)

    // Trocar para P mantém a cor (P / Vinho tem estoque); em P, Rosé fica esgotada.
    await size.getByRole("radio", { name: /^P\b/ }).click()
    await expect(color.getByRole("radio", { name: /^Vinho\b/ })).toBeChecked()
    await expect(color.getByRole("radio", { name: /^Rosé/ })).toBeDisabled()
    await expect(add).toBeEnabled()
    await size.getByRole("radio", { name: /^M\b/ }).click()
    await expect(main.getByRole("button", { name: /^Pôr na sacola/ })).toBeEnabled()
  })

  test("Tamanho e Cor: trocar para combinação esgotada escolhe a 1ª cor com estoque e o carrinho leva o rótulo certo @small", async ({ page }) => {
    await page.goto(SEED.productWithVariants)
    const main = page.getByRole("main")
    const size = main.getByRole("radiogroup", { name: /^Tamanho/ })
    const color = main.getByRole("radiogroup", { name: /^Cor/ })
    await expect(size.getByRole("radio")).toHaveCount(4)
    await expect(color.getByRole("radio")).toHaveCount(3)
    // Nenhum tamanho está todo esgotado, então todos ficam disponíveis.
    for (const s of ["P", "M", "G", "GG"]) await expect(size.getByRole("radio", { name: new RegExp(`^${s}\\b`) })).toBeEnabled()

    // GG só tem Preto: Vinho (marcada) está esgotada em GG → a cor vai para Preto.
    await size.getByRole("radio", { name: /^GG\b/ }).click()
    await expect(size.getByRole("radio", { name: /^GG\b/ })).toBeChecked()
    await expect(color.getByRole("radio", { name: /^Preto\b/ })).toBeChecked()
    await expect(color.getByRole("radio", { name: /^Vinho\b/ })).toBeDisabled()
    await expect(color.getByRole("radio", { name: /^Rosé/ })).toBeDisabled()
    await expect(main.getByRole("radiogroup", { name: /^Cor/ })).toBeVisible()

    await main.getByRole("button", { name: /^Pôr na sacola/ }).click()
    await expect(page.getByText("Guardado na sacola").first()).toBeVisible()
    await expect
      .poll(async () => {
        const raw = await page.evaluate((k) => sessionStorage.getItem(k), CART_KEY)
        const items = (raw ? JSON.parse(raw).state.items : []) as Array<{ variant?: { label: string }; quantity: number }>
        return items.map((i) => [i.variant?.label, i.quantity])
      })
      .toEqual([["GG / Preto", 1]])
  })

  test("CTA da página na 1ª tela com Tamanho e Cor (390px)", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "medida do celular de 390px")
    await page.goto(SEED.productWithVariants)
    const cta = page.getByRole("main").getByTestId("product-cta")
    await expect(cta).toBeVisible()
    const box = (await cta.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(844)
  })

  test("o '+' para no estoque e avisa 'Só N disponíveis' @small", async ({ page }) => {
    await page.goto(SEED.productWithVariants)
    const main = page.getByRole("main")
    // P / Vinho: 2 un.
    await main.getByRole("radiogroup", { name: /^Tamanho/ }).getByRole("radio", { name: /^P\b/ }).click()
    await expect(main.getByRole("radiogroup", { name: /^Cor/ }).getByRole("radio", { name: /^Vinho\b/ })).toBeChecked()
    const inc = main.getByRole("button", { name: "Aumentar quantidade" })
    const note = main.getByTestId("stock-limit")
    await expect(inc).toBeEnabled()
    await expect(note).toBeHidden()
    await inc.click()
    await expect(main.getByRole("group", { name: /^Quantidade/ })).toContainText("2")
    await expect(inc).toBeDisabled()
    await expect(note).toHaveText("Só 2 disponíveis")

    // Pôr 1 na sacola: na volta, sobra 1 (desconta o que já está na sacola).
    await main.getByRole("button", { name: "Diminuir quantidade" }).click()
    await main.getByRole("button", { name: /^Pôr na sacola/ }).click()
    await expect(page.getByText("Guardado na sacola").first()).toBeVisible()
    await expect(inc).toBeDisabled()
    await expect(note).toHaveText("Só mais 1 disponível")

    // A última: o CTA trava e explica.
    await main.getByRole("button", { name: /^Pôr na sacola/ }).click()
    await expect(main.getByTestId("product-cta")).toBeDisabled()
    await expect(main.getByTestId("product-cta")).toHaveText(/Tudo já na sacola/)
    await expect(note).toHaveText(/já pôs as 2 unidades na sacola/)
  })

  test("quantidade acima do estoque gera erro no envio e o pedido não é criado", async ({ page }) => {
    // Sabonete Íntimo Neutro: 1 un. em estoque; a sacola chega com 5 (a tela
    // não deixa passar do estoque, mas o estoque pode cair depois de pôr na
    // sacola). O servidor tem de recusar no envio.
    await seedCart(page, [{ product: P.lowStock, quantity: 5 }])
    await openCheckout(page)
    // A sacola já avisa que passou do estoque atual (sem bloquear o envio).
    await expect(page.getByTestId("cart-stock-limit")).toHaveText(/Só 1 disponível/)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await paymentOption(page, "card").click()
    await continueBtn(page).click()
    await submitBtn(page).click()

    // O erro do envio é um role="alert" perto do CTA.
    await expect(page.getByRole("alert").filter({ hasText: /Estoque insuficiente/i })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/solicitado: 5/i)).toBeVisible()
    await expect(page).toHaveURL(/\/cart/)
    // Continua no checkout, podendo corrigir.
    await expect(submitBtn(page)).toBeEnabled()
  })

  test("no /cart o '+' para no estoque e avisa 'Só N disponíveis' @small", async ({ page }) => {
    // Sabonete Íntimo Neutro: 1 un. em estoque. Lubrificante: 60 un.
    await seedCart(page, [
      { product: P.lowStock, quantity: 1 },
      { product: P.lube, quantity: 1 },
    ])
    await page.goto("/cart")
    const low = page.getByRole("article", { name: `Item: ${P.lowStock.name}` })
    const lube = page.getByRole("article", { name: `Item: ${P.lube.name}` })
    await expect(low).toBeVisible()
    const incLow = low.getByRole("button", { name: `Aumentar quantidade de ${P.lowStock.name}` })
    await expect(incLow).toBeDisabled()
    await expect(low.getByTestId("cart-stock-limit")).toHaveText("Só 1 disponível")
    // Um clique forçado não passa do estoque.
    await incLow.click({ force: true })
    await expect(low.getByRole("group", { name: `Quantidade de ${P.lowStock.name}` })).toContainText("1")

    // Com estoque sobrando, o "+" funciona e não há aviso.
    const incLube = lube.getByRole("button", { name: `Aumentar quantidade de ${P.lube.name}` })
    await expect(incLube).toBeEnabled()
    await incLube.click()
    await expect(lube.getByRole("group", { name: `Quantidade de ${P.lube.name}` })).toContainText("2")
    await expect(lube.getByTestId("cart-stock-limit")).toHaveCount(0)
    await expect
      .poll(async () => {
        const raw = await page.evaluate((k) => sessionStorage.getItem(k), CART_KEY)
        return (raw ? JSON.parse(raw).state.items : []).map((i: { quantity: number }) => i.quantity)
      })
      .toEqual([1, 2])
  })
})
