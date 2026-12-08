/**
 * It5 — painel no celular (a recepção trabalha pelo telefone): cabeçalho
 * compacto, nenhuma rolagem lateral, alvos de 44px, selo de status do kit,
 * excluir pedido com nome acessível e seletor de opção do PDV como dialog.
 *
 * Roda em mobile (390), desktop (1440) e, com @small, em 320×568.
 * Pedidos criados aqui levam "Teste E2E" no nome e são apagados no fim.
 */
import { test, expect, type Page, type Locator } from "../support/fixtures"
import { createTestOrder, deleteTestOrders, loginAs, orderCard, uniq } from "../support/admin"

const created: string[] = []
test.afterEach(async () => {
  await deleteTestOrders(created.splice(0))
})

const ADMIN_PAGES = [
  "/admin/orders",
  "/admin/recepcao",
  "/admin/cardapio",
  "/admin/dashboard",
  "/admin/analytics",
  "/admin/products",
  "/admin/inventory",
  "/admin/settings",
  "/admin/audit",
]

/** Largura do documento contra a largura real da tela (o layout viewport do Chromium mobile cresce junto). */
async function expectNoHorizontalOverflow(page: Page, label: string) {
  const vw = page.viewportSize()!.width
  const sw = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(sw, `${label}: scrollWidth ${sw} > ${vw}`).toBeLessThanOrEqual(vw)
}

/** Todo controle visível do escopo com pelo menos 44×44 (sem contar área invisível de ::after). */
async function expectTargets44(scope: Locator, label: string) {
  const boxes = await scope.evaluate((root) => {
    const out: Array<{ name: string; w: number; h: number }> = []
    for (const el of root.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), [role=button]")) {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || cs.visibility === "hidden") continue
      if (el.closest("[aria-hidden=true]")) continue
      const name = el.getAttribute("aria-label") || (el.textContent || "").trim() || el.getAttribute("placeholder") || el.tagName
      // Tamanho de layout (offset*): não muda com a animação de entrada (scale) do dialog.
      out.push({ name: name.slice(0, 40), w: el.offsetWidth, h: el.offsetHeight })
    }
    return out
  })
  expect(boxes.length, `${label}: nenhum controle encontrado`).toBeGreaterThan(0)
  const small = boxes.filter((b) => b.h < 44 || b.w < 44)
  expect(small, `${label}: alvos menores que 44px`).toEqual([])
}

