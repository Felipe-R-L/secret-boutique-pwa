import type { ProductVariant } from "@/lib/store/cart-store";
import { isVariantAvailable } from "@/lib/product-variants";

/**
 * Eixos de escolha (ex.: Tamanho e Cor) montados a partir de
 * `ProductVariant.attributes`. Só vale quando todas as variações têm os
 * mesmos atributos (≥ 2) e cada combinação aponta para uma variação só;
 * senão a tela cai na lista plana de variações.
 */
export type VariantAxis = { name: string; values: string[] };

function attributeMap(variant: ProductVariant): Map<string, string> {
  const map = new Map<string, string>();
  for (const a of variant.attributes ?? []) {
    const key = a.key.trim();
    const value = a.value.trim();
    if (key && value) map.set(key, value);
  }
  return map;
}

export function getVariantAxes(variants: ProductVariant[]): VariantAxis[] | null {
  if (variants.length < 2) return null;
  const maps = variants.map(attributeMap);
  const names = [...maps[0].keys()];
  if (names.length < 2) return null;
  for (const map of maps) {
    if (map.size !== names.length || names.some((n) => !map.has(n))) return null;
  }
  const combos = new Set(maps.map((m) => names.map((n) => m.get(n)).join("\u0000")));
  if (combos.size !== variants.length) return null;
  return names.map((name) => ({
    name,
    values: [...new Set(maps.map((m) => m.get(name)!))],
  }));
}

export function getVariantAxisValues(variant: ProductVariant | undefined, axes: VariantAxis[]): (string | undefined)[] {
  const map = variant ? attributeMap(variant) : new Map<string, string>();
  return axes.map((axis) => map.get(axis.name));
}

function matches(variant: ProductVariant, axes: VariantAxis[], values: (string | undefined)[], upTo: number) {
  const map = attributeMap(variant);
  for (let i = 0; i < upTo; i++) {
    if (values[i] !== undefined && map.get(axes[i].name) !== values[i]) return false;
  }
  return true;
}

/**
 * Uma opção do eixo `axisIndex` tem estoque se existe variação com estoque
 * que case com as escolhas dos eixos anteriores e com essa opção. O 1º eixo
 * (Tamanho) só fica esgotado se não houver nenhuma cor com estoque; a Cor
 * depende do Tamanho escolhido.
 */
export function isAxisValueAvailable(
  variants: ProductVariant[],
  axes: VariantAxis[],
  selected: (string | undefined)[],
  axisIndex: number,
  value: string,
): boolean {
  const values = [...selected];
  values[axisIndex] = value;
  return variants.some(
    (v) => isVariantAvailable(v) && matches(v, axes, values, axisIndex + 1),
  );
}

/**
 * Variação resultante de trocar o eixo `axisIndex` para `value`: mantém as
 * outras escolhas se a combinação tiver estoque; senão pega a 1ª com estoque
 * que mantenha os eixos anteriores e o novo valor.
 */
export function resolveVariantForAxisChange(
  variants: ProductVariant[],
  axes: VariantAxis[],
  selected: (string | undefined)[],
  axisIndex: number,
  value: string,
): ProductVariant | undefined {
  const values = [...selected];
  values[axisIndex] = value;
  const available = variants.filter(isVariantAvailable);
  const exact = available.find((v) => matches(v, axes, values, axes.length) && values.every((x) => x !== undefined));
  if (exact) return exact;
  return available.find((v) => matches(v, axes, values, axisIndex + 1));
}
