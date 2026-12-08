import { test, expect } from "../support/fixtures"
import {
  VITRINE,
  addedToast,
  brlRe,
  escapeRegExp,
  gotoHome,
  isMobileProject,
  openQuickViewFromCard,
  quickView,
  readCart,
} from "../support/vitrine"

// Fluxo 4 — detalhe rápido: bottom sheet (vaul) no celular, dialog no desktop (ResponsiveSheet).
// Os dois são um role=dialog com o nome do produto; o teste é o mesmo.
test.describe("detalhe rápido", () => {
  test("galeria: miniaturas, setas, indicadores, autoplay e pausa", async ({ page }, info) => {
    const { name } = VITRINE.gallery
    await gotoHome(page)
    const dialog = await openQuickViewFromCard(page, name)
    // Tira o ponteiro de cima da galeria: o hover pausa o autoplay, e o clique
    // emulado deixa o mouse parado onde o drawer/modal acabou de abrir.
    await page.mouse.move(2, 2)

    const image = (n: number) => dialog.getByRole("img", { name: `${name} - imagem ${n}`, exact: true })
    await expect(image(1)).toBeInViewport({ ratio: 0.6 })

    // Autoplay: sem interação, a foto avança sozinha (intervalo de 5 s).
    await expect(image(2)).toBeInViewport({ ratio: 0.6, timeout: 9_000 })

    // Pausa manual do autoplay.
    // TODO(redesign): o controle é um botão cujo nome troca; aria-pressed seria mais claro.
    await dialog.getByRole("button", { name: "Pausar carrossel automático" }).click()
    await expect(dialog.getByRole("button", { name: "Reproduzir carrossel automaticamente" })).toBeVisible()

    // Miniatura (desktop) / ponto (celular): os dois são "Ver foto N de M", com aria-current na ativa.
    const total = VITRINE.gallery.images
    const pick = (n: number) => dialog.getByRole("button", { name: `Ver foto ${n} de ${total}`, exact: true })
    await pick(3).click()
    await expect(image(3)).toBeInViewport({ ratio: 0.6 })
    await expect(pick(3)).toHaveAttribute("aria-current", "true")

    // Indicador de volta à 1ª.
    await pick(1).click()
    await expect(image(1)).toBeInViewport({ ratio: 0.6 })
    await expect(pick(1)).toHaveAttribute("aria-current", "true")

    // Setas (só em aparelho com mouse; no toque o swipe é testado em gestures-produto.spec.ts).
    // Sem loop: na 1ª foto o "anterior" fica desativado.
    if (!isMobileProject(info)) {
      await expect(dialog.getByRole("button", { name: "Foto anterior", exact: true })).toBeDisabled()
      await dialog.getByRole("button", { name: "Próxima foto", exact: true }).click()
      await expect(image(2)).toBeInViewport({ ratio: 0.6 })
      await dialog.getByRole("button", { name: "Próxima foto", exact: true }).click()
      await expect(image(total)).toBeInViewport({ ratio: 0.6 })
      await dialog.getByRole("button", { name: "Foto anterior", exact: true }).click()
      await expect(image(total - 1)).toBeInViewport({ ratio: 0.6 })
    }
  })

  test("variante (inclusive esgotada), quantidade e adicionar", async ({ page }) => {
    const v = VITRINE.variant
    await gotoHome(page)
    await page.getByRole("button", { name: `Ver opções de ${v.name}`, exact: true }).click()
    const dialog = quickView(page, v.name)
    await expect(dialog).toBeVisible()

    const addBtn = dialog.getByRole("button", { name: /^(Pôr na sacola|Escolha uma|Sem estoque)/ })
    const variants = dialog.getByRole("radiogroup", { name: /Escolha a opção/ })
    // A 1ª variação com estoque já vem marcada e o CTA já compra.
    await expect(variants.getByRole("radio", { name: new RegExp(`^${v.available}\\b`) })).toBeChecked()
    await expect(addBtn).toBeEnabled()

    // Variante esgotada: rádio desativado, com "esgotado" escrito; não pode ser escolhida.
    const soldOut = variants.getByRole("radio", { name: new RegExp(`^${v.soldOut}\\b`) })
    await expect(soldOut).toBeDisabled()
    await expect(soldOut).toContainText(/esgotado/i)
    await expect(soldOut).not.toBeChecked()

    // Variante disponível.
    await variants.getByRole("radio", { name: new RegExp(`^${v.available}\\b`) }).click()
    await expect(addBtn).toBeEnabled()
    await expect(addBtn).toHaveText(brlRe(v.priceCents))

    // Quantidade: "−" em 1 fica desativado (não desce de 1); "+" soma; o total acompanha.
    await expect(dialog.getByRole("button", { name: "Diminuir quantidade" })).toBeDisabled()
    await expect(addBtn).toHaveText(brlRe(v.priceCents))
    await dialog.getByRole("button", { name: "Aumentar quantidade" }).click()
    await dialog.getByRole("button", { name: "Aumentar quantidade" }).click()
    await expect(addBtn).toHaveText(brlRe(v.priceCents * 3))
    await dialog.getByRole("button", { name: "Diminuir quantidade" }).click()
    await expect(addBtn).toHaveText(brlRe(v.priceCents * 2))

    // CTA do rodapé fixo inteiro na tela: clique comum.
    await expect(addBtn).toBeInViewport({ ratio: 1 })
    await addBtn.click()
    await expect(dialog).toBeHidden()
    await expect(addedToast(page)).toContainText(v.name)
    await expect
      .poll(async () => (await readCart(page)).map((i) => [i.product.name, i.variant?.label, i.quantity]))
      .toEqual([[v.name, v.available, 2]])
  })

  test("Tamanho e Cor em dois grupos; nenhuma pílula some atrás do rodapé @small", async ({ page }) => {
    const name = "Conjunto de Renda Aurora"
    await gotoHome(page)
    await page.getByRole("button", { name: `Ver opções de ${name}`, exact: true }).click()
    const dialog = quickView(page, name)
    await expect(dialog).toBeVisible()
    const size = dialog.getByRole("radiogroup", { name: /^Tamanho/ })
    const color = dialog.getByRole("radiogroup", { name: /^Cor/ })
    await expect(size.getByRole("radio", { name: /^M\b/ })).toBeChecked()
    await expect(color.getByRole("radio", { name: /^Vinho\b/ })).toBeChecked()

    // Cada pílula, rolada até a tela, recebe o toque (o rodapé fixo não fica por cima).
    const cta = dialog.getByTestId("product-cta")
    for (const radio of await dialog.getByRole("radio").all()) {
      await radio.scrollIntoViewIfNeeded()
      const hit = await radio.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return top != null && el.contains(top)
      })
      expect(hit).toBe(true)
    }

    // GG só tem Preto: a cor acompanha e o CTA compra GG / Preto.
    await size.getByRole("radio", { name: /^GG\b/ }).click()
    await expect(color.getByRole("radio", { name: /^Preto\b/ })).toBeChecked()
    await expect(color.getByRole("radio", { name: /^Rosé/ })).toBeDisabled()
    await expect(cta).toBeInViewport({ ratio: 1 })
    await cta.click()
    await expect(dialog).toBeHidden()
    await expect
      .poll(async () => (await readCart(page)).map((i) => [i.variant?.label, i.quantity]))
      .toEqual([["GG / Preto", 1]])
  })

  test("'Ver página do produto' leva à página do produto", async ({ page }) => {
    await gotoHome(page)
    const dialog = await openQuickViewFromCard(page, VITRINE.simple.name)
    await dialog.getByRole("link", { name: "Ver página do produto" }).click()
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(VITRINE.simple.path)}$`))
    await expect(page.getByRole("heading", { level: 1, name: VITRINE.simple.name })).toBeVisible()
  })

  test("fechar o detalhe", async ({ page }, info) => {
    await gotoHome(page)
    let dialog = await openQuickViewFromCard(page, VITRINE.simple.name)
    await dialog.getByRole("button", { name: "Fechar produto", exact: true }).click()
    await expect(dialog).toBeHidden()

    if (!isMobileProject(info)) {
      dialog = await openQuickViewFromCard(page, VITRINE.simple.name)
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
    }
  })

  test("relacionados no modal do desktop trocam o produto exibido", async ({ page }, info) => {
    test.skip(isMobileProject(info), "relacionados só aparecem no modal do desktop")
    const v = VITRINE.variant
    await gotoHome(page)
    await page.getByRole("button", { name: `Ver opções de ${v.name}`, exact: true }).click()
    const dialog = quickView(page, v.name)
    await expect(dialog).toBeVisible()
    const relatedHeading = dialog.getByRole("heading", { name: "Produtos Relacionados" })
    await relatedHeading.scrollIntoViewIfNeeded()
    await expect(relatedHeading).toBeVisible()

    const siblings = new RegExp(`^(${VITRINE.variantCategorySiblings.map(escapeRegExp).join("|")})$`)
    const related = dialog.getByRole("button", { name: siblings })
    await expect(related.first()).toBeVisible()
    const relatedName = (await related.first().getAttribute("aria-label")) ?? (await related.first().getByRole("img").getAttribute("alt"))
    await related.first().click()
    await expect(quickView(page, relatedName!)).toBeVisible()
  })
})
