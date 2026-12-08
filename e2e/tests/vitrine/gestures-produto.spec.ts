import { test, expect, Touch } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"
import { VITRINE, addedToast, gotoHome, isMobileProject, openQuickViewFromCard, productPageCta } from "../support/vitrine"

// Gestos e sobreposições nas telas reais de produto (It2): detalhe rápido do
// catálogo (ResponsiveSheet + ProductGallery), página /produto (lightbox, dock)
// e o botão do WhatsApp. Toques reais via CDP (Touch); @mobile-only = só toque.

async function center(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error("sem boundingBox")
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }
}

/** Abre o detalhe rápido do produto com 3 fotos e espera a entrada (o vaul ignora arrasto nos primeiros 500 ms). */
async function openGallerySheet(page: Page) {
  await gotoHome(page)
  const sheet = await openQuickViewFromCard(page, VITRINE.gallery.name)
  await page.mouse.move(2, 2)
  await page.waitForTimeout(700)
  return { sheet, gallery: sheet.getByTestId("product-gallery") }
}

/** Maior deslocamento vertical do elemento, quadro a quadro, até o stop(). */
async function recordMaxShift(page: Page, selector: string) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement
    const w = window as unknown as { __shift: number; __stop: boolean }
    const top0 = el.getBoundingClientRect().top
    w.__shift = 0
    w.__stop = false
    const tick = () => {
      w.__shift = Math.max(w.__shift, Math.abs(el.getBoundingClientRect().top - top0))
      if (!w.__stop) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, selector)
  return () =>
    page.evaluate(() => {
      const w = window as unknown as { __shift: number; __stop: boolean }
      w.__stop = true
      return w.__shift
    })
}

/** CTAs na tela cujo centro não cai no próprio botão (algo por cima). */
function coveredCtas(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-fab-avoid]"))) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.top < 80 || r.bottom > window.innerHeight - 4) continue
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!hit || !el.contains(hit)) {
        out.push(`${el.getAttribute("aria-label") ?? el.textContent} ← ${hit?.closest("a,button")?.getAttribute("aria-label") ?? hit?.tagName}`)
      }
    }
    return out
  })
}

