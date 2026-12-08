import { test, expect } from "../support/fixtures"

// Toaster global (components/ui/sonner.tsx): no celular o toast fica dentro da
// tela (16px de cada lado), não "abre" a página para o lado em 320px, fica
// acima do cart-bar e a ação tem área de toque de 44px. Roda em 320 (@small),
// 390 e 1440.

test.describe("toaster @small", () => {
  test("toast com ação fica dentro da viewport e a ação tem 44px de toque", async ({ page }) => {
    await page.goto("/kit")
    const vw = page.viewportSize()!.width
    const trigger = page.locator("#toast").getByRole("button", { name: "Item removido + Desfazer" })
    await trigger.scrollIntoViewIfNeeded()
    await trigger.click()

    const toast = page.locator("[data-sonner-toast]").first()
    await expect(toast).toBeVisible()
    await page.waitForTimeout(500) // animação de entrada

    const box = (await toast.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(vw)
    if (vw <= 600) {
      expect(Math.round(box.x)).toBe(16)
      expect(Math.round(vw - (box.x + box.width))).toBe(16)
    }
    // A página não ganhou largura (antes: 320 → 357 com o toast aberto).
    expect(await page.evaluate(() => window.innerWidth)).toBe(vw)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw)

    // Ação: visual de 36px, área de toque (::after) de pelo menos 44px.
    const action = toast.getByRole("button", { name: "Desfazer" })
    const hit = await action.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const after = getComputedStyle(el, "::after")
      return r.height - parseFloat(after.top) - parseFloat(after.bottom)
    })
    expect(hit).toBeGreaterThanOrEqual(44)
  })
})
