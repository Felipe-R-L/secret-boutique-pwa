import { expect, type Locator, type Page, type TestInfo } from "@playwright/test"

/**
 * Produtos do seed (e2e/seed/catalog-data.mjs) escolhidos para a vitrine.
 * Estoque alto onde o teste adiciona ao carrinho: o banco é compartilhado com
 * outros testes que fazem pedidos.
 */
export const VITRINE = {
  /** Sem variante, +18, 120 un., R$ 4,90. */
  simple: {
    name: "Preservativo Lubrificado",
    path: "/produto/preservativo-lubrificado",
    priceCents: 490,
  },
  /** Sem variante, +18, 60 un., tem avaliações no seed. */
  reviewed: {
    name: "Lubrificante Neutro Base Água 100g",
    path: "/produto/lubrificante-neutro-base-agua-100g",
  },
  /** Com variantes: Morango (22 un., R$ 19,90) e Menta esgotada. 2 fotos. */
  variant: {
    name: "Gel Térmico Beijável",
    path: "/produto/gel-termico-beijavel",
    category: "Géis e Lubrificantes",
    categoryPath: "/categoria/geis-e-lubrificantes",
    available: "Morango",
    soldOut: "Menta",
    priceCents: 1990,
  },
  /** Sem variante, 3 fotos, 14 un. (só navega na galeria, não compra). */
  gallery: { name: "Bullet Vibratório Mini", images: 3 },
  /** Livre (SFW), sem variante, 30 un. */
  free: {
    name: "Pétalas de Rosa Artificiais (100 un.)",
    path: "/produto/petalas-de-rosa-artificiais-100-un",
    category: "Bem-estar",
  },
  /** Outros itens da categoria do `variant` (para "relacionados"). */
  variantCategorySiblings: [
    "Lubrificante Neutro Base Água 100g",
    "Gel Esquenta, Esfria e Vibra",
    "Lubrificante Base Silicone",
    "Gel Excitante Feminino",
    "Gel Retardante Masculino",
    "Pomada Massageadora Íntima",
    "Lubrificante Anal Dessensibilizante",
  ],
} as const

export const CART_KEY = "secret-boutique-cart"

export function isMobileProject(info: TestInfo) {
  return info.project.name.startsWith("mobile")
}

export function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** "R$ 19,90" tolerante ao espaço (normal ou NBSP) que o Intl usa. */
export function brl(cents: number) {
  const reais = Math.floor(cents / 100).toLocaleString("pt-BR")
  const c = String(cents % 100).padStart(2, "0")
  return `R\\$\\s*${escapeRegExp(reais)},${c}`
}
export function brlRe(cents: number) {
  return new RegExp(brl(cents))
}

/** Detalhe rápido (sheet no celular, dialog no desktop): diálogo com o nome do produto. */
export function quickView(page: Page, productName: string | RegExp) {
  return page.getByRole("dialog", { name: productName })
}

/** Cards de produto da home: o botão de ação de cada card tem nome acessível próprio. */
export function cardActions(page: Page) {
  return page.getByRole("button", { name: /^(Pôr .+ na sacola|Ver opções de .+)$/ })
}

/** "N produtos" mostrado acima da grade da home. */
export function productCountLabel(page: Page) {
  return page.getByText(/^\d+ produtos?$/)
}
export async function readProductCount(page: Page) {
  const text = (await productCountLabel(page).textContent()) ?? ""
  return Number(text.match(/\d+/)?.[0] ?? NaN)
}

/** Barra fixa da sacola (dock, só celular). */
export function cartBar(page: Page) {
  return page.getByRole("link", { name: /^Ver sacola · \d+ (item|itens)/ })
}

/** Toast "Guardado na sacola" (item da lista de notificações). */
export function addedToast(page: Page) {
  return page.getByRole("listitem").filter({ hasText: "Guardado na sacola" })
}

/** CTA principal da página de produto (o dock fora do <main> repete a ação). */
export function productPageCta(page: Page) {
  return page.getByRole("main").getByRole("button", { name: /^(Pôr na sacola|Escolha uma|Sem estoque)/ })
}

/** Abre a home já com o catálogo carregado. */
export async function gotoHome(page: Page) {
  await page.goto("/")
  await expect(productCountLabel(page)).toBeVisible()
}

/** Abre o detalhe rápido de um produto pelo nome do card (sem variante). */
export async function openQuickViewFromCard(page: Page, name: string) {
  // O nome do produto no card é um link (nome acessível curto) que abre o detalhe rápido.
  await page.getByRole("article", { name, exact: true }).getByRole("link", { name, exact: true }).click()
  const dialog = quickView(page, name)
  await expect(dialog).toBeVisible()
  return dialog
}

type StoredCart = { state?: { items?: Array<{ product: { name: string }; variant?: { label?: string } | null; quantity: number }> } }

export async function readCart(page: Page) {
  const raw = await page.evaluate((k) => sessionStorage.getItem(k), CART_KEY) // carrinho vive no sessionStorage
  const parsed = raw ? (JSON.parse(raw) as StoredCart) : {}
  return parsed.state?.items ?? []
}

/** Adiciona um produto sem variante pela página dele. */
export async function addFromProductPage(page: Page, path: string, name: string) {
  await page.goto(path)
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
  await page.getByRole("main").getByRole("button", { name: /^Pôr na sacola/ }).click()
  await expect(addedToast(page)).toBeVisible()
}

/** Nome acessível vindo de aria-label ou aria-labelledby (o suficiente para diálogos Radix). */
export async function accessibleName(target: Locator) {
  return target.evaluate((el) => {
    const label = el.getAttribute("aria-label")
    if (label) return label.trim()
    const ids = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean)
    return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim()
  })
}
