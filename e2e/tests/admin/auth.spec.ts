/**
 * Fluxo 23 — login, saída e guarda de rota por papel.
 *
 * Regras atuais (proxy.ts + lib/auth/admin.ts + components/admin/admin-nav.tsx):
 * - /admin/* sem sessão → /auth/login (proxy e layout).
 * - /admin → /admin/orders.
 * - STAFF vê Pedidos, Recepção e Cardápio; páginas adminOnly (dashboard,
 *   métricas, produtos, estoque, configurações, auditoria) redirecionam STAFF
 *   para /admin/orders.
 */
import { test, expect } from "../support/fixtures"
import { ADMIN, STAFF, loginAs } from "../support/admin"

const ADMIN_ONLY = [
  { path: "/admin/products", link: "Produtos" },
  { path: "/admin/inventory", link: "Estoque" },
  { path: "/admin/analytics", link: "Métricas" },
  { path: "/admin/audit", link: "Auditoria" },
  { path: "/admin/dashboard", link: "Dashboard" },
  { path: "/admin/settings", link: /Configura/ },
] as const

const STAFF_AREAS = [
  { path: "/admin/orders", link: "Pedidos" },
  { path: "/admin/recepcao", link: "Recepção" },
  { path: "/admin/cardapio", link: "Cardápio" },
] as const

test.describe("Admin · login e saída", () => {
  test("sem sessão, o painel manda para o login", async ({ page }) => {
    await page.goto("/admin/orders")
    await expect(page).toHaveURL(/\/auth\/login/)
    await expect(page.getByRole("heading", { name: "Acesso administrativo" })).toBeVisible()
  })

  test("senha errada mostra erro e não entra", async ({ page }) => {
    await page.goto("/auth/login")
    await page.getByPlaceholder(/email/i).fill(ADMIN.email)
    await page.getByPlaceholder(/senha/i).fill("senha-errada-123")
    await page.getByRole("button", { name: "Entrar" }).click()
    await expect(page.getByText(/invalid|inválid|credenciais/i)).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/login/)
  })

  test("admin entra e cai em Pedidos com e-mail e papel no cabeçalho", async ({ page }) => {
    await page.goto("/auth/login")
    await page.getByPlaceholder(/email/i).fill(ADMIN.email)
    await page.getByPlaceholder(/senha/i).fill(ADMIN.password)
    await page.getByRole("button", { name: "Entrar" }).click()
    await expect(page).toHaveURL(/\/admin\/orders/, { timeout: 20_000 })
    await expect(page.getByRole("heading", { name: "Pedidos", exact: true })).toBeVisible()
    await expect(page.getByText(ADMIN.email)).toBeVisible()
    await expect(page.getByText(/ADMIN/).first()).toBeVisible()
  })

  test("sessão encerrada volta para o login", async ({ page, context }) => {
    await loginAs(page, "admin")
    await context.clearCookies()
    await page.goto("/admin/orders")
    await expect(page).toHaveURL(/\/auth\/login/)
  })

  test("botão Sair encerra a sessão", async ({ page }) => {
    await loginAs(page, "admin")
    await page.getByTestId("admin-header").getByRole("button", { name: "Sair" }).click()
    await expect(page).toHaveURL(/\/auth\/login/)
    await page.goto("/admin/orders")
    await expect(page).toHaveURL(/\/auth\/login/)
  })

  test("Voltar para a loja leva à vitrine com rótulo visível", async ({ page }) => {
    await loginAs(page, "admin")
    const back = page.getByTestId("admin-header").getByRole("link", { name: "Voltar para a loja" })
    await expect(back).toBeVisible()
    await expect(back).toHaveText(/Loja|Voltar para a loja/)
    await back.click()
    await expect(page).toHaveURL(/\/$/)
  })
})

test.describe("Admin · guarda por papel", () => {
  test("admin vê todas as áreas no menu e abre cada uma", async ({ page }) => {
    await loginAs(page, "admin")
    for (const area of [...STAFF_AREAS, ...ADMIN_ONLY]) {
      await expect(page.getByRole("link", { name: area.link }).first()).toBeVisible()
    }
    for (const area of ADMIN_ONLY) {
      await page.goto(area.path)
      await expect(page).toHaveURL(new RegExp(area.path))
    }
  })

  test("staff só vê Pedidos, Recepção e Cardápio no menu", async ({ page }) => {
    await loginAs(page, "staff")
    await expect(page.getByText(STAFF.email)).toBeVisible()
    for (const area of STAFF_AREAS) {
      await expect(page.getByRole("link", { name: area.link }).first()).toBeVisible()
    }
    for (const area of ADMIN_ONLY) {
      await expect(page.getByRole("link", { name: area.link })).toHaveCount(0)
    }
  })

  test("staff não alcança áreas de admin pela URL", async ({ page }) => {
    await loginAs(page, "staff")
    for (const area of ADMIN_ONLY) {
      await page.goto(area.path)
      await expect(page, `${area.path} deveria redirecionar o staff`).toHaveURL(/\/admin\/orders/)
    }
    for (const area of STAFF_AREAS) {
      await page.goto(area.path)
      await expect(page).toHaveURL(new RegExp(area.path))
    }
  })
})
