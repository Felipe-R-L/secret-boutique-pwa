import type { Page } from "@playwright/test"
import { test, expect } from "../support/fixtures"
import { VITRINE, addFromProductPage, brl, readCart } from "../support/vitrine"

/** Resumo da sacola: "<n> item(ns) · R$ subtotal" — n conta UNIDADES (antes contava linhas). */
async function expectSummary(page: Page, units: number, totalCents: number) {
  await expect(page.getByTestId("bag-summary")).toHaveText(
    new RegExp(`^${units} (item|itens)\\s*·\\s*${brl(totalCents)}$`),
  )
}

async function openCartWithSimpleItem(page: Page) {
  await addFromProductPage(page, VITRINE.simple.path, VITRINE.simple.name)
  // Ícone do carrinho no cabeçalho.
  await page.getByRole("banner").getByRole("link", { name: "Ver carrinho", exact: true }).click()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.getByRole("heading", { level: 3, name: VITRINE.simple.name })).toBeVisible()
}

// Fluxo 9 — carrinho (também em 320px).
// Cada item é um <article> nomeado "Item: <produto>" e os botões citam o produto
// ("Aumentar quantidade de X", "Remover X da sacola").
// Decisão (It3): o "−" para em 1 (fica desativado, como na página do produto);
// tirar o item é pelo botão de remover, que oferece "Desfazer".
test.describe("carrinho @small", () => {
  test("alterar quantidade atualiza o total; '−' para em 1 e remover tira o item", async ({ page }) => {
    const { priceCents, name } = VITRINE.simple
    await openCartWithSimpleItem(page)
    await expectSummary(page, 1, priceCents)
    const item = page.getByRole("article", { name: `Item: ${name}` })
    const inc = item.getByRole("button", { name: `Aumentar quantidade de ${name}` })
    const dec = item.getByRole("button", { name: `Diminuir quantidade de ${name}` })

    await inc.click()
    await expectSummary(page, 2, priceCents * 2)
    await inc.click()
    await expectSummary(page, 3, priceCents * 3)
    await dec.click()
    await expectSummary(page, 2, priceCents * 2)
    await dec.click()
    await expectSummary(page, 1, priceCents)
    await expect.poll(async () => (await readCart(page)).map((i) => i.quantity)).toEqual([1])

    // "−" em 1 fica desativado; o item só sai pelo remover.
    await expect(dec).toBeDisabled()
    await dec.click({ force: true })
    await expect.poll(async () => (await readCart(page)).map((i) => i.quantity)).toEqual([1])
    await item.getByRole("button", { name: `Remover ${name} da sacola` }).click()
    await expect(page.getByRole("heading", { name: "Sacola vazia, por enquanto." })).toBeVisible()
    expect(await readCart(page)).toEqual([])
  })

  test("remover e Desfazer devolve o item com a mesma quantidade", async ({ page }) => {
    const { priceCents, name } = VITRINE.simple
    await openCartWithSimpleItem(page)
    await page.getByRole("button", { name: `Aumentar quantidade de ${name}` }).click()
    await expectSummary(page, 2, priceCents * 2)

    await page.getByRole("button", { name: `Remover ${name} da sacola` }).click()
    await expect(page.getByRole("heading", { level: 3, name })).toHaveCount(0)
    const toast = page.getByRole("listitem").filter({ hasText: "Item removido do carrinho" })
    await expect(toast).toContainText(name)

    await toast.getByRole("button", { name: "Desfazer" }).click()
    await expect(page.getByRole("heading", { level: 3, name })).toBeVisible()
    await expectSummary(page, 2, priceCents * 2)
    await expect.poll(async () => (await readCart(page)).map((i) => [i.product.name, i.quantity])).toEqual([[name, 2]])
  })

  test("cross-sell '+' adiciona a sugestão ao carrinho", async ({ page }) => {
    await openCartWithSimpleItem(page)
    const suggestions = page.getByRole("region", { name: "Sugestões de produtos" })
    await expect(suggestions.getByRole("heading", { name: "Você também pode gostar" })).toBeVisible()

    const add = suggestions.getByRole("button", { name: /^Pôr .+ na sacola$/ }).first()
    const label = (await add.getAttribute("aria-label"))!
    const suggested = label.replace(/^Pôr /, "").replace(/ na sacola$/, "")
    expect(suggested).not.toBe(VITRINE.simple.name)

    // A fileira rola na horizontal no celular.
    await add.scrollIntoViewIfNeeded()
    await add.click()
    await expect(page.getByRole("heading", { level: 3, name: suggested, exact: true })).toBeVisible()
    await expect(page.getByTestId("bag-summary")).toHaveText(/^2 itens\s*·/)
    // A sugestão já no carrinho sai da fileira.
    await expect(suggestions.getByRole("button", { name: label, exact: true })).toHaveCount(0)
    await expect.poll(async () => (await readCart(page)).map((i) => i.product.name).sort()).toEqual(
      [VITRINE.simple.name, suggested].sort(),
    )
  })

  test("carrinho vazio mostra o estado vazio e volta ao catálogo", async ({ page }) => {
    await page.goto("/cart")
    await expect(page.getByRole("heading", { name: "Sacola vazia, por enquanto." })).toBeVisible()
    await expect(page.getByRole("button", { name: /^Remover .+ da sacola$/ })).toHaveCount(0)
    await page.getByRole("link", { name: "Explorar Catálogo" }).click()
    await expect(page).toHaveURL(/\/$/)
  })
})
