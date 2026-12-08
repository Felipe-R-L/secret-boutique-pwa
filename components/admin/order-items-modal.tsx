"use client";

import { formatCents } from "@/lib/money";
import { useState } from "react";
import Image from "next/image";
import { Package, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { getOrderItems, type OrderItemView } from "@/lib/actions/orders";

interface OrderItemsButtonProps {
  orderId: string;
  customerName: string;
  /** Centavos. */
  totalCents: number;
}

export function OrderItemsButton({
  orderId,
  customerName,
  totalCents,
}: OrderItemsButtonProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<OrderItemView[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleOpenChange = async (next: boolean) => {
    setOpen(next);
    if (next && items === null && !loading) {
      setLoading(true);
      setError("");
      const result = await getOrderItems({ orderId });
      if (result.ok) {
        setItems(result.items);
      } else {
        setError(result.error);
      }
      setLoading(false);
    }
  };

  const itemCount = items?.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
  const showTotal = !loading && !error && items !== null && items.length > 0;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => handleOpenChange(true)}
        aria-haspopup="dialog"
      >
        <ShoppingBag aria-hidden />
        Ver itens
      </Button>

      {/* Bottom sheet no celular, dialog no desktop (voltar do Android fecha). */}
      <ResponsiveSheet
        open={open}
        onOpenChange={handleOpenChange}
        title="Itens do pedido"
        description={`${customerName} • ${formatCents(totalCents)}`}
        size="sm"
        footer={
          showTotal ? (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {itemCount} {itemCount === 1 ? "item" : "itens"}
              </span>
              <span className="font-semibold tabular-nums">
                Total {formatCents(totalCents)}
              </span>
            </div>
          ) : undefined
        }
      >
        {loading && (
          <div className="space-y-3 py-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-xl border border-border p-3"
              >
                <Skeleton className="size-14 shrink-0 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-surface px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        )}

        {!loading && !error && items && (
          <>
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-border p-3"
                >
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-muted-surface">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={item.name}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center text-muted-foreground">
                        <Package className="size-5" aria-hidden />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    {item.variantLabel && (
                      <p className="truncate text-xs text-muted-foreground">
                        {item.variantLabel}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {item.quantity} × {formatCents(item.unitPriceCents)}
                    </p>
                  </div>

                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatCents(item.unitPriceCents * item.quantity)}
                  </p>
                </li>
              ))}
            </ul>

            {items.length === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Nenhum item encontrado para este pedido.
              </p>
            )}
          </>
        )}
      </ResponsiveSheet>
    </>
  );
}
