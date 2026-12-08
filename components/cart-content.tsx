"use client";

import { formatCents } from "@/lib/money";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { trackEvent } from "@/lib/analytics/client";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BedDouble, Plus } from "lucide-react";
import { AppBar, AppBarHomeLink } from "@/components/ui/app-bar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Price } from "@/components/ui/price";
import { ScrollRow } from "@/components/ui/scroll-row";
import { Skeleton } from "@/components/ui/skeleton";
import { CartItem } from "@/components/cart-item";
import { CheckoutForm } from "@/components/checkout-form";
import {
  useCartStore,
  getCartItemKey,
  Product,
} from "@/lib/store/cart-store";
import { getPrimaryProductImage } from "@/lib/product-images";
import { hasProductVariants } from "@/lib/product-variants";
import { showAddedToCartToast } from "@/components/cart-toast";
import { useAgeModeStore } from "@/lib/store/age-mode-store";
import { useSavedRoom } from "@/lib/room-session";

interface CartContentProps {
  products: Product[];
}

/** A sacola já foi lida do sessionStorage? (evita piscar "vazia" ao abrir). */
function useCartHydrated() {
  return useSyncExternalStore(
    (onChange) => useCartStore.persist.onFinishHydration(onChange),
    () => useCartStore.persist.hasHydrated(),
    () => false,
  );
}

export function CartContent({ products }: CartContentProps) {
  const hydrated = useCartHydrated();
  const items = useCartStore((state) => state.items);
  const getTotalCents = useCartStore((state) => state.getTotalCents);
  const itemCount = useCartStore((state) => state.getItemCount());
  const subtotalCents = useCartStore((state) => state.getTotalCents());
  const addItem = useCartStore((state) => state.addItem);
  const isAdultMode = useAgeModeStore((state) => state.mode === "adult");
  const savedRoom = useSavedRoom();

  // Uma vez por visita ao carrinho, já com o carrinho reidratado.
  const cartViewTracked = useRef(false);
  useEffect(() => {
    if (cartViewTracked.current || items.length === 0) return;
    cartViewTracked.current = true;
    trackEvent("cart_view", {
      valueCents: getTotalCents(),
      props: { items: items.length },
    });
  }, [items, getTotalCents]);

  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  // Sugestões: produtos fora do carrinho, em estoque e sem variantes (para o
  // "Pôr na sacola" funcionar em um toque). Mesma categoria dos itens primeiro.
  const suggestions = useMemo(() => {
    if (items.length === 0) return [];

    const inCart = new Set(items.map((item) => item.product.id));
    const cartCategories = new Set(
      items.map((item) => item.product.category),
    );

    const pool = products.filter(
      (product) =>
        !inCart.has(product.id) &&
        (product.inStock ?? true) &&
        !hasProductVariants(product) &&
        (isAdultMode || !(product.is_adult ?? true)),
    );

    return [
      ...pool.filter((product) => cartCategories.has(product.category)),
      ...pool.filter((product) => !cartCategories.has(product.category)),
    ].slice(0, 6);
  }, [products, items, isAdultMode]);

  const bag = (
    <section aria-labelledby="bag-title" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="bag-title" className="text-h2 text-foreground">
          Na sacola
        </h2>
        <p
          data-testid="bag-summary"
          className="tnum text-sm font-medium text-muted-foreground"
        >
          {itemCount} {itemCount === 1 ? "item" : "itens"} ·{" "}
          {formatCents(subtotalCents)}
        </p>
      </div>
      {savedRoom && (
        <p className="flex items-center gap-2 rounded-full bg-accent/50 px-3 py-2 text-sm text-foreground">
          <BedDouble className="size-4 shrink-0 text-brand" aria-hidden="true" />
          <span>
            Entregamos no quarto <strong className="font-semibold">{savedRoom}</strong>
            <span className="text-muted-foreground"> · pague na entrega</span>
          </span>
        </p>
      )}
      <ul className="space-y-3" aria-label="Itens na sacola">
        {items.map((item) => (
          <li key={getCartItemKey(item.product.id, item.variant?.id)}>
            <CartItem
              item={item}
              currentProduct={productsById.get(item.product.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  );

  // Cross-sell depois do formulário: quem tocou em "Ver sacola" quer fechar
  // o pedido; as sugestões ficam como "leve junto" no fim.
  const crossSell =
    suggestions.length > 0 ? (
      <section aria-label="Sugestões de produtos" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold leading-6 text-foreground">
            Você também pode gostar
          </h2>
          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-sm font-medium text-brand underline-offset-4 hover:underline"
          >
            Ver catálogo
          </Link>
        </div>
        <ScrollRow
          label="Sugestões"
          edgePadding={16}
          className="-mx-4 md:-mx-6 lg:mx-0"
          itemClassName="w-36 lg:w-44"
        >
          {suggestions.map((product) => (
            <div
              key={product.id}
              className="overflow-hidden rounded-card bg-surface shadow-paper"
            >
              <div className="relative aspect-square bg-muted-surface">
                <Image
                  src={getPrimaryProductImage(product)}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="(max-width: 1024px) 144px, 176px"
                />
              </div>
              <div className="space-y-2 p-2.5">
                <p className="line-clamp-2 min-h-8 text-xs font-medium leading-snug text-foreground">
                  {product.name}
                </p>
                <div className="flex items-center justify-between gap-1">
                  <Price cents={product.price_cents} size="sm" />
                  <Button
                    size="icon"
                    variant="secondary"
                    className="shrink-0"
                    aria-label={`Pôr ${product.name} na sacola`}
                    onClick={() => {
                      addItem(product);
                      showAddedToCartToast(product.name);
                    }}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </ScrollRow>
      </section>
    ) : null;

  return (
    <div className="min-h-dvh bg-background">
      <AppBar title="Sacola" backHref="/" actions={<AppBarHomeLink />} innerClassName="max-w-4xl md:px-3 lg:max-w-6xl" />

      <main className="mx-auto w-full max-w-4xl px-4 pb-8 pt-5 md:px-6 lg:max-w-6xl">
        {/* Sai no HTML do servidor junto com o esqueleto: a sacola mora no
            sessionStorage e só aparece depois da hidratação, e sem um texto
            grande já na 1ª pintura o LCP ficava na hidratação (2,26 s). Some
            só se a sacola estiver vazia (o estado vazio tem o próprio texto). */}
        {(!hydrated || items.length > 0) && (
          <p className="mb-4 max-w-2xl text-[15px] leading-6 text-muted-foreground">
            Confira tudo com calma e escolha como receber. Embalagem discreta,
            sem cadastro.
          </p>
        )}
        {!hydrated ? (
          <div
            data-testid="cart-skeleton"
            className="space-y-3"
            aria-busy="true"
            aria-label="Carregando a sacola"
          >
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-28 w-full rounded-card" />
            <Skeleton className="h-28 w-full rounded-card" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Sacola vazia, por enquanto."
            description="Escolha com calma. A gente entrega no quarto, em embalagem discreta, e você paga na entrega."
            action={
              <Button asChild size="lg">
                <Link href="/">
                  Explorar catálogo
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            }
          />
        ) : (
          <CheckoutForm before={bag} after={crossSell} />
        )}
      </main>
    </div>
  );
}
