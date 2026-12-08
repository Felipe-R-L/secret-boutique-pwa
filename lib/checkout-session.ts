"use client";

import { useCartStore, type CartItem } from "@/lib/store/cart-store";

/**
 * Pedido criado a partir da sacola atual, guardado na sessão até o fim do
 * fluxo. Serve para duas coisas, só no cliente (nenhuma regra do servidor muda):
 *
 * 1. Esvaziar a sacola na hora certa. O pedido é criado no servidor antes de o
 *    Pix ser gerado; esvaziar ali fazia um erro no Pix devolver a pessoa a uma
 *    sacola vazia. Agora a sacola só é esvaziada quando o pedido chega ao fim:
 *    Pix confirmado como pago ou página de sucesso (pagamento na entrega).
 * 2. Evitar pedido duplicado. Se a pessoa volta ao /cart com a mesma sacola de
 *    um Pix ainda em aberto, o checkout oferece retomar esse pagamento em vez
 *    de criar outro pedido sem avisar.
 */
const KEY = "sb-checkout-order";

export type CheckoutOrderRecord = {
  orderId: string;
  /** Assinatura da sacola no momento do pedido (produto, variante, quantidade). */
  signature: string;
  payment: "PIX" | "CARD" | "CASH";
  /** Centavos. */
  totalCents: number;
  createdAt: string;
};

export function cartSignature(
  items: ReadonlyArray<Pick<CartItem, "product" | "variant" | "quantity">>,
) {
  return items
    .map(
      (item) =>
        `${item.product.id}:${item.variant?.id ?? "base"}:${item.quantity}`,
    )
    .sort()
    .join("|");
}

export function rememberCheckoutOrder(record: CheckoutOrderRecord) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    // armazenamento bloqueado: sem proteção contra duplicado nesta sessão
  }
}

export function readCheckoutOrder(): CheckoutOrderRecord | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutOrderRecord;
    return typeof parsed?.orderId === "string" &&
      typeof parsed.signature === "string"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/** Esquece o registro (se `orderId` vier, só quando for desse pedido). */
export function forgetCheckoutOrder(orderId?: string) {
  try {
    if (orderId && readCheckoutOrder()?.orderId !== orderId) return;
    sessionStorage.removeItem(KEY);
  } catch {
    // armazenamento bloqueado
  }
}

/** Roda `fn` quando a sacola já foi reidratada do sessionStorage. */
function afterCartHydration(fn: () => void) {
  const persist = useCartStore.persist;
  if (persist.hasHydrated()) {
    fn();
    return;
  }
  const unsubscribe = persist.onFinishHydration(() => {
    unsubscribe();
    fn();
  });
}

/**
 * Fim do pedido `orderId`: esvazia a sacola se ela ainda é a mesma do pedido
 * (se a pessoa já pôs outras coisas, nada some) e esquece o registro.
 */
export function settleCheckoutCart(orderId: string) {
  const record = readCheckoutOrder();
  if (!record || record.orderId !== orderId) return;
  afterCartHydration(() => {
    const { items, clearCart } = useCartStore.getState();
    if (items.length > 0 && cartSignature(items) === record.signature) {
      clearCart();
    }
    forgetCheckoutOrder(orderId);
  });
}
