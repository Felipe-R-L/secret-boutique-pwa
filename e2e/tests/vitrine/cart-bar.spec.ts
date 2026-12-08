import { test, expect } from "../support/fixtures"
import { VITRINE, addFromProductPage, addedToast, brlRe, cartBar, gotoHome, productPageCta } from "../support/vitrine"

// Fluxo 8 — cart-bar (só celular) e toast de "adicionado".
test.describe("cart-bar e toast", () => {
  test("toast 'Ver sacola' leva ao carrinho", async ({ page }) => {
    await gotoHome(page)
    await page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true }).click()
    const toast = addedToast(page)
    await expect(toast).toContainText(VITRINE.simple.name)
    await toast.getByRole("link", { name: "Ver sacola" }).click()
    await expect(page).toHaveURL(/\/cart$/)
    await expect(page.getByRole("heading", { level: 1, name: "Sacola" })).toBeVisible()
  })

  test("toast 'Fechar aviso' fecha e mantém a página", async ({ page }) => {
    await gotoHome(page)
    await page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true }).click()
    const toast = addedToast(page)
    await expect(toast).toBeVisible()
    await toast.getByRole("button", { name: "Fechar aviso" }).click()
    await expect(toast).toBeHidden()
    await expect(page).toHaveURL(/\/$/)
  })

  test("cart-bar mostra quantidade e total, leva ao carrinho e some em /cart e /checkout @mobile-only", async ({ page }) => {
    await expect(cartBar(page)).toHaveCount(0)
    await addFromProductPage(page, VITRINE.simple.path, VITRINE.simple.name)
    await expect(cartBar(page)).toBeVisible()
    await expect(cartBar(page)).toContainText("1 item")
    await expect(cartBar(page)).toContainText(brlRe(VITRINE.simple.priceCents))

    // Mais uma unidade: quantidade e total acompanham.
    await productPageCta(page).click()
    await expect(cartBar(page)).toContainText("2 itens")
    await expect(cartBar(page)).toContainText(brlRe(VITRINE.simple.priceCents * 2))

    // Continua visível em outras páginas da vitrine.
    await gotoHome(page)
    await expect(cartBar(page)).toBeVisible()

    await cartBar(page).click()
    await expect(page).toHaveURL(/\/cart$/)
    await expect(page.getByRole("heading", { level: 1, name: "Sacola" })).toBeVisible()
    await expect(cartBar(page)).toHaveCount(0)

    await page.goto("/checkout/success")
    // Espera hidratar (a barra só aparece depois de montar no cliente).
    await page.waitForLoadState("networkidle")
    await expect(cartBar(page)).toHaveCount(0)
  })
})
