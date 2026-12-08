"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { track } from "@vercel/analytics";

/**
 * Aviso de "pôr na sacola" (voz da Direção B: "Guardado na sacola" + "Ver
 * sacola"). No celular fica logo acima do dock (offset --dock-h no Toaster),
 * sem cobrir o botão do WhatsApp, que nessa hora mora dentro do dock.
 */
export function showAddedToCartToast(productName: string) {
  track("add_to_cart", { product: productName });

  toast.custom(
    (t) => (
      <div className="w-full rounded-2xl border border-border bg-surface-raised py-2 pl-3 pr-1.5 shadow-sheet">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success-surface text-success"
          >
            <Check className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              Guardado na sacola
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {productName}
            </p>
          </div>
          <Button variant="secondary" size="sm" className="shrink-0" asChild>
            <Link href="/cart" onClick={() => toast.dismiss(t)}>
              Ver sacola
            </Link>
          </Button>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => toast.dismiss(t)}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    ),
    {
      duration: 4000,
      position: "bottom-center",
      style: { width: "100%", maxWidth: "400px" },
    },
  );
}
