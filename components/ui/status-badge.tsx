import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import {
  getOrderStatus,
  type OrderStatusAudience,
  type StatusTone,
} from '@/lib/order-status';
import { cn } from '@/lib/utils';

const statusBadgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: 'bg-muted-surface text-muted-foreground',
        info: 'bg-info-surface text-info',
        success: 'bg-success-surface text-success',
        warning: 'bg-warning-surface text-warning',
        danger: 'bg-danger-surface text-danger',
        // Escuro: superfície opaca (pastel-rose profundo) para o rosa aceso
        // do texto passar de 4,5:1; primary/45 sobre berinjela dava 3,72:1.
        brand: 'bg-primary/45 text-brand dark:bg-pastel-rose',
      },
      size: {
        sm: 'h-6 px-2.5 text-xs',
        md: 'h-7 px-3 text-[13px]',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
);

type StatusBadgeProps = React.ComponentProps<'span'> &
  VariantProps<typeof statusBadgeVariants> & {
    icon?: React.ReactNode;
    /** Ponto colorido antes do rótulo (o tom não depende só da cor). */
    dot?: boolean;
  };

/** Selo de status com os tokens success/warning/danger/info. */
function StatusBadge({
  tone,
  size,
  icon,
  dot = false,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  return (
    <span
      data-slot='status-badge'
      data-tone={tone ?? 'neutral'}
      className={cn(statusBadgeVariants({ tone, size }), className)}
      {...props}
    >
      {dot && (
        <span
          aria-hidden='true'
          className='size-1.5 rounded-full bg-current opacity-80'
        />
      )}
      {icon}
      {children}
    </span>
  );
}

type OrderStatusBadgeProps = Omit<StatusBadgeProps, 'tone' | 'children'> & {
  status: string | null | undefined;
  audience?: OrderStatusAudience;
};

/** Status de pedido com rótulo e tom vindos de lib/order-status. */
function OrderStatusBadge({
  status,
  audience = 'customer',
  ...props
}: OrderStatusBadgeProps) {
  const meta = getOrderStatus(status, audience);
  return (
    <StatusBadge tone={meta.tone} data-status={meta.status} {...props}>
      {meta.label}
    </StatusBadge>
  );
}

export { StatusBadge, OrderStatusBadge, statusBadgeVariants };
export type { StatusBadgeProps, OrderStatusBadgeProps, StatusTone };
