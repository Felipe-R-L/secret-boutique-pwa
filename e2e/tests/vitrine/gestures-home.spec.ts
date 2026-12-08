import { test, expect, Touch, presetAgeMode, AGE_KEY } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"
import { VITRINE, cardActions, gotoHome, isMobileProject, productCountLabel, readProductCount } from "../support/vitrine"

// It4 — vitrine: home (pílulas, busca, 1ª dobra, faixa do quarto), cabeçalho
// (modo discreto), menu lateral e age gate. Toques reais via CDP (Touch).

async function box(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error("sem boundingBox")
  return b
}

function pillsTrack(page: Page) {
  return page.getByTestId("category-pills").locator("[data-slot=scroll-row-track]")
}
function pills(page: Page) {
  return page.getByRole("group", { name: "Filtrar por categoria" })
}
function search(page: Page) {
  return page.getByRole("searchbox", { name: "Buscar produtos" })
}
const gate = (page: Page) => page.getByRole("dialog", { name: "Só para maiores de 18." })

async function noHorizontalPageScroll(page: Page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  expect(sw).toBeLessThanOrEqual(iw)
}

test.describe("home · pílulas de categoria @small", () => {
  test("fila com snap, sem rolagem lateral da página e 1ª pílula a 16px da borda", async ({ page }, info) => {
    await gotoHome(page)
    const track = pillsTrack(page)
    const snap = await track.evaluate((el) => getComputedStyle(el).scrollSnapType)
    expect(snap).toMatch(/x/)
    expect(await track.evaluate((el) => getComputedStyle(el).overscrollBehaviorX)).toBe("contain")

    const first = pills(page).getByRole("button", { name: "Todos", exact: true })
    expect((await box(first)).x).toBeGreaterThanOrEqual(16) // margem do gesto de voltar do iOS
    await noHorizontalPageScroll(page)

    if (isMobileProject(info)) {
      // Arrasto real: a fila rola, a página não anda para o lado.
      await track.scrollIntoViewIfNeeded()
      const t = await Touch.on(page)
      const b = await box(track)
      await t.swipe({ x: b.x + b.width - 30, y: b.y + b.height / 2 }, { x: b.x + 40, y: b.y + b.height / 2 })
      await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
      expect(await page.evaluate(() => window.scrollX)).toBe(0)
    } else {
      // Desktop: setas como alternativa ao arrasto.
      const right = page.getByTestId("category-pills").getByRole("button", { name: "Rolar para a direita" })
      const before = await track.evaluate((el) => el.scrollLeft)
      if (await right.isEnabled()) {
        await right.click()
        await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before)
      }
    }

    // Toque na pílula filtra e marca aria-pressed.
    const free = pills(page).getByRole("button", { name: VITRINE.free.category, exact: true })
    await free.click()
    await expect(free).toHaveAttribute("aria-pressed", "true")
    await expect(first).toHaveAttribute("aria-pressed", "false")
  })
})

