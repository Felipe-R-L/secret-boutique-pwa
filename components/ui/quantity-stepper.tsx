'use client';

import * as React from 'react';
import { Minus, Plus } from 'lucide-react';

import { cn } from '@/lib/utils';

type QuantityStepperProps = Omit<
  React.ComponentProps<'div'>,
  'onChange' | 'defaultValue'
> & {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  /** Ex.: estoque disponível. Sem max, só o min limita. */
  max?: number;
  disabled?: boolean;
  /** Nome do item, para o rótulo do grupo ("Quantidade de Gel X"). */
  itemName?: string;
  /** Rótulo do "−" (padrão "Diminuir quantidade"); ex.: citar o produto. */
  decreaseLabel?: string;
  /** Rótulo do "+" (padrão "Aumentar quantidade"). */
  increaseLabel?: string;
  size?: 'md' | 'lg';
};

/**
 * − [n] + com botões de 44px, rótulos "Diminuir quantidade" / "Aumentar
 * quantidade" e o número anunciado ao mudar. Os botões desabilitam nos
 * limites (o "−" nunca remove o item: remover é uma ação à parte).
 */
function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  disabled = false,
  itemName,
  decreaseLabel = 'Diminuir quantidade',
  increaseLabel = 'Aumentar quantidade',
  size = 'md',
  className,
  ...props
}: QuantityStepperProps) {
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && (max == null || value < max);

  const buttonClass = cn(
    'grid size-11 place-items-center rounded-full text-brand transition-[background-color,transform] duration-(--dur-fast) ease-standard',
    'hover:bg-brand/6 active:scale-95',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-surface-raised',
    'disabled:pointer-events-none disabled:text-muted-foreground disabled:opacity-45',
  );

  return (
    <div
      role='group'
      aria-label={itemName ? `Quantidade de ${itemName}` : 'Quantidade'}
      data-slot='quantity-stepper'
      className={cn(
        'inline-flex items-center rounded-full bg-surface-raised px-0.5 shadow-[inset_0_0_0_1px_var(--border-strong)]',
        size === 'lg' ? 'h-12' : 'h-11',
        disabled && 'opacity-60',
        className,
      )}
      {...props}
    >
      <button
        type='button'
        className={buttonClass}
        aria-label={decreaseLabel}
        disabled={!canDecrease}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus className='size-[18px]' aria-hidden='true' />
      </button>
      <output
        aria-live='polite'
        aria-atomic='true'
        className='tnum min-w-7 text-center text-[15px] font-semibold text-foreground'
      >
        {value}
      </output>
      <button
        type='button'
        className={buttonClass}
        aria-label={increaseLabel}
        disabled={!canIncrease}
        onClick={() =>
          onChange(max == null ? value + 1 : Math.min(max, value + 1))
        }
      >
        <Plus className='size-[18px]' aria-hidden='true' />
      </button>
    </div>
  );
}

export { QuantityStepper };
export type { QuantityStepperProps };
