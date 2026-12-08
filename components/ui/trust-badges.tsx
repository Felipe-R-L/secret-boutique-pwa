import * as React from 'react';
import {
  BedDouble,
  HandCoins,
  KeyRound,
  Package,
  UserX,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';

type TrustBadgeItem = {
  /** Chave estável para a lista. */
  id: string;
  icon: LucideIcon | React.ReactElement;
  title: string;
  description?: string;
};

/**
 * Promessas que o site já faz hoje (textos existentes em checkout, produto e
 * páginas institucionais). Use só as que valem para o contexto da tela; não
 * invente novas sem a operação confirmar.
 */
const TRUST_ITEMS = {
  discreetPackaging: {
    id: 'discreet-packaging',
    icon: Package,
    title: 'Embalagem discreta',
  },
  payOnDelivery: {
    id: 'pay-on-delivery',
    icon: HandCoins,
    title: 'Pague na entrega',
  },
  roomDelivery: {
    id: 'room-delivery',
    icon: BedDouble,
    title: 'Entrega no quarto',
  },
  anonymousPickup: {
    id: 'anonymous-pickup',
    icon: KeyRound,
    title: 'Retirada anônima',
  },
  noSignup: { id: 'no-signup', icon: UserX, title: 'Sem cadastro' },
} satisfies Record<string, TrustBadgeItem>;

type TrustBadgesProps = React.ComponentProps<'ul'> & {
  items: TrustBadgeItem[];
  /**
   * row = linha compacta (rola se faltar espaço); grid = 2/3 colunas;
   * stack = lista; inline = linha miúda (ícone + texto, sem arco) para ficar
   * colada a um CTA; quebra linha em vez de rolar.
   */
  layout?: 'row' | 'grid' | 'stack' | 'inline';
};

function renderIcon(icon: TrustBadgeItem['icon'], size = 'size-[18px]') {
  if (React.isValidElement(icon)) return icon;
  const Icon = icon as LucideIcon;
  return <Icon className={size} aria-hidden='true' />;
}

/** Linha/grade de selos de confiança com ícone em arco e rótulo. */
function TrustBadges({
  items,
  layout = 'row',
  className,
  ...props
}: TrustBadgesProps) {
  return (
    <ul
      data-slot='trust-badges'
      className={cn(
        layout === 'row' &&
          'scrollbar-hide flex gap-x-4 gap-y-2 overflow-x-auto sm:flex-wrap',
        layout === 'grid' && 'grid grid-cols-2 gap-3 sm:grid-cols-3',
        layout === 'stack' && 'flex flex-col gap-3',
        layout === 'inline' &&
          'flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground',
        className,
      )}
      {...props}
    >
      {items.map(item =>
        layout === 'inline' ? (
          <li key={item.id} className='inline-flex items-center gap-1'>
            <span aria-hidden='true' className='text-brand'>
              {renderIcon(item.icon, 'size-3.5')}
            </span>
            {item.title}
          </li>
        ) : (
        <li
          key={item.id}
          className={cn(
            'flex min-w-0 items-center gap-2.5 text-sm text-foreground',
            layout === 'row' && 'shrink-0',
            layout === 'grid' && 'rounded-lg bg-surface p-3 shadow-paper',
          )}
        >
          <span
            aria-hidden='true'
            className='grid h-9 w-8 shrink-0 place-items-center rounded-arch-sm bg-accent text-accent-foreground'
          >
            {renderIcon(item.icon)}
          </span>
          <span className='min-w-0'>
            <span className='block font-semibold leading-5'>{item.title}</span>
            {item.description && (
              <span className='block text-xs leading-4 text-muted-foreground'>
                {item.description}
              </span>
            )}
          </span>
        </li>
        ),
      )}
    </ul>
  );
}

export { TrustBadges, TRUST_ITEMS };
export type { TrustBadgeItem, TrustBadgesProps };
