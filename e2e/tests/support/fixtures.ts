import { test as base, expect, type Page, type CDPSession, type BrowserContext } from "@playwright/test"

export const SEED = {
  productWithVariants: "/produto/conjunto-de-renda-aurora",
  productWithVariantsName: "Conjunto de Renda Aurora",
  longProduct:
    "/produto/kit-lua-de-mel-completo-com-lingerie-gel-beijavel-vela-de-massagem-dados-eroticos-venda-de-cetim-e-petalas-para-decorar-o-quarto",
  category: "/categoria/vibradores",
  city: "/entrega/pitangueiras",
  pendingPixOrderId: "d292e1e8-3976-56c7-bbec-6adea1b0e90b",
  readyOrderId: "c4cbc6a5-48af-5c9a-a287-770394a9c096",
  readyPickupCode: "SB7FZS",
  admin: { email: "admin@example.com", password: "seed-admin-123" },
  staff: { email: "staff@example.com", password: "seed-admin-123" },
  cpf: "53937501029",
} as const

export const AGE_KEY = "sb-age-mode"
export const ORDERS_KEY = "secret-boutique-orders"

export async function presetAgeMode(ctx: BrowserContext, mode: "adult" | "sfw" = "adult") {
  await ctx.addInitScript(
    ([key, m]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ state: { mode: m }, version: 0 }))
    },
    [AGE_KEY, mode] as const,
  )
}

/** Toque real (CDP) — o page.touchscreen só faz tap. */
export class Touch {
  private constructor(private client: CDPSession) {}
  static async on(page: Page) {
    return new Touch(await page.context().newCDPSession(page))
  }
  private pts(p: { x: number; y: number }[]) {
    return p.map((q, i) => ({ x: q.x, y: q.y, radiusX: 5, radiusY: 5, force: 1, id: i + 1 }))
  }
  async swipe(from: { x: number; y: number }, to: { x: number; y: number }, { steps = 12, delay = 16, holdMs = 0 } = {}) {
    await this.client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: this.pts([from]) })
    if (holdMs) await new Promise((r) => setTimeout(r, holdMs))
    for (let i = 1; i <= steps; i++) {
      const p = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }
      await this.client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: this.pts([p]) })
      await new Promise((r) => setTimeout(r, delay))
    }
    await this.client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  }
  async pinch(center: { x: number; y: number }, startGap: number, endGap: number, steps = 10) {
    const at = (g: number) => this.pts([{ x: center.x - g / 2, y: center.y }, { x: center.x + g / 2, y: center.y }])
    await this.client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(startGap) })
    for (let i = 1; i <= steps; i++) {
      await this.client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(startGap + ((endGap - startGap) * i) / steps) })
      await new Promise((r) => setTimeout(r, 16))
    }
    await this.client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  }
  async hold(p: { x: number; y: number }, ms: number) {
    await this.client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: this.pts([p]) })
    await new Promise((r) => setTimeout(r, ms))
    await this.client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  }
}

/** Simula a ViaCEP (chamada no cliente). */
export async function mockViaCep(page: Page, byCep: Record<string, object | "error">) {
  await page.route("**/viacep.com.br/ws/**", async (route) => {
    const cep = route.request().url().match(/ws\/(\d{8})/)?.[1] ?? ""
    const data = byCep[cep]
    if (!data || data === "error") return route.fulfill({ status: 200, json: { erro: true } })
    return route.fulfill({ status: 200, json: { cep, ...data } })
  })
}

/** Coleta os eventos enviados ao /api/track. O app usa sendBeacon, cujo corpo
 * não aparece em request.postData() pelo evento "request"; por isso intercepta via route. */
export async function collectTrack(page: Page) {
  const events: Array<Record<string, unknown>> = []
  await page.route("**/api/track", async (route) => {
    const req = route.request()
    if (req.method() === "POST") {
      try {
        const body = req.postDataBuffer()?.toString("utf8")
        if (body) events.push(JSON.parse(body))
      } catch {}
    }
    await route.continue()
  })
  return events
}

export async function login(page: Page, who: { email: string; password: string }) {
  await page.goto("/auth/login")
  await page.locator("input[type=email]").fill(who.email)
  await page.locator("input[type=password]").fill(who.password)
  await page.locator("button[type=submit]").click()
  await page.waitForURL(/\/admin/, { timeout: 20_000 })
}

type Fixtures = { adult: void }

export const test = base.extend<Fixtures>({
  // Por padrão a escolha 18+ já está feita; os testes do age gate usam `test.use({ storageState })` limpo
  // e chamam a página sem o preset (ver age-gate.spec.ts).
  adult: [
    async ({ context }, use, info) => {
      if (!info.tags.includes("@no-age-preset")) await presetAgeMode(context, "adult")
      await use()
    },
    { auto: true },
  ],
})

export { expect }
export type { Page, Locator } from "@playwright/test"
