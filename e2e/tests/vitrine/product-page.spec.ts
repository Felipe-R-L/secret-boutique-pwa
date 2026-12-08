import { test, expect, presetAgeMode } from "../support/fixtures"
import { VITRINE, addedToast, brlRe, escapeRegExp, productPageCta, readCart } from "../support/vitrine"

const SFW_TEXT = "Imagem do catálogo +18"

// Fluxo 6 — página do produto (também em 320px).
test.describe("página do produto @small", () => {
  test("galeria, variante, quantidade e adicionar", async ({ page }) => {
    const v = VITRINE.variant
    await page.goto(v.path)
    await expect(page.getByRole("heading", { level: 1, name: v.name })).toBeVisible()
    await expect(page.getByRole("main").getByText(SFW_TEXT)).toHaveCount(0)
    await expect(page.getByRole("main").getByRole("img", { name: `${v.name} - imagem 1`, exact: true })).toBeVisible()

    // Galeria: miniaturas (desktop) / pontos (celular) marcam a foto ativa.
    const gallery = page.getByRole("region", { name: `Fotos de ${v.name}` })
    const thumb2 = gallery.getByRole("button", { name: "Ver foto 2 de 2", exact: true })
    await thumb2.click()
    await expect(thumb2).toHaveAttribute("aria-current", "true")
    await expect(gallery.getByRole("button", { name: "Ver foto 1 de 2", exact: true })).not.toHaveAttribute("aria-current", "true")

    const add = productPageCta(page)
    const variants = page.getByRole("main").getByRole("radiogroup", { name: /Escolha a opção/ })
    // A variação padrão com estoque já vem marcada.
    await expect(variants.getByRole("radio", { name: new RegExp(`^${v.available}\\b`) })).toBeChecked()
    await expect(add).toBeEnabled()

    // Variante esgotada: rádio desativado, não libera escolha.
    const soldOut = variants.getByRole("radio", { name: new RegExp(`^${v.soldOut}\\b`) })
    await expect(soldOut).toBeDisabled()
    await expect(soldOut).toContainText(/esgotado/i)

    await variants.getByRole("radio", { name: new RegExp(`^${v.available}\\b`) }).click()
    await expect(add).toBeEnabled()
    await expect(add).toHaveText(brlRe(v.priceCents))

    // "−" em 1 fica desativado (não desce de 1).
    await expect(page.getByRole("main").getByRole("button", { name: "Diminuir quantidade" })).toBeDisabled()
    await expect(add).toHaveText(brlRe(v.priceCents))
    await page.getByRole("main").getByRole("button", { name: "Aumentar quantidade" }).click()
    await expect(add).toHaveText(brlRe(v.priceCents * 2))

    await add.click()
    await expect(addedToast(page)).toContainText(v.name)
    await expect
      .poll(async () => (await readCart(page)).map((i) => [i.product.name, i.variant?.label, i.quantity]))
      .toEqual([[v.name, v.available, 2]])
  })

  test("breadcrumb, 'Mais em <categoria>' e JSON-LD", async ({ page }) => {
    const v = VITRINE.variant
    await page.goto(v.path)

    const crumbs = page.getByRole("navigation", { name: "Você está em" })
    await expect(crumbs.getByRole("link", { name: "Loja" })).toHaveAttribute("href", "/")
    await expect(crumbs.getByRole("link", { name: v.category })).toHaveAttribute("href", v.categoryPath)
    await expect(crumbs.getByText(v.name)).toBeVisible()

    const more = page.getByRole("region", { name: `Mais em ${v.category}` })
    await expect(more).toBeVisible()
    const links = more.getByRole("link")
    await expect(links.first()).toHaveAttribute("href", /^\/produto\//)
    expect(await links.count()).toBeGreaterThan(0)

    // Dados estruturados do produto.
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents()
    const nodes = blocks.flatMap((b) => {
      const j = JSON.parse(b)
      return Array.isArray(j) ? j : j["@graph"] ?? [j]
    })
    const product = nodes.find((n: Record<string, unknown>) => n["@type"] === "Product")
    expect(product, "JSON-LD com @type Product").toBeTruthy()
    expect(product.name).toBe(v.name)
    expect(product.offers).toBeTruthy()

    // Navega pelo breadcrumb até a categoria.
    await crumbs.getByRole("link", { name: v.category }).click()
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(v.categoryPath)}$`))
  })
})

test.describe("página do produto no modo SFW @small @no-age-preset", () => {
  test.beforeEach(async ({ context }) => {
    await presetAgeMode(context, "sfw")
  })

  test("produto +18 fica borrado com opção de mudar o catálogo; produto livre não", async ({ page }) => {
    await page.goto(VITRINE.variant.path)
    const main = page.getByRole("main")
    await expect(main.getByText(SFW_TEXT).first()).toBeVisible()
    // A foto fica fora da árvore de acessibilidade enquanto borrada.
    await expect(main.getByRole("img", { name: `${VITRINE.variant.name} - imagem 1`, exact: true })).toHaveCount(0)
    await expect(main.getByRole("button", { name: "Mudar catálogo" }).first()).toBeVisible()

    await page.goto(VITRINE.free.path)
    await expect(page.getByRole("heading", { level: 1, name: VITRINE.free.name })).toBeVisible()
    await expect(page.getByRole("main").getByRole("img", { name: `${VITRINE.free.name} - imagem 1`, exact: true })).toBeVisible()
    await expect(page.getByRole("main").getByText(SFW_TEXT)).toHaveCount(0)
  })
})