test.describe("Admin · celular", () => {
  test("@small nenhuma tela do painel rola para o lado", async ({ page }) => {
    test.setTimeout(90_000)
    await loginAs(page, "admin")
    for (const path of ADMIN_PAGES) {
      await page.goto(path)
      await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {})
      await expectNoHorizontalOverflow(page, path)
    }

    // Recepção com um item no pedido (o CTA longo estourava 320/360 → 389px).
    await page.goto("/admin/recepcao")
    await page.getByPlaceholder("Buscar produto...").fill("Preservativo Lubrificado")
    await page.getByRole("button", { name: /^Preservativo Lubrificado/ }).click()
    await page.getByRole("button", { name: "Quarto", exact: true }).click()
    await expect(page.getByRole("button", { name: "Registrar pedido — cobrar na entrega" })).toBeVisible()
    await expectNoHorizontalOverflow(page, "recepção com item")
  })

  test("@small cabeçalho compacto com todas as áreas numa fila de abas", async ({ page }) => {
    await loginAs(page, "admin")
    await page.goto("/admin/audit")
    const header = page.getByTestId("admin-header")
    const box = (await header.boundingBox())!
    // Barra de 56px + fila de abas de 44px (antes: 357–509px no celular).
    expect(box.height).toBeLessThanOrEqual(120)
    const title = (await header.getByRole("heading", { name: "Painel" }).boundingBox())!
    expect(title.y + title.height - box.y).toBeLessThanOrEqual(64)

    const nav = page.getByRole("navigation", { name: "Seções do painel" })
    for (const name of ["Pedidos", "Recepção", "Cardápio", "Dashboard", "Métricas", "Produtos", "Estoque", "Configurações", "Auditoria"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(1)
    }
    const track = page.getByTestId("admin-nav-list")
    const style = await track.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { overflowX: cs.overflowX, snap: cs.scrollSnapType }
    })
    expect(style.overflowX).toBe("auto")
    expect(style.snap).toContain("x")

    // A aba atual (a última da fila) entra na tela sozinha.
    const active = nav.getByRole("link", { name: "Auditoria" })
    await expect(active).toHaveAttribute("aria-current", "page")
    await expect(active).toBeInViewport({ ratio: 0.9 })
    await expectTargets44(nav, "abas do painel")
    await expectTargets44(header.locator("> div > div").first(), "barra do cabeçalho")
    await expectNoHorizontalOverflow(page, "auditoria")
  })

  test("@small Pedidos: selo do kit, alvos de 44px e excluir com nome do pedido", async ({ page }) => {
    const name = uniq("Celular")
    const { id } = await createTestOrder({ customerName: name, status: "PAID", deliveryMethod: "ROOM_DELIVERY", roomNumber: "21" })
    created.push(id)

    await loginAs(page, "admin")
    const card = orderCard(page, name)
    await expect(card).toBeVisible()
    // Card nomeado pelo cliente.
    await expect(page.getByRole("article", { name })).toHaveCount(1)

    const badge = card.locator("[data-slot=status-badge]")
    await expect(badge).toHaveText("Pago — Preparar")
    await expect(badge).toHaveAttribute("data-status", "PAID")
    await expect(badge).toHaveAttribute("data-tone", "info")

    const del = card.getByRole("button", { name: `Excluir pedido de ${name} (#${id.slice(0, 8)})` })
    await expect(del).toBeVisible()

    await card.scrollIntoViewIfNeeded()
    await expectTargets44(card, "card do pedido")
    await expectTargets44(page.getByRole("group", { name: "Filtrar pedidos" }), "filtros")
    await expect(page.getByLabel("Código de retirada")).toBeVisible()
    await expectNoHorizontalOverflow(page, "pedidos")
  })

  test("@small Recepção: seletor de opção é dialog e o PDV tem alvos de 44px", async ({ page }) => {
    await loginAs(page, "staff")
    await page.goto("/admin/recepcao")
    await expect(page.getByRole("heading", { name: "Venda pela Recepção" })).toBeVisible()

    // Produto com opções abre um dialog nomeado; Esc fecha sem adicionar nada.
    await page.getByPlaceholder("Buscar produto...").fill("Gel Térmico")
    const withVariants = page.getByRole("button", { name: /^Gel Térmico Beijável/ })
    await expect(withVariants).toHaveAttribute("aria-haspopup", "dialog")
    await withVariants.click()
    const picker = page.getByRole("dialog", { name: "Gel Térmico Beijável" })
    await expect(picker).toBeVisible()
    await expectTargets44(picker, "seletor de opção")
    await page.keyboard.press("Escape")
    await expect(picker).toBeHidden()
    await expect(page.getByText("Toque nos produtos para adicionar.")).toBeVisible()

    // Escolher uma opção cria a linha nomeada.
    await withVariants.click()
    await picker.getByRole("button", { name: /\d+ un\./ }).first().click()
    await expect(picker).toBeHidden()
    const line = page.getByRole("list", { name: "Itens do pedido" }).getByRole("listitem", { name: /^Gel Térmico Beijável/ })
    await expect(line).toHaveCount(1)
    await expect(line.getByRole("group", { name: /^Quantidade de Gel Térmico Beijável/ })).toBeVisible()

    const order = page.locator("section", { has: page.getByRole("heading", { name: "Pedido", exact: true }) }).last()
    await page.getByRole("button", { name: "Quarto", exact: true }).click()
    await expect(page.getByRole("button", { name: "Quarto", exact: true })).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByLabel("Número do quarto")).toBeVisible()
    await expectTargets44(order, "pedido do PDV")
    await expectNoHorizontalOverflow(page, "recepção")

    // No celular, o atalho "Revisar pedido" leva ao resumo.
    const bar = page.getByTestId("pos-review-bar")
    if (await bar.isVisible()) {
      await bar.click()
      await expect(page.getByRole("heading", { name: "Pedido", exact: true })).toBeInViewport()
    }
  })
})

// Crítica It5+It6, m1: a aba ativa ficava cortada na borda direita (390: Produtos e
// Estoque; 320: Dashboard, Produtos e Configurações).
test.describe("painel · aba ativa inteira na tela @small", () => {
  test("em todas as páginas do painel a aba atual cabe na área visível da fila", async ({ page }) => {
    await loginAs(page, "admin")
    for (const path of ADMIN_PAGES) {
      await page.goto(path)
      const list = page.getByTestId("admin-nav-list")
      const active = list.locator("[aria-current=page]")
      await expect(active).toBeVisible()
      // Espera a fila parar (scroll programático + snap).
      let last = -1
      await expect
        .poll(async () => {
          const now = await list.evaluate((el) => el.scrollLeft)
          const stable = now === last
          last = now
          return stable
        }, { intervals: [150, 150, 200, 300] })
        .toBe(true)
      const { a, l } = await active.evaluate((el) => {
        const list = el.closest("[data-testid=admin-nav-list]")!
        const r = el.getBoundingClientRect()
        const lr = list.getBoundingClientRect()
        return { a: { left: r.left, right: r.right }, l: { left: lr.left, right: Math.min(lr.right, document.documentElement.clientWidth) } }
      })
      expect(a.left, `${path}: aba começa antes da fila`).toBeGreaterThanOrEqual(l.left - 0.5)
      expect(a.right, `${path}: aba passa da borda direita`).toBeLessThanOrEqual(l.right + 0.5)
    }
  })
})
