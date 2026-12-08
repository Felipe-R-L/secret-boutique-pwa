import type { Page } from "@playwright/test"
import { test, expect, collectTrack } from "../support/fixtures"
import { gotoHome, isMobileProject } from "../support/vitrine"

const PAGES = [
  { link: "Como Funciona", path: "/como-funciona", h1: /Como funciona a\s*retirada anônima/i },
  { link: "Sobre Nós", path: "/sobre", h1: /Bem-estar sexual com\s*privacidade/i },
  { link: "Privacidade", path: "/privacidade", h1: /Política de Privacidade/i },
] as const

/** Bloqueia a abertura real de WhatsApp/Instagram (abrem em nova aba). */
async function stubExternal(page: Page) {
  await page.context().route(/https:\/\/(wa\.me|(www\.)?instagram\.com|api\.whatsapp\.com)\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>externo</title>" }),
  )
}

// Fluxo 15 — navegação.
test.describe("navegação", () => {
  test("menu mobile abre, navega e fecha @mobile-only", async ({ page }, info) => {
    test.skip(!isMobileProject(info), "menu lateral só existe no celular")
    await gotoHome(page)
    const menu = page.getByRole("dialog", { name: "Menu" })

    await page.getByRole("button", { name: "Abrir menu" }).click()
    await expect(menu).toBeVisible()
    for (const name of ["Loja", "Meus Pedidos", "Como Funciona", "Sobre Nós"]) {
      await expect(menu.getByRole("link", { name, exact: true })).toBeVisible()
    }
    // TODO(redesign): botão fechar do menu tem nome em inglês ("Close").
    await menu.getByRole("button", { name: /^(Fechar|Fechar menu|Close)$/ }).click()
    await expect(menu).toBeHidden()

    await page.getByRole("button", { name: "Abrir menu" }).click()
    await expect(menu).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(menu).toBeHidden()

    await page.getByRole("button", { name: "Abrir menu" }).click()
    await menu.getByRole("link", { name: "Como Funciona", exact: true }).click()
    await expect(page).toHaveURL(/\/como-funciona$/)
    await expect(menu).toBeHidden()
    await expect(page.getByRole("heading", { level: 1, name: PAGES[0].h1 })).toBeVisible()

    await page.getByRole("button", { name: "Abrir menu" }).click()
    await menu.getByRole("link", { name: "Meus Pedidos", exact: true }).click()
    await expect(page).toHaveURL(/\/pedidos$/)
  })

  test("links do cabeçalho no desktop", async ({ page }, info) => {
    test.skip(isMobileProject(info), "no celular os links ficam no menu lateral")
    // TODO(redesign): a <nav> do cabeçalho não tem aria-label.
    for (const [name, url] of [
      ["Sobre Nós", /\/sobre$/],
      ["Como Funciona", /\/como-funciona$/],
      ["Meus Pedidos", /\/pedidos$/],
    ] as const) {
      await gotoHome(page)
      await page.getByRole("banner").getByRole("link", { name, exact: true }).click()
      await expect(page).toHaveURL(url)
    }
    // "Loja" e o logo voltam para a home; o ícone do carrinho vai para /cart.
    await page.goto("/sobre")
    await page.getByRole("banner").getByRole("link", { name: "Loja", exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await page.goto("/sobre")
    await page.getByRole("banner").getByRole("link", { name: "Secret Boutique" }).click()
    await expect(page).toHaveURL(/\/$/)
    await page.getByRole("banner").getByRole("link", { name: "Ver carrinho", exact: true }).click()
    await expect(page).toHaveURL(/\/cart$/)
  })

  test("rodapé leva a Como funciona, Sobre e Privacidade", async ({ page }) => {
    await gotoHome(page)
    for (const p of PAGES) {
      const footer = page.getByRole("contentinfo")
      await footer.getByRole("link", { name: p.link, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`${p.path}$`))
      await expect(page.getByRole("heading", { level: 1, name: p.h1 })).toBeVisible()
    }
    // Cidades com entrega.
    const cities = page.getByRole("contentinfo").getByRole("navigation", { name: "Cidades com entrega" })
    await cities.getByRole("link", { name: "Bebedouro", exact: true }).click()
    await expect(page).toHaveURL(/\/entrega\/bebedouro$/)
  })

  test("WhatsApp e Instagram apontam para os perfis e registram o clique", async ({ page }) => {
    await stubExternal(page)
    const events = await collectTrack(page)
    await gotoHome(page)
    const footer = page.getByRole("contentinfo")

    const whatsapp = footer.getByRole("link", { name: "WhatsApp", exact: true })
    const instagram = footer.getByRole("link", { name: /^Instagram/ })
    const fab = page.getByRole("link", { name: "Falar no WhatsApp" })

    await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/\d{12,13}/)
    await expect(whatsapp).toHaveAttribute("target", "_blank")
    await expect(instagram).toHaveAttribute("href", /^https:\/\/(www\.)?instagram\.com\/[\w.]+/)
    await expect(fab).toHaveAttribute("href", /^https:\/\/wa\.me\/\d{12,13}/)

    for (const [link, event] of [
      [whatsapp, "whatsapp_click"],
      [instagram, "instagram_click"],
      [fab, "whatsapp_click"],
    ] as const) {
      const popup = page.waitForEvent("popup")
      await link.click()
      await (await popup).close()
      await expect.poll(() => events.filter((e) => e.event === event).length).toBeGreaterThan(0)
    }
    expect(events.filter((e) => e.event === "whatsapp_click").length).toBeGreaterThanOrEqual(2)
  })
})