test.describe("produto · detalhe rápido (sheet)", () => {
  test("swipe na galeria (mesmo torto) troca a foto e não arrasta o sheet @mobile-only", async ({ page }) => {
    const { sheet, gallery } = await openGallerySheet(page)
    const touch = await Touch.on(page)
    const start = Number(await gallery.getAttribute("data-index"))
    const { box } = await center(gallery.getByTestId("gallery-viewport"))
    const y = box.y + box.height * 0.35
    const stop = await recordMaxShift(page, '[data-testid="product-quick-view"]')
    // Deriva vertical de 150 px: no drawer antigo isso arrastava ou fechava o produto (H-02).
    await touch.swipe({ x: box.x + box.width * 0.85, y }, { x: box.x + box.width * 0.15, y: y + 150 }, { steps: 14 })
    await page.waitForTimeout(500)
    const shift = await stop()

    await expect(gallery).toHaveAttribute("data-index", String(start + 1))
    await expect(sheet).toBeVisible()
    expect(shift).toBeLessThan(4)
  })

  test("dedo pousado na foto pausa o autoplay @mobile-only", async ({ page }) => {
    const { gallery } = await openGallerySheet(page)
    const touch = await Touch.on(page)
    await expect(gallery).toHaveAttribute("data-autoplay", "running")
    const { x, y } = await center(gallery.getByTestId("gallery-viewport"))
    const holding = touch.hold({ x, y }, 7_000)
    await page.waitForTimeout(300)
    await expect(gallery).toHaveAttribute("data-autoplay", "paused")
    const before = await gallery.getAttribute("data-index")
    // Autoplay de 5 s: em 6 s com o dedo parado trocaria de foto (H-06).
    await page.waitForTimeout(6_000)
    await expect(gallery).toHaveAttribute("data-index", before ?? "0")
    await holding
  })

  test("voltar do navegador fecha o detalhe e fica na mesma página", async ({ page }) => {
    await gotoHome(page)
    const url = page.url()
    const sheet = await openQuickViewFromCard(page, VITRINE.simple.name)
    await page.waitForTimeout(500)
    await page.goBack()
    await expect(sheet).toBeHidden()
    expect(page.url()).toBe(url)
    await expect(page.getByRole("article", { name: VITRINE.simple.name, exact: true })).toBeVisible()

    // Fechar pela UI não deixa entrada sobrando: um voltar a mais sairia da página.
    const again = await openQuickViewFromCard(page, VITRINE.simple.name)
    await again.getByRole("button", { name: "Fechar produto", exact: true }).click()
    await expect(again).toBeHidden()
    await expect
      .poll(() => page.evaluate(() => (history.state as Record<string, unknown> | null)?.__sbOverlays ?? null))
      .toBeNull()
    expect(page.url()).toBe(url)
  })

  test("arrastar a alça para baixo fecha o detalhe @mobile-only", async ({ page }) => {
    const { sheet } = await openGallerySheet(page)
    const touch = await Touch.on(page)
    const handle = await center(sheet.locator("[data-slot=sheet-handle]"))
    await touch.swipe({ x: handle.x, y: handle.y }, { x: handle.x, y: handle.y + 500 }, { steps: 16 })
    await expect(sheet).toBeHidden()
  })

  test("CTA do rodapé fica inteiro na tela (retrato e paisagem) @small", async ({ page }, info) => {
    const sizes = [page.viewportSize()!]
    if (info.project.name === "mobile") sizes.push({ width: 844, height: 390 })
    for (const size of sizes) {
      await page.setViewportSize(size)
      await gotoHome(page)
      await page.getByRole("button", { name: `Ver opções de ${VITRINE.variant.name}`, exact: true }).click()
      const sheet = page.getByTestId("product-quick-view")
      await expect(sheet).toBeVisible()
      await page.waitForTimeout(600)
      const cta = sheet.getByTestId("product-cta")
      await expect(cta, `${size.width}x${size.height}`).toBeInViewport({ ratio: 1 })
      const b = (await cta.boundingBox())!
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(size.width)
      expect(b.y + b.height).toBeLessThanOrEqual(size.height)
      expect(b.height).toBeGreaterThanOrEqual(44)
      // Nada por cima do botão e a página não alarga.
      const hit = await page.evaluate(([x, y]) => {
        const el = document.elementFromPoint(x, y)
        return el?.closest("[data-testid=product-cta]") != null
      }, [b.x + b.width / 2, b.y + b.height / 2])
      expect(hit).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width)
      await page.keyboard.press("Escape")
      await expect(sheet).toBeHidden()
    }
  })

  test("girar o tablet com o detalhe aberto mantém o produto aberto", async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 })
    await gotoHome(page)
    const sheet = await openQuickViewFromCard(page, VITRINE.simple.name)
    await page.setViewportSize({ width: 1180, height: 820 })
    await expect(sheet).toBeVisible()
    await page.setViewportSize({ width: 700, height: 1000 })
    await expect(page.getByRole("dialog", { name: VITRINE.simple.name })).toBeVisible()
    await expect(page.getByTestId("product-quick-view")).toHaveAttribute("data-variant", "sheet")
  })
})

