import { test, expect, Touch } from "../support/fixtures"
import type { Locator, Page } from "@playwright/test"

// Componentes de gesto do kit (components/ui) na vitrine interna /kit/gestos.
// Gestos de toque usam CDP (Touch.swipe/pinch/hold) — page.touchscreen só faz tap.
// Os marcados @mobile-only dependem de toque; o projeto desktop os ignora.

const KIT = "/kit/gestos"
const IMAGE_COUNT = 5

const isMobile = (name: string) => name.startsWith("mobile")

async function gotoKit(page: Page) {
  await page.goto(KIT)
  await expect(page.getByTestId("demo-gallery-autoplay")).toBeVisible()
}

async function center(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error("sem boundingBox")
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }
}

/** Abre o sheet do produto e espera a animação de entrada (o vaul ignora arrasto nos primeiros 500 ms). */
async function openSheet(page: Page, testId = "demo-sheet", trigger = "open-sheet") {
  await page.getByTestId(trigger).click()
  const sheet = page.getByTestId(testId)
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(700)
  return sheet
}

/** Registra, a cada frame, o maior deslocamento vertical do elemento em relação ao início. */
async function recordMaxShift(page: Page, selector: string) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement
    const w = window as unknown as { __shift: number; __shiftStop: boolean }
    const top0 = el.getBoundingClientRect().top
    w.__shift = 0
    w.__shiftStop = false
    const tick = () => {
      w.__shift = Math.max(w.__shift, Math.abs(el.getBoundingClientRect().top - top0))
      if (!w.__shiftStop) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, selector)
  return async () =>
    page.evaluate(() => {
      const w = window as unknown as { __shift: number; __shiftStop: boolean }
      w.__shiftStop = true
      return w.__shift
    })
}

