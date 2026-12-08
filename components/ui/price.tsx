import * as React from 'react';

import { formatCents, isCents } from '@/lib/money';
import { cn } from '@/lib/utils';

/** "R$ 49,90" → { sign: '', symbol: 'R$', amount: '49,90' } */
function splitBrl(cents: number) {
  const full = formatCents(cents);
  const match = full.match(/^(-?)\s*(R\$)\s*(.+)$/u);
  if (!match) return { sign: '', symbol: '', amount: full };
  return { sign: match[1], symbol: match[2], amount: match[3] };
}

const SIZES = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-[22px] leading-7',
  xl: 'text-[26px] leading-8',
} as const;

type PriceProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** Valor em centavos inteiros (R$ 49,90 = 4990). Nunca reais em float. */
  cents: number;
  /** Preço "de" (riscado), em centavos. Só aparece se for maior que `cents`. */
  compareAtCents?: number | null;
  /** Prefixo "a partir de" (produto com variantes de preços diferentes). */
  from?: boolean;
  size?: keyof typeof SIZES;
  /**
   * brand = vinho (padrão do kit para preço), foreground = tinta neutra,
   * inherit = cor do pai (currentColor). Use inherit dentro de botões e de
   * qualquer fundo preenchido: o texto segue o on-color do fundo. Dentro de
   * <Button> o preço já herda a cor sozinho (ver button.tsx).
   */
  tone?: 'brand' | 'foreground' | 'inherit';
};

/**
 * Preço em BRL a partir de centavos: Inter 650 com números tabulares (o total
 * não "pula" quando a quantidade muda) e "R$" a 0,72em.
 */
function Price({
  cents,
  compareAtCents,
  from = false,
  size = 'md',
  tone = 'brand',
  className,
  ...props
}: PriceProps) {
  if (process.env.NODE_ENV !== 'production' && !isCents(cents)) {
    console.warn(`<Price> espera centavos inteiros, recebeu ${cents}`);
  }
  const value = splitBrl(Math.round(cents));
  const showCompare =
    compareAtCents != null && isCents(compareAtCents) && compareAtCents > cents;

  return (
    <span
      data-slot='price'
      className={cn(
        'inline-flex flex-wrap items-baseline gap-x-2 font-sans',
        SIZES[size],
        className,
      )}
      {...props}
    >
      {from && (
        <span
          className={cn(
            'text-[0.72em] font-normal',
            tone === 'inherit' ? 'opacity-80' : 'text-muted-foreground',
          )}
        >
          a partir de
        </span>
      )}
      <span
        className={cn(
          'tnum font-[650] whitespace-nowrap',
          tone === 'brand' && 'text-brand',
          tone === 'foreground' && 'text-foreground',
        )}
      >
        {value.sign}
        <span className='mr-[0.18em] text-[0.72em]'>{value.symbol}</span>
        {value.amount}
      </span>
      {showCompare && (
        <s
          className={cn(
            'tnum text-[0.78em] font-normal whitespace-nowrap',
            tone === 'inherit' ? 'opacity-80' : 'text-muted-foreground',
          )}
        >
          <span className='sr-only'>Preço anterior: </span>
          {formatCents(compareAtCents)}
        </s>
      )}
    </span>
  );
}

export { Price };
export type { PriceProps };