test.describe("produto · página", () => {
  async function openLightbox(page: Page) {
    await page.goto("/produto/bullet-vibratorio-mini")
    const gallery = page.getByTestId("product-gallery")
    await expect(gallery).toBeVisible()
    await gallery.getByRole("button", { name: /^Ampliar foto 1 de / }).click()
    const lb = page.getByTestId("lightbox")
    await expect(lb).toBeVisible()
    await page.waitForTimeout(300)
    return { lb, stage: page.getByTestId("lightbox-stage") }
  }

  test("lightbox: pinça amplia a foto @mobile-only", async ({ page }) => {
    const { stage } = await openLightbox(page)
    const touch = await Touch.on(page)
    const { x, y } = await center(stage)
    await touch.pinch({ x, y }, 60, 260, 14)
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBeGreaterThan(1.5)
  })

  test("lightbox: toque duplo alterna o zoom e o voltar fecha @mobile-only", async ({ page }) => {
    const { lb, stage } = await openLightbox(page)
    const url = page.url()
    const { x, y } = await center(stage)
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(80)
    await page.touchscreen.tap(x, y)
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBeGreaterThan(2)
    await page.waitForTimeout(400)
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(80)
    await page.touchscreen.tap(x, y)
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBe(1)

    await page.goBack()
    await expect(lb).toBeHidden()
    expect(page.url()).toBe(url)
  })

  test("barra de compra aparece quando o CTA sai da tela e compra igual @mobile-only", async ({ page }) => {
    await page.goto(VITRINE.simple.path)
    const dock = page.getByTestId("product-dock")
    const cta = productPageCta(page)
    await cta.scrollIntoViewIfNeeded()
    await expect(dock).toHaveAttribute("data-state", "hidden")

    // Rola com o dedo até o CTA da página sumir sob o cabeçalho.
    const touch = await Touch.on(page)
    const vw = page.viewportSize()!.width
    for (let i = 0; i < 3; i++) await touch.swipe({ x: vw / 2, y: 600 }, { x: vw / 2, y: 200 }, { steps: 10 })
    await expect(cta).not.toBeInViewport({ ratio: 0.5 })
    await expect(dock).toHaveAttribute("data-state", "visible")
    const dockCta = dock.getByRole("button", { name: /^Pôr na sacola/ })
    await expect(dockCta).toBeInViewport({ ratio: 1 })
    // WhatsApp mora no dock: não há botão flutuante por cima.
    await expect(page.getByTestId("whatsapp-fab")).toHaveCount(0)
    await dockCta.click()
    await expect(addedToast(page)).toContainText(VITRINE.simple.name)
  })
})

test.describe("produto · WhatsApp e CTAs", () => {
  test("o WhatsApp não intercepta toques nos 'Pôr na sacola' ao rolar @mobile-only", async ({ page }) => {
    await gotoHome(page)
    const touch = await Touch.on(page)
    const vw = page.viewportSize()!.width
    const vh = page.viewportSize()!.height
    // Rola a grade com o dedo, checando durante e depois de cada arrasto.
    for (let i = 0; i < 8; i++) {
      const swipe = touch.swipe({ x: vw * 0.5, y: vh * 0.75 }, { x: vw * 0.5, y: vh * 0.35 }, { steps: 10, delay: 24 })
      await page.waitForTimeout(120)
      expect(await coveredCtas(page), `durante o arrasto ${i}`).toEqual([])
      await swipe
      await page.waitForTimeout(80)
      expect(await coveredCtas(page), `logo depois do arrasto ${i}`).toEqual([])
      await page.waitForTimeout(500)
      expect(await coveredCtas(page), `parado após o arrasto ${i}`).toEqual([])
    }
    // Parado, o WhatsApp continua alcançável: inteiro ou como aba na borda.
    await expect(page.getByTestId("whatsapp-fab")).toHaveAttribute("data-state", /^(full|tab)$/)
  })

  test("toast de 'guardado' não cobre o WhatsApp @mobile-only", async ({ page }) => {
    await gotoHome(page)
    await page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true }).click()
    const toast = addedToast(page)
    await expect(toast).toBeVisible()
    await page.waitForTimeout(500)
    const wa = page.getByRole("link", { name: "Falar no WhatsApp" })
    await expect(wa).toBeVisible()
    const a = (await toast.boundingBox())!
    const b = (await wa.boundingBox())!
    const overlap = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
    expect(overlap).toBe(false)
    const { x, y } = await center(wa)
    expect(await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest("a")?.getAttribute("aria-label"), [x, y])).toBe(
      "Falar no WhatsApp",
    )
  })

  test("com o detalhe aberto, o FAB fica sob o overlay e não recebe toques", async ({ page }, info) => {
    test.skip(!isMobileProject(info), "no desktop o FAB fica no canto, fora do dialog")
    await gotoHome(page)
    const sheet = await openQuickViewFromCard(page, VITRINE.simple.name)
    const fab = page.getByTestId("whatsapp-fab")
    // Coberto pelo overlay do sheet: nenhum toque chega nele.
    const box = await fab.boundingBox()
    if (box) {
      const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-testid=whatsapp-fab]") != null, [
        box.x + box.width / 2,
        box.y + box.height / 2,
      ])
      expect(top).toBe(false)
    }
    await sheet.getByRole("button", { name: "Fechar produto", exact: true }).click()
    await expect(sheet).toBeHidden()
  })
})