test.describe("kit · ResponsiveSheet", () => {
  test("rodapé com CTA fica inteiro na tela e o corpo rola por dentro", async ({ page }) => {
    await gotoKit(page)
    const sheet = await openSheet(page)
    const cta = sheet.getByTestId("sheet-cta")
    await expect(cta).toBeInViewport({ ratio: 1 })
    const vh = page.viewportSize()!.height
    const b = (await cta.boundingBox())!
    expect(b.y + b.height).toBeLessThanOrEqual(vh)
    expect(b.height).toBeGreaterThanOrEqual(44)

    const body = sheet.locator("[data-slot=sheet-body]")
    const overflow = await body.evaluate((el) => el.scrollHeight > el.clientHeight)
    expect(overflow).toBe(true)
  })

  test("voltar do navegador fecha o sheet e a página continua a mesma", async ({ page }) => {
    await gotoKit(page)
    const url = page.url()
    const sheet = await openSheet(page)

    await page.evaluate(() => history.back())
    await expect(sheet).toBeHidden()
    expect(page.url()).toBe(url)
    await expect(page.getByTestId("open-sheet")).toBeVisible()

    // Reabre e fecha pela UI: a entrada do histórico some (sem voltar duas vezes).
    await openSheet(page)
    await page.getByTestId("demo-sheet").getByRole("button", { name: "Fechar" }).click()
    await expect(page.getByTestId("demo-sheet")).toBeHidden()
    await expect
      .poll(() => page.evaluate(() => (history.state as Record<string, unknown> | null)?.__sbOverlays ?? null))
      .toBeNull()
    expect(page.url()).toBe(url)
    await expect(page.getByTestId("open-sheet")).toBeVisible()
  })

  test("Esc fecha e o foco fica preso dentro do sheet", async ({ page }) => {
    await gotoKit(page)
    const sheet = await openSheet(page)
    for (let i = 0; i < 8; i++) await page.keyboard.press("Tab")
    const inside = await sheet.evaluate((el) => el.contains(document.activeElement))
    expect(inside).toBe(true)
    await page.keyboard.press("Escape")
    await expect(sheet).toBeHidden()
  })

  test("girar/redimensionar através do breakpoint mantém o sheet aberto", async ({ page }) => {
    await gotoKit(page)
    const start = page.viewportSize()!
    const sheet = await openSheet(page)
    const firstVariant = await sheet.getAttribute("data-variant")

    const other = start.width < 768 ? { width: 1024, height: 768 } : { width: 390, height: 844 }
    await page.setViewportSize(other)
    await expect(page.getByTestId("demo-sheet")).toBeVisible()
    await expect(page.getByTestId("demo-sheet")).not.toHaveAttribute("data-variant", firstVariant ?? "")

    await page.setViewportSize(start)
    await expect(page.getByTestId("demo-sheet")).toBeVisible()
    await expect(page.getByTestId("demo-sheet")).toHaveAttribute("data-variant", firstVariant ?? "")
  })

  test("arrastar pela alça fecha o sheet @mobile-only", async ({ page }) => {
    await gotoKit(page)
    const touch = await Touch.on(page)
    const sheet = await openSheet(page)
    const { x, y } = await center(sheet.locator("[data-slot=sheet-handle]"))
    await touch.swipe({ x, y }, { x, y: y + 520 }, { steps: 16 })
    await expect(sheet).toBeHidden()
  })

  test("rolar o conteúdo não fecha o sheet @mobile-only", async ({ page }) => {
    await gotoKit(page)
    const touch = await Touch.on(page)
    const sheet = await openSheet(page)
    const body = sheet.locator("[data-slot=sheet-body]")
    const content = sheet.getByTestId("sheet-long-content")
    await content.scrollIntoViewIfNeeded()
    await body.evaluate((el) => (el.scrollTop = 0))

    const { box } = await center(body)
    const x = box.x + box.width / 2
    // Sobe o dedo: rola o conteúdo para baixo.
    await touch.swipe({ x, y: box.y + box.height * 0.8 }, { x, y: box.y + box.height * 0.2 }, { steps: 14 })
    await page.waitForTimeout(400)
    const scrolled = await body.evaluate((el) => el.scrollTop)
    expect(scrolled).toBeGreaterThan(50)

    // Desce o dedo com o conteúdo rolado: rola de volta, não fecha.
    await touch.swipe({ x, y: box.y + box.height * 0.3 }, { x, y: box.y + box.height * 0.6 }, { steps: 14 })
    await page.waitForTimeout(600)
    await expect(sheet).toBeVisible()
    const after = await body.evaluate((el) => el.scrollTop)
    expect(after).toBeLessThan(scrolled)
  })

  test("sheet só pela alça: arrastar o conteúdo não fecha @mobile-only", async ({ page }) => {
    await gotoKit(page)
    const touch = await Touch.on(page)
    const sheet = await openSheet(page, "demo-sheet-handle", "open-sheet-handle")
    const { x, y } = await center(sheet.getByText("Neste sheet só a alça arrasta"))
    await touch.swipe({ x, y }, { x, y: y + 300 }, { steps: 14 })
    await page.waitForTimeout(600)
    await expect(sheet).toBeVisible()

    const handle = await center(sheet.locator("[data-slot=sheet-handle]"))
    await touch.swipe({ x: handle.x, y: handle.y }, { x: handle.x, y: handle.y + 400 }, { steps: 14 })
    await expect(sheet).toBeHidden()
  })
})

