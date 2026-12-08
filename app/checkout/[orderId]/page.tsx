"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeftRight, Clock, Loader2, XCircle } from "lucide-react";
import { AppBar, AppBarHomeLink } from "@/components/ui/app-bar";
import { Button } from "@/components/ui/button";
import { PixPayment } from "@/components/ui/pix-payment";
import { WhatsappIcon } from "@/components/icons/whatsapp";
import { checkOrderStatus, generatePixOrder } from "@/lib/actions/checkout";
import { settleCheckoutCart } from "@/lib/checkout-session";
import { useOrderHistoryStore } from "@/lib/store/order-history-store";
import { WHATSAPP_URL } from "@/lib/site-contact";

type Phase = "loading" | "waiting" | "error" | "expired" | "cancelled" | "paid";

type OrderSummary = {
  status: string;
  /** Centavos. */
  totalCents: number;
  deliveryMethod?: string;
  roomNumber?: string | null;
  paymentMethod?: string;
};

type PixData = {
  qrCodeBase64: string | null;
  digitableLine: string | null;
  ticketUrl: string | null;
};

/** Status que encerram o Pix como pago. */
const PAID_STATUSES = new Set(["PAID", "PREPARING", "READY_FOR_PICKUP", "COMPLETED"]);

/** Consulta o status a cada 3s enquanto pendente; falhas espaçam até 30s. */
const POLL_MS = 3000;
const MAX_BACKOFF_MS = 30_000;

function deliveryText(order: OrderSummary | null) {
  if (!order?.deliveryMethod) return null;
  if (order.deliveryMethod === "ROOM_DELIVERY") {
    return order.roomNumber ? `Entrega no quarto ${order.roomNumber}` : "Entrega no quarto";
  }
  if (order.deliveryMethod === "HOME_DELIVERY") return "Entrega por motoboy";
  return "Retirada na recepção";
}

