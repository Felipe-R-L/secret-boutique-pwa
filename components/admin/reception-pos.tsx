"use client";

import { formatCents, parseBrlToCents } from "@/lib/money";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Trash2,
  QrCode,
  Loader2,
  CheckCircle2,
  Store,
  BedDouble,
  CreditCard,
  Banknote,
  HandCoins,
  Smartphone,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { LabeledField } from "@/components/ui/labeled-field";
import { PixPayment } from "@/components/ui/pix-payment";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { cn } from "@/lib/utils";
import {
  createReceptionOrder,
  confirmInPersonPayment,
  startPointPayment,
  checkPointPayment,
  cancelPointPayment,
} from "@/lib/actions/reception";
import {
  cashChangeDueCents,
  describeInPersonPayment,
} from "@/lib/payment-labels";
import { generatePixOrder, checkOrderStatus } from "@/lib/actions/checkout";

type VariantOption = {
  id: string;
  label: string;
  price_cents: number;
  stock_quantity: number;
  in_stock: boolean;
};

type ProductOption = {
  id: string;
  name: string;
  price_cents: number;
  stock_quantity: number;
  in_stock: boolean;
  imageUrl: string | null;
  variants: VariantOption[];
};

type CartLine = {
  key: string;
  productId: string;
  productName: string;
  variantId?: string;
  variantLabel?: string;
  unitPriceCents: number;
  quantity: number;
  maxStock: number;
};

type DeliveryMethod = "MOTEL_PICKUP" | "ROOM_DELIVERY";
// POINT: cobrança enviada à maquininha integrada (cartão ou QR na Point).
// CARD: cartão confirmado à mão — só quando não há maquininha integrada.
type PaymentMethod = "POINT" | "PIX" | "CARD" | "CASH";
type ManualMethod = "CARD" | "PIX" | "CASH";
// registered: pedido para o quarto, a cobrar na entrega.
// point: aguardando o cliente pagar na maquininha.
type Phase = "building" | "paying" | "point" | "paid" | "registered";
type PointState =
  | "waiting"
  | "paid"
  | "failed"
  | "canceled"
  | "expired"
  | "action_required"
  | "unknown";

const PAID_METHOD_LABELS: Record<string, string> = {
  CARD: "Cartão",
  PIX: "Pix",
  CASH: "Dinheiro",
};

const POINT_STATE_MESSAGES: Partial<Record<PointState, string>> = {
  failed: "Pagamento recusado na maquininha.",
  canceled: "A cobrança foi cancelada na maquininha.",
  expired: "A cobrança expirou sem pagamento.",
  action_required: "A maquininha está pedindo uma ação — confira a tela dela.",
};

const MANUAL_ICON: Record<ManualMethod, typeof CreditCard> = {
  CARD: CreditCard,
  PIX: QrCode,
  CASH: Banknote,
};

const MANUAL_LABEL: Record<ManualMethod, string> = {
  CARD: "Recebi no cartão",
  PIX: "Recebi no Pix",
  CASH: "Recebi em dinheiro",
};

function lineKey(productId: string, variantId?: string) {
  return `${productId}:${variantId ?? "base"}`;
}

