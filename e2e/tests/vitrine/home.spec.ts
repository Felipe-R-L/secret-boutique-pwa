import { test, expect } from "../support/fixtures"
import { VITRINE, accessibleName, cardActions, gotoHome, isMobileProject, readProductCount } from "../support/vitrine"

// Fluxo 2 — home: filtro por categoria, contagem e destaques do hero.
test.describe("home", () => {
  test("filtro por categoria atualiza a grade e a contagem", async ({ page }) => {
    await gotoHome(page)
    const total = await readProductCount(page)
    expect(total).toBeGreaterThan(10)
    await expect(cardActions(page)).toHaveCount(total)

    // Pílulas = botões de alternância (aria-pressed) no grupo "Filtrar por categoria".
    const pills = page.getByRole("group", { name: "Filtrar por categoria" })
    await expect(pills.getByRole("button", { name: "Todos", exact: true })).toHaveAttribute("aria-pressed", "true")
    await pills.getByRole("button", { name: VITRINE.free.category, exact: true }).click()
    await expect(pills.getByRole("button", { name: VITRINE.free.category, exact: true })).toHaveAttribute("aria-pressed", "true")
    await expect(pills.getByRole("button", { name: "Todos", exact: true })).toHaveAttribute("aria-pressed", "false")
    await expect.poll(() => readProductCount(page)).toBeLessThan(total)
    const filtered = await readProductCount(page)
    expect(filtered).toBeGreaterThan(0)
    await expect(cardActions(page)).toHaveCount(filtered)
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.free.name} na sacola`, exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toHaveCount(0)

    await page.getByRole("button", { name: "Todos", exact: true }).click()
    await expect.poll(() => readProductCount(page)).toBe(total)
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toBeVisible()
  })

  // O estado vazio ("Nenhum produto encontrado") não é alcançável com o seed:
  // toda categoria listada tem pelo menos um produto visível.

  test("hero: indicadores e setas navegam entre destaques e o destaque abre o produto", async ({ page }, info) => {
    await gotoHome(page)
    const hero = page.getByRole("region").filter({ has: page.getByRole("button", { name: "Próximo destaque" }) })
    const dots = page.getByRole("button", { name: /^Ver destaque \d+$/ })
    // Espera o modo 18+ reidratar: o HTML estático tem só os destaques livres
    // (ex.: 4) e o 18+ tem mais (ex.: 8). Os pontos só aparecem depois de ler
    // o modo salvo; a contagem precisa bater com o contador "1/N" e ficar estável.
    await expect(page.getByRole("button", { name: `Pôr ${VITRINE.simple.name} na sacola`, exact: true })).toBeVisible()
    const counter = page.getByText(/^\d+\/\d+$/)
    let count = 0
    await expect
      .poll(async () => {
        const n = await dots.count()
        const t = (await counter.textContent().catch(() => "")) ?? ""
        const ok = n > 1 && t.trim() === `1/${n}` && n === count
        count = n
        return ok
      }, { intervals: [200, 200, 300, 500] })
      .toBe(true)

    await page.getByRole("button", { name: "Ver destaque 2", exact: true }).click()
    await expect(page.getByRole("button", { name: "Ver destaque 2", exact: true })).toHaveAttribute("aria-current", "true")
    await expect(page.getByText(`2/${count}`, { exact: true })).toBeVisible()
    // O contador não fica escondido atrás de nada (no desktop, o card flutuante cobria o canto).
    // Até 1023px ele fica sobre o card do destaque sem capturar toque (pointer-events: none):
    // o ponto do centro dele tem de cair no próprio contador ou no card, nunca em outra coisa.
    await page.getByTestId("hero-counter").scrollIntoViewIfNeeded()
    const counterHit = await page.getByTestId("hero-counter").evaluate((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!hit) return "nada"
      if (hit === el || el.contains(hit)) return "contador"
      return hit.closest("button")?.textContent?.includes("Em destaque") ? "card" : "outro"
    })
    expect(isMobileProject(info) ? ["card"] : ["contador"]).toContain(counterHit)

    await page.getByRole("button", { name: "Próximo destaque" }).click()
    await expect(page.getByRole("button", { name: "Ver destaque 3", exact: true })).toHaveAttribute("aria-current", "true")

    await page.getByRole("button", { name: "Destaque anterior" }).click()
    await expect(page.getByRole("button", { name: "Ver destaque 2", exact: true })).toHaveAttribute("aria-current", "true")

    // O slide atual (o único dentro da área visível do carrossel) abre o detalhe rápido.
    const slides = hero.getByRole("button", { name: /Em destaque/ })
    let current = -1
    await expect
      .poll(async () => {
        const n = await slides.count()
        for (let i = 0; i < n; i++) {
          const ratio = await slides.nth(i).evaluate(
            (el) =>
              new Promise<number>((resolve) => {
                const io = new IntersectionObserver(([e]) => {
                  io.disconnect()
                  resolve(e.intersectionRatio)
                })
                io.observe(el)
              }),
          )
          if (ratio > 0.9) {
            current = i
            return i
          }
        }
        return -1
      })
      .toBeGreaterThanOrEqual(0)
    const slide = slides.nth(current)
    const slideName = (await slide.getAttribute("aria-label")) ?? (await slide.innerText())
    await slide.click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    const productName = await accessibleName(dialog)
    expect(slideName.replace(/\s+/g, " ")).toContain(productName.trim())
  })
})
