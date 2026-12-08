"use client";

import Link from "next/link";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { BottomDock } from "@/components/ui/bottom-dock";
import { Price } from "@/components/ui/price";
import { DockWhatsappButton } from "@/components/whatsapp-fab";
import { useCartDock } from "@/hooks/use-cart-dock";
import { formatCents } from "@/lib/money";

/**
 * Barra da sacola no celular/tablet (BottomDock): WhatsApp + "Ver sacola"
 * com quantidade e total. Mesmas regras de antes: só com itens e fora de
 * /cart, /checkout, /admin e /auth. Publica --dock-h (toasts ficam acima) e
 * reserva esse espaço no fim da página para não cobrir o rodapé.
 */
export function CartBar() {
  const { itemCount, totalCents, active, visible } = useCartDock();
  const itemsLabel = `${itemCount} ${itemCount === 1 ? "item" : "itens"}`;

  return (
    <>
      {active && (
        <div aria-hidden className="h-(--dock-h) lg:hidden" />
      )}
      <BottomDock
        hidden={!visible}
        label="Sacola"
        data-testid="cart-dock"
        className="lg:hidden"
      >
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2.5 px-3 py-2.5">
          <DockWhatsappButton />
          <Link
            href="/cart"
            aria-label={`Ver sacola · ${itemsLabel} · ${formatCents(totalCents)}`}
            className="flex h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-full bg-primary pl-4 pr-3 text-primary-foreground shadow-cta outline-none transition-transform duration-(--dur-fast) active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="flex min-w-0 items-center gap-2 text-[15px] font-semibold">
              <span data-bag-target className="relative inline-flex shrink-0">
                <ShoppingBag className="size-5" aria-hidden />
                <span
                  aria-hidden
                  className="tnum absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-background"
                >
                  {itemCount}
                </span>
              </span>
              <span className="truncate pl-1">Ver sacola</span>
              <span className="sr-only">· {itemsLabel}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <Price cents={totalCents} tone="inherit" size="md" />
              <ArrowRight className="size-4" aria-hidden />
            </span>
          </Link>
        </div>
      </BottomDock>
    </>
  );
}

