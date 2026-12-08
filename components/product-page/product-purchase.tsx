"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { AdultContentBlur } from "@/components/adult-content-blur";
import {
  ProductBuyBox,
  ProductDetailsGallery,
  ProductDetailsHeading,
  ProductVariantChips,
  PurchaseCtaLabel,
} from "@/components/product-details";
import { DockWhatsappButton } from "@/components/whatsapp-fab";
import { BottomDock } from "@/components/ui/bottom-dock";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useProductPurchase } from "@/hooks/use-product-purchase";
import { trackEvent } from "@/lib/analytics/client";
import { getVariantDisplayLabel } from "@/lib/product-variants";
import { useDockStore } from "@/lib/store/dock-store";
import type { Product } from "@/lib/store/cart-store";

// Galeria + compra da página de produto. Título e preço também saem daqui
// (dependem da variação); descrição, especificações e dados estruturados
// ficam no servidor (page.tsx).
export function ProductPurchase({
  product,
  aside,
}: {
  product: Product;
  /** Abaixo do CTA (ex.: "Como você recebe"); no desktop preenche a coluna. */
  aside?: ReactNode;
}) {
  const purchase = useProductPurchase(product);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const [ctaOutOfView, setCtaOutOfView] = useState(false);
  const [mounted, setMounted] = useState(false);
  // O dock de compra é do celular/tablet; no desktop o CTA fica na 1ª dobra.
  const compact = useMediaQuery("(max-width: 1023px)");
  const setProductDock = useDockStore((state) => state.setProductDock);

  useEffect(() => {
    trackEvent("product_view", {
      productId: product.id,
      valueCents: product.price_cents,
    });
  }, [product.id, product.price_cents]);

  useEffect(() => setMounted(true), []);

  // O dock aparece quando o CTA da página está fora da tela: a pessoa rolou
  // para além dele ou ainda não chegou nele (ex.: 320×568).
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => setCtaOutOfView(!entry.isIntersecting),
      // O cabeçalho fixo cobre o topo: CTA escondido atrás dele conta como fora.
      { threshold: 0.6, rootMargin: "-72px 0px 0px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const dockVisible = mounted && compact && ctaOutOfView;
  useEffect(() => {
    setProductDock(dockVisible);
  }, [dockVisible, setProductDock]);
  useEffect(() => () => setProductDock(false), [setProductDock]);

  const thumb = purchase.images[0];

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-12 [&>*]:min-w-0">
        <AdultContentBlur isAdult={product.is_adult ?? true}>
          <ProductDetailsGallery
            purchase={purchase}
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        </AdultContentBlur>

        <div className="flex flex-col gap-4 lg:gap-5">
          <ProductDetailsHeading purchase={purchase} as="h1" />
          <ProductVariantChips purchase={purchase} />
          <ProductBuyBox purchase={purchase} ctaRef={ctaRef} trustPlacement="below" />
          {aside}
        </div>
      </div>

      {/* Fora do <main> (portal): a barra repete a ação do CTA da página. */}
      {mounted &&
        createPortal(
          <BottomDock
            hidden={!dockVisible}
            label="Comprar"
            data-testid="product-dock"
            className="lg:hidden"
          >
            <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-3 px-4 py-2.5">
              <DockWhatsappButton />
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {thumb ? (
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-surface max-[399px]:hidden">
                    <AdultContentBlur isAdult={product.is_adult ?? true} compact className="size-full">
                      <Image
                        src={thumb}
                        alt=""
                        fill
                        sizes="40px"
                        unoptimized={thumb.endsWith(".svg") || undefined}
                        className="object-cover"
                      />
                    </AdultContentBlur>
                  </div>
                ) : null}
                <div className="min-w-0">
                  {purchase.variant ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {getVariantDisplayLabel(purchase.variant)}
                    </p>
                  ) : null}
                  <Price cents={purchase.totalCents} from={purchase.needsVariant} size="md" />
                </div>
              </div>
              <Button
                size="lg"
                className="shrink-0 px-5"
                onClick={(e) => purchase.add(e.currentTarget)}
                disabled={!purchase.canAdd}
              >
                <PurchaseCtaLabel purchase={purchase} showPrice={false} />
              </Button>
            </div>
          </BottomDock>,
          document.body,
        )}
    </>
  );
}
