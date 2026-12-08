'use client'

import * as React from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ChipRadio, ChipRadioGroup } from '@/components/ui/chip-radio'
import { Price } from '@/components/ui/price'
import { ProductGallery, type GalleryImage } from '@/components/ui/product-gallery'
import { QuantityStepper } from '@/components/ui/quantity-stepper'
import { Rating } from '@/components/ui/rating'
import { TrustBadges, TRUST_ITEMS } from '@/components/ui/trust-badges'
import type { ProductPurchase } from '@/hooks/use-product-purchase'
import { getProductVariants, getVariantDisplayLabel, isVariantAvailable } from '@/lib/product-variants'
import type { Product, ProductVariant } from '@/lib/store/cart-store'
import {
  getVariantAxes,
  getVariantAxisValues,
  isAxisValueAvailable,
  resolveVariantForAxisChange,
  type VariantAxis,
} from '@/lib/variant-axes'
import { cn } from '@/lib/utils'

/**
 * Peças do detalhe do produto, compartilhadas pelo sheet/dialog do catálogo
 * (ProductQuickView) e pela página /produto (ProductPurchase). O estado e a
 * regra de compra vêm de useProductPurchase; aqui é só apresentação.
 */

/** Promessas que o site já faz (embalagem, pagamento na entrega, quarto). */
export const PRODUCT_TRUST_ITEMS = [
  TRUST_ITEMS.discreetPackaging,
  TRUST_ITEMS.payOnDelivery,
  TRUST_ITEMS.roomDelivery,
]

export function productGalleryImages(product: Product, images: string[]): GalleryImage[] {
  return images.map((src, i) => ({
    src,
    alt: `${product.name} - imagem ${i + 1}`,
    unoptimized: src.endsWith('.svg') || undefined,
  }))
}

/** Galeria (swipe, pontos no celular, miniaturas no desktop, lightbox). Volta à 1ª foto ao trocar a variação. */
export function ProductDetailsGallery({
  purchase,
  priority = false,
  autoplay = false,
  sizes = '(max-width: 768px) 100vw, 50vw',
  className,
}: {
  purchase: ProductPurchase
  priority?: boolean
  autoplay?: number | false
  sizes?: string
  className?: string
}) {
  const { product, images, variantId } = purchase
  if (!product) return null
  return (
    <ProductGallery
      key={`${product.id}:${variantId ?? 'base'}`}
      images={productGalleryImages(product, images)}
      label={`Fotos de ${product.name}`}
      autoplay={autoplay}
      autoplayControl={Boolean(autoplay)}
      priority={priority}
      sizes={sizes}
      thumbnails
      thumbnailsClassName="hidden md:flex"
      dotsClassName="md:hidden"
      className={className}
    />
  )
}

/** Nome, nota, preço e disponibilidade. */
export function ProductDetailsHeading({
  purchase,
  as: Heading = 'h2',
  className,
  children,
}: {
  purchase: ProductPurchase
  as?: 'h1' | 'h2'
  className?: string
  /** Extra abaixo do preço (ex.: link "Ver página do produto"). */
  children?: React.ReactNode
}) {
  const { product, unitPriceCents, needsVariant, inStock } = purchase
  if (!product) return null
  const hasRating = typeof product.rating === 'number' && (product.reviews ?? 0) > 0
  return (
    <div className={cn('min-w-0 space-y-2', className)}>
      <Heading
        className={cn(
          'text-balance break-words hyphens-auto text-foreground',
          Heading === 'h1' ? 'text-h1 md:text-[32px] md:leading-[38px]' : 'text-h2 md:text-h1',
        )}
      >
        {product.name}
      </Heading>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Price cents={unitPriceCents} from={needsVariant} size="xl" />
        <p className={cn('text-sm font-medium', inStock ? 'text-success' : 'text-muted-foreground')}>
          {inStock ? 'Em estoque' : 'Indisponível no momento'}
        </p>
        {hasRating && (
          <Rating value={product.rating!} count={product.reviews} size="sm" className="ml-auto" />
        )}
      </div>
      {children}
    </div>
  )
}

/**
 * Variações como rádio (pílulas). Com atributos estruturados iguais em todas
 * (ex.: Tamanho e Cor), vira um grupo por atributo; senão, a lista plana.
 * Esgotada aparece riscada com "esgotado" e não pode ser marcada.
 */