export default function CheckoutPaymentPage() {
  const router = useRouter();
  const params = useParams<{ orderId: string }>();
  const orderId = params.orderId;
  const updateOrderStatus = useOrderHistoryStore((s) => s.updateOrderStatus);

  const [phase, setPhase] = useState<Phase>("loading");
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [pix, setPix] = useState<PixData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [retrying, setRetrying] = useState(false);
  const [checking, setChecking] = useState(false);
  const finished = useRef(false);

  /** Pago: esvazia a sacola deste pedido e segue para o sucesso. */
  const finish = useCallback(
    (status: string) => {
      if (finished.current) return;
      finished.current = true;
      setPhase("paid");
      updateOrderStatus(orderId, status);
      settleCheckoutCart(orderId);
      router.push(`/checkout/success?orderId=${orderId}`);
    },
    [orderId, router, updateOrderStatus],
  );

  /** Reage a um status; devolve true se o Pix terminou (pago/expirado/cancelado). */
  const applyStatus = useCallback(
    (status: string) => {
      if (PAID_STATUSES.has(status)) {
        finish(status);
        return true;
      }
      if (status === "EXPIRED" || status === "CANCELLED") {
        updateOrderStatus(orderId, status);
        setPhase(status === "EXPIRED" ? "expired" : "cancelled");
        return true;
      }
      return false;
    },
    [finish, orderId, updateOrderStatus],
  );

  const loadPix = useCallback(
    async ({ retry = false }: { retry?: boolean } = {}) => {
      if (retry) setRetrying(true);
      else setPhase("loading");

      // Valor, entrega e status atual (mesma API que a página de sucesso usa).
      let summary: OrderSummary | null = null;
      try {
        const res = await fetch(`/api/orders/${orderId}/status`);
        const json = res.ok ? await res.json() : null;
        if (json?.ok) {
          summary = {
            status: json.data.status,
            totalCents: Number(json.data.totalCents ?? 0),
            deliveryMethod: json.data.deliveryMethod,
            roomNumber: json.data.roomNumber ?? null,
            paymentMethod: json.data.paymentMethod,
          };
          setOrder(summary);
        }
      } catch {
        // segue: o generatePixOrder diz se o pedido existe
      }

      if (summary) {
        if (applyStatus(summary.status)) {
          setRetrying(false);
          return;
        }
        if (summary.paymentMethod && summary.paymentMethod !== "PIX") {
          // Pedido pago na entrega: não tem Pix; a página certa é a de sucesso.
          router.replace(`/checkout/success?orderId=${orderId}`);
          return;
        }
      }

      // Dados do pagador gravados pelo checkout (só nesta sessão). Ficam até o
      // Pix sair, para "Tentar de novo" mandar o mesmo CPF.
      const payerKey = `payer_${orderId}`;
      let payerInfo:
        | { firstName: string; lastName: string; cpf: string; email: string; phone?: string }
        | undefined;
      try {
        const stored = sessionStorage.getItem(payerKey);
        if (stored) payerInfo = JSON.parse(stored);
      } catch {
        // ignora
      }

      const result = await generatePixOrder(orderId, payerInfo);
      setRetrying(false);

      if (!result.ok) {
        // Nunca mostra o texto técnico: o PixPayment troca por frase amigável.
        setErrorMessage(result.error);
        setPhase("error");
        return;
      }

      try {
        sessionStorage.removeItem(payerKey);
      } catch {
        // ignora
      }
      setPix({
        qrCodeBase64: result.qrCodeBase64 ?? null,
        digitableLine: result.digitableLine ?? null,
        ticketUrl: result.ticketUrl ?? null,
      });
      if (!summary) {
        setOrder((prev) => prev ?? { status: result.status ?? "PENDING", totalCents: 0 });
      }
      if (!applyStatus(result.status ?? "PENDING")) setPhase("waiting");
    },
    [applyStatus, orderId, router],
  );

  // Uma geração por pedido ao abrir (as outras só por "Tentar de novo").
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!orderId || started.current === orderId) return;
    started.current = orderId;
    void loadPix();
  }, [orderId, loadPix]);

  const checkingRef = useRef(false);
  /** Uma consulta de status (mesma server action de antes). */
  const checkNow = useCallback(async () => {
    if (checkingRef.current) return { done: false, failed: false };
    checkingRef.current = true;
    try {
      const result = await checkOrderStatus(orderId);
      if (!result.ok) return { done: false, failed: true };
      return { done: applyStatus(result.data.status), failed: false };
    } catch {
      return { done: false, failed: true };
    } finally {
      checkingRef.current = false;
    }
  }, [applyStatus, orderId]);

  // Polling só enquanto o Pix está na tela esperando: para em erro, expirado,
  // cancelado e pago. Pausa com a aba escondida e consulta na hora em que a
  // pessoa volta do app do banco.
  useEffect(() => {
    if (phase !== "waiting") return;
    let alive = true;
    let timer: number | undefined;
    let delay = POLL_MS;
    let failures = 0;

    const schedule = () => {
      window.clearTimeout(timer);
      if (!alive || document.hidden) return;
      timer = window.setTimeout(tick, delay);
    };
    const tick = async () => {
      const { done, failed } = await checkNow();
      if (!alive || done) return;
      if (failed) {
        failures += 1;
        delay = Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** failures);
      } else {
        failures = 0;
        delay = POLL_MS;
      }
      schedule();
    };
    const onVisibility = () => {
      if (document.hidden) window.clearTimeout(timer);
      else void tick();
    };

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [phase, checkNow]);

  const handleCheckPaid = async () => {
    setChecking(true);
    await checkNow();
    setChecking(false);
  };

  const shortId = orderId?.slice(0, 8);
  const delivery = deliveryText(order);
  const summaryLine = (
    <>
      Pedido #{shortId}
      {delivery ? ` · ${delivery}` : ""}
    </>
  );

  const otherPayment = (
    <Button
      asChild
      variant="secondary"
      size="lg"
      className="h-auto min-h-12 w-full whitespace-normal py-2.5 text-center leading-5"
    >
      <Link href="/cart">
        <ArrowLeftRight aria-hidden="true" />
        Escolher outra forma de pagamento
      </Link>
    </Button>
  );

  const helpLinks = (
    <div className="flex flex-col items-center gap-1 pt-1 text-sm">
      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 font-medium text-brand underline-offset-4 hover:underline"
      >
        <WhatsappIcon className="size-4" aria-hidden="true" />
        Ajuda no WhatsApp
      </a>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Voltar ao catálogo
      </Link>
    </div>
  );

  return (
    <div className="min-h-dvh bg-background">
      <AppBar
        title="Pagamento Pix"
        backHref="/pedidos"
        innerClassName="max-w-xl md:max-w-3xl md:px-3"
        actions={
          <>
            {shortId ? (
              <span className="pr-3 text-xs tabular-nums text-muted-foreground max-[359px]:hidden">
                Pedido #{shortId}
              </span>
            ) : null}
            <AppBarHomeLink />
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pb-[calc(2rem+var(--safe-bottom,0px))] pt-5 md:max-w-3xl md:px-6">
        {phase === "loading" ? (
          <section
            aria-busy="true"
            className="flex flex-col items-center gap-3 rounded-card bg-surface px-4 py-14 text-center shadow-paper"
          >
            <Loader2 className="size-6 animate-spin text-brand" aria-hidden="true" />
            <p role="status" className="text-sm text-muted-foreground">
              Gerando seu código Pix…
            </p>
          </section>
        ) : phase === "expired" || phase === "cancelled" ? (
          <section
            data-testid={`pix-${phase}`}
            className="flex flex-col items-center gap-3 rounded-card bg-surface p-5 text-center shadow-paper"
          >
            <span className="grid size-12 place-items-center rounded-full bg-warning-surface text-warning">
              {phase === "expired" ? (
                <Clock className="size-6" aria-hidden="true" />
              ) : (
                <XCircle className="size-6" aria-hidden="true" />
              )}
            </span>
            <h2 className="text-h2 text-foreground">
              {phase === "expired" ? "Este Pix expirou" : "Este pedido foi cancelado"}
            </h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Nada foi cobrado. Sua sacola continua salva: escolha outra forma de
              pagamento ou gere um pedido novo.
            </p>
            <p className="text-xs text-muted-foreground">{summaryLine}</p>
            <div className="mt-2 w-full max-w-sm">{otherPayment}</div>
            {helpLinks}
          </section>
        ) : (
          <>
            {phase === "waiting" && (
              <div className="space-y-1">
                <h2 className="text-h2 text-foreground">Esperando seu Pix.</h2>
                <p className="text-sm text-muted-foreground">
                  Pague com calma. Esta tela muda sozinha quando o pagamento cair.
                </p>
              </div>
            )}
            <PixPayment
              status={phase === "paid" ? "paid" : phase === "error" ? "error" : "waiting"}
              amountCents={order?.totalCents ?? 0}
              copyPasteCode={pix?.digitableLine ?? undefined}
              qrCodeBase64={pix?.qrCodeBase64 ?? undefined}
              errorMessage={errorMessage}
              onRetry={phase === "error" ? () => void loadPix({ retry: true }) : undefined}
              retrying={retrying}
              onCheckPaid={phase === "waiting" ? handleCheckPaid : undefined}
              checking={checking}
              summary={summaryLine}
            >
              <div className="space-y-2">
                {phase === "waiting" && !pix?.digitableLine && pix?.ticketUrl ? (
                  <Button asChild size="lg" className="w-full">
                    <a href={pix.ticketUrl} target="_blank" rel="noopener noreferrer">
                      Abrir o pagamento Pix
                    </a>
                  </Button>
                ) : null}
                {phase !== "paid" ? otherPayment : null}
                {helpLinks}
              </div>
            </PixPayment>
          </>
        )}
      </main>
    </div>
  );
}
