import { test, expect } from "../support/fixtures"
import { VITRINE, gotoHome, openQuickViewFromCard } from "../support/vitrine"

// Fluxo 5 — avaliações anônimas: listar e enviar (limite de 1 por IP e produto).
test.describe("avaliações anônimas", () => {
  test("página do produto lista as avaliações e aceita uma nova (ou mostra o limite por IP)", async ({ page }) => {
    // IP único por execução: o servidor usa o x-forwarded-for para o limite. Se o
    // proxy ignorar o cabeçalho, o teste aceita a mensagem de limite.
    const ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`
    await page.setExtraHTTPHeaders({ "x-forwarded-for": ip })

    await page.goto(VITRINE.reviewed.path)
    const section = page.getByRole("region", { name: "Avaliações" })
    await expect(section).toBeVisible()
    await expect(section.getByText("Carregando avaliações...")).toBeHidden()
    // TODO(redesign): cada avaliação é um <article> sem nome; hoje o único marcador é "Comprador Anônimo".
    const reviews = section.getByText("Comprador Anônimo", { exact: true })
    await expect(reviews.first()).toBeVisible()
    const before = await reviews.count()

    const comment = `E2E vitrine ${Date.now()}`
    await section.getByRole("button", { name: "Dar nota 4", exact: true }).click()
    // TODO(redesign): textarea sem <label>; hoje só tem placeholder.
    await section.getByPlaceholder(/Comentário opcional/).fill(comment)
    await section.getByRole("button", { name: /Deixar uma avaliação anônima|Enviando/ }).click()

    const ok = section.getByText(/avalia[cç][aã]o an[oô]nima enviada com sucesso/i)
    const limited = section.getByText(/IP j[aá] enviou uma avalia[cç][aã]o/i)
    await expect(ok.or(limited)).toBeVisible({ timeout: 15_000 })

    if (await ok.isVisible()) {
      await expect(section.getByText(comment, { exact: true })).toBeVisible()
      await expect.poll(() => reviews.count()).toBe(before + 1)
      await expect(section.getByPlaceholder(/Comentário opcional/)).toHaveValue("")
    }
  })

  test("detalhe rápido mostra as avaliações do produto", async ({ page }) => {
    await gotoHome(page)
    const dialog = await openQuickViewFromCard(page, VITRINE.reviewed.name)
    // Celular e desktop: as avaliações ficam no corpo do detalhe (sem abas), rolando até elas.
    const heading = dialog.getByRole("heading", { name: "Avaliações anônimas" })
    await heading.scrollIntoViewIfNeeded()
    await expect(heading).toBeVisible()
    await expect(dialog.getByText("Comprador Anônimo", { exact: true }).first()).toBeVisible()
    await expect(dialog.getByRole("button", { name: "Deixar uma avaliação anônima" })).toBeVisible()
  })
})
