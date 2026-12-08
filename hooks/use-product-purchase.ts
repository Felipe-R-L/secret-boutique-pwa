'use client'

import * as React from 'react'

import { showAddedToCartToast } from '@/components/cart-toast'
import { flyToBag } from '@/lib/fly-to-bag'
import { getProductImages } from '@/lib/product-images'
import {
  getEffectiveProductPriceCents,
  getProductVariant,
  getProductVariants,
  getRemainingStock,
  hasProductVariants,
  isProductAvailable,
  isVariantAvailable,
} from '@/lib/product-variants'
import { getCartItemKey, useCartStore, type Product } from '@/lib/store/cart-store'

/**
 * Variação que já vem marcada ao abrir o produto: a padrão, se tiver estoque;
 * senão a 1ª com estoque. Sem nenhuma com estoque, nada marcado (o CTA fica
 * desativado como antes).
 */
export function getInitialVariantId(product: Product): string | null {
  const variants = getProductVariants(product)
  if (variants.length === 0) return null
  const preferred = variants.find((v) => v.is_default && isVariantAvailable(v))
  return (preferred ?? variants.find(isVariantAvailable))?.id ?? null
}

/**
 * Estado e regra de compra do detalhe do produto (sheet do catálogo e página
 * /produto). As regras são as de antes, só reunidas num lugar:
 * - preço da variação escolhida (ou do produto), em centavos inteiros;
 * - produto com variações exige uma variação; sem estoque não compra;
 * - "Pôr na sacola" chama addItem uma vez por unidade (cada chamada registra
 *   o add_to_cart com qty 1, como hoje), mostra o toast e volta a qtd para 1.
 * - o "+" para no estoque da variação (ou do produto) menos o que já está na
 *   sacola; o servidor continua recusando no envio se o estoque mudar.
 */
export function useProductPurchase(
  product: Product | null,
  { onAdded }: { onAdded?: () => void } = {},
) {
  const addItem = useCartStore((state) => state.addItem)
  const items = useCartStore((state) => state.items)
  const [quantity, setQuantity] = React.useState(1)
  const [variantId, setVariantId] = React.useState<string | null>(() =>
    product ? getInitialVariantId(product) : null,
  )

  // Outro produto aberto no mesmo componente (sheet do catálogo, relacionados):
  // volta ao estado inicial, como o drawer/modal faziam.
  const productId = product?.id
  const [lastProductId, setLastProductId] = React.useState(productId)
  if (productId !== lastProductId) {
    setLastProductId(productId)
    setQuantity(1)
    setVariantId(product ? getInitialVariantId(product) : null)
  }

  const hasVariants = product ? hasProductVariants(product) : false
  const variant = product ? getProductVariant(product, variantId) : undefined
  const unitPriceCents = product ? getEffectiveProductPriceCents(product, variantId) : 0
  const inStock = product ? isProductAvailable(product, variantId) : false
  const needsVariant = hasVariants && !variant
  // Estoque que ainda cabe na sacola (regra em lib/product-variants).
  const maxQuantity = product ? getRemainingStock(product, variant, items) : undefined
  const cartKey = product ? getCartItemKey(product.id, variant?.id) : null
  const inCart = cartKey
    ? items.reduce((n, item) => (getCartItemKey(item.product.id, item.variant?.id) === cartKey ? n + item.quantity : n), 0)
    : 0
  const soldOutInCart = maxQuantity === 0 && inStock
  const canAdd = Boolean(product) && inStock && !needsVariant && !soldOutInCart

  // Trocar de variação (ou encher a sacola) pode baixar o limite: a qtd acompanha.
  if (maxQuantity !== undefined && maxQuantity > 0 && quantity > maxQuantity) {
    setQuantity(maxQuantity)
  }
  const images = React.useMemo(
    () => (product ? getProductImages(product, variantId) : []),
    [product, variantId],
  )

  const add = (origin?: Element | null) => {
    if (!product || !canAdd) return
    const units = maxQuantity === undefined ? quantity : Math.min(quantity, maxQuantity)
    for (let i = 0; i < units; i++) addItem(product, variant)
    showAddedToCartToast(product.name)
    flyToBag(origin)
    setQuantity(1)
    onAdded?.()
  }

  return {
    product,
    quantity,
    setQuantity,
    variantId,
    selectVariant: setVariantId,
    variant,
    hasVariants,
    needsVariant,
    unitPriceCents,
    totalCents: unitPriceCents * quantity,
    inStock,
    canAdd,
    /** Até quantas unidades ainda dá para pôr (estoque − sacola); undefined = sem limite. */
    maxQuantity,
    inCart,
    /** Tudo o que há em estoque já está na sacola. */
    soldOutInCart,
    images,
    add,
  }
}

export type ProductPurchase = ReturnType<typeof useProductPurchase>
