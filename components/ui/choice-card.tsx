'use client';

import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';

import { cn } from '@/lib/utils';

/**
 * Grupo de escolhas em cartão (forma de entrega, pagamento…). Usa o
 * RadioGroup do Radix: role=radiogroup/radio, aria-checked, setas do
 * teclado e foco itinerante já vêm prontos. Dê um nome ao grupo com
 * `aria-label` ou `aria-labelledby`.
 */
const ARROW_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

function ChoiceCardGroup({
  className,
  onKeyDownCapture,
  onKeyUpCapture,
  onFocusCapture,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  // Setas marcam a opção ao mover o foco (padrão ARIA de radio). O Radix 1.2
  // detecta a seta num listener do document, que no React 19 roda depois do
  // foco itinerante (que é adiado e pode chegar depois do keyup); aqui a seta
  // é vista na captura e vale até o foco chegar.
  const arrowPressed = React.useRef(false);
  return (
    <RadioGroupPrimitive.Root
      data-slot='choice-card-group'
      className={cn('grid gap-3', className)}
      onKeyDownCapture={(event) => {
        if (ARROW_KEYS.includes(event.key)) arrowPressed.current = true;
        onKeyDownCapture?.(event);
      }}
      onKeyUpCapture={(event) => {
        // O foco itinerante pode chegar logo depois do keyup (é adiado).
        window.setTimeout(() => {
          arrowPressed.current = false;
        }, 120);
        onKeyUpCapture?.(event);
      }}
      onFocusCapture={(event) => {
        const target = event.target as HTMLElement;
        if (
          arrowPressed.current &&
          target.getAttribute('role') === 'radio' &&
          target.getAttribute('aria-checked') !== 'true'
        ) {
          arrowPressed.current = false;
          target.click();
        }
        onFocusCapture?.(event);
      }}
      {...props}
    />
  );
}

type ChoiceCardProps = Omit<
  React.ComponentProps<typeof RadioGroupPrimitive.Item>,
  'title' | 'children'
> & {
  /** Ícone dentro do arco (lucide 22px). */
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Informação à direita, ex.: taxa "Grátis" ou "R$ 8,00" (use <Price>). */
  meta?: React.ReactNode;
};

function ChoiceCard({
  icon,
  title,
  description,
  meta,
  className,
  ...props
}: ChoiceCardProps) {
  return (
    <RadioGroupPrimitive.Item
      data-slot='choice-card'
      className={cn(
        'group/choice relative grid min-h-12 w-full cursor-pointer items-center gap-x-3 gap-y-1 rounded-[22px] bg-surface-raised p-3.5 text-left',
        // ícone · texto · meta · rádio. Abaixo de 360px a meta desce para
        // baixo do título e o ícone encolhe, para a descrição não virar 5 linhas.
        meta ? 'grid-cols-[auto_1fr_auto_auto]' : 'grid-cols-[auto_1fr_auto]',
        'max-[359px]:grid-cols-[auto_1fr_auto] max-[359px]:gap-x-2.5 max-[359px]:p-3',
        'shadow-[inset_0_0_0_1px_var(--border)] transition-[box-shadow,background-color] duration-(--dur-base) ease-standard',
        'hover:shadow-[inset_0_0_0_1px_var(--border-strong)]',
        'data-[state=checked]:bg-primary/20 data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--brand)]',
        'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {icon ? (
        // Fundo preenchido = par on-color (accent/accent-foreground,
        // primary/primary-foreground). text-brand só vale sobre background.
        <span
          aria-hidden='true'
          className='grid h-12 w-11 place-items-center self-center rounded-arch-sm bg-accent text-accent-foreground transition-colors duration-(--dur-base) group-data-[state=checked]/choice:bg-primary group-data-[state=checked]/choice:text-primary-foreground max-[359px]:row-span-2 max-[359px]:h-10 max-[359px]:w-9 [&_svg:not([class*=size-])]:size-[22px] max-[359px]:[&_svg:not([class*=size-])]:size-5'
        >
          {icon}
        </span>
      ) : (
        <span aria-hidden='true' className='w-0 max-[359px]:row-span-2' />
      )}
      <span className='min-w-0 self-center'>
        <span className='block text-[15px] leading-5 font-semibold text-foreground'>
          {title}
        </span>
        {description && (
          <span className='mt-0.5 block text-[13px] leading-[18px] text-muted-foreground'>
            {description}
          </span>
        )}
      </span>
      {meta ? (
        <span className='tnum text-sm font-semibold whitespace-nowrap text-foreground max-[359px]:col-start-2 max-[359px]:row-start-2'>
          {meta}
        </span>
      ) : null}
      <span
        aria-hidden='true'
        className='grid size-[22px] shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_2px_var(--border-strong)] transition-shadow duration-(--dur-fast) group-data-[state=checked]/choice:shadow-[inset_0_0_0_7px_var(--brand)] max-[359px]:col-start-3 max-[359px]:row-start-1 max-[359px]:row-span-2'
      />
    </RadioGroupPrimitive.Item>
  );
}

export { ChoiceCardGroup, ChoiceCard };
export type { ChoiceCardProps };
