import type { Page } from "@playwright/test"
import { test, expect, collectTrack } from "../support/fixtures"
import { CART_KEY, VITRINE, gotoHome, isMobileProject, readProductCount } from "../support/vitrine"

// It6 — menu lateral com contatos, categoria na URL, esqueleto SSR da sacola,
// institucionais sem rolagem lateral, FAB na 1ª dobra em 320×568 e reserva do
// título do hero.

const pills = (page: Page) => page.getByRole("group", { name: "Filtrar por categoria" })
const CATEGORY = VITRINE.variant.category // "Géis e Lubrificantes" (+18)
const CATEGORY_SLUG = "geis-e-lubrificantes"

async function noHorizontalPageScroll(page: Page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  expect(sw).toBeLessThanOrEqual(iw)
}

/** Bloqueia a abertura real de WhatsApp/Instagram (abrem em nova aba). */
async function stubExternal(page: Page) {
  await page.context().route(/https:\/\/(wa\.me|(www\.)?instagram\.com|api\.whatsapp\.com)\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>externo</title>" }),
  )
}

test.describe("menu lateral · links e contato", () => {
  test("tem as páginas, WhatsApp e Instagram, e registra o clique com from=menu @mobile-only @small", async ({ page }, info) => {
    test.skip(!isMobileProject(info), "menu lateral só existe no celular")
    await stubExternal(page)
    const events = await collectTrack(page)
    await gotoHome(page)
    await page.getByRole("button", { name: "Abrir menu" }).click()
    const menu = page.getByRole("dialog", { name: "Menu" })
    await expect(menu).toBeVisible()

    for (const name of ["Loja", "Meus Pedidos", "Como Funciona", "Sobre Nós", "Privacidade"]) {
      await expect(menu.getByRole("link", { name, exact: true })).toBeVisible()
    }
    const whatsapp = menu.getByRole("link", { name: "WhatsApp", exact: true })
    const instagram = menu.getByRole("link", { name: /^Instagram @/ })
    await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/\d{12,13}/)
    await expect(whatsapp).toHaveAttribute("target", "_blank")
    await expect(instagram).toHaveAttribute("href", /^https:\/\/(www\.)?instagram\.com\/[\w.]+/)
    // Mesmos perfis do rodapé (o rodapé está aria-hidden atrás do menu modal: lê pelo DOM).
    const footerHrefs = await page
      .locator("footer a[href^='https://']")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")))
    expect(footerHrefs).toContain(await whatsapp.getAttribute("href"))
    expect(footerHrefs).toContain(await instagram.getAttribute("href"))
    // Alvos de toque de pelo menos 44px.
    for (const link of [whatsapp, instagram]) {
      const b = await link.boundingBox()
      expect(b!.height).toBeGreaterThanOrEqual(44)
    }

    for (const [link, event] of [
      [whatsapp, "whatsapp_click"],
      [instagram, "instagram_click"],
    ] as const) {
      const popup = page.waitForEvent("popup")
      await link.click()
      await (await popup).close()
      await expect
        .poll(() => events.filter((e) => e.event === event && (e.props as Record<string, unknown>)?.from === "menu").length)
        .toBe(1)
    }

    // O link "Privacidade" do rodapé do menu navega e fecha o menu.
    await menu.getByRole("link", { name: "Privacidade", exact: true }).click()
    await expect(page).toHaveURL(/\/privacidade$/)
    await expect(menu).toBeHidden()
  })
})

test.describe("catálogo · categoria na URL", () => {
  test("escolher a categoria grava ?categoria=, recarregar mantém e 'Todos' limpa", async ({ page }) => {
    await gotoHome(page)
    const total = await readProductCount(page)
    const length = await page.evaluate(() => history.length)
    await pills(page).getByRole("button", { name: CATEGORY, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`[?&]categoria=${CATEGORY_SLUG}(&|$)`))
    await expect.poll(() => readProductCount(page)).toBeLessThan(total)
    const filtered = await readProductCount(page)

    // Sem entrada nova no histórico (replaceState).
    expect(await page.evaluate(() => history.length)).toBe(length)
    await page.reload()
    await expect(pills(page).getByRole("button", { name: CATEGORY, exact: true })).toHaveAttribute("aria-pressed", "true")
    await expect.poll(() => readProductCount(page)).toBe(filtered)

    await pills(page).getByRole("button", { name: "Todos", exact: true }).click()
    await expect(page).not.toHaveURL(/categoria=/)
    await expect.poll(() => readProductCount(page)).toBe(total)
  })

  test("convive com ?q= e ignora categoria inexistente", async ({ page }) => {
    await page.goto(`/?q=gel&categoria=${CATEGORY_SLUG}`)
    await expect(pills(page).getByRole("button", { name: CATEGORY, exact: true })).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("searchbox", { name: "Buscar produtos" })).toHaveValue("gel")
    await expect(page).toHaveURL(/q=gel/)

    await page.goto("/?categoria=nao-existe")
    await expect(pills(page).getByRole("button", { name: "Todos", exact: true })).toHaveAttribute("aria-pressed", "true")
    await expect(page).not.toHaveURL(/categoria=/)
  })

  test("categoria +18 no link espera a escolha do age gate @no-age-preset", async ({ page }) => {
    await page.goto(`/?categoria=${CATEGORY_SLUG}`)
    const gate = page.getByRole("dialog", { name: "Só para maiores de 18." })
    await expect(gate).toBeVisible()
    // Enquanto não há resposta, o parâmetro fica na URL.
    await expect(page).toHaveURL(new RegExp(`categoria=${CATEGORY_SLUG}`))
    await gate.getByRole("button", { name: "Tenho 18+ · ver tudo" }).click()
    await expect(pills(page).getByRole("button", { name: CATEGORY, exact: true })).toHaveAttribute("aria-pressed", "true")
  })
})

