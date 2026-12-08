import { test, expect } from "../support/fixtures"
import {
  P,
  addFromProductPage,
  captureTrack,
  continueBtn,
  deliveryOption,
  openCheckout,
  paymentOption,
  submitAndExpectSuccess,
} from "../support/checkout"

// Fluxo 16 — eventos anônimos enviados ao /api/track (sendBeacon ou fetch).
// O payload é validado contra o mesmo contrato do servidor (app/api/track/route.ts).

const EVENTS = new Set([
  "page_view", "age_gate_choice", "product_view", "add_to_cart", "remove_from_cart", "cart_view",
  "checkout_step", "payment_selected", "checkout_error", "order_created", "trust_page_view",
  "whatsapp_click", "instagram_click",
])
const SOURCES = new Set(["tv", "qr_quarto", "instagram", "whatsapp", "google", "direto", "outro"])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const ALLOWED_KEYS = new Set(["event", "visitorId", "sessionId", "source", "path", "productId", "valueCents", "props"])

type Ev = Record<string, unknown> & { event: string; props?: Record<string, unknown> }

function expectValidPayload(e: Ev) {
  for (const k of Object.keys(e)) expect(ALLOWED_KEYS, `chave inesperada ${k}`).toContain(k)
  expect(EVENTS).toContain(e.event)
  expect(e.visitorId).toMatch(UUID)
  expect(e.sessionId).toMatch(UUID)
  if (e.source !== undefined) expect(SOURCES).toContain(e.source)
  if (e.path !== undefined) expect(String(e.path).length).toBeLessThanOrEqual(200)
  if (e.productId !== undefined) expect(e.productId).toMatch(UUID)
  if (e.valueCents !== undefined) {
    expect(Number.isInteger(e.valueCents)).toBe(true)
    expect(e.valueCents as number).toBeGreaterThanOrEqual(0)
  }
  if (e.props !== undefined) {
    expect(Object.keys(e.props).length).toBeLessThanOrEqual(12)
    for (const [k, v] of Object.entries(e.props)) {
      expect(k.length).toBeLessThanOrEqual(40)
      expect(["string", "number", "boolean"].includes(typeof v) || v === null).toBe(true)
    }
  }
}

const find = (events: Ev[], name: string, pred: (e: Ev) => boolean = () => true) =>
  events.find((e) => e.event === name && pred(e))

test.describe("analytics · /api/track", () => {
  test("payment_selected também com as setas do teclado, uma vez por troca, sem duplicar", async ({ page }) => {
    const { events } = await captureTrack(page)
    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    const selected = () => events.filter((e) => e.event === "payment_selected").map((e) => e.props?.method)

    // Clique muda de Cartão (padrão) para Dinheiro: 1 evento.
    await paymentOption(page, "cash").click()
    await expect.poll(selected).toEqual(["CASH"])
    // Setas: Dinheiro → Pix → Cartão (o grupo dá a volta): 1 evento por troca.
    await paymentOption(page, "cash").focus()
    await page.keyboard.press("ArrowDown")
    await expect(paymentOption(page, "pix")).toHaveAttribute("aria-checked", "true")
    await page.keyboard.press("ArrowDown")
    await expect(paymentOption(page, "card")).toHaveAttribute("aria-checked", "true")
    await expect.poll(selected).toEqual(["CASH", "PIX", "CARD"])
    // Clicar na opção já marcada não repete o evento.
    await paymentOption(page, "card").click()
    await page.waitForTimeout(800)
    expect(selected()).toEqual(["CASH", "PIX", "CARD"])
    for (const e of events.filter((e) => e.event === "payment_selected")) expectValidPayload(e)
  })

  test("funil completo: product_view → add_to_cart → cart_view → checkout_step → payment_selected → order_created", async ({ page }) => {
    const { events, statuses } = await captureTrack(page)

    await addFromProductPage(page, P.lube)
    await openCheckout(page)
    await deliveryOption(page, "pickup").click()
    await continueBtn(page).click()
    await paymentOption(page, "cash").click()
    await paymentOption(page, "card").click()
    await continueBtn(page).click()
    await submitAndExpectSuccess(page)

    await expect.poll(() => events.map((e) => e.event)).toEqual(
      expect.arrayContaining(["product_view", "add_to_cart", "cart_view", "checkout_step", "payment_selected", "order_created"]),
    )

    expect(find(events, "product_view")).toMatchObject({ productId: P.lube.id, valueCents: P.lube.priceCents })
    expect(find(events, "add_to_cart")).toMatchObject({ productId: P.lube.id, valueCents: P.lube.priceCents })
    expect(find(events, "cart_view")).toMatchObject({ valueCents: P.lube.priceCents, props: expect.objectContaining({ items: 1 }) })
    expect(find(events, "checkout_step", (e) => e.props?.step === 1)).toBeTruthy()
    expect(find(events, "checkout_step", (e) => e.props?.step === 2)).toMatchObject({
      props: expect.objectContaining({ delivery: "MOTEL_PICKUP" }),
    })
    expect(find(events, "checkout_step", (e) => e.props?.step === 3)).toMatchObject({
      props: expect.objectContaining({ delivery: "MOTEL_PICKUP", payment: "CARD" }),
    })
    expect(find(events, "payment_selected", (e) => e.props?.method === "CASH")).toBeTruthy()
    expect(find(events, "payment_selected", (e) => e.props?.method === "CARD")).toBeTruthy()
    expect(find(events, "order_created")).toMatchObject({
      valueCents: P.lube.priceCents,
      props: expect.objectContaining({ payment: "CARD", delivery: "MOTEL_PICKUP" }),
    })

    for (const e of events) expectValidPayload(e)
    // Mesmo visitante e sessão em todo o funil.
    expect(new Set(events.map((e) => e.visitorId)).size).toBe(1)
    expect(new Set(events.map((e) => e.sessionId)).size).toBe(1)
    // O servidor aceita (204), nunca 400.
    expect(statuses.length).toBeGreaterThan(0)
    for (const s of statuses) expect(s).toBe(204)
  })

  test("age_gate_choice ao escolher o catálogo", { tag: "@no-age-preset" }, async ({ page }) => {
    const { events } = await captureTrack(page)
    await page.goto("/")
    await page.getByRole("button", { name: "Tenho 18+ · ver tudo" }).click()
    await expect.poll(() => find(events, "age_gate_choice")).toBeTruthy()
    const e = find(events, "age_gate_choice")!
    expect(e.props).toMatchObject({ choice: "adult" })
    expectValidPayload(e)
  })
})
