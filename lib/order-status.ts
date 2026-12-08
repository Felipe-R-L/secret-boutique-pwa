import type { OrderStatus } from '@/lib/supabase/database.types';

/**
 * Fonte única de rótulo e tom de cada status de pedido.
 *
 * O rótulo pode mudar conforme quem lê: a cliente vê "Pagamento Confirmado",
 * a recepção vê "Pago — Preparar" (uma instrução de trabalho). O tom é o
 * mesmo para as duas e vira cor via <StatusBadge>.
 */

export type StatusTone =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'brand';

export type OrderStatusAudience = 'customer' | 'admin';

type OrderStatusMeta = {
  tone: StatusTone;
  label: Record<OrderStatusAudience, string>;
};

export const ORDER_STATUSES = [
  'PENDING',
  'PAID',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const satisfies readonly OrderStatus[];

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  PENDING: {
    tone: 'warning',
    label: { customer: 'Aguardando Pagamento', admin: 'Aguardando Pagamento' },
  },
  PAID: {
    tone: 'info',
    label: { customer: 'Pagamento Confirmado', admin: 'Pago — Preparar' },
  },
  PREPARING: {
    tone: 'brand',
    label: { customer: 'Em Preparo', admin: 'Em Preparo' },
  },
  READY_FOR_PICKUP: {
    tone: 'success',
    label: { customer: 'Pronto p/ Retirada', admin: 'Pronto p/ Retirada' },
  },
  COMPLETED: {
    tone: 'neutral',
    label: { customer: 'Finalizado', admin: 'Finalizado' },
  },
  CANCELLED: {
    tone: 'danger',
    label: { customer: 'Cancelado', admin: 'Cancelado' },
  },
  EXPIRED: {
    tone: 'neutral',
    label: { customer: 'Expirado', admin: 'Expirado' },
  },
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    typeof value === 'string' &&
    (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Rótulo e tom de um status. Valores desconhecidos ou vazios caem em PENDING,
 * como já faziam as telas de pedidos.
 */
export function getOrderStatus(
  status: string | null | undefined,
  audience: OrderStatusAudience = 'customer',
): { status: OrderStatus; label: string; tone: StatusTone } {
  const key: OrderStatus = isOrderStatus(status) ? status : 'PENDING';
  const meta = ORDER_STATUS_META[key];
  return { status: key, label: meta.label[audience], tone: meta.tone };
}
