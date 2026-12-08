/**
 * Fluxo 26 — smoke do restante do painel (fora do escopo visual):
 * produtos (criar/editar/excluir; importar CSV só abre a tela), estoque
 * (entrada e ajuste no produto de teste), dashboard, métricas, configurações
 * (só carrega; não altera nada), auditoria e cardápio impresso.
 *
 * O produto de teste ("Teste E2E Produto …") é criado e excluído pelo próprio
 * teste; o afterAll apaga o que sobrar se algo falhar no meio.
 */
import { test, expect, type Page } from "../support/fixtures"
import { deleteTestProductsByName, loginAs, uniq } from "../support/admin"

function productCard(page: Page, name: string) {
  return page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) })
}

/**
 * Formulário dentro de uma seção identificada pelo título.
 * TODO(redesign): os <select> do estoque não têm rótulo; dar <label>/aria-label
 * ("Produto", "Variante", "Tipo de movimento").
 */
function inventorySection(page: Page, heading: string) {
  // .last(): a seção mais interna (a página inteira também é uma <section>).
  return page.locator("section").filter({ has: page.getByRole("heading", { name: heading, exact: true }) }).last()
}

test.describe("Admin · Produtos e estoque", () => {
  const productName = uniq("Produto")
  const editedName = `${productName} Editado`

  test.afterAll(async () => {
    await deleteTestProductsByName(productName).catch(() => {})
    await deleteTestProductsByName(editedName).catch(() => {})
  })

  test("cria, edita, movimenta estoque e exclui o próprio produto", async ({ page }) => {
    test.setTimeout(90_000)
    await loginAs(page, "admin")

    await test.step("criar produto", async () => {
      await page.goto("/admin/products")
      await expect(page.getByRole("heading", { name: "Produtos", exact: true }).first()).toBeVisible()
      await page.getByRole("button", { name: "Novo produto" }).click()
      const dialog = page.getByRole("dialog", { name: "Novo produto" })
      await expect(dialog).toBeVisible()
      // TODO(redesign): campos do formulário de produto só têm placeholder, sem <label>.
      await dialog.getByPlaceholder("Nome do produto").fill(productName)
      await dialog.getByPlaceholder("Categoria").fill("Acessórios")
      await dialog.getByPlaceholder("Preço base ou menor preço").fill("12.34")
      await dialog.getByPlaceholder("Descricao").fill("Produto fictício criado pelo teste E2E.")
      // Fora da vitrine enquanto existe: sem estoque.
      await dialog.getByLabel(/Disponível para venda/).uncheck()
      await dialog.getByRole("button", { name: "Criar produto" }).click()
      await expect(dialog).toBeHidden({ timeout: 15_000 })
      await expect(productCard(page, productName)).toBeVisible()
      await expect(productCard(page, productName)).toContainText(/R\$\s*12,34/)
      await expect(productCard(page, productName)).toContainText("Sem estoque")
    })

    await test.step("editar produto", async () => {
      await productCard(page, productName).getByRole("button", { name: "Editar" }).click()
      const dialog = page.getByRole("dialog", { name: "Editar produto" })
      await expect(dialog).toBeVisible()
      await dialog.getByPlaceholder("Nome do produto").fill(editedName)
      await dialog.getByPlaceholder("Preço base ou menor preço").fill("15.5")
      await dialog.getByRole("button", { name: "Salvar alteracoes" }).click()
      await expect(dialog).toBeHidden({ timeout: 15_000 })
      await expect(productCard(page, editedName)).toContainText(/R\$\s*15,50/)
    })

    await test.step("entrada de estoque pela nota", async () => {
      await page.goto("/admin/inventory")
      await expect(page.getByRole("heading", { name: "Gestão de Estoque" })).toBeVisible()
      const entry = inventorySection(page, "Entrada de Estoque")
      await entry.getByRole("combobox").selectOption({ label: `${editedName} (0 un.)` })
      await entry.getByPlaceholder("Quantidade").fill("5")
      await entry.getByPlaceholder("Valor total da NF (R$)").fill("25")
      await expect(entry.getByText(/Custo unitário:\s*R\$\s*5,00/)).toBeVisible()
      await entry.getByPlaceholder("Observações (opcional)").fill("Teste E2E")
      await entry.getByRole("button", { name: "Registrar Entrada" }).click()
      await expect(page.getByText("Entrada de estoque registrada com sucesso!")).toBeVisible()
    })

    await test.step("ajuste de saída", async () => {
      await page.reload()
      const adj = inventorySection(page, "Ajuste de Estoque")
      const productSelect = adj.getByRole("combobox").first()
      await productSelect.selectOption({ label: `${editedName} (5 un.)` })
      await adj.getByRole("combobox").nth(1).selectOption({ label: "Saída" })
      await adj.getByPlaceholder("Quantidade").fill("2")
      await adj.getByPlaceholder("Motivo do ajuste").fill("Teste E2E avaria")
      await adj.getByRole("button", { name: "Registrar Ajuste" }).click()
      await expect(page.getByText("Ajuste de estoque registrado com sucesso!")).toBeVisible()
      await page.reload()
      await expect(
        inventorySection(page, "Ajuste de Estoque").getByRole("combobox").first().locator("option", { hasText: `${editedName} (3 un.)` }),
      ).toHaveCount(1)
      const history = inventorySection(page, "Histórico de Movimentos")
      await expect(history.getByText(editedName).first()).toBeVisible()
    })

    await test.step("excluir produto", async () => {
      await page.goto("/admin/products")
      const card = productCard(page, editedName)
      await expect(card).toContainText("Em estoque (3)")
      // Pede confirmação: "Voltar" mantém o produto; só "Excluir produto" apaga.
      await card.getByRole("button", { name: "Excluir" }).click()
      let confirm = page.getByRole("alertdialog", { name: "Excluir produto?" })
      await expect(confirm).toContainText(editedName)
      await confirm.getByRole("button", { name: "Voltar" }).click()
      await expect(confirm).toBeHidden()
      await expect(card).toBeVisible()

      await card.getByRole("button", { name: "Excluir" }).click()
      confirm = page.getByRole("alertdialog", { name: "Excluir produto?" })
      await confirm.getByRole("button", { name: "Excluir produto" }).click()
      await expect(page.getByText("Produto removido com sucesso.")).toBeVisible()
      await page.reload()
      await expect(productCard(page, editedName)).toHaveCount(0)
    })
  })

  test("importar CSV abre a tela de importação", async ({ page }) => {
    await loginAs(page, "admin")
    await page.goto("/admin/products")
    await page.getByRole("button", { name: "Importar CSV" }).click()
    const dialog = page.getByRole("dialog", { name: "Importar produtos via CSV" })
    await expect(dialog).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
  })
})

