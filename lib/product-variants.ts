import {
  Product,
  ProductVariant,
  ProductVariantAttribute,
} from "@/lib/store/cart-store";

export function getProductVariants(product: Product): ProductVariant[] {
  return product.variants ?? [];
}

export function hasProductVariants(product: Product): boolean {
  return getProductVariants(product).length > 0;
}

export function getProductVariant(
  product: Product,
  variantId?: string | null,
): ProductVariant | undefined {
  if (!variantId) return undefined;

  return getProductVariants(product).find(
    (variant) => variant.id === variantId,
  );
}

export function getDefaultProductVariant(
  product: Product,
): ProductVariant | undefined {
  const variants = getProductVariants(product);

  return (
    variants.find((variant) => variant.is_default) ??
    variants.find(
      (variant) => variant.in_stock && variant.stock_quantity > 0,
    ) ??
    variants[0]
  );
}

/** Preço da variação escolhida (ou do produto), em centavos. */
export function getEffectiveProductPriceCents(
  product: Product,
  variantId?: string | null,
): number {
  return (
    getProductVariant(product, variantId)?.price_cents ?? product.price_cents
  );
}

export function isVariantAvailable(variant: ProductVariant): boolean {
  return variant.in_stock && variant.stock_quantity > 0;
}

export function isProductAvailable(
  product: Product,
  variantId?: string | null,
): boolean {
  const variant = getProductVariant(product, variantId);

  if (variant) {
    return isVariantAvailable(variant);
  }

  if (hasProductVariants(product)) {
    return getProductVariants(product).some(isVariantAvailable);
  }

  return product.inStock ?? product.in_stock ?? true;
}

/** Menor e maior preço entre as variações, em centavos. */
export function getProductPriceRangeCents(product: Product): {
  min: number;
  max: number;
} {
  const variants = getProductVariants(product);

  if (variants.length === 0) {
    return { min: product.price_cents, max: product.price_cents };
  }

  const prices = variants.map((variant) => variant.price_cents);

  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
  };
}

export function formatVariantAttributes(
  attributes: ProductVariantAttribute[] = [],
): string {
  return attributes
    .filter((attribute) => attribute.key.trim() && attribute.value.trim())
    .map((attribute) => `${attribute.key}: ${attribute.value}`)
    .join(" • ");
}

export function getVariantDisplayLabel(variant: ProductVariant): string {
  const attributeLabel = formatVariantAttributes(variant.attributes);

  if (variant.label.trim()) {
    return variant.label.trim();
  }

  if (attributeLabel) {
    return attributeLabel;
  }

  return variant.sku.trim() || "Variante";
}

/**
 * Quantas unidades ainda cabem na sacola para a linha (produto + variação):
 * estoque da variação (ou do produto sem variações) menos o que já está na
 * sacola. undefined = sem número de estoque, sem limite no cliente. O servidor
 * continua conferindo no envio.
 */
export function getRemainingStock(
  product: Product,
  variant: ProductVariant | undefined,
  cartItems: ReadonlyArray<{
    product: { id: string };
    variant?: { id: string } | null;
    quantity: number;
  }>,
): number | undefined {
  const stock = variant
    ? variant.stock_quantity
    : hasProductVariants(product)
      ? undefined
      : product.stock_quantity;
  if (typeof stock !== "number") return undefined;
  const variantId = variant?.id ?? null;
  const inCart = cartItems.reduce(
    (n, item) =>
      item.product.id === product.id && (item.variant?.id ?? null) === variantId
        ? n + item.quantity
        : n,
    0,
  );
  return Math.max(0, stock - inCart);
}
