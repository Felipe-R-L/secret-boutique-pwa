import * as React from 'react';

import { HeartLockIcon } from '@/components/icons/heart-lock';
import { cn } from '@/lib/utils';

type EmptyStateProps = Omit<React.ComponentProps<'div'>, 'title'> & {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Ação principal (ex.: <Button variant="secondary">Ver a coleção</Button>). */
  action?: React.ReactNode;
  /** Ícone dentro do arco; padrão: coração-cadeado. */
  icon?: React.ReactNode;
  /** Nível do título (padrão h2). */
  headingLevel?: 'h2' | 'h3' | 'h4';
  size?: 'sm' | 'md';
};

/**
 * Estado vazio da Direção B: coração-cadeado dentro do arco de fechadura,
 * título curto, frase calma e uma ação.
 */
function EmptyState({
  title,
  description,
  action,
  icon,
  headingLevel: Heading = 'h2',
  size = 'md',
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot='empty-state'
      className={cn(
        'mx-auto flex max-w-sm flex-col items-center text-center',
        size === 'md' ? 'gap-3 px-6 py-12' : 'gap-2 px-4 py-8',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden='true'
        className={cn(
          'mb-1 grid place-items-center rounded-arch bg-primary text-primary-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--brand)_18%,transparent)]',
          size === 'md' ? 'h-[72px] w-16' : 'h-14 w-12',
        )}
      >
        {icon ?? <HeartLockIcon size={size === 'md' ? 28 : 22} />}
      </span>
      <Heading
        className={cn(
          'font-display font-medium text-foreground',
          size === 'md' ? 'text-[22px] leading-7' : 'text-lg leading-6',
        )}
      >
        {title}
      </Heading>
      {description && (
        <p className='text-sm leading-5 text-muted-foreground'>{description}</p>
      )}
      {action && <div className='mt-2'>{action}</div>}
    </div>
  );
}

export { EmptyState };
export type { EmptyStateProps };
