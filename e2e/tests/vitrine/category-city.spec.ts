import { test, expect } from "../support/fixtures"
import { VITRINE, escapeRegExp } from "../support/vitrine"

// Fluxo 7 — páginas de categoria e de entrega por cidade.
test.describe("categoria e entrega/[cidade]", () => {
  test("categoria lista os produtos com links, breadcrumb e outras categorias", async ({ page }) => {
    const v = VITRINE.variant
    await page.goto(v.categoryPath)
    await expect(page.getByRole("heading", { level: 1, name: v.category })).toBeVisible()

    const crumbs = page.getByRole("navigation", { name: "Você está em" })
    await expect(crumbs.getByRole("link", { name: "Loja" })).toHaveAttribute("href", "/")
    await expect(crumbs.getByText(v.category)).toBeVisible()

    // "N produtos em ..." bate com a quantidade de links de produto.
    const intro = page.getByText(/^\d+ produtos? em /)
    const count = Number(((await intro.textContent()) ?? "").match(/\d+/)?.[0])
    const productLinks = page.getByRole("main").getByRole("link").filter({ has: page.getByRole("heading") })
    await expect(productLinks).toHaveCount(count)
    await expect(page.getByRole("link", { name: new RegExp(`^${escapeRegExp(v.name)}`) })).toHaveAttribute("href", v.path)

    // Outras categorias.
    const others = page.getByRole("navigation", { name: "Outras categorias" })
    await others.getByRole("link", { name: "Vibradores", exact: true }).click()
    await expect(page).toHaveURL(/\/categoria\/vibradores$/)
    await expect(page.getByRole("heading", { level: 1, name: "Vibradores" })).toBeVisible()

    // Link de produto abre a página do produto.
    await page.goBack()
    await page.getByRole("link", { name: new RegExp(`^${escapeRegExp(v.name)}`) }).click()
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(v.path)}$`))
    await expect(page.getByRole("heading", { level: 1, name: v.name })).toBeVisible()
  })

  test("entrega/[cidade] mostra a cidade, destaques e links para outras cidades", async ({ page }) => {
    // Antes da It4 respondia 404 depois de qualquer revalidatePath("/", "layout")
    // (avaliação nova, produto salvo): dynamicParams=false + cache expirado =
    // NoFallbackError. Corrigido com dynamicParams=true; ver CHANGELOG-testes.md.
    await page.goto("/entrega/pitangueiras")
    await expect(page.getByRole("heading", { level: 1, name: /Pitangueiras/ })).toBeVisible()

    const crumbs = page.getByRole("navigation", { name: "Você está em" })
    await expect(crumbs.getByRole("link", { name: "Loja" })).toHaveAttribute("href", "/")
    await expect(crumbs.getByText("Entrega em Pitangueiras")).toBeVisible()

    const highlights = page.getByRole("region", { name: "Destaques da loja" })
    const links = highlights.getByRole("link")
    await expect(links.first()).toHaveAttribute("href", /^\/produto\//)

    // Abre um produto destacado.
    const href = await links.first().getAttribute("href")
    await links.first().click()
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(href!)}$`))
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()

    // Outras cidades.
    await page.goBack()
    await page.getByRole("main").getByRole("link", { name: "Viradouro", exact: true }).click()
    await expect(page).toHaveURL(/\/entrega\/viradouro$/)
    await expect(page.getByRole("heading", { level: 1, name: /Viradouro/ })).toBeVisible()

    // CTA para o catálogo.
    await page.getByRole("link", { name: "Ver produtos" }).click()
    await expect(page).toHaveURL(/\/(#catalog)?$/)
  })
})