test.describe("home · busca", () => {
  test("filtra sem acento, combina com a categoria, ?q= persiste ao recarregar e o vazio limpa a busca", async ({ page }) => {
    await gotoHome(page)
    // Espera o modo 18+ reidratar (antes disso a grade mostra só os itens livres).
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toBeVisible()
    const total = await readProductCount(page)

    await search(page).fill("geis")
    await expect.poll(() => readProductCount(page)).toBeLessThan(total)
    const n = await readProductCount(page)
    expect(n).toBeGreaterThan(0)
    await expect(cardActions(page)).toHaveCount(n)
    await expect(page).toHaveURL(/[?&]q=geis\b/)
    // Contagem fica numa região viva (role=status).
    await expect(page.getByRole("status").filter({ hasText: /^\d+ produtos?$/ })).toHaveText(`${n} ${n === 1 ? "produto" : "produtos"}`)

    // Com acento dá o mesmo resultado.
    await search(page).fill("géis")
    await expect.poll(() => readProductCount(page)).toBe(n)

    // Recarregar mantém a busca.
    await search(page).fill("gel")
    await expect(page).toHaveURL(/[?&]q=gel\b/)
    const gel = await readProductCount(page)
    await page.reload()
    await expect(search(page)).toHaveValue("gel")
    await expect.poll(() => readProductCount(page)).toBe(gel)

    // Combina com a categoria.
    await pills(page).getByRole("button", { name: VITRINE.variant.category, exact: true }).click()
    await expect.poll(() => readProductCount(page)).toBeLessThanOrEqual(gel)
    await expect(page.getByRole("button", { name: `Ver opções de ${VITRINE.variant.name}`, exact: true })).toBeVisible()
    await pills(page).getByRole("button", { name: "Todos", exact: true }).click()

    // Sem resultado: estado vazio com "Limpar busca".
    await search(page).fill("zzqxw")
    await expect(page.getByRole("heading", { name: "Nenhum produto encontrado" })).toBeVisible()
    await expect(productCountLabel(page)).toHaveText("0 produtos")
    await page.getByRole("button", { name: "Limpar busca" }).last().click()
    await expect.poll(() => readProductCount(page)).toBe(total)
    await expect(page).not.toHaveURL(/[?&]q=/)
  })

  test("no modo discreto (SFW) a busca nunca mostra itens +18 @no-age-preset", async ({ page, context }) => {
    await presetAgeMode(context, "sfw")
    await page.goto(`/?q=${encodeURIComponent("preservativo")}`)
    await expect(search(page)).toHaveValue("preservativo")
    await expect(productCountLabel(page)).toHaveText("0 produtos")
    await expect(page.getByRole("article", { name: VITRINE.simple.name, exact: true })).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Nenhum produto encontrado" })).toBeVisible()

    // Busca ampla: só itens livres aparecem.
    await search(page).fill("a")
    await expect.poll(() => readProductCount(page)).toBeGreaterThan(0)
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toHaveCount(0)
    await search(page).fill("pétalas")
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.free.name} na sacola`, exact: true })).toBeVisible()
  })
})

test.describe("home · primeira dobra", () => {
  test("em 390×844 o 1º card começa na 1ª tela, com e sem a faixa do quarto @mobile-only", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "medida da 1ª dobra em 390×844")
    await gotoHome(page)
    await expect(page.getByTestId("announcement")).toBeVisible()
    expect((await box(page.getByRole("article").first())).y).toBeLessThan(844)

    // QR do quarto: faixa "Entregamos no quarto N" e o catálogo continua na 1ª tela.
    await page.goto("/?quarto=21")
    await expect(page.getByTestId("room-strip")).toContainText("quarto 21")
    await expect(productCountLabel(page)).toBeVisible()
    expect((await box(page.getByRole("article").first())).y).toBeLessThan(844)
    await noHorizontalPageScroll(page)
  })
})

test.describe("cabeçalho @small", () => {
  test("alvos de 44px, nav nomeada e modo discreto liga o catálogo livre", async ({ page }, info) => {
    await gotoHome(page)
    const banner = page.getByRole("banner")
    for (const name of ["Modo discreto", "Ver carrinho"]) {
      const b = await box(banner.getByRole(name === "Ver carrinho" ? "link" : "button", { name, exact: true }))
      expect(b.width).toBeGreaterThanOrEqual(44)
      expect(b.height).toBeGreaterThanOrEqual(44)
    }
    if (isMobileProject(info)) {
      const menu = await box(banner.getByRole("button", { name: "Abrir menu" }))
      expect(menu.width).toBeGreaterThanOrEqual(44)
    } else {
      await expect(banner.getByRole("navigation", { name: "Principal" })).toBeVisible()
    }
    await noHorizontalPageScroll(page)

    // Ligar: mesmo modo SFW (mesma chave), itens +18 somem.
    const toggle = banner.getByRole("button", { name: "Modo discreto", exact: true })
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toBeVisible()
    const adultCount = await readProductCount(page)
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await expect.poll(() => readProductCount(page)).toBeLessThan(adultCount)
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toHaveCount(0)
    expect(await page.evaluate((k) => localStorage.getItem(k), AGE_KEY)).toContain('"sfw"')

    // Desligar passa de novo pela escolha 18+.
    await toggle.click()
    await expect(gate(page)).toBeVisible()
    await gate(page).getByRole("button", { name: "Tenho 18+ · ver tudo" }).click()
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    await expect.poll(() => readProductCount(page)).toBe(adultCount)
  })
})

test.describe("menu lateral", () => {
  test("arrastar para a esquerda fecha; o X tem 44px e se chama 'Fechar menu' @mobile-only @small", async ({ page }, info) => {
    test.skip(!isMobileProject(info), "menu lateral só existe no celular")
    await gotoHome(page)
    const menu = page.getByRole("dialog", { name: "Menu" })
    await page.getByRole("button", { name: "Abrir menu" }).click()
    await expect(menu).toBeVisible()
    await page.waitForTimeout(700) // o vaul ignora arrasto logo depois de abrir

    const m = await box(menu)
    const t = await Touch.on(page)
    await t.swipe({ x: m.x + m.width - 40, y: m.y + m.height / 2 }, { x: 5, y: m.y + m.height / 2 }, { steps: 14 })
    await expect(menu).toBeHidden()

    await page.getByRole("button", { name: "Abrir menu" }).click()
    await expect(menu).toBeVisible()
    const close = menu.getByRole("button", { name: "Fechar menu", exact: true })
    const c = await box(close)
    // 44px (a medida pode vir 43,99… por arredondamento subpixel).
    expect(c.width).toBeGreaterThanOrEqual(43.5)
    expect(c.height).toBeGreaterThanOrEqual(43.5)
    await close.click()
    await expect(menu).toBeHidden()
  })
})

test.describe("age gate @no-age-preset", () => {
  for (const vp of [
    { width: 844, height: 390 },
    { width: 568, height: 320 },
  ]) {
    test(`rola em paisagem ${vp.width}×${vp.height} e trava a página de trás`, async ({ page }, info) => {
      await page.setViewportSize(vp)
      await page.goto("/")
      const dialog = gate(page)
      await expect(dialog).toBeVisible()
      // O próprio cartão é o contêiner que rola e cabe na altura da tela.
      const fits = await dialog.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { oy: cs.overflowY, h: el.getBoundingClientRect().height, top: el.getBoundingClientRect().top }
      })
      expect(["auto", "scroll"]).toContain(fits.oy)
      expect(fits.h).toBeLessThanOrEqual(vp.height + 1)
      expect(fits.top).toBeGreaterThanOrEqual(-1)
      // Título visível no topo; rolando até o fim, os dois botões e o link ficam alcançáveis.
      await expect(dialog.getByRole("heading", { name: "Só para maiores de 18." })).toBeInViewport()
      await dialog.evaluate((el) => (el.scrollTop = el.scrollHeight))
      for (const name of [/^Tenho 18\+/, /^Modo discreto/]) {
        await expect(dialog.getByRole("button", { name })).toBeInViewport()
      }
      await expect(dialog.getByRole("link", { name: "Privacidade" })).toBeInViewport()
      // Rolagem da página travada enquanto o portão está aberto.
      if (isMobileProject(info)) {
        const t = await Touch.on(page)
        await t.swipe({ x: vp.width / 2, y: 30 }, { x: vp.width / 2, y: 5 })
        await t.swipe({ x: 20, y: vp.height - 20 }, { x: 20, y: 10 })
      } else {
        await page.mouse.move(vp.width / 2, 20)
        await page.mouse.wheel(0, 600)
      }
      await page.waitForTimeout(200)
      expect(await page.evaluate(() => window.scrollY)).toBe(0)

      await dialog.getByRole("button", { name: /^Tenho 18\+/ }).click()
      await expect(dialog).toBeHidden()
    })
  }

  test("não aparece em /auth/login nem em /admin; aparece na vitrine", async ({ page }) => {
    await page.goto("/auth/login")
    await expect(page.locator("input[type=email]")).toBeVisible()
    await page.waitForTimeout(600)
    await expect(gate(page)).toHaveCount(0)

    await page.goto("/admin")
    await page.waitForLoadState("load")
    await page.waitForTimeout(800)
    await expect(gate(page)).toHaveCount(0)

    await page.goto("/sobre")
    await expect(gate(page)).toBeVisible()
  })
})
