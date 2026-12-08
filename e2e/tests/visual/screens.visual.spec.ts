/**
 * Fluxo 27 — regressão visual das telas FORA do escopo das primeiras
 * iterações do redesign (vitrine, Recepção e Pedidos ficam de fora):
 * telas do painel (produtos, estoque, dashboard, métricas, configurações,
 * auditoria, cardápio) e páginas institucionais.
 *
 * - Só a área visível (sem fullPage), animações desligadas, tolerância de 2%.
 * - Conteúdo que muda com o uso (números, listas de pedidos/estoque, gráficos,
 *   registros de auditoria) é mascarado: o alvo é o layout, não os dados.
 * - mobile (390), desktop (1440) e, nas marcadas com @small, 320.
 *
 * Atualizar as referências de propósito:
 *   E2E_WORKERS=1 npx playwright test e2e/tests/visual --update-snapshots
 */
import { test, expect, type Locator, type Page } from "../support/fixtures"
import { loginAs } from "../support/admin"

const SHOT = { animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.02 } as const

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.scrollTo(0, 0))
}

/** Qualquer texto com dígito dentro do conteúdo principal (valores, contagens, datas). */
function digits(page: Page): Locator {
  return page.locator("main").getByText(/\d/)
}

function sectionByHeading(page: Page, name: string): Locator {
  return page.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) }).last()
}

test.describe("Visual · institucionais", () => {
  const pages = [
    { name: "como-funciona", path: "/como-funciona", heading: /./, small: true },
    { name: "sobre", path: "/sobre", heading: /./, small: true },
    { name: "privacidade", path: "/privacidade", heading: /./, small: false },
  ]

  for (const p of pages) {
    test(`${p.name}${p.small ? " @small" : ""}`, async ({ page }) => {
      await page.goto(p.path)
      await expect(page.getByRole("heading", { level: 1, name: p.heading })).toBeVisible()
      await settle(page)
      await expect(page).toHaveScreenshot(`${p.name}.png`, SHOT)
    })
  }
})

test.describe("Visual · painel (fora do escopo do redesign)", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "admin")
  })

  test("produtos", async ({ page }) => {
    await page.goto("/admin/products")
    await expect(page.getByRole("heading", { name: "Categorias" })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("admin-produtos.png", {
      ...SHOT,
      mask: [page.getByRole("article"), digits(page)],
    })
  })

  test("estoque", async ({ page }) => {
    await page.goto("/admin/inventory")
    await expect(page.getByRole("heading", { name: "Gestão de Estoque" })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("admin-estoque.png", {
      ...SHOT,
      // Cartões de resumo: o estoque ("N un.") muda com as vendas; histórico idem.
      mask: [digits(page), page.getByRole("table")],
    })
  })

  test("dashboard", async ({ page }) => {
    await page.goto("/admin/dashboard")
    await expect(page.getByRole("heading", { name: "Mais Vendidos" })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("admin-dashboard.png", {
      ...SHOT,
      mask: [
        digits(page),
        sectionByHeading(page, "Mais Vendidos"),
        sectionByHeading(page, "Mais Lucrativos"),
        page.getByRole("table"),
      ],
    })
  })

  test("métricas", async ({ page }) => {
    await page.goto("/admin/analytics")
    await expect(page.getByRole("heading", { name: "Métricas da loja" })).toBeVisible()
    await settle(page)
    // Abaixo do cabeçalho, a altura dos diagnósticos e a legenda do gráfico
    // dependem dos eventos que os próprios E2E gravam (instável mesmo com máscara).
    // Por isso a referência cobre só a faixa superior (cabeçalho, período e filtros).
    const vw = page.viewportSize()!
    await expect(page).toHaveScreenshot("admin-metricas.png", {
      ...SHOT,
      clip: { x: 0, y: 0, width: vw.width, height: Math.min(vw.height, 420) },
      // Só listas do conteúdo: a fila de abas do cabeçalho (um <ul>) fica visível.
      mask: [digits(page), page.getByRole("article"), page.locator("main svg"), page.getByRole("table"), page.locator("main").getByRole("list")],
    })
  })

  test("configurações @small", async ({ page }) => {
    await page.goto("/admin/settings")
    await expect(page.getByRole("heading", { name: "Usuarios administrativos" })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("admin-configuracoes.png", SHOT)
  })

  test("auditoria", async ({ page }) => {
    await page.goto("/admin/audit")
    await expect(page.getByRole("heading", { name: "Auditoria" })).toBeVisible()
    await expect(page.getByRole("article").first()).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("admin-auditoria.png", {
      ...SHOT,
      mask: [page.getByRole("article"), digits(page)],
    })
  })

  test("cardápio impresso", async ({ page }) => {
    await page.goto("/admin/cardapio")
    await expect(page.getByRole("article", { name: "Frente do cardápio" })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("admin-cardapio.png", {
      ...SHOT,
      // Verso: brinquedos em estoque (muda com as vendas) e data dos preços.
      mask: [page.getByRole("article", { name: "Verso do cardápio" })],
    })
  })
})
