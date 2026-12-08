"use client";

import React from "react";
import Image from "next/image";
import { Check, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { Rating } from "@/components/ui/rating";
import { useCartStore, Product } from "@/lib/store/cart-store";
import {
  getPrimaryProductImage,
  getSecondaryProductImage,
} from "@/lib/product-images";
import { getRemainingStock, hasProductVariants } from "@/lib/product-variants";
import { showAddedToCartToast } from "@/components/cart-toast";
import { flyToBag } from "@/lib/fly-to-bag";
import { productPath } from "@/lib/storefront-paths";

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  /** Primeiros cards da grade (1ª dobra): foto com prioridade (LCP). */
  priority?: boolean;
}

/**
 * Card da grade da home. O nome é um link real (buscadores, "abrir em nova
 * aba") que cobre o card inteiro; o clique comum abre o detalhe rápido. O
 * card é um <article> com nome acessível curto (o nome do produto) e o botão
 * de ação cita o produto ("Pôr X na sacola" / "Ver opções de X").
 */
export function ProductCard({ product, onSelect, priority = false }: ProductCardProps) {
  const addItem = useCartStore((state) => state.addItem);
  const cartItems = useCartStore((state) => state.items);
  const nameId = React.useId();
  const secondImage = getSecondaryProductImage(product);
  const hasSecondImage = Boolean(secondImage);
  const productHasVariants = hasProductVariants(product);
  const href = productPath(product);
  const hasRating =
    typeof product.rating === "number" && (product.reviews ?? 0) > 0;

  // Urgência honesta: só para produtos sem variantes (o estoque por variante
  // é escolhido no detalhe) e com poucas unidades reais restantes.
  const stockQty = product.stock_quantity ?? 0;
  const lowStockQty =
    !productHasVariants && stockQty > 0 && stockQty <= 3 ? stockQty : null;

  // Sem variações, o card compra direto: não passa do estoque menos o que já
  // está na sacola (mesma regra do detalhe).
  const remaining = productHasVariants
    ? undefined
    : getRemainingStock(product, undefined, cartItems);
  const allInCart = remaining === 0;

  const handleAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();

    if (productHasVariants) {
      onSelect(product);
      return;
    }
    if (allInCart) return;

    addItem(product);
    showAddedToCartToast(product.name);
    flyToBag(e.currentTarget);
  };

  return (
    <article
      aria-labelledby={nameId}
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl bg-card ring-1 ring-border/50 transition-[box-shadow] duration-300 hover:shadow-xl hover:shadow-primary/5 hover:ring-brand/20 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        <Image
          src={getPrimaryProductImage(product)}
          alt={product.name}
          fill
          className={`object-cover transition-all duration-700 ${hasSecondImage ? "group-hover:opacity-0 group-hover:scale-105" : "group-hover:scale-105"}`}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          priority={priority}
        />

        {hasSecondImage && (
          <Image
            src={secondImage!}
            alt=""
            fill
            className="object-cover opacity-0 transition-all duration-700 group-hover:opacity-100 group-hover:scale-105"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />
        )}

        {/* Só a escassez real vira selo: "Em estoque" em todo card é ruído
            (o catálogo já lista apenas o que está disponível). */}
        {product.inStock && lowStockQty && (
          <p
            data-testid="low-stock"
            className="absolute left-2.5 top-2.5 rounded-full bg-warning-surface px-2.5 py-1 text-[11px] font-semibold text-warning"
          >
            {/* Tudo o que restava já está na sacola desta pessoa: a
                urgência não vale mais para ela. */}
            {allInCart
              ? "Você pegou as últimas"
              : lowStockQty === 1
                ? "Última unidade"
                : `Últimas ${lowStockQty} unidades`}
          </p>
        )}

        {productHasVariants && (
          <p className="absolute bottom-2.5 left-2.5 rounded-full bg-surface-raised/90 px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur-sm">
            {product.variants?.length} opções
          </p>
        )}
      </div>

      {/* Nome e preço juntos, ação no pé do card: o botão fica na mesma
          altura em toda a linha, mesmo com nomes de 1 ou 2 linhas. */}
      <div className="flex flex-1 flex-col gap-2.5 border-t border-border/50 p-3 sm:p-4">
        <div className="space-y-1">
          <h3
            id={nameId}
            className="line-clamp-2 text-sm font-medium leading-snug text-foreground sm:text-base"
          >
            {/* Link real para buscadores e "abrir em nova aba"; o ::after
                estica a área de toque para o card todo e o clique comum
                abre o detalhe rápido (sheet/dialog). */}
            {href ? (
              <a
                href={href}
                className="outline-none after:absolute after:inset-0 after:content-['']"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) {
                    return;
                  }
                  e.preventDefault();
                  onSelect(product);
                }}
              >
                {product.name}
              </a>
            ) : (
              <button
                type="button"
                className="text-left outline-none after:absolute after:inset-0 after:content-['']"
                onClick={() => onSelect(product)}
              >
                {product.name}
              </button>
            )}
          </h3>
          <Price
            cents={product.price_cents}
            from={productHasVariants}
            size="md"
            className="sm:text-lg"
          />
          {hasRating && (
            <Rating
              value={product.rating!}
              count={product.reviews}
              size="sm"
              showValue={false}
              className="flex"
            />
          )}
        </div>

        {/* O wrapper fica acima do link esticado do card (z-10): com o botão
            desativado (pointer-events: none), o toque cai aqui e não abre o
            detalhe rápido por baixo. */}
        <div className="relative z-10 mt-auto">
          <Button
            data-fab-avoid
            onClick={handleAddToCart}
            disabled={allInCart}
            className="h-11 w-full gap-1.5 px-3 text-sm has-[>svg]:px-3"
            aria-label={
              productHasVariants
                ? `Ver opções de ${product.name}`
                : allInCart
                  ? `Tudo já na sacola: ${product.name}`
                  : `Pôr ${product.name} na sacola`
            }
          >
            {allInCart ? (
              <Check className="size-4 shrink-0" aria-hidden />
            ) : (
              <ShoppingBag className="size-4 shrink-0 max-sm:hidden" aria-hidden />
            )}
            <span className="truncate">
              {productHasVariants
                ? "Ver opções"
                : allInCart
                  ? "Na sacola"
                  : "Pôr na sacola"}
            </span>
          </Button>
        </div>
      </div>
    </article>
  );
}
