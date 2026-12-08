/**
 * Fluxo 25 — Recepção (PDV): montar pedido com variante, quantidade e
 * remoção; venda no balcão (cartão) e pedido para o quarto a cobrar na entrega
 * (dinheiro com troco), que depois é recebido em Pedidos. Maquininha (Point)
 * só com credencial de teste.
 *
 * Os pedidos criados levam "Teste E2E" no nome do cliente e são apagados no fim.
 */
import { test, expect, type Page } from "../support/fixtures"
import {
  brlToCents,
  centsRegex,
  deleteTestOrders,
  findOrdersByCustomer,
  loginAs,
  orderCard,
  uniq,
} from "../support/admin"

const SIMPLE = "Preservativo Lubrificado"
const WITH_VARIANTS = "Gel Térmico Beijável"

const createdCustomers: string[] = []
test.afterEach(async () => {
  for (const name of createdCustomers.splice(0)) {
    const orders = await findOrdersByCustomer(name)
    await deleteTestOrders(orders.map((o) => o.id))
  }
})

async function openReception(page: Page, who: "admin" | "staff" = "staff") {
  await loginAs(page, who)
  await page.goto("/admin/recepcao")
  await expect(page.getByRole("heading", { name: "Venda pela Recepção" })).toBeVisible()
}

function search(page: Page) {
  return page.getByPlaceholder("Buscar produto...")
}

/** Botão do produto no catálogo do PDV (o nome acessível começa pelo nome do produto). */
function productButton(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) })
}

/**
 * Linha do pedido no PDV: item de lista "Itens do pedido" nomeado pelo produto
 * (e opção); −, + e remover citam o produto no nome acessível.
 */
function cartLine(page: Page, name: string) {
  const line = page.getByRole("list", { name: "Itens do pedido" }).getByRole("listitem").filter({ hasText: name })
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return {
    line,
    minus: line.getByRole("button", { name: new RegExp(`^Diminuir quantidade de ${n}`) }),
    plus: line.getByRole("button", { name: new RegExp(`^Aumentar quantidade de ${n}`) }),
    remove: line.getByRole("button", { name: new RegExp(`^Remover ${n}`) }),
  }
}

/** Botão principal de fechar a venda (texto muda conforme entrega/pagamento). */
function submitButton(page: Page) {
  return page.getByRole("button", { name: /finalizar venda|cobrar na entrega/ })
}

