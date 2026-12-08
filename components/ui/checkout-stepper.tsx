import * as React from 'react';
import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

type CheckoutStep = { id: string; label: string };

type CheckoutStepperProps = Omit<React.ComponentProps<'nav'>, 'onChange'> & {
  steps: CheckoutStep[];
  /** Índice (0-based) da etapa atual. */
  current: number;
  /** Se passado, etapas já concluídas viram botões para voltar a elas. */
  onStepClick?: (index: number) => void;
};

/**
 * Etapas nomeadas do checkout ("Etapa 2 de 3 · Entrega"). A etapa atual tem
 * aria-current="step"; as concluídas são anunciadas como tal.
 */
function CheckoutStepper({
  steps,
  current,
  onStepClick,
  className,
  'aria-label': ariaLabel = 'Etapas do pedido',
  ...props
}: CheckoutStepperProps) {
  return (
    <nav
      data-slot='checkout-stepper'
      aria-label={ariaLabel}
      className={cn('w-full', className)}
      {...props}
    >
      <p className='text-caption mb-2 text-muted-foreground'>
        Etapa {Math.min(current + 1, steps.length)} de {steps.length}
      </p>
      <ol className='flex w-full gap-1.5'>
        {steps.map((step, index) => {
          const done = index < current;
          const isCurrent = index === current;
          const content = (
            <>
              <span
                aria-hidden='true'
                className={cn(
                  'block h-1 w-full rounded-full transition-colors duration-(--dur-base)',
                  done || isCurrent ? 'bg-brand' : 'bg-muted-surface',
                )}
              />
              <span
                className={cn(
                  'mt-2 flex items-center gap-1 text-[13px] leading-[18px]',
                  isCurrent
                    ? 'font-semibold text-foreground'
                    : done
                      ? 'font-medium text-brand'
                      : 'text-muted-foreground',
                )}
              >
                {done && <Check className='size-3.5' aria-hidden='true' />}
                {step.label}
                {done && <span className='sr-only'> (concluída)</span>}
              </span>
            </>
          );
          return (
            <li
              key={step.id}
              className='min-w-0 flex-1'
              aria-current={isCurrent ? 'step' : undefined}
            >
              {done && onStepClick ? (
                <button
                  type='button'
                  onClick={() => onStepClick(index)}
                  className='-my-2 block min-h-11 w-full rounded-md py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'
                >
                  {content}
                </button>
              ) : (
                <div>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { CheckoutStepper };
export type { CheckoutStep, CheckoutStepperProps };