test.describe("sacola · esqueleto do servidor", () => {
  test("o HTML de /cart já traz o esqueleto e o texto de abertura; depois da hidratação o esqueleto some", async ({ page, request }) => {
    const html = await (await request.get("/cart")).text()
    expect(html).toContain('data-testid="cart-skeleton"')
    expect(html).toContain("Confira tudo com calma")

    // Com item: esqueleto some, texto de abertura fica.
    await gotoHome(page)
    await page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true }).click()
    await page.goto("/cart")
    await expect(page.getByTestId("cart-skeleton")).toHaveCount(0)
    await expect(page.getByText("Confira tudo com calma")).toBeVisible()
    await expect(page.getByRole("list", { name: "Itens na sacola" })).toBeVisible()

    // Vazia: o estado vazio tem o próprio texto, e a abertura sai.
    await page.evaluate((key) => sessionStorage.removeItem(key), CART_KEY)
    await page.reload()
    await expect(page.getByRole("heading", { name: "Sacola vazia, por enquanto." })).toBeVisible()
    await expect(page.getByText("Confira tudo com calma")).toHaveCount(0)
    await expect(page.getByTestId("cart-skeleton")).toHaveCount(0)
  })
})

test.describe("institucionais @small", () => {
  for (const { path, h1 } of [
    { path: "/como-funciona", h1: /Como funciona a\s*retirada anônima/i },
    { path: "/sobre", h1: /Bem-estar sexual com\s*privacidade/i },
    { path: "/privacidade", h1: /Política de Privacidade/i },
  ]) {
    test(`${path} sem rolagem lateral e com título no estilo da marca`, async ({ page }) => {
      await page.goto(path)
      const heading = page.getByRole("heading", { level: 1, name: h1 })
      await expect(heading).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await noHorizontalPageScroll(page)
      // Nada do conteúdo passa da borda (fixos como o FAB ficam de fora).
      const outside = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth
        return [...document.querySelectorAll("main *")]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && (r.right > vw + 1 || r.left < -1)
          })
          .map((el) => el.tagName)
      })
      expect(outside).toEqual([])
      expect(await heading.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Fraunces/)
      // Botões e resumos de perguntas com pelo menos 44px.
      const small = await page.evaluate(() =>
        [...document.querySelectorAll("main button, main summary, main a[class*='rounded-full']")]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height < 43.5).length,
      )
      expect(small).toBe(0)
    })
  }
})

test.describe("home · 1ª dobra @small", () => {
  test("WhatsApp aparece na 1ª tela (inteiro ou como aba) e a busca e as categorias entram na dobra", async ({ page }, info) => {
    await gotoHome(page)
    await page.waitForTimeout(600) // o FAB se acomoda depois que a rolagem/layout param
    const vh = page.viewportSize()!.height
    if (isMobileProject(info)) {
      await expect(page.getByTestId("whatsapp-fab")).toHaveAttribute("data-state", /^(full|tab)$/)
    }
    const pillsBox = await page.getByTestId("category-pills").boundingBox()
    const searchBox = await page.getByRole("searchbox", { name: "Buscar produtos" }).boundingBox()
    expect(searchBox!.y + searchBox!.height).toBeLessThanOrEqual(vh)
    expect(pillsBox!.y + pillsBox!.height).toBeLessThanOrEqual(vh)
  })

  test("o título do hero reserva só as linhas que usa (desktop)", async ({ page }, info) => {
    test.skip(isMobileProject(info), "a reserva vale a partir de 1024px")
    await gotoHome(page)
    await page.evaluate(() => document.fonts.ready)
    const { reserved, lines } = await page.locator("#hero-title").evaluate((el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight)
      const range = document.createRange()
      range.selectNodeContents(el)
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)))
      return { reserved: Math.round(parseFloat(getComputedStyle(el).minHeight) / lh), lines: tops.size }
    })
    expect(reserved).toBe(lines)
  })
})
