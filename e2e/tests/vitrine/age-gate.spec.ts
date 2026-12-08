import { test, expect, AGE_KEY } from "../support/fixtures"
import { VITRINE, cardActions, productCountLabel, readProductCount } from "../support/vitrine"

// Fluxo 1 — escolha de catálogo (18+ / SFW). Sem o preset automático.
test.describe("age gate @no-age-preset", () => {
  const gate = (page: import("@playwright/test").Page) => page.getByRole("dialog", { name: "Só para maiores de 18." })
  const adultBtn = (page: import("@playwright/test").Page) => page.getByRole("button", { name: "Tenho 18+ · ver tudo" })
  const sfwBtn = (page: import("@playwright/test").Page) => page.getByRole("button", { name: "Modo discreto · sem itens +18", exact: true })

  test("18+ mostra o catálogo completo e a escolha persiste após recarregar", async ({ page }) => {
    await page.goto("/")
    await expect(gate(page)).toBeVisible()

    // Antes de escolher, só itens livres ficam no catálogo (por segurança).
    await expect(productCountLabel(page)).toBeVisible()
    const beforeCount = await readProductCount(page)

    await adultBtn(page).click()
    await expect(gate(page)).toBeHidden()

    await expect.poll(() => readProductCount(page)).toBeGreaterThan(beforeCount)
    const adultCount = await readProductCount(page)
    await expect(cardActions(page)).toHaveCount(adultCount)
    await expect(page.getByRole("button", { name: "Vibradores", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toBeVisible()

    const stored = await page.evaluate((k) => localStorage.getItem(k), AGE_KEY)
    expect(stored).toContain('"adult"')

    await page.reload()
    await expect(productCountLabel(page)).toBeVisible()
    await expect.poll(() => readProductCount(page)).toBe(adultCount)
    await expect(gate(page)).toBeHidden()
  })

  test("SFW mostra só itens livres, esconde categorias vazias e 'Mudar catálogo' reabre a escolha", async ({ page }) => {
    await page.goto("/")
    await sfwBtn(page).click()
    await expect(gate(page)).toBeHidden()

    await expect(page.getByText(/catálogo livre \(SFW\)/).first()).toBeVisible()
    const sfwCount = await readProductCount(page)
    await expect(cardActions(page)).toHaveCount(sfwCount)

    // Itens +18 somem; itens livres continuam.
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toHaveCount(0)
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.free.name} na sacola`, exact: true })).toBeVisible()
    // Categoria só com itens +18 some dos filtros; categoria com itens livres fica.
    await expect(page.getByRole("button", { name: "Vibradores", exact: true })).toHaveCount(0)
    await expect(page.getByRole("button", { name: VITRINE.free.category, exact: true })).toBeVisible()

    // Persiste após recarregar.
    await page.reload()
    await expect(productCountLabel(page)).toBeVisible()
    await expect(gate(page)).toBeHidden()
    await expect.poll(() => readProductCount(page)).toBe(sfwCount)

    // "Mudar catálogo" reabre a escolha; 18+ libera o catálogo completo.
    await page.getByRole("button", { name: "Mudar catálogo" }).first().click()
    await expect(gate(page)).toBeVisible()
    await adultBtn(page).click()
    await expect(gate(page)).toBeHidden()
    await expect.poll(() => readProductCount(page)).toBeGreaterThan(sfwCount)
    await expect(page.getByText(/catálogo livre \(SFW\)/)).toHaveCount(0)
  })
})