export function ProductVariantChips({ purchase, className }: { purchase: ProductPurchase; className?: string }) {
  const { product } = purchase
  const variants = product ? getProductVariants(product) : []
  const axes = React.useMemo(() => getVariantAxes(variants), [variants])
  if (!product || variants.length === 0) return null
  if (axes) return <VariantAxesChips purchase={purchase} variants={variants} axes={axes} className={className} />
  return <FlatVariantChips purchase={purchase} variants={variants} className={className} />
}

function FlatVariantChips({
  purchase,
  variants,
  className,
}: {
  purchase: ProductPurchase
  variants: ProductVariant[]
  className?: string
}) {
  const { variantId, selectVariant, variant } = purchase
  const labelId = React.useId()
  return (
    <div className={cn('space-y-2', className)}>
      <p id={labelId} className="text-sm text-foreground">
        <span className="font-semibold">Escolha a opção</span>
        {variant ? <span className="text-muted-foreground"> · {getVariantDisplayLabel(variant)}</span> : null}
      </p>
      <ChipRadioGroup
        aria-labelledby={labelId}
        value={variantId ?? ''}
        onValueChange={(value) => selectVariant(value || null)}
      >
        {variants.map((v) => {
          const available = isVariantAvailable(v)
          return (
            <ChipRadio key={v.id} value={v.id} disabled={!available} soldOut={!available}>
              {getVariantDisplayLabel(v)}
            </ChipRadio>
          )
        })}
      </ChipRadioGroup>
    </div>
  )
}

function VariantAxesChips({
  purchase,
  variants,
  axes,
  className,
}: {
  purchase: ProductPurchase
  variants: ProductVariant[]
  axes: VariantAxis[]
  className?: string
}) {
  const { variant, selectVariant } = purchase
  const baseId = React.useId()
  const selected = getVariantAxisValues(variant, axes)
  return (
    <div className={cn('space-y-3', className)}>
      {axes.map((axis, index) => {
        const labelId = `${baseId}-${index}`
        return (
          <div key={axis.name} className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* Rótulo com largura fixa: trocar a escolha não empurra as pílulas. */}
            <p id={labelId} className="w-28 shrink-0 text-sm text-foreground">
              <span className="font-semibold">{axis.name}</span>
              {selected[index] ? <span className="text-muted-foreground"> · {selected[index]}</span> : null}
            </p>
            <ChipRadioGroup
              aria-labelledby={labelId}
              value={selected[index] ?? ''}
              onValueChange={(value) => {
                const next = resolveVariantForAxisChange(variants, axes, selected, index, value)
                if (next) selectVariant(next.id)
              }}
            >
              {axis.values.map((value) => {
                const available = isAxisValueAvailable(variants, axes, selected, index, value)
                return (
                  <ChipRadio
                    key={value}
                    value={value}
                    disabled={!available}
                    soldOut={!available}
                    soldOutStyle="compact"
                    className="min-w-12 justify-center px-3"
                  >
                    {value}
                  </ChipRadio>
                )
              })}
            </ChipRadioGroup>
          </div>
        )
      })}
    </div>
  )
}

/** Texto do CTA principal. O preço vai junto ("Pôr na sacola · R$ 39,80"). */
export function PurchaseCtaLabel({ purchase, showPrice = true }: { purchase: ProductPurchase; showPrice?: boolean }) {
  if (purchase.needsVariant) return <>Escolha uma opção</>
  if (!purchase.inStock) return <>Sem estoque</>
  if (purchase.soldOutInCart) return <>Tudo já na sacola</>
  // Botão estreito (320px com o seletor de quantidade ao lado): o preço desce
  // para a 2ª linha inteiro, em vez de quebrar "Pôr na / sacola".
  return (
    <>
      <span className="whitespace-nowrap">Pôr na sacola</span>
      {showPrice ? (
        <span className="whitespace-nowrap @max-[13rem]:block">
          <span className="@max-[13rem]:hidden"> · </span>
          <Price cents={purchase.totalCents} tone="inherit" size="md" className="font-[inherit]" />
        </span>
      ) : null}
    </>
  )
}

