'use client';

import Image from 'next/image';

import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { AnonymousReviews } from '@/components/anonymous-reviews';
import { ProductCuratorship } from '@/components/product-curatorship';
import {
  ProductBuyBox,
  ProductDetailsGallery,
  ProductDetailsHeading,
  ProductPageLink,
  ProductSpecs,
  ProductVariantChips,
} from '@/components/product-details';
import { useIsMobile } from '@/hooks/use-media-query';
import { useProductPurchase } from '@/hooks/use-product-purchase';
import { getPrimaryProductImage } from '@/lib/product-images';
import type { Product } from '@/lib/store/cart-store';

/**
 * Detalhe rápido do catálogo: bottom sheet no celular, dialog no desktop
 * (ResponsiveSheet). O rodapé com quantidade, CTA e linha de confiança fica
 * sempre visível; o voltar do Android fecha; girar o tablet troca sheet ↔
 * dialog sem perder o produto aberto.
 */
export function ProductQuickView({
  product,
  open,
  onOpenChange,
  relatedProducts = [],
  onRelatedProductSelect,
}: {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  relatedProducts?: Product[];
  onRelatedProductSelect?: (product: Product) => void;
}) {
  const purchase = useProductPurchase(product, {
    onAdded: () => onOpenChange(false),
  });
  const isMobile = useIsMobile();

  if (!product) return null;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={product.name}
      hideTitle
      closeLabel='Fechar produto'
      size='xl'
      data-testid='product-quick-view'
      // Celular (sheet): quantidade + CTA no rodapé fixo. Dialog: cada coluna
      // rola sozinha e o CTA fica no pé da coluna de informações (prévia),
      // sem uma faixa de rodapé roubando a altura do celular deitado.
      bodyClassName='pt-1 md:flex md:flex-col md:overflow-hidden md:pb-0'
      footer={
        isMobile ? (
          <ProductBuyBox purchase={purchase} compactTrust />
        ) : undefined
      }
    >
      <div className='grid gap-5 md:min-h-0 md:flex-1 md:grid-cols-2 md:grid-rows-[minmax(0,1fr)] md:gap-8 [&>*]:min-w-0'>
        <div className='md:min-h-0 md:overflow-y-auto md:overscroll-contain md:pb-4'>
          <ProductDetailsGallery
            purchase={purchase}
            // Como antes: 5 s no celular, 3,5 s no desktop. Pausa com o dedo/mouse em cima.
            autoplay={isMobile ? 5000 : 3500}
            priority
            sizes='(max-width: 768px) 92vw, 480px'
          />
        </div>

        <div className='md:flex md:min-h-0 md:flex-col'>
          <div
            data-slot='quick-view-info'
            className='space-y-5 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain md:pb-4 md:pr-1'
          >
            <ProductDetailsHeading purchase={purchase} />

            <ProductVariantChips purchase={purchase} />

            {product.description ? (
              <p className='whitespace-pre-line leading-relaxed text-muted-foreground'>
                {product.description}
              </p>
            ) : null}

            <ProductSpecs product={product} variant={purchase.variant} />

            <ProductCuratorship curatorship={product.curatorship} />

            <ProductPageLink product={product} />

            <AnonymousReviews productId={product.id} />

            {relatedProducts.length > 0 && (
              <section
                aria-labelledby='qv-relacionados'
                className='hidden border-t border-border pt-5 md:block'
              >
                <h3
                  id='qv-relacionados'
                  className='mb-3 text-sm font-semibold text-foreground'
                >
                  Produtos relacionados
                </h3>
                <div className='grid grid-cols-4 gap-2'>
                  {relatedProducts.map(related => (
                    <button
                      key={related.id}
                      type='button'
                      aria-label={related.name}
                      onClick={() => onRelatedProductSelect?.(related)}
                      className='group relative aspect-square overflow-hidden rounded-lg bg-surface outline-none ring-1 ring-border transition-shadow hover:ring-2 hover:ring-brand/40 focus-visible:ring-2 focus-visible:ring-ring'
                    >
                      <Image
                        src={getPrimaryProductImage(related)}
                        alt=''
                        fill
                        className='object-cover transition-transform duration-(--dur-slow) group-hover:scale-105'
                        sizes='110px'
                      />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
          {!isMobile ? (
            <ProductBuyBox
              purchase={purchase}
              compactTrust
              className='shrink-0 border-t border-border pt-3 pb-[max(1rem,var(--safe-bottom))]'
            />
          ) : null}
        </div>
      </div>
    </ResponsiveSheet>
  );
}
