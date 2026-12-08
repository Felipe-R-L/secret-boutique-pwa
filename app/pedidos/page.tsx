'use client';

import { formatCents } from '@/lib/money';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { ArrowRight, KeyRound, QrCode, RefreshCw } from 'lucide-react';
import { AppBar, AppBarHomeLink } from '@/components/ui/app-bar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { OrderStatusBadge, StatusBadge } from '@/components/ui/status-badge';
import { useOrderHistoryStore } from '@/lib/store/order-history-store';

const FINAL_STATUSES = ['COMPLETED', 'CANCELLED', 'EXPIRED'];
const PAID_STATUSES = ['PAID', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'];

function OrdersSkeleton() {
  return (
    <div className='space-y-4' aria-busy='true'>
      <Skeleton className='h-4 w-52' />
      {[0, 1].map(index => (
        <Skeleton key={index} className='h-44 w-full rounded-card' />
      ))}
    </div>
  );
}

function deliveryText(deliveryMethod?: string, roomNumber?: string | null) {
  if (deliveryMethod === 'ROOM_DELIVERY') {
    return roomNumber ? `Entrega no quarto ${roomNumber}` : 'Entrega no quarto';
  }
  if (deliveryMethod === 'HOME_DELIVERY') return 'Entrega por motoboy';
  if (deliveryMethod === 'MOTEL_PICKUP') return 'Retirada na recepção';
  return null;
}

export default function MeusPedidosPage() {
  const orders = useOrderHistoryStore(s => s.orders);
  const mergeOrder = useOrderHistoryStore(s => s.mergeOrder);
  const [refreshing, setRefreshing] = useState<Set<string>>(new Set());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const refreshStatus = useCallback(
    async (orderId: string) => {
      setRefreshing(prev => new Set(prev).add(orderId));
      try {
        const res = await fetch(`/api/orders/${orderId}/status`);
        if (res.ok) {
          const json = await res.json();
          if (json.ok && json.data?.status) {
            mergeOrder(orderId, {
              status: json.data.status,
              totalCents: Number(json.data.totalCents ?? 0),
              pickupCode: json.data.pickupCode ?? null,
              date: json.data.createdAt ?? new Date().toISOString(),
              paymentMethod: json.data.paymentMethod,
              deliveryMethod: json.data.deliveryMethod,
              roomNumber: json.data.roomNumber ?? null,
            });
          }
        }
      } catch {
        // ignore
      }
      setRefreshing(prev => {
        const next = new Set(prev);
        next.delete(orderId);
        return next;
      });
    },
    [mergeOrder],
  );

  // Refresh all active orders on mount
  useEffect(() => {
    if (!mounted) return;
    orders.forEach(order => {
      if (!order.status || !FINAL_STATUSES.includes(order.status)) {
        refreshStatus(order.orderId);
      }
    });
  }, [mounted]); // eslint-disable-line react-hooks/exhaustive-deps

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className='min-h-dvh bg-background'>
      <AppBar title='Meus Pedidos' backHref='/' actions={<AppBarHomeLink />} innerClassName='max-w-2xl md:px-3' />

      <main className='mx-auto w-full max-w-2xl px-4 pb-[calc(2rem+var(--safe-bottom,0px))] pt-5 md:px-6'>
        {!mounted ? (
          <OrdersSkeleton />
        ) : orders.length === 0 ? (
          <EmptyState
            title='Nenhum pedido ainda'
            description='Seus pedidos aparecem aqui sozinhos, salvos neste aparelho.'
            action={
              <Button asChild size='lg'>
                <Link href='/'>
                  Explorar catálogo
                  <ArrowRight aria-hidden='true' />
                </Link>
              </Button>
            }
          />
        ) : (
          <div className='space-y-4'>
            <p className='text-sm text-muted-foreground'>
              Histórico salvo neste dispositivo
            </p>

            <ul className='space-y-4'>
              {orders.map(order => {
                const status = order.status ?? 'PENDING';
                const shortId = order.orderId.slice(0, 8);
                const isPix = order.paymentMethod === 'PIX';
                const inPerson =
                  order.paymentMethod === 'CARD' ||
                  order.paymentMethod === 'CASH';
                const isRoom = order.deliveryMethod === 'ROOM_DELIVERY';
                const inPersonPending = status === 'PENDING' && inPerson;
                const pixPending = status === 'PENDING' && isPix;
                // Código só vale para retirar: some no Pix ainda não pago e na
                // entrega no quarto paga na porta.
                const showCode =
                  !!order.pickupCode &&
                  !(isRoom && inPerson) &&
                  !(isPix && !PAID_STATUSES.includes(status)) &&
                  !['CANCELLED', 'EXPIRED'].includes(status);
                const isRefreshing = refreshing.has(order.orderId);
                const delivery = deliveryText(
                  order.deliveryMethod,
                  order.roomNumber,
                );
                const titleId = `order-${order.orderId}`;

                return (
                  <li key={order.orderId}>
                    <article
                      aria-labelledby={titleId}
                      className='space-y-4 rounded-card bg-surface p-4 shadow-paper'
                    >
                      <div className='flex flex-wrap items-start justify-between gap-2'>
                        <div className='min-w-0'>
                          <h2
                            id={titleId}
                            className='font-sans text-[15px] font-semibold leading-5 text-foreground'
                          >
                            {`Pedido #${shortId}`}
                          </h2>
                          <p className='text-[13px] leading-[18px] text-muted-foreground'>
                            {formatDate(order.date)}
                            {delivery ? ` · ${delivery}` : ''}
                          </p>
                        </div>
                        {inPersonPending ? (
                          <StatusBadge tone='warning' dot>
                            {isRoom ? 'Pagar na entrega' : 'Pagar na retirada'}
                          </StatusBadge>
                        ) : (
                          <OrderStatusBadge
                            status={status}
                            audience='customer'
                            dot
                          />
                        )}
                      </div>

                      {showCode && (
                        <section
                          aria-labelledby={`${titleId}-code`}
                          className='rounded-lg bg-accent/40 p-3 text-center'
                        >
                          <h3
                            id={`${titleId}-code`}
                            className='flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground'
                          >
                            <KeyRound className='size-3.5' aria-hidden='true' />
                            Código de retirada
                          </h3>
                          <p className='font-mono text-xl font-bold tracking-widest text-foreground'>
                            {order.pickupCode}
                          </p>
                        </section>
                      )}

                      {pixPending && (
                        <Button asChild size='lg' className='w-full'>
                          <Link href={`/checkout/${order.orderId}`}>
                            <QrCode aria-hidden='true' />
                            Pagar com Pix
                          </Link>
                        </Button>
                      )}

                      <div className='flex flex-wrap items-center justify-between gap-2'>
                        <p className='tnum text-base font-semibold text-foreground'>
                          <span className='sr-only'>Total: </span>
                          {formatCents(order.totalCents)}
                        </p>
                        <div className='flex items-center gap-1'>
                          {!pixPending && (
                            <Button asChild variant='link'>
                              <Link
                                href={`/checkout/success?orderId=${order.orderId}&ver=1`}
                                aria-label={`Ver pedido #${shortId}`}
                              >
                                Ver pedido
                              </Link>
                            </Button>
                          )}
                          <Button
                            variant='ghost'
                            disabled={isRefreshing}
                            onClick={() => refreshStatus(order.orderId)}
                            aria-label={`Atualizar status do pedido #${shortId}`}
                          >
                            <RefreshCw
                              className={isRefreshing ? 'animate-spin' : undefined}
                              aria-hidden='true'
                            />
                            Atualizar
                          </Button>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
