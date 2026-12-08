'use client';

import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';

import { cn } from '@/lib/utils';

/**
 * Escolha compacta em pílulas (variação de produto: sabor, tamanho, cor).
 * Irmã do ChoiceCard para opções curtas: RadioGroup do Radix, então vem com
 * role=radiogroup/radio, aria-checked, setas do teclado e foco itinerante.
 * Dê nome ao grupo com `aria-label`/`aria-labelledby`.
 *
 * Opção esgotada: `disabled` + `soldOut` → fica riscada, com "esgotado"
 * escrito (não só a cor), e não pode ser marcada.
 */
function ChipRadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot='chip-radio-group'
      className={cn('flex flex-wrap gap-2', className)}
      {...props}
    />
  );
}

type ChipRadioProps = React.ComponentProps<typeof RadioGroupPrimitive.Item> & {
  /** Mostra "esgotado" e risca o rótulo. Use junto com `disabled`. */
  soldOut?: boolean;
  /**
   * visible = "esgotado" escrito ao lado; compact = só riscado com contorno
   * tracejado, e "esgotado" fica para o leitor de tela (pílulas curtas, como
   * tamanhos, que precisam caber numa linha).
   */
  soldOutStyle?: 'visible' | 'compact';
};

function ChipRadio({
  soldOut = false,
  soldOutStyle = 'visible',
  className,
  children,
  ...props
}: ChipRadioProps) {
  return (
    <RadioGroupPrimitive.Item
      data-slot='chip-radio'
      className={cn(
        'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-surface-raised px-4 py-2 text-left text-sm font-semibold text-foreground',
        'shadow-[inset_0_0_0_1px_var(--border-strong)] transition-[box-shadow,background-color,color] duration-(--dur-fast) ease-standard',
        'hover:shadow-[inset_0_0_0_1px_var(--brand)]',
        // Marcada: contorno vinho de 2px sobre rosa claro. Não usa fundo vinho cheio
        // para o CTA (rosa) continuar sendo o elemento mais forte da tela.
        'data-[state=checked]:bg-primary/25 data-[state=checked]:shadow-[inset_0_0_0_2px_var(--brand)] data-[state=checked]:hover:shadow-[inset_0_0_0_2px_var(--brand)]',
        'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:cursor-not-allowed disabled:bg-transparent disabled:font-medium disabled:text-muted-foreground disabled:shadow-[inset_0_0_0_1px_var(--border)] disabled:hover:shadow-[inset_0_0_0_1px_var(--border)]',
        soldOut &&
          soldOutStyle === 'compact' &&
          'disabled:border disabled:border-dashed disabled:border-border-strong disabled:shadow-none disabled:hover:shadow-none',
        className,
      )}
      {...props}
    >
      <span className={cn('min-w-0 break-words', soldOut && 'line-through decoration-1')}>
        {children}
      </span>{' '}
      {soldOut && (
        <span
          className={cn(
            'text-xs font-normal no-underline',
            soldOutStyle === 'compact' && 'sr-only',
          )}
        >
          esgotado
        </span>
      )}
    </RadioGroupPrimitive.Item>
  );
}

export { ChipRadioGroup, ChipRadio };
export type { ChipRadioProps };
