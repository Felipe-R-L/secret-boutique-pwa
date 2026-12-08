"use client";

import Image from "next/image";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/ui/icon-button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Price } from "@/components/ui/price";
import {
  getCartItemUnitPriceCents,
  useCartStore,
  type CartItem as CartItemType,
  type Product,
} from "@/lib/store/cart-store";
import { getPrimaryProductImage } from "@/lib/product-images";
import {
  getRemainingStock,
  getVariantDisplayLabel,
} from "@/lib/product-variants";

interface CartItemProps {
  item: CartItemType;
  /**
   * O mesmo produto como está no catálogo agora (estoque atual). O item da
   * sacola guarda uma cópia de quando foi adicionado.
   */
  currentProduct?: Product;
}

/**
 * Linha da sacola: contêiner nomeado ("Item: <produto>"), botões que citam o
 * produto e "+" limitado ao estoque. O "−" para em 1, como na página do
 * produto; para tirar o item existe o botão de remover, que oferece "Desfazer".
 */
export function CartItem({ item, currentProduct }: CartItemProps) {
  const addItem = useCartStore((state) => state.addItem);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const items = useCartStore((state) => state.items);

  const name = item.product.name;
  const variantLabel = item.variant
    ? getVariantDisplayLabel(item.variant)
    : null;
  const fullName = variantLabel ? `${name} (${variantLabel})` : name;

  // Estoque atual: produto/variante do catálogo; sem ele, a cópia da sacola.
  const product = currentProduct ?? item.product;
  const variant = item.variant
    ? (currentProduct?.variants?.find((v) => v.id === item.variant?.id) ??
      item.variant)
    : undefined;
  const remaining = getRemainingStock(product, variant, items);
  const stock =
    remaining === undefined
      ? undefined
      : Math.max(
          0,
          (variant ? variant.stock_quantity : product.stock_quantity) ?? 0,
        );
  const max =
    remaining === undefined ? undefined : Math.max(1, item.quantity + remaining);
  const atLimit = remaining === 0;
  // Quantidade acima do estoque (o estoque caiu depois de pôr na sacola).
  const overStock = stock !== undefined && item.quantity > stock;

  const unitCents = getCartItemUnitPriceCents(item);

  const handleRemove = () => {
    const removed = item;
    removeItem(item.product.id, item.variant?.id);

    toast("Item removido do carrinho", {
      description: removed.product.name,
      position: "bottom-center",
      duration: 5000,
      action: {
        label: "Desfazer",
        onClick: () => {
          addItem(removed.product, removed.variant);
          updateQuantity(
            removed.product.id,
            removed.variant?.id,
            removed.quantity,
          );
        },
      },
    });
  };

  return (
    <article
      aria-label={`Item: ${fullName}`}
      className="flex gap-3 rounded-card bg-surface p-3 shadow-paper"
    >
      <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted-surface">
        <Image
          src={getPrimaryProductImage(item.product, item.variant?.id)}
          alt=""
          fill
          className="object-cover"
          sizes="80px"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-5 text-foreground">
            {name}
          </h3>
          {variantLabel && (
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              {variantLabel}
            </p>
          )}
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px] text-muted-foreground">
            <Price cents={unitCents * item.quantity} size="md" />
            {item.quantity > 1 && (
              <span className="tnum">
                {item.quantity} ×{" "}
                <Price cents={unitCents} size="sm" tone="inherit" />
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <QuantityStepper
            value={item.quantity}
            min={1}
            max={max}
            itemName={fullName}
            decreaseLabel={`Diminuir quantidade de ${fullName}`}
            increaseLabel={`Aumentar quantidade de ${fullName}`}
            onChange={(next) =>
              updateQuantity(item.product.id, item.variant?.id, next)
            }
          />
          <IconButton
            aria-label={`Remover ${fullName} da sacola`}
            onClick={handleRemove}
            className="text-muted-foreground hover:text-danger"
          >
            <Trash2 className="size-5" aria-hidden="true" />
          </IconButton>
        </div>

        {atLimit && stock !== undefined && (
          <p
            data-testid="cart-stock-limit"
            className={
              overStock
                ? "text-[13px] font-medium leading-[18px] text-danger"
                : "text-[13px] leading-[18px] text-muted-foreground"
            }
          >
            {stock === 0
              ? "Esgotou. Tire da sacola para fechar o pedido."
              : `Só ${stock} ${stock === 1 ? "disponível" : "disponíveis"}${
                  overStock ? ". Diminua para fechar o pedido." : ""
                }`}
          </p>
        )}
      </div>
    </article>
  );
}