test.describe("kit · ProductGallery", () => {
  test("swipe horizontal (mesmo torto) troca a foto e não arrasta o sheet @mobile-only", async ({ page }) => {
    await gotoKit(page)
    const touch = await Touch.on(page)
    const sheet = await openSheet(page)
    const gallery = sheet.getByTestId("sheet-gallery")
    await expect(gallery).toHaveAttribute("data-index", "0")

    const { box } = await center(gallery.getByTestId("gallery-viewport"))
    const y = box.y + box.height * 0.4
    const stop = await recordMaxShift(page, '[data-testid="demo-sheet"]')
    // Deriva vertical de 150 px num swipe de ~230 px: no drawer antigo isso arrastava/fechava (H-02).
    await touch.swipe({ x: box.x + box.width * 0.85, y }, { x: box.x + box.width * 0.2, y: y + 150 }, { steps: 14 })
    await page.waitForTimeout(500)
    const shift = await stop()

    await expect(gallery).toHaveAttribute("data-index", "1")
    await expect(sheet).toBeVisible()
    expect(shift).toBeLessThan(4)
  })

  test("dedo pousado pausa o autoplay @mobile-only", async ({ page }) => {
    await gotoKit(page)
    const touch = await Touch.on(page)
    const gallery = page.getByTestId("demo-gallery-autoplay")
    await gallery.scrollIntoViewIfNeeded()
    await expect(gallery).toHaveAttribute("data-autoplay", "running")

    const { x, y } = await center(gallery.getByTestId("gallery-viewport"))
    const holding = touch.hold({ x, y }, 5_500)
    await page.waitForTimeout(300)
    await expect(gallery).toHaveAttribute("data-autoplay", "paused")
    const before = await gallery.getAttribute("data-index")
    // Autoplay de 2 s: em 4,5 s com o dedo parado trocaria 2 vezes.
    await page.waitForTimeout(4_500)
    await expect(gallery).toHaveAttribute("data-index", before ?? "0")
    await holding

    // Soltar não conta como "usar a galeria": volta a rodar (se o toque longo não abriu a lightbox).
    await page.waitForTimeout(200)
    if (!(await page.getByTestId("lightbox").isVisible())) {
      await expect(gallery).toHaveAttribute("data-autoplay", "running")
    }
  })

  test("autoplay avança sozinho e para depois que a pessoa troca a foto", async ({ page }) => {
    await gotoKit(page)
    const gallery = page.getByTestId("demo-gallery-autoplay")
    await gallery.scrollIntoViewIfNeeded()
    await page.mouse.move(2, 2)
    await expect(gallery).toHaveAttribute("data-autoplay", "running")
    await expect(gallery).not.toHaveAttribute("data-index", "0", { timeout: 6_000 })

    await gallery.getByRole("button", { name: "Próxima foto" }).click()
    await expect(gallery).toHaveAttribute("data-autoplay", "stopped")
    const idx = await gallery.getAttribute("data-index")
    await page.mouse.move(2, 2)
    await page.waitForTimeout(4_500)
    await expect(gallery).toHaveAttribute("data-index", idx ?? "")
  })

  test("alternativas por toque: pontos, setas e miniaturas com 44 px", async ({ page }) => {
    await gotoKit(page)
    const gallery = page.getByTestId("demo-gallery-autoplay")
    await gallery.scrollIntoViewIfNeeded()

    const dots = gallery.getByTestId("gallery-dots").getByRole("button")
    await expect(dots).toHaveCount(IMAGE_COUNT)
    for (const b of await dots.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    for (const name of ["Foto anterior", "Próxima foto"]) {
      const btn = gallery.getByRole("button", { name, exact: true })
      await expect(btn).toBeAttached()
      const box = await btn.boundingBox()
      if (box) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }

    await dots.nth(3).click()
    await expect(gallery).toHaveAttribute("data-index", "3")
    await expect(gallery.getByTestId("gallery-counter")).toHaveText("4/5")

    const thumbs = gallery.getByTestId("gallery-thumbnails").getByRole("button")
    await thumbs.nth(1).click()
    await expect(gallery).toHaveAttribute("data-index", "1")
    await expect(thumbs.nth(1)).toHaveAttribute("aria-current", "true")
  })
})

test.describe("kit · Lightbox", () => {
  async function openLightbox(page: Page) {
    await gotoKit(page)
    const gallery = page.getByTestId("demo-gallery-autoplay")
    await gallery.scrollIntoViewIfNeeded()
    // O autoplay pode ter avançado: volta para a 1ª foto pelo ponto (isso também para o autoplay).
    await gallery.getByTestId("gallery-dots").getByRole("button").first().click()
    await expect(gallery).toHaveAttribute("data-index", "0")
    await gallery.getByRole("button", { name: /^Ampliar foto 1 de 5/ }).click()
    const lb = page.getByTestId("lightbox")
    await expect(lb).toBeVisible()
    await page.waitForTimeout(300)
    return { lb, stage: page.getByTestId("lightbox-stage") }
  }

  test("pinça amplia a foto @mobile-only", async ({ page }) => {
    const { stage } = await openLightbox(page)
    const touch = await Touch.on(page)
    const { x, y } = await center(stage)
    await touch.pinch({ x, y }, 60, 260, 14)
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBeGreaterThan(1.5)
  })

  test("toque duplo alterna o zoom @mobile-only", async ({ page }) => {
    const { stage } = await openLightbox(page)
    const { x, y } = await center(stage)
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(80)
    await page.touchscreen.tap(x, y)
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBeGreaterThan(2)

    // Sob carga (suíte inteira), o intervalo real entre os dois toques do Playwright
    // pode passar da janela de 300 ms do toque duplo; repete o gesto inteiro se preciso.
    await expect(async () => {
      await page.waitForTimeout(400)
      await page.touchscreen.tap(x, y)
      await page.waitForTimeout(60)
      await page.touchscreen.tap(x, y)
      await expect.poll(async () => Number(await stage.getAttribute("data-scale")), { timeout: 1500 }).toBe(1)
    }).toPass({ timeout: 8000 })
  })

  test("sem zoom, swipe lateral troca a foto e swipe para baixo fecha @mobile-only", async ({ page }) => {
    const { lb, stage } = await openLightbox(page)
    const touch = await Touch.on(page)
    const { x, y, box } = await center(stage)
    await expect(stage).toHaveAttribute("data-index", "0")
    await touch.swipe({ x: box.x + box.width * 0.85, y }, { x: box.x + box.width * 0.15, y }, { steps: 12 })
    await expect(stage).toHaveAttribute("data-index", "1")

    await page.waitForTimeout(300)
    await touch.swipe({ x, y: y - 100 }, { x, y: y + 250 }, { steps: 12 })
    await expect(lb).toBeHidden()
  })

  test("com zoom, arrastar move a foto em vez de trocar @mobile-only", async ({ page }) => {
    const { stage } = await openLightbox(page)
    const touch = await Touch.on(page)
    const { x, y } = await center(stage)
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(80)
    await page.touchscreen.tap(x, y)
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBeGreaterThan(2)
    await page.waitForTimeout(300)
    await touch.swipe({ x: x + 80, y }, { x: x - 80, y }, { steps: 10 })
    await page.waitForTimeout(300)
    await expect(stage).toHaveAttribute("data-index", "0")
  })

  test("teclado: setas trocam, Esc fecha; botões de 44 px", async ({ page }) => {
    const { lb, stage } = await openLightbox(page)
    for (const name of ["Fechar foto", "Próxima foto", "Foto anterior", "Ampliar"]) {
      const box = (await lb.getByRole("button", { name, exact: true }).boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    await page.keyboard.press("ArrowRight")
    await expect(stage).toHaveAttribute("data-index", "1")
    await page.keyboard.press("ArrowLeft")
    await expect(stage).toHaveAttribute("data-index", "0")
    await lb.getByRole("button", { name: "Ampliar", exact: true }).click()
    await expect.poll(async () => Number(await stage.getAttribute("data-scale"))).toBeGreaterThan(2)
    await page.keyboard.press("Escape")
    await expect(lb).toBeHidden()
  })

  test("voltar do navegador fecha a lightbox e mantém a página", async ({ page }) => {
    const { lb } = await openLightbox(page)
    const url = page.url()
    await page.evaluate(() => history.back())
    await expect(lb).toBeHidden()
    expect(page.url()).toBe(url)
    await expect(page.getByTestId("demo-gallery-autoplay")).toBeVisible()
  })
})

test.describe("kit · ScrollRow", () => {
  test("arrasto para em um item (snap) e o 1º item não encosta na borda @mobile-only", async ({ page }) => {
    await gotoKit(page)
    const touch = await Touch.on(page)
    const row = page.getByTestId("demo-scroll-row")
    await row.scrollIntoViewIfNeeded()
    const track = row.getByRole("list")
    const first = row.getByTestId("row-card").first()
    expect((await first.boundingBox())!.x).toBeGreaterThanOrEqual(16)

    const { y, box } = await center(track)
    await touch.swipe({ x: box.x + box.width * 0.8, y }, { x: box.x + box.width * 0.45, y }, { steps: 10 })
    await page.waitForTimeout(900)

    const { scrollLeft, aligned } = await track.evaluate((el) => {
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0
      const left = el.getBoundingClientRect().left + pad
      const items = [...el.querySelectorAll('[role="listitem"]')] as HTMLElement[]
      const off = Math.min(...items.map((it) => Math.abs(it.getBoundingClientRect().left - left)))
      return { scrollLeft: el.scrollLeft, aligned: off }
    })
    expect(scrollLeft).toBeGreaterThan(0)
    expect(aligned).toBeLessThan(2)
  })

  test("setas de 44 px no desktop, escondidas no toque; overscroll contido", async ({ page }, info) => {
    await gotoKit(page)
    const row = page.getByTestId("demo-scroll-row")
    await row.scrollIntoViewIfNeeded()
    const next = row.getByRole("button", { name: "Rolar para a direita" })
    const track = row.getByRole("list")
    expect(await track.evaluate((el) => getComputedStyle(el).overscrollBehaviorX)).toBe("contain")
    if (isMobile(info.project.name)) {
      await expect(next).toBeHidden()
      return
    }
    await expect(next).toBeVisible()
    const box = (await next.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    await next.click()
    await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  })
})

test.describe("kit · PixPayment", () => {
  test("copiar é o CTA principal (48 px) e dá retorno; erro técnico nunca aparece", async ({ page, context }, info) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {})
    await gotoKit(page)
    const pix = page.getByTestId("pix-payment")
    await pix.scrollIntoViewIfNeeded()
    await expect(pix.getByTestId("pix-amount")).toHaveText(/R\$\s?109,80/)

    const copy = pix.getByTestId("pix-copy")
    expect((await copy.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    await copy.click()
    await expect(pix.getByTestId("pix-copy-feedback")).toHaveText(/Copiado|Toque e segure/)

    // QR: recolhido no celular, principal no desktop.
    if (isMobile(info.project.name)) {
      await expect(pix.getByTestId("pix-qr")).toBeHidden()
      await pix.getByTestId("pix-qr-toggle").click()
      await expect(pix.getByTestId("pix-qr")).toBeVisible()
      // No celular o copiar vem antes do QR.
      const c = (await copy.boundingBox())!
      const q = (await pix.getByTestId("pix-qr").boundingBox())!
      expect(c.y).toBeLessThan(q.y)
    } else {
      await expect(pix.getByTestId("pix-qr")).toBeVisible()
      await expect(pix.getByTestId("pix-qr-toggle")).toBeHidden()
    }

    await page.getByRole("button", { name: "error", exact: true }).click()
    await expect(pix.getByTestId("pix-error")).toBeVisible()
    await expect(pix).not.toContainText("MELI_ACCESS_TOKEN")
    await pix.getByRole("button", { name: "Tentar de novo" }).click()
    await expect(pix).toHaveAttribute("data-status", "waiting")

    await page.getByRole("button", { name: "paid", exact: true }).click()
    await expect(pix.getByTestId("pix-paid")).toBeVisible()
  })
})

test.describe("kit · BottomDock e AppBar", () => {
  test("dock publica --dock-h e zera quando some", async ({ page }) => {
    await gotoKit(page)
    const dock = page.getByTestId("bottom-dock")
    await expect(dock).toBeVisible()
    const h = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--dock-h").trim())
    await expect.poll(h).not.toBe("0px")
    const px = parseFloat(await h())
    const box = (await dock.boundingBox())!
    expect(Math.abs(px - box.height)).toBeLessThanOrEqual(1)

    await page.getByTestId("toggle-dock").click()
    await expect(dock).toHaveAttribute("data-state", "hidden")
    await expect.poll(h).toBe("0px")
  })

  test("Voltar da AppBar tem 44 px e sem histórico vai para o fallback", async ({ page }) => {
    await gotoKit(page)
    const back = page.getByTestId("app-bar").getByRole("button", { name: "Voltar" })
    const box = (await back.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    await back.click()
    await expect(page).toHaveURL(/\/$/)
  })
})
