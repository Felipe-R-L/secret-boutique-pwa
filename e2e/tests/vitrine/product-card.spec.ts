import { test, expect } from "../support/fixtures"
import {
  VITRINE,
  addedToast,
  brlRe,
  cartBar,
  gotoHome,
  isMobileProject,
  quickView,
  readCart,
} from "../support/vitrine"

// Fluxo 3 — card de produto (também em 320px).
test.describe("card de produto @small", () => {
  test("'Pôr na sacola' em produto sem variante põe no carrinho com toast e cart-bar", async ({ page }, info) => {
    await gotoHome(page)
    // Clique comum: o botão do WhatsApp não fica mais por cima dos botões dos cards.
    await page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true }).click()

    await expect(addedToast(page)).toBeVisible()
    await expect(addedToast(page)).toContainText(VITRINE.simple.name)
    // Não abre o detalhe.
    await expect(quickView(page, VITRINE.simple.name)).toHaveCount(0)

    await expect.poll(async () => (await readCart(page)).map((i) => [i.product.name, i.quantity])).toEqual([
      [VITRINE.simple.name, 1],
    ])

    if (isMobileProject(info)) {
      await expect(cartBar(page)).toBeVisible()
      await expect(cartBar(page)).toContainText("1 item")
      await expect(cartBar(page)).toContainText(brlRe(VITRINE.simple.priceCents))
    }
  })

  test("'Pôr na sacola' do card não passa do estoque (2 un.: 3 toques deixam 2 e o botão trava)", async ({ page }, info) => {
    const name = "Estimulador Clitoriano Formato Bichinho" // seed: 2 un.
    await gotoHome(page)
    const card = page.getByRole("article", { name, exact: true })
    await expect(card).toContainText("Últimas 2 unidades")
    const btn = card.getByRole("button", { name: new RegExp(name) })
    await expect(btn).toHaveAccessibleName(`Pôr ${name} na sacola`)
    await btn.click()
    await btn.click()
    // Sem estoque sobrando: desativado, com o nome do produto no rótulo acessível.
    await expect(btn).toBeDisabled()
    // Rótulo visível curto (não trunca no card); o nome acessível continua longo.
    await expect(btn).toHaveText("Na sacola")
    await expect(btn).toHaveAccessibleName(`Tudo já na sacola: ${name}`)
    // O selo de escassez deixa de pressionar quem já pegou tudo.
    await expect(card).toContainText("Você pegou as últimas")
    await expect(card).not.toContainText("Últimas 2 unidades")
    await btn.click({ force: true }) // 3º toque: não soma
    // Toque real no botão desativado não "vaza" para o link do card (não abre o detalhe).
    const box = (await btn.boundingBox())!
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    if (isMobileProject(info)) await page.touchscreen.tap(center.x, center.y)
    else await page.mouse.click(center.x, center.y)
    await page.waitForTimeout(400)
    await expect(quickView(page, name)).toHaveCount(0)
    await expect.poll(async () => (await readCart(page)).map((i) => [i.product.name, i.quantity])).toEqual([[name, 2]])
  })

  test("'Ver opções' em produto com variante abre o detalhe sem adicionar", async ({ page }) => {
    await gotoHome(page)
    await page.getByRole("button", { name: `Ver opções de ${VITRINE.variant.name}`, exact: true }).click()
    await expect(quickView(page, VITRINE.variant.name)).toBeVisible()
    expect(await readCart(page)).toEqual([])
  })

  test("cards mostram selo de últimas unidades e nota das avaliações", async ({ page }) => {
    await gotoHome(page)
    // Card = <article> com o nome do produto; a nota é uma imagem com nome ("Nota 4,5 de 5, 4 avaliações").
    const cards = page.getByRole("article").filter({ has: page.getByRole("button", { name: /^(Pôr .+ na sacola|Ver opções de .+)$/ }) })
    await expect(cards.filter({ hasText: /Última unidade|Últimas \d+ unidades/ }).first()).toBeVisible()
    await expect(cards.getByRole("img", { name: /^Nota \d,\d de 5, \d+ avaliaç(ão|ões)$/ }).first()).toBeVisible()
    // Nome acessível curto: só o nome do produto.
    await expect(page.getByRole("article", { name: VITRINE.simple.name, exact: true })).toHaveCount(1)
  })
})
