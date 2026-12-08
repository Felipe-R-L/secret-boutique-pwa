import * as React from 'react';
import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

const SIZES = {
  sm: { star: 'size-3.5', text: 'text-xs' },
  md: { star: 'size-4', text: 'text-[13px]' },
  lg: { star: 'size-5', text: 'text-sm' },
} as const;

const numberFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

type RatingProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** Nota de 0 a 5 (aceita decimal; arredonda para meia estrela). */
  value: number;
  /** Quantidade de avaliações. */
  count?: number;
  size?: keyof typeof SIZES;
  /** Mostra o número ("4,8") ao lado das estrelas. */
  showValue?: boolean;
  /** Texto após a contagem (padrão "avaliações"). */
  countLabel?: string;
};

/**
 * Estrelas + contagem. Lido como uma imagem só: "Nota 4,8 de 5, 12 avaliações".
 * Estrela cheia: vinho chapado (rosa aceso no escuro), tokens rating /
 * rating-fill. Vazia: só contorno border-strong (rating-empty), para 4,8 e 0
 * não parecerem iguais em tamanho pequeno.
 */
function Rating({
  value,
  count,
  size = 'md',
  showValue = true,
  countLabel = 'avaliações',
  className,
  ...props
}: RatingProps) {
  const clamped = Math.max(0, Math.min(5, value));
  const halves = Math.round(clamped * 2);
  const s = SIZES[size];
  const label = [
    `Nota ${numberFormat.format(clamped)} de 5`,
    count != null
      ? `${count} ${count === 1 ? countLabel.replace(/ões$/, 'ão') : countLabel}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <span
      data-slot='rating'
      role='img'
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-1.5 font-semibold text-foreground',
        s.text,
        className,
      )}
      {...props}
    >
      <span className='inline-flex items-center gap-0.5' aria-hidden='true'>
        {Array.from({ length: 5 }, (_, i) => {
          const fill =
            halves >= (i + 1) * 2
              ? 'full'
              : halves === i * 2 + 1
                ? 'half'
                : 'empty';
          return (
            <span key={i} className={cn('relative inline-block', s.star)}>
              <Star
                className={cn('absolute inset-0 text-rating-empty', s.star)}
              />
              {fill !== 'empty' && (
                <span
                  className='absolute inset-0 overflow-hidden'
                  style={{ width: fill === 'half' ? '50%' : '100%' }}
                >
                  <Star
                    className={cn('text-rating fill-rating-fill', s.star)}
                  />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {(showValue || count != null) && (
        <span aria-hidden='true' className='tnum'>
          {showValue && numberFormat.format(clamped)}
          {count != null && (
            <span className='ml-1 font-normal text-muted-foreground'>
              ({count})
            </span>
          )}
        </span>
      )}
    </span>
  );
}

export { Rating };
export type { RatingProps };