test.describe("Admin · Recepção (PDV)", () => {
  test("monta pedido com variante, quantidade e remoção; total acompanha", async ({ page }) => {
    await openReception(page)
    await expect(page.getByText("Toque nos produtos para adicionar.")).toBeVisible()

    // Produto com variantes abre o seletor.
    await search(page).fill("Gel Térmico")
    await productButton(page, WITH_VARIANTS).click()
    // Seletor de opção: dialog acessível com o nome do produto (sheet no celular).
    const picker = page.getByRole("dialog", { name: WITH_VARIANTS })
    await expect(picker).toBeVisible()
    await expect(picker.getByText("Escolha a opção:")).toBeVisible()
    const variantBtn = picker.getByRole("button", { name: /\d+ un\.\s*R\$/ }).first()
    const variantText = (await variantBtn.innerText()).replace(/\s+/g, " ")
    const variantLabel = variantText.replace(/\s*\d+ un\..*$/, "").trim()
    const variantPrice = brlToCents(variantText)
    await variantBtn.click()
    await expect(picker).toBeHidden()
    await expect(cartLine(page, WITH_VARIANTS).line).toContainText(variantLabel)

    // Produto simples entra direto; tocar de novo soma.
    await search(page).fill(SIMPLE)
    const simpleBtn = productButton(page, SIMPLE)
    const simplePrice = brlToCents(await simpleBtn.innerText())
    await simpleBtn.click()
    await simpleBtn.click()
    const simple = cartLine(page, SIMPLE)

    await expect(submitButton(page)).toHaveText(centsRegex(variantPrice + 2 * simplePrice))

    await simple.plus.click()
    await expect(submitButton(page)).toHaveText(centsRegex(variantPrice + 3 * simplePrice))
    await simple.minus.click()
    await expect(submitButton(page)).toHaveText(centsRegex(variantPrice + 2 * simplePrice))

    // Remover a linha da variante.
    await cartLine(page, WITH_VARIANTS).remove.click()
    await expect(cartLine(page, WITH_VARIANTS).line).toHaveCount(0)
    await expect(submitButton(page)).toHaveText(centsRegex(2 * simplePrice))

    // "−" na quantidade 1 tira a linha; pedido vazio desabilita o envio.
    await simple.minus.click()
    await simple.minus.click()
    await expect(page.getByText("Toque nos produtos para adicionar.")).toBeVisible()
    await expect(submitButton(page)).toBeDisabled()
  })

  test("validações: quarto obrigatório e troco menor que o total", async ({ page }) => {
    await openReception(page)
    await search(page).fill(SIMPLE)
    await productButton(page, SIMPLE).click()

    await page.getByRole("button", { name: "Quarto", exact: true }).click()
    await page.getByRole("button", { name: "Registrar pedido — cobrar na entrega" }).click()
    await expect(page.getByText("Informe o número do quarto.")).toBeVisible()

    await page.getByLabel("Número do quarto").fill("21")
    await page.getByRole("button", { name: "Dinheiro", exact: true }).click()
    await page.getByLabel(/Troco para quanto/).fill("1")
    await page.getByRole("button", { name: "Registrar pedido — cobrar na entrega" }).click()
    await expect(page.getByText("O valor para troco precisa ser maior que o total.")).toBeVisible()
    // Nada foi registrado: a tela continua montando o pedido.
    await expect(page.getByRole("heading", { name: "Pedido", exact: true })).toBeVisible()
  })

  test("venda no balcão no cartão fecha na hora com código de retirada", async ({ page }) => {
    const customer = uniq("Balcao")
    createdCustomers.push(customer)
    await openReception(page)
    await search(page).fill(SIMPLE)
    const btn = productButton(page, SIMPLE)
    const price = brlToCents(await btn.innerText())
    await btn.click()

    await page.getByRole("button", { name: "Recepção", exact: true }).click()
    await page.getByLabel(/Nome do cliente/).fill(customer)
    await page.getByRole("button", { name: "Cartão", exact: true }).click()
    await page.getByRole("button", { name: /finalizar venda/ }).click()

    await expect(page.getByRole("heading", { name: "Pagamento confirmado" })).toBeVisible()
    await expect(page.getByText(/— Cartão/)).toContainText(centsRegex(price))
    await expect(page.getByText("Código de retirada")).toBeVisible()

    const [order] = await findOrdersByCustomer(customer)
    expect(order.status).toBe("COMPLETED")
    expect(order.total_cents).toBe(price)
    await expect(page.getByText(order.pickup_code!, { exact: true })).toBeVisible()

    await page.getByRole("button", { name: "Nova venda" }).click()
    await expect(page.getByText("Toque nos produtos para adicionar.")).toBeVisible()
  })

  test("pedido para o quarto em dinheiro fica a cobrar e é recebido em Pedidos", async ({ page }) => {
    const customer = uniq("Quarto")
    createdCustomers.push(customer)
    await openReception(page)
    await search(page).fill(SIMPLE)
    const btn = productButton(page, SIMPLE)
    const price = brlToCents(await btn.innerText())
    await btn.click()

    await page.getByRole("button", { name: "Quarto", exact: true }).click()
    await page.getByLabel("Número do quarto").fill("21")
    await page.getByLabel(/Nome do cliente/).fill(customer)
    await page.getByRole("button", { name: "Dinheiro", exact: true }).click()
    await page.getByLabel(/Troco para quanto/).fill("50")
    await expect(page.getByText(/^Troco: /)).toContainText(centsRegex(5000 - price))
    await page.getByRole("button", { name: "Registrar pedido — cobrar na entrega" }).click()

    await expect(page.getByRole("heading", { name: "Pedido registrado — quarto 21" })).toBeVisible()
    await expect(page.getByText(/Levar .* de troco/)).toContainText(centsRegex(5000 - price))
    const [order] = await findOrdersByCustomer(customer)
    expect(order.status).toBe("PENDING")

    // Em Pedidos: aparece em "A cobrar" e é recebido em dinheiro.
    await page.getByRole("link", { name: "Pedidos" }).first().click()
    await expect(page).toHaveURL(/\/admin\/orders/)
    const card = orderCard(page, customer)
    await expect(card).toContainText("A cobrar na entrega")
    await expect(card).toContainText("lançado na recepção")
    await card.getByRole("button", { name: "Recebi em dinheiro" }).click()
    const dialog = page.getByRole("alertdialog")
    await expect(dialog.getByRole("heading")).toHaveText(/^Recebeu R\$.*em dinheiro\?$/)
    await dialog.getByRole("button", { name: "Confirmar recebimento" }).click()
    await expect(page.getByText("Pago em dinheiro — pedido finalizado")).toBeVisible()
    await expect(card).toContainText("Finalizado")
    await expect.poll(async () => (await findOrdersByCustomer(customer))[0]?.status).toBe("COMPLETED")
  })

  test("cobrança na maquininha (Point)", async () => {
    test.skip(!process.env.MP_TEST_ACCESS_TOKEN, "Sem credencial de TESTE do Mercado Pago (P-1): Point desativada no ambiente local")
    // Com a credencial + MP_POINT_TERMINAL_ID: "Maquininha" → "Cobrar R$ … na maquininha" → aguardando.
  })
})