/** Aviso do limite de estoque, abaixo do CTA. */
function StockLimitNote({ purchase }: { purchase: ProductPurchase }) {
  const { maxQuantity, quantity, soldOutInCart, inCart, canAdd } = purchase
  let text: string | null = null
  if (soldOutInCart) {
    text = `Você já pôs ${inCart === 1 ? 'a única unidade' : `as ${inCart} unidades`} na sacola.`
  } else if (canAdd && maxQuantity !== undefined && quantity >= maxQuantity) {
    const more = inCart > 0 ? 'mais ' : ''
    text = maxQuantity === 1 ? `Só ${more}1 disponível` : `Só ${more}${maxQuantity} disponíveis`
  }
  return (
    <p aria-live="polite" data-testid="stock-limit" className="text-sm font-medium text-warning empty:hidden">
      {text}
    </p>
  )
}

/**
 * Linha de confiança + quantidade + CTA. Usada no rodapé fixo do sheet e na
 * página. `compactTrust` esconde a linha de confiança em telas baixas
 * (celular deitado), onde o rodapé roubaria o corpo.
 */
export function ProductBuyBox({
  purchase,
  ctaRef,
  className,
  showTrust = true,
  trustPlacement = 'above',
  compactTrust = false,
}: {
  purchase: ProductPurchase
  ctaRef?: React.Ref<HTMLButtonElement>
  className?: string
  showTrust?: boolean
  /** above = acima do CTA (rodapé do sheet); below = logo abaixo (página, para o CTA subir na 1ª tela). */
  trustPlacement?: 'above' | 'below'
  compactTrust?: boolean
}) {
  const { product, quantity, setQuantity, canAdd, add, maxQuantity, soldOutInCart } = purchase
  if (!product) return null
  const trust = (
    <TrustBadges
      layout="inline"
      items={PRODUCT_TRUST_ITEMS}
      aria-label="Por que comprar aqui"
      className={cn(compactTrust && '[@media(max-height:500px)]:hidden')}
    />
  )
  return (
    <div className={cn('space-y-2.5', className)}>
      {showTrust && trustPlacement === 'above' ? trust : null}
      <div className="flex items-center gap-3">
        <QuantityStepper
          value={quantity}
          onChange={setQuantity}
          max={maxQuantity === undefined ? undefined : Math.max(1, maxQuantity)}
          disabled={soldOutInCart}
          itemName={product.name}
          size="lg"
        />
        <Button
          ref={ctaRef}
          size="lg"
          data-fab-avoid
          data-testid="product-cta"
          className="@container min-w-0 flex-1 whitespace-normal px-4 text-center leading-tight"
          onClick={(e) => add(e.currentTarget)}
          disabled={!canAdd}
        >
          <span className="min-w-0 w-full">
            <PurchaseCtaLabel purchase={purchase} />
          </span>
        </Button>
      </div>
      <StockLimitNote purchase={purchase} />
      {showTrust && trustPlacement === 'below' ? trust : null}
    </div>
  )
}

/** Descrição, especificações (com as da variação) e link para a página. */
export function ProductSpecs({ product, variant }: Pick<ProductPurchase, 'product' | 'variant'>) {
  if (!product) return null
  const specs = Object.entries(product.specs ?? {})
  const variantAttributes = variant?.attributes.filter((a) => a.key.trim() && a.value.trim()) ?? []
  if (specs.length === 0 && variantAttributes.length === 0) return null
  return (
    <section aria-label="Especificações" className="rounded-card bg-muted-surface/60 p-4">
      <h3 className="mb-3 text-sm font-semibold text-foreground">Especificações</h3>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {[...variantAttributes.map((a) => [a.key, a.value] as const), ...specs].map(([key, value]) => (
          <div key={`${key}-${value}`} className="flex min-w-0 items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <div className="min-w-0 break-words">
              <dt className="inline font-medium capitalize text-foreground">{key.replace(/_/g, ' ')}:</dt>{' '}
              <dd className="inline text-muted-foreground">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function ProductPageLink({ product }: { product: Product }) {
  if (!product.slug) return null
  return (
    <Link
      href={`/produto/${product.slug}`}
      className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline"
    >
      Ver página do produto
    </Link>
  )
}
