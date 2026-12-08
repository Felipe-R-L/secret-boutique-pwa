'use client';

import { formatCents } from '@/lib/money';
import { useEffect, useState, useCallback, Suspense, useRef } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  KeyRound,
  ArrowRight,
  Package,
  RefreshCw,
  CreditCard,
  Banknote,
  BedDouble,
  Bike,
  QrCode,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSearchParams } from 'next/navigation';
import { useOrderHistoryStore } from '@/lib/store/order-history-store';
import { track } from '@vercel/analytics';
import { describeInPersonPayment } from '@/lib/payment-labels';
import { readCheckoutOrder, settleCheckoutCart } from '@/lib/checkout-session';

type OrderSummary = {
  status: string;
  totalCents: number;
  paymentMethod: string;
  deliveryMethod: string;
  roomNumber: string | null;
  cashChangeForCents: number | null;
};

const PAID_STATUSES = new Set(['PAID', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']);

/** Código de retirada em destaque, com rótulo associado (região nomeada). */
function PickupCode({
  code,
  label = 'Código de retirada',
  note,
}: {
  code: string;
  label?: string;
  note?: string;
}) {
  return (
    <section
      aria-labelledby='pickup-code-label'
      className='w-full space-y-2 rounded-card bg-surface p-5 text-center shadow-paper'
    >
      <h2
        id='pickup-code-label'
        className='flex items-center justify-center gap-2 font-sans text-sm font-semibold text-brand'
      >
        <KeyRound className='size-4' aria-hidden='true' />
        {label}
      </h2>
      <p
        data-testid='pickup-code'
        className='break-all font-mono text-3xl font-bold tracking-[0.3em] text-foreground'
      >
        {code}
      </p>
      {note && <p className='text-[13px] leading-[18px] text-muted-foreground'>{note}</p>}
    </section>
  );
}

/** "O que acontece agora", em passos curtos. */
function NextSteps({ steps }: { steps: string[] }) {
  return (
    <section aria-labelledby='next-steps-title' className='w-full text-left'>
      <h2 id='next-steps-title' className='text-[17px] font-semibold leading-6 font-sans text-foreground'>
        O que acontece agora
      </h2>
      <ol className='mt-3 space-y-2.5 text-sm'>
        {steps.map((text, index) => (
          <li key={text} className='flex items-start gap-3'>
            <span
              aria-hidden='true'
              className='grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground'
            >
              {index + 1}
            </span>
            <span className='pt-0.5 text-foreground'>{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ExitActions({ showHowItWorks = false }: { showHowItWorks?: boolean }) {
  return (
    <div className='flex w-full flex-col gap-3 pt-2'>
      <Button size='lg' asChild>
        <Link href='/pedidos'>
          <Package aria-hidden='true' />
          Meus Pedidos
        </Link>
      </Button>
      <Button variant='outline' size='lg' asChild>
        <Link href='/'>
          Voltar ao Catálogo
          <ArrowRight aria-hidden='true' />
        </Link>
      </Button>
      {showHowItWorks && (
        <Button variant='ghost' size='lg' asChild>
          <Link href='/como-funciona'>Como Funciona a Retirada</Link>
        </Button>
      )}
    </div>
  );
}

const HERO_TONE = {
  success: 'bg-success-surface text-success',
  warning: 'bg-warning-surface text-warning',
  info: 'bg-accent text-accent-foreground',
} as const;

function Hero({
  icon,
  title,
  text,
  tone = 'success',
}: {
  icon: React.ReactNode;
  title: string;
  text: React.ReactNode;
  tone?: keyof typeof HERO_TONE;
}) {
  return (
    <div className='flex flex-col items-center gap-4 text-center'>
      <span
        aria-hidden='true'
        className={`grid h-[72px] w-16 place-items-center rounded-arch ${HERO_TONE[tone]}`}
      >
        {icon}
      </span>
      <div className='space-y-2'>
        <h1 className='text-h1 text-foreground'>{title}</h1>
        <p className='text-sm text-muted-foreground'>{text}</p>
      </div>
    </div>
  );
}

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId');
  // Aberto pelo histórico (Meus pedidos → "Ver pedido"): não é uma compra nova.
  const fromHistory = searchParams.get('ver') === '1';
  const [pickupCode, setPickupCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const addOrder = useOrderHistoryStore(s => s.addOrder);

  // Pagamento na entrega: chegar aqui encerra o pedido, então a sacola deste
  // pedido é esvaziada já (mesmo que o status demore a carregar).
  const settledOnArrival = useRef(false);
  useEffect(() => {
    if (!orderId || settledOnArrival.current) return;
    settledOnArrival.current = true;
    const record = readCheckoutOrder();
    if (record?.orderId === orderId && record.payment !== 'PIX') {
      settleCheckoutCart(orderId);
    }
  }, [orderId]);

  const fetchOrder = useCallback(async () => {
    if (!orderId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setFetchError(false);

    try {
      const res = await fetch(`/api/orders/${orderId}/status`);
      const json = res.ok ? await res.json() : null;

      if (json?.ok) {
        setPickupCode(json.data.pickupCode);
        setSummary({
          status: json.data.status,
          totalCents: Number(json.data.totalCents ?? 0),
          paymentMethod: json.data.paymentMethod ?? 'PIX',
          deliveryMethod: json.data.deliveryMethod ?? 'MOTEL_PICKUP',
          roomNumber: json.data.roomNumber ?? null,
          cashChangeForCents: json.data.cashChangeForCents ?? null,
        });

        // Pix confirmado: a sacola deste pedido pode ir embora.
        if (PAID_STATUSES.has(json.data.status)) settleCheckoutCart(orderId);

        // Evento de funil — uma vez por pedido (revisitas não contam de novo)
        const trackedKey = `purchase_tracked_${orderId}`;
        if (!fromHistory && !sessionStorage.getItem(trackedKey)) {
          sessionStorage.setItem(trackedKey, '1');
          track('purchase', { orderId });
        }

        // Save to local storage
        addOrder({
          orderId,
          pickupCode: json.data.pickupCode,
          email: '',
          totalCents: Number(json.data.totalCents ?? 0),
          date: json.data.createdAt ?? new Date().toISOString(),
          status: json.data.status,
          paymentMethod: json.data.paymentMethod,
          deliveryMethod: json.data.deliveryMethod,
          roomNumber: json.data.roomNumber ?? null,
        });
      } else {
        setFetchError(true);
      }
    } catch {
      setFetchError(true);
    }
    setLoading(false);
  }, [orderId, addOrder, fromHistory]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const inPerson =
    summary?.paymentMethod === 'CARD' || summary?.paymentMethod === 'CASH';
  const awaitingDelivery = inPerson && summary?.status === 'PENDING';

  // Pedido pago na entrega: acompanha até a recepção confirmar.
  useEffect(() => {
    if (!awaitingDelivery) return;
    const interval = setInterval(fetchOrder, 15000);
    return () => clearInterval(interval);
  }, [awaitingDelivery, fetchOrder]);

  if (loading && !summary) {
    return <CheckoutSuccessSkeleton />;
  }

  if (!summary) {
    return (
      <div className='flex flex-col items-center gap-6 text-center'>
        <Hero
          icon={<Package className='size-8' />}
          tone='info'
          title={orderId ? 'Não deu para carregar o pedido' : 'Pedido não encontrado'}
          text={
            orderId
              ? `Seu pedido #${orderId.slice(0, 8)} foi feito. Confira a conexão e tente de novo.`
              : 'Seus pedidos ficam salvos em Meus Pedidos, neste aparelho.'
          }
        />
        {orderId && fetchError && (
          <Button variant='secondary' size='lg' className='w-full' onClick={fetchOrder}>
            <RefreshCw aria-hidden='true' />
            Tentar novamente
          </Button>
        )}
        <ExitActions />
      </div>
    );
  }

  if (inPerson) {
    return (
      <InPersonOrderReceived
        summary={summary}
        pickupCode={pickupCode}
        orderId={orderId}
      />
    );
  }

  const shortId = orderId?.slice(0, 8);
  const isRoom = summary.deliveryMethod === 'ROOM_DELIVERY';
  const isHome = summary.deliveryMethod === 'HOME_DELIVERY';

  // Pix ainda não pago (chegou aqui antes da confirmação): volta ao Pix.
  if (summary.status === 'PENDING') {
    return (
      <div className='flex flex-col items-center gap-6 text-center'>
        <Hero
          icon={<QrCode className='size-8' />}
          tone='info'
          title='Esperando seu Pix.'
          text='Pague com calma. A tela do Pix muda sozinha quando o pagamento cair.'
        />
        <Button size='lg' className='w-full' asChild>
          <Link href={`/checkout/${orderId}`}>Pagar com Pix</Link>
        </Button>
        {shortId && <p className='text-xs text-muted-foreground'>Pedido #{shortId}</p>}
        <ExitActions />
      </div>
    );
  }

  if (summary.status === 'CANCELLED' || summary.status === 'EXPIRED') {
    return (
      <div className='flex flex-col items-center gap-6 text-center'>
        <Hero
          icon={<XCircle className='size-8' />}
          tone='warning'
          title={summary.status === 'EXPIRED' ? 'Este Pix expirou' : 'Pedido cancelado'}
          text='Nada foi cobrado. Fale com a recepção se tiver alguma dúvida.'
        />
        <ExitActions />
      </div>
    );
  }

  const delivered = summary.status === 'COMPLETED';
  const text = delivered
    ? 'Obrigado pela compra! Aproveite.'
    : isRoom
      ? `Pago! Vamos levar seu pedido ao quarto ${summary.roomNumber ?? ''}, em embalagem discreta.`
      : isHome
        ? 'Pago! O motoboy sai em breve para o seu endereço, em embalagem discreta.'
        : 'Pago! Seu pedido fica esperando por você na recepção.';
  const steps = isRoom
    ? [
        'A recepção já recebeu seu pedido e separa tudo em embalagem discreta.',
        `Levamos até a porta do quarto ${summary.roomNumber ?? ''}.`,
        'Já está pago: é só receber.',
      ]
    : isHome
      ? [
          'Separamos seu pedido em embalagem discreta.',
          'O motoboy leva até o endereço que você informou.',
          'Já está pago: é só receber.',
        ]
      : [
          'Separamos seu pedido em embalagem discreta.',
          'Vá à recepção do Dallas Motel, das 14h às 5h, todos os dias.',
          'Mostre o código de retirada. Ele é a única forma de retirar: não compartilhe.',
        ];

  return (
    <div className='flex flex-col items-center gap-6'>
      <Hero
        icon={isRoom ? <BedDouble className='size-8' /> : isHome ? <Bike className='size-8' /> : <CheckCircle className='size-8' />}
        title={delivered ? 'Pedido entregue!' : 'Pedido confirmado!'}
        text={text}
      />

      {pickupCode && !delivered && (
        <PickupCode
          code={pickupCode}
          label={isRoom || isHome ? 'Código do pedido' : 'Código de retirada'}
          note={
            isRoom || isHome
              ? 'Guarde por garantia: a recepção pode pedir.'
              : 'Guarde com segurança. Não compartilhe com ninguém.'
          }
        />
      )}

      {!delivered && <NextSteps steps={steps} />}

      <p className='text-xs text-muted-foreground'>
        Pedido #{shortId} · <span className='tnum'>{formatCents(summary.totalCents)}</span> pago no Pix
      </p>

      <ExitActions showHowItWorks={!isRoom && !isHome} />
    </div>
  );
}

// Pagamento na entrega: o pedido já está com a recepção, falta só pagar
// quando receber. Não há código de retirada para entrega no quarto.
function InPersonOrderReceived({
  summary,
  pickupCode,
  orderId,
}: {
  summary: OrderSummary;
  pickupCode: string | null;
  orderId: string | null;
}) {
  const isRoom = summary.deliveryMethod === 'ROOM_DELIVERY';
  const delivered = summary.status === 'COMPLETED';
  const cancelled = summary.status === 'CANCELLED';
  const PaymentIcon = summary.paymentMethod === 'CARD' ? CreditCard : Banknote;

  return (
    <div className='flex flex-col items-center gap-6'>
      <Hero
        tone={cancelled ? 'warning' : 'success'}
        icon={
          cancelled ? (
            <XCircle className='size-8' />
          ) : isRoom ? (
            <BedDouble className='size-8' />
          ) : (
            <CheckCircle className='size-8' />
          )
        }
        title={
          delivered
            ? 'Pedido entregue!'
            : cancelled
              ? 'Pedido cancelado'
              : 'Pedido recebido!'
        }
        text={
          cancelled
            ? 'Fale com a recepção se tiver alguma dúvida.'
            : delivered
              ? 'Obrigado pela compra! Aproveite.'
              : isRoom
                ? `A recepção já foi avisada e vai levar seu pedido ao quarto ${summary.roomNumber ?? ''}, em embalagem discreta.`
                : 'A recepção já foi avisada. Seu pedido estará esperando por você na portaria.'
        }
      />

      {!delivered && !cancelled && (
        <section
          aria-labelledby='pay-on-delivery-title'
          className='w-full space-y-2 rounded-card bg-primary/20 p-5 text-center'
        >
          <h2
            id='pay-on-delivery-title'
            className='flex items-center justify-center gap-2 font-sans text-sm font-semibold text-brand'
          >
            <PaymentIcon className='size-4' aria-hidden='true' />
            {isRoom ? 'Pague na entrega' : 'Pague na retirada'}
          </h2>
          <p className='tnum font-sans text-3xl font-semibold text-foreground'>
            {formatCents(summary.totalCents)}
          </p>
          <p className='text-[13px] leading-[18px] text-muted-foreground'>
            {describeInPersonPayment(
              summary.paymentMethod,
              summary.cashChangeForCents,
            )}
          </p>
        </section>
      )}

      {!isRoom && pickupCode && !delivered && !cancelled && (
        <PickupCode
          code={pickupCode}
          note='Mostre na recepção para retirar. Não compartilhe com ninguém.'
        />
      )}

      {!delivered && !cancelled && (
        <NextSteps
          steps={
            isRoom
              ? [
                  'A recepção separa seu pedido em embalagem discreta.',
                  `Levamos até a porta do quarto ${summary.roomNumber ?? ''}.`,
                  'Você paga na entrega: cartão ou dinheiro.',
                ]
              : [
                  'A recepção separa seu pedido em embalagem discreta.',
                  'Vá à recepção do Dallas Motel, das 14h às 5h.',
                  'Mostre o código e faça o pagamento na recepção.',
                ]
          }
        />
      )}

      {orderId && (
        <p className='text-xs text-muted-foreground'>
          Pedido #{orderId.slice(0, 8)}
        </p>
      )}

      <ExitActions showHowItWorks={!isRoom && !delivered && !cancelled} />
    </div>
  );
}

function CheckoutSuccessSkeleton() {
  return (
    <div className='flex w-full flex-col items-center gap-6' aria-busy='true'>
      <Skeleton className='h-[72px] w-16 rounded-arch' />
      <div className='flex w-full flex-col items-center gap-2'>
        <Skeleton className='h-7 w-56' />
        <Skeleton className='h-4 w-44' />
      </div>
      <Skeleton className='h-32 w-full rounded-card' />
      <Skeleton className='h-20 w-full rounded-card' />
      <div className='flex w-full flex-col gap-3 pt-2'>
        <Skeleton className='h-12 w-full rounded-full' />
        <Skeleton className='h-12 w-full rounded-full' />
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <main className='relative mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pb-[calc(2rem+var(--safe-bottom,0px))] pt-[calc(2.5rem+var(--safe-top,0px))]'>
      <Suspense fallback={<CheckoutSuccessSkeleton />}>
        <CheckoutSuccessContent />
      </Suspense>
    </main>
  );
}