test.describe("Admin · telas de consulta", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "admin")
  })

  test("dashboard carrega as métricas", async ({ page }) => {
    await page.goto("/admin/dashboard")
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
    await expect(page.getByText(/Não foi possível carregar/)).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Mais Vendidos" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Mais Lucrativos" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Custo por Produto" })).toBeVisible()
  })

  test("métricas carregam e trocam de período", async ({ page }) => {
    await page.goto("/admin/analytics")
    await expect(page.getByRole("heading", { name: "Métricas da loja" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Diagnóstico" })).toBeVisible()
    const periods = page.getByRole("navigation", { name: "Período" })
    await expect(periods.getByRole("link", { name: "14 dias" })).toHaveAttribute("aria-current", "page")
    await periods.getByRole("link", { name: "7 dias" }).click()
    await expect(page).toHaveURL(/dias=7/)
    await expect(periods.getByRole("link", { name: "7 dias" })).toHaveAttribute("aria-current", "page")
  })

  test("configurações carregam hero e acessos (sem alterar)", async ({ page }) => {
    await page.goto("/admin/settings")
    await expect(page.getByRole("heading", { name: /Configura/ }).first()).toBeVisible()
    // TODO(redesign): campos do hero só têm placeholder; dar rótulo visível.
    await expect(page.getByPlaceholder("Titulo do hero", { exact: true })).not.toHaveValue("")
    await expect(page.getByPlaceholder("Subtitulo do hero", { exact: true })).not.toHaveValue("")
    await expect(page.getByRole("button", { name: /Salvar configura/ })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Usuarios administrativos" })).toBeVisible()
    await expect(page.getByText(/staff@example\.com \(STAFF\)/)).toBeVisible()
  })

  test("categorias da loja aparecem em Produtos (sem alterar)", async ({ page }) => {
    await page.goto("/admin/products")
    await expect(page.getByRole("heading", { name: "Categorias" })).toBeVisible()
    await expect(page.getByPlaceholder("Nova categoria")).toBeVisible()
    await expect(page.getByRole("button", { name: "Vibradores" })).toBeVisible()
  })

  test("auditoria lista registros e filtra por e-mail", async ({ page }) => {
    await page.goto("/admin/audit")
    await expect(page.getByRole("heading", { name: "Auditoria" })).toBeVisible()
    await expect(page.getByText(/Não foi possível carregar/)).toHaveCount(0)
    await expect(page.getByRole("article").first()).toBeVisible()
    const filter = page.getByPlaceholder("Filtrar por e-mail do usuário…")
    await filter.fill("admin@example.com")
    await filter.press("Enter")
    await expect(page.getByRole("article").first()).toContainText("admin@example.com")
  })

  test("cardápio impresso carrega frente, verso e troca formato", async ({ page }) => {
    await page.goto("/admin/cardapio")
    await expect(page.getByRole("heading", { name: "Cardápio impresso" })).toBeVisible()
    await expect(page.getByRole("article", { name: "Frente do cardápio" })).toBeVisible()
    await expect(page.getByRole("article", { name: "Verso do cardápio" })).toBeAttached()
    await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible()
    await page.getByRole("link", { name: "A4", exact: true }).click()
    await expect(page).toHaveURL(/formato=a4/)
    await page.getByPlaceholder("Ex.: 12").fill("21")
    await page.getByRole("button", { name: "Aplicar" }).click()
    await expect(page).toHaveURL(/apto=21/)
    await expect(page.getByRole("img", { name: /QR code para .*quarto=21/ })).toBeAttached()
  })

  test("staff abre o cardápio impresso", async ({ page, context }) => {
    await context.clearCookies()
    await loginAs(page, "staff")
    await page.goto("/admin/cardapio")
    await expect(page.getByRole("heading", { name: "Cardápio impresso" })).toBeVisible()
  })
})