export function ReceptionPos({
  products,
  pointEnabled,
}: {
  products: ProductOption[];
  pointEnabled: boolean;
}) {
  const defaultMethod: PaymentMethod = pointEnabled ? "POINT" : "CARD";
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [variantPicker, setVariantPicker] = useState<ProductOption | null>(null);

  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMethod>("MOTEL_PICKUP");
  const [roomNumber, setRoomNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>(defaultMethod);
  const [cashChangeFor, setCashChangeFor] = useState("");

  const [phase, setPhase] = useState<Phase>("building");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [qrCodeBase64, setQrCodeBase64] = useState<string | null>(null);
  const [digitableLine, setDigitableLine] = useState<string | null>(null);
  const [ticketUrl, setTicketUrl] = useState<string | null>(null);
  const [pickupCode, setPickupCode] = useState<string | null>(null);
  const [status, setStatus] = useState("PENDING");
  const [pointState, setPointState] = useState<PointState>("waiting");
  const [paidMethod, setPaidMethod] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState("");

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const orderRef = useRef<HTMLElement | null>(null);
  const orderHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const totalCents = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0),
    [cart],
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter((p) => p.name.toLowerCase().includes(term));
  }, [products, search]);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const addLine = (product: ProductOption, variant?: VariantOption) => {
    const key = lineKey(product.id, variant?.id);
    const maxStock = variant ? variant.stock_quantity : product.stock_quantity;
    setCart((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) =>
          line.key === key
            ? {
                ...line,
                quantity: Math.min(line.quantity + 1, Math.max(maxStock, 1)),
              }
            : line,
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          productName: product.name,
          variantId: variant?.id,
          variantLabel: variant?.label,
          unitPriceCents: variant?.price_cents ?? product.price_cents,
          quantity: 1,
          maxStock,
        },
      ];
    });
  };

  const handleProductClick = (product: ProductOption) => {
    if (product.variants.length > 0) {
      setVariantPicker(product);
      return;
    }
    addLine(product);
  };

  const changeQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev.flatMap((line) => {
        if (line.key !== key) return [line];
        const next = line.quantity + delta;
        if (next <= 0) return [];
        return [{ ...line, quantity: Math.min(next, Math.max(line.maxStock, 1)) }];
      }),
    );
  };

  const removeLine = (key: string) => {
    setCart((prev) => prev.filter((line) => line.key !== key));
  };

  const resetSale = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setCart([]);
    setSearch("");
    setDeliveryMethod("MOTEL_PICKUP");
    setRoomNumber("");
    setCustomerName("");
    setPaymentMethod(defaultMethod);
    setCashChangeFor("");
    setPhase("building");
    setOrderId(null);
    setQrCodeBase64(null);
    setDigitableLine(null);
    setTicketUrl(null);
    setPickupCode(null);
    setStatus("PENDING");
    setPointState("waiting");
    setPaidMethod(null);
    setError("");
  };

  const startPolling = (id: string) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const result = await checkOrderStatus(id);
      if (!result.ok) return;
      setStatus(result.data.status);
      if (result.data.status === "PAID" || result.data.status === "COMPLETED") {
        if (pollRef.current) clearInterval(pollRef.current);
        setPickupCode(result.data.pickupCode ?? null);
        setPaidMethod("PIX");
        setPhase("paid");
      }
    }, 3000);
  };

  const startPointPolling = (id: string) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const result = await checkPointPayment({ orderId: id });
      if (!result.ok) return;
      setPointState(result.state);
      if (result.state === "paid") {
        if (pollRef.current) clearInterval(pollRef.current);
        setPickupCode(result.pickupCode ?? null);
        setPaidMethod(result.paymentMethod);
        setPhase("paid");
      } else if (
        result.state !== "waiting" &&
        result.state !== "action_required"
      ) {
        // Recusado/cancelado/expirado: para de consultar até tentar de novo.
        if (pollRef.current) clearInterval(pollRef.current);
      }
    }, 3000);
  };

  // Envia (ou reenvia) a cobrança do pedido para a maquininha.
  const sendToPoint = async (id: string) => {
    setError("");
    setIsSubmitting(true);
    const result = await startPointPayment({ orderId: id });
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      setPointState("unknown");
      return;
    }
    setPointState(result.state);
    if (result.state === "paid") {
      setPickupCode(result.pickupCode ?? null);
      setPaidMethod(result.paymentMethod);
      setPhase("paid");
      return;
    }
    startPointPolling(id);
  };

  const cashChangeCents = parseBrlToCents(cashChangeFor);
  const cashChangeInvalid =
    paymentMethod === "CASH" &&
    cashChangeCents !== null &&
    cashChangeCents < totalCents;
  const changeDueCents =
    paymentMethod === "CASH"
      ? cashChangeDueCents(cashChangeCents, totalCents)
      : null;

  const validateSale = () => {
    if (cart.length === 0) {
      setError("Adicione ao menos um produto.");
      return false;
    }
    if (deliveryMethod === "ROOM_DELIVERY" && roomNumber.trim().length === 0) {
      setError("Informe o número do quarto.");
      return false;
    }
    if (cashChangeInvalid) {
      setError("O valor para troco precisa ser maior que o total.");
      return false;
    }
    return true;
  };

  const buildOrderInput = (settleNow: boolean) => ({
    items: cart.map((line) => ({
      productId: line.productId,
      variantId: line.variantId,
      quantity: line.quantity,
    })),
    deliveryMethod,
    roomNumber:
      deliveryMethod === "ROOM_DELIVERY" ? roomNumber.trim() : undefined,
    customerName: customerName.trim() || undefined,
    // A maquininha grava a forma real (cartão ou Pix) quando o pagamento entra.
    paymentMethod: paymentMethod === "POINT" ? "CARD" : paymentMethod,
    cashChangeForCents:
      paymentMethod === "CASH" && cashChangeCents ? cashChangeCents : undefined,
    settleNow,
  });

  // Cartão/dinheiro: no balcão o valor já foi recebido e a venda fecha agora;
  // para o quarto, o pedido fica "a cobrar na entrega" no painel de pedidos.
  // Maquininha no balcão: cria o pedido e manda a cobrança para a Point.
  const handleInPersonSale = async () => {
    setError("");
    if (!validateSale()) return;

    if (paymentMethod === "POINT" && deliveryMethod === "MOTEL_PICKUP") {
      setIsSubmitting(true);
      const created = await createReceptionOrder(buildOrderInput(false));
      setIsSubmitting(false);
      if (!created.ok) {
        setError(created.error);
        return;
      }
      setOrderId(created.orderId);
      setPickupCode(created.pickupCode);
      setPointState("waiting");
      setPhase("point");
      await sendToPoint(created.orderId);
      return;
    }

    const settleNow = deliveryMethod === "MOTEL_PICKUP";
    setIsSubmitting(true);
    const created = await createReceptionOrder(buildOrderInput(settleNow));
    setIsSubmitting(false);

    if (!created.ok) {
      setError(created.error);
      return;
    }

    setOrderId(created.orderId);
    setPickupCode(created.pickupCode);
    if (settleNow) setPaidMethod(paymentMethod);
    setPhase(settleNow ? "paid" : "registered");
  };

  const handleGenerate = async () => {
    setError("");
    if (!validateSale()) return;

    setIsSubmitting(true);

    const created = await createReceptionOrder(buildOrderInput(false));

    if (!created.ok) {
      setIsSubmitting(false);
      setError(created.error);
      return;
    }

    setOrderId(created.orderId);
    setPhase("paying");

    const pix = await generatePixOrder(created.orderId);
    setIsSubmitting(false);

    if (!pix.ok) {
      setError(
        `Pedido criado, mas falhou ao gerar o Pix: ${pix.error}. Você pode confirmar manualmente ao receber.`,
      );
    } else {
      setQrCodeBase64(pix.qrCodeBase64);
      setDigitableLine(pix.digitableLine);
      setTicketUrl(pix.ticketUrl ?? null);
      setStatus(pix.status ?? "PENDING");
    }

    startPolling(created.orderId);
  };

  // Pagamento recebido por fora (maquininha avulsa, Pix direto, dinheiro).
  // O servidor tira da Point qualquer cobrança ainda aberta antes de fechar.
  const handleMarkPaid = async (method: ManualMethod) => {
    if (!orderId) return;
    setIsConfirming(true);
    setError("");
    const result = await confirmInPersonPayment({
      orderId,
      method,
      // No balcão o cliente leva na hora; no quarto segue o fluxo de entrega.
      complete: deliveryMethod === "MOTEL_PICKUP",
    });
    setIsConfirming(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (pollRef.current) clearInterval(pollRef.current);
    setPickupCode(result.pickupCode ?? null);
    setPaidMethod(method);
    setPhase("paid");
  };

  // Pix na tela que o cliente prefere pagar na maquininha: o QR é cancelado.
  const handleSwitchToPoint = async () => {
    if (!orderId) return;
    if (pollRef.current) clearInterval(pollRef.current);
    setPointState("waiting");
    setPhase("point");
    await sendToPoint(orderId);
  };

  // Cancelar a venda tira a cobrança da maquininha e cancela o pedido.
  const handleCancelPointSale = async () => {
    if (!orderId) {
      resetSale();
      return;
    }
    if (pollRef.current) clearInterval(pollRef.current);
    setIsConfirming(true);
    setError("");
    const result = await cancelPointPayment({ orderId, cancelOrder: true });
    setIsConfirming(false);
    if (!result.ok) {
      setError(result.error);
      // Pode ter sido pago no meio do cancelamento: confere de novo.
      startPointPolling(orderId);
      return;
    }
    resetSale();
  };

  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const scrollToOrder = () => {
    orderRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    orderHeadingRef.current?.focus({ preventScroll: true });
  };

  const errorBox = error ? (
    <p role="alert" className="rounded-xl bg-danger-surface p-3 text-sm text-danger">
      {error}
    </p>
  ) : null;

  // ---- PAID ----
  if (phase === "paid") {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-card bg-surface p-6 text-center shadow-paper sm:p-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-surface">
          <CheckCircle2 className="size-9 text-success" aria-hidden />
        </div>
        <h3 className="font-display text-2xl text-success">Pagamento confirmado</h3>
        {paidMethod && PAID_METHOD_LABELS[paidMethod] && (
          <p className="text-sm font-medium text-foreground">
            {formatCents(totalCents)} — {PAID_METHOD_LABELS[paidMethod]}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {deliveryMethod === "ROOM_DELIVERY"
            ? `Prepare o pedido e leve ao quarto ${roomNumber.trim()}.`
            : "Pode entregar o pedido ao cliente."}
        </p>
        {pickupCode && (
          <div className="rounded-2xl bg-success-surface p-3">
            <p className="text-xs text-muted-foreground">Código de retirada</p>
            <p className="font-mono text-2xl font-bold tracking-widest text-foreground">
              {pickupCode}
            </p>
          </div>
        )}
        <Button size="lg" className="w-full" onClick={resetSale}>
          Nova venda
        </Button>
      </div>
    );
  }

  // ---- REGISTERED (cobrar na entrega) ----
  if (phase === "registered") {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-card bg-surface p-6 text-center shadow-paper sm:p-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-warning-surface">
          <HandCoins className="size-9 text-warning" aria-hidden />
        </div>
        <h3 className="font-display text-2xl text-foreground">
          Pedido registrado — quarto {roomNumber.trim()}
        </h3>
        <div className="rounded-2xl bg-warning-surface p-3">
          <p className="text-xs text-muted-foreground">Cobrar na entrega</p>
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {formatCents(totalCents)}
          </p>
          <p className="text-xs text-muted-foreground">
            {paymentMethod === "POINT"
              ? "Na maquininha — cartão ou Pix"
              : describeInPersonPayment(paymentMethod, cashChangeCents)}
          </p>
          {changeDueCents && (
            <p className="mt-1 text-sm font-medium text-warning">
              Levar {formatCents(changeDueCents)} de troco
            </p>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {paymentMethod === "POINT"
            ? "Na porta do quarto, toque em Cobrar na maquininha em Pedidos → A cobrar."
            : "Ao entregar, confirme o recebimento em Pedidos → A cobrar."}
        </p>
        <Button size="lg" className="w-full" onClick={resetSale}>
          Nova venda
        </Button>
      </div>
    );
  }

  /** Recebido por fora: cartão / Pix / dinheiro, em 3 colunas que cabem em 320. */
  const manualButtons = (methods: ManualMethod[]) => (
    <div className={cn("grid gap-2", methods.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {methods.map((method) => {
        const Icon = MANUAL_ICON[method];
        return (
          <Button
            key={method}
            type="button"
            variant="secondary"
            className="h-auto min-h-14 flex-col gap-1 whitespace-normal px-2 py-2 text-sm leading-tight has-[>svg]:px-2"
            onClick={() => handleMarkPaid(method)}
            disabled={isConfirming}
          >
            <Icon aria-hidden />
            {isConfirming ? "..." : MANUAL_LABEL[method]}
          </Button>
        );
      })}
    </div>
  );

  // ---- POINT (aguardando na maquininha) ----
  if (phase === "point") {
    const stateMessage = POINT_STATE_MESSAGES[pointState];
    const canRetry =
      !isSubmitting &&
      (pointState === "failed" ||
        pointState === "canceled" ||
        pointState === "expired" ||
        pointState === "unknown");

    return (
      <div className="mx-auto max-w-md space-y-4">
        <div className="rounded-card bg-surface p-6 text-center shadow-paper">
          <p className="text-sm text-muted-foreground">Cobrar na maquininha</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-brand">
            {formatCents(totalCents)}
          </p>

          {isSubmitting ? (
            <div className="flex flex-col items-center gap-3 py-8" role="status">
              <Loader2 className="size-6 animate-spin text-brand" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Enviando para a maquininha...
              </p>
            </div>
          ) : stateMessage ? (
            <div
              role="alert"
              className="mt-4 flex flex-col items-center gap-2 rounded-2xl bg-warning-surface p-4 text-warning"
            >
              <AlertTriangle className="size-6" aria-hidden />
              <p className="text-sm font-medium">{stateMessage}</p>
            </div>
          ) : pointState === "waiting" ? (
            <div className="flex flex-col items-center gap-3 py-8" role="status">
              <Smartphone className="size-10 text-brand" aria-hidden />
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="relative flex size-2" aria-hidden>
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-pastel-sage opacity-75 motion-reduce:animate-none" />
                  <span className="relative inline-flex size-2 rounded-full bg-pastel-sage" />
                </span>
                Aguardando o cliente pagar na maquininha
              </div>
              <p className="text-xs text-muted-foreground">
                Cartão ou Pix pelo QR na tela da Point. Se a cobrança não
                aparecer, toque em Atualizar na maquininha.
              </p>
            </div>
          ) : null}

          {canRetry && orderId && (
            <Button
              type="button"
              className="mt-4 w-full"
              onClick={() => sendToPoint(orderId)}
            >
              Enviar de novo para a maquininha
            </Button>
          )}
        </div>

        {errorBox}

        <div className="space-y-2">
          <p className="pt-1 text-center text-xs text-muted-foreground">
            Maquininha fora do ar ou cliente pagou de outro jeito?
          </p>
          {manualButtons(["CARD", "PIX", "CASH"])}
          <Button
            type="button"
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={handleCancelPointSale}
            disabled={isConfirming}
          >
            Cancelar venda
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          O status atualiza sozinho a cada 3 segundos.
        </p>
      </div>
    );
  }

  // ---- PAYING ----
  if (phase === "paying") {
    return (
      <div className="mx-auto max-w-md space-y-4">
        {isSubmitting ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 rounded-card bg-surface py-12 shadow-paper"
          >
            <Loader2 className="size-6 animate-spin text-brand" aria-hidden />
            <p className="text-sm text-muted-foreground">Gerando QR Code...</p>
          </div>
        ) : qrCodeBase64 || digitableLine ? (
          // Só o visual vem do kit; a geração e a consulta do Pix são as mesmas.
          <PixPayment
            layout="counter"
            status="waiting"
            amountCents={totalCents}
            qrCodeBase64={qrCodeBase64 ?? undefined}
            copyPasteCode={digitableLine ?? undefined}
            summary={
              deliveryMethod === "ROOM_DELIVERY" && roomNumber.trim()
                ? `Venda na recepção · quarto ${roomNumber.trim()}`
                : "Venda na recepção"
            }
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-card bg-surface p-6 text-center shadow-paper">
            <p className="text-sm text-muted-foreground">
              Aguardando pagamento —{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {formatCents(totalCents)}
              </span>
            </p>
            {ticketUrl ? (
              <Button asChild size="lg" className="w-full">
                <a href={ticketUrl} target="_blank" rel="noopener noreferrer">
                  Abrir Pix
                </a>
              </Button>
            ) : (
              <div className="flex flex-col items-center gap-2 py-4 text-muted-foreground">
                <QrCode className="size-8" aria-hidden />
                <p className="text-sm">QR não disponível — use copia e cola.</p>
              </div>
            )}
          </div>
        )}

        {errorBox}

        <div className="space-y-2">
          {pointEnabled && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleSwitchToPoint}
              disabled={isConfirming || isSubmitting}
            >
              <Smartphone aria-hidden />
              Cobrar na maquininha
            </Button>
          )}
          <p className="pt-1 text-center text-xs text-muted-foreground">
            Cliente pagou de outro jeito?
          </p>
          {manualButtons(["CARD", "CASH"])}
          <Button
            type="button"
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={resetSale}
          >
            Cancelar venda
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          O status atualiza sozinho a cada 3 segundos.
        </p>
      </div>
    );
  }

  // ---- BUILDING ----
  const paymentOptions = pointEnabled
    ? ([
        { method: "POINT", label: "Maquininha", icon: Smartphone },
        { method: "PIX", label: "Pix na tela", icon: QrCode },
        { method: "CASH", label: "Dinheiro", icon: Banknote },
      ] as const)
    : ([
        { method: "CARD", label: "Cartão", icon: CreditCard },
        { method: "CASH", label: "Dinheiro", icon: Banknote },
        { method: "PIX", label: "Pix", icon: QrCode },
      ] as const);

  const optionClass = (selected: boolean) =>
    cn(
      "flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-sm font-medium transition-colors",
      "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
      selected
        ? "border-brand bg-primary/30 text-brand ring-1 ring-brand"
        : "border-border bg-surface-raised text-foreground hover:border-border-strong",
    );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      {/* Catálogo */}
      <section aria-label="Produtos" className="min-w-0 space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar produto"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar produto..."
            className="h-11 rounded-xl pl-9"
          />
        </div>

        {/* No celular a grade rola com a página (sem rolagem aninhada); no
            desktop, ao lado do pedido, ela rola por dentro. */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:max-h-[70vh] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {filteredProducts.map((product) => {
            const available =
              product.in_stock &&
              (product.variants.length > 0 || product.stock_quantity > 0);
            const hasVariants = product.variants.length > 0;
            return (
              <button
                key={product.id}
                type="button"
                disabled={!available}
                aria-haspopup={hasVariants ? "dialog" : undefined}
                onClick={() => handleProductClick(product)}
                className="flex min-h-16 min-w-0 flex-col rounded-2xl border border-border bg-surface-raised p-3 text-left transition-colors hover:border-brand/50 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="line-clamp-2 text-sm font-medium text-foreground">
                  {product.name}
                </span>
                <span className="mt-1 text-xs text-muted-foreground">
                  {hasVariants ? "a partir de " : ""}
                  <span className="font-semibold tabular-nums text-brand">
                    {formatCents(
                      hasVariants
                        ? Math.min(...product.variants.map((v) => v.price_cents))
                        : product.price_cents,
                    )}
                  </span>
                </span>
                {hasVariants && (
                  <span className="mt-0.5 text-xs text-muted-foreground">
                    {product.variants.length} opções
                  </span>
                )}
                {!available && (
                  <span className="mt-0.5 text-xs text-muted-foreground">
                    esgotado
                  </span>
                )}
              </button>
            );
          })}
          {filteredProducts.length === 0 && (
            <p className="col-span-full py-8 text-center text-sm text-muted-foreground">
              Nenhum produto encontrado.
            </p>
          )}
        </div>
      </section>

      {/* Pedido */}
      <section
        ref={orderRef}
        aria-labelledby="pos-order-title"
        className="min-w-0 scroll-mt-32 space-y-4 rounded-card border border-border bg-card p-4"
      >
        <h3
          id="pos-order-title"
          ref={orderHeadingRef}
          tabIndex={-1}
          className="text-base font-semibold outline-none"
        >
          Pedido
        </h3>

        {cart.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Toque nos produtos para adicionar.
          </p>
        ) : (
          <ul aria-label="Itens do pedido" className="space-y-2">
            {cart.map((line) => {
              const nameId = `pos-line-${line.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
              const fullName = line.variantLabel
                ? `${line.productName} (${line.variantLabel})`
                : line.productName;
              return (
                <li
                  key={line.key}
                  aria-labelledby={nameId}
                  className="space-y-2 rounded-xl border border-border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p id={nameId} className="text-sm font-medium">
                        <span className="block truncate">{line.productName}</span>
                        {line.variantLabel && (
                          <span className="block truncate text-xs font-normal text-muted-foreground">
                            {line.variantLabel}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatCents(line.unitPriceCents)} cada
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatCents(line.unitPriceCents * line.quantity)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {/* min 0: o "−" na quantidade 1 tira a linha, como antes. */}
                    <QuantityStepper
                      value={line.quantity}
                      min={0}
                      max={Math.max(line.maxStock, 1)}
                      onChange={(next) => changeQty(line.key, next - line.quantity)}
                      itemName={fullName}
                      decreaseLabel={`Diminuir quantidade de ${fullName}`}
                      increaseLabel={`Aumentar quantidade de ${fullName}`}
                    />
                    <IconButton
                      aria-label={`Remover ${fullName}`}
                      className="text-danger hover:bg-danger-surface hover:text-danger"
                      onClick={() => removeLine(line.key)}
                    >
                      <Trash2 aria-hidden />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Entrega */}
        <div className="space-y-2 border-t border-border pt-3">
          <p id="pos-delivery-label" className="text-xs font-medium text-muted-foreground">
            Entrega
          </p>
          <div role="group" aria-labelledby="pos-delivery-label" className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={deliveryMethod === "MOTEL_PICKUP"}
              onClick={() => setDeliveryMethod("MOTEL_PICKUP")}
              className={optionClass(deliveryMethod === "MOTEL_PICKUP")}
            >
              <Store className="size-4 shrink-0" aria-hidden /> Recepção
            </button>
            <button
              type="button"
              aria-pressed={deliveryMethod === "ROOM_DELIVERY"}
              onClick={() => setDeliveryMethod("ROOM_DELIVERY")}
              className={optionClass(deliveryMethod === "ROOM_DELIVERY")}
            >
              <BedDouble className="size-4 shrink-0" aria-hidden /> Quarto
            </button>
          </div>
          {deliveryMethod === "ROOM_DELIVERY" && (
            <LabeledField label="Número do quarto">
              <Input
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                inputMode="numeric"
                placeholder="Ex.: 21"
                className="h-11 rounded-xl"
              />
            </LabeledField>
          )}
          <LabeledField label="Nome do cliente" optional>
            <Input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Ex.: Ana"
              autoComplete="off"
              className="h-11 rounded-xl"
            />
          </LabeledField>
        </div>

        {/* Pagamento */}
        <div className="space-y-2 border-t border-border pt-3">
          <p id="pos-payment-label" className="text-xs font-medium text-muted-foreground">
            Pagamento
          </p>
          <div role="group" aria-labelledby="pos-payment-label" className="grid grid-cols-3 gap-2">
            {paymentOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.method}
                  type="button"
                  aria-pressed={paymentMethod === option.method}
                  onClick={() => setPaymentMethod(option.method)}
                  className={cn(
                    optionClass(paymentMethod === option.method),
                    "flex-col gap-1 text-center leading-tight sm:flex-row sm:gap-1.5",
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden /> {option.label}
                </button>
              );
            })}
          </div>
          {paymentMethod === "CASH" && (
            <LabeledField
              label="Troco para quanto?"
              optional
              hint={changeDueCents ? `Troco: ${formatCents(changeDueCents)}` : undefined}
            >
              <Input
                value={cashChangeFor}
                onChange={(e) => setCashChangeFor(e.target.value)}
                inputMode="decimal"
                placeholder="Ex.: 50,00"
                className="h-11 rounded-xl"
              />
            </LabeledField>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3 text-lg font-semibold">
          <span>Total</span>
          <span className="tabular-nums text-brand">{formatCents(totalCents)}</span>
        </div>

        {errorBox}

        {paymentMethod === "PIX" ? (
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={handleGenerate}
            disabled={isSubmitting || cart.length === 0}
          >
            {isSubmitting ? "Gerando..." : "Gerar cobrança Pix"}
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            className="h-auto min-h-12 w-full whitespace-normal py-2 text-center leading-snug"
            onClick={handleInPersonSale}
            disabled={isSubmitting || cart.length === 0}
          >
            {isSubmitting
              ? "Registrando..."
              : deliveryMethod === "ROOM_DELIVERY"
                ? "Registrar pedido — cobrar na entrega"
                : paymentMethod === "POINT"
                  ? `Cobrar ${formatCents(totalCents)} na maquininha`
                  : `Recebi ${formatCents(totalCents)} — finalizar venda`}
          </Button>
        )}
      </section>

      {/* Atalho no celular: com a grade longa, o pedido fica lá embaixo. */}
      {cart.length > 0 && (
        <div className="sticky bottom-0 z-30 -mx-4 border-t border-border bg-background/95 px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] backdrop-blur lg:hidden">
          <Button
            type="button"
            variant="secondary"
            className="w-full justify-between"
            onClick={scrollToOrder}
            data-testid="pos-review-bar"
          >
            <span>
              Revisar pedido · {itemCount} {itemCount === 1 ? "item" : "itens"}
            </span>
            <span className="tabular-nums">{formatCents(totalCents)}</span>
          </Button>
        </div>
      )}

      {/* Seletor de opção (variante): bottom sheet no celular, dialog no desktop */}
      <ResponsiveSheet
        open={variantPicker !== null}
        onOpenChange={(open) => {
          if (!open) setVariantPicker(null);
        }}
        title={variantPicker?.name ?? "Escolha a opção"}
        description="Escolha a opção:"
        size="sm"
        data-testid="pos-variant-picker"
      >
        <ul className="space-y-2 pb-1">
          {variantPicker?.variants.map((variant) => {
            const available = variant.in_stock && variant.stock_quantity > 0;
            return (
              <li key={variant.id}>
                <button
                  type="button"
                  disabled={!available}
                  onClick={() => {
                    addLine(variantPicker, variant);
                    setVariantPicker(null);
                  }}
                  className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface-raised p-3 text-left text-sm transition-colors hover:border-brand/50 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="min-w-0">
                    {variant.label}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {available ? `${variant.stock_quantity} un.` : "esgotado"}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-brand">
                    {formatCents(variant.price_cents)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </ResponsiveSheet>
    </div>
  );
}
