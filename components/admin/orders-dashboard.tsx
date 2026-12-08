"use client";

import { formatCents } from "@/lib/money";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  Package,
  CheckCircle,
  ArrowRight,
  Bell,
  BellOff,
  Search,
  Trash2,
  CreditCard,
  Banknote,
  HandCoins,
  Loader2,
  MapPin,
  QrCode,
  Smartphone,
  Undo2,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { LabeledField } from "@/components/ui/labeled-field";
import { EmptyState } from "@/components/ui/empty-state";
import { OrderStatusBadge, StatusBadge } from "@/components/ui/status-badge";
import { getOrderStatus } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { createClient } from "@/lib/supabase/client";
import {
  updateOrderStatus,
  completeOrderByPickupCode,
  deleteOrderByAdmin,
  refundOrder,
} from "@/lib/actions/orders";
import {
  checkPointPayment,
  confirmInPersonPayment,
  startPointPayment,
} from "@/lib/actions/reception";
import {
  cashChangeDueCents,
  describeInPersonPayment,
  PAYMENT_METHOD_LABELS,
} from "@/lib/payment-labels";
import type { OrderStatus } from "@/lib/supabase/database.types";
import { OrderItemsButton } from "@/components/admin/order-items-modal";
import {
  isAudioUnlocked,
  playNotificationSound,
  primeAudio,
} from "@/lib/sound";
import { ADMIN_ORDER_COLUMNS, ADMIN_ORDER_LIMIT } from "@/lib/admin-orders";

type Order = {
  id: string;
  customer_name: string;
  customer_email: string | null;
  delivery_method: string;
  room_number: string | null;
  delivery_fee_cents?: number | null;
  delivery_cep?: string | null;
  delivery_street?: string | null;
  delivery_number?: string | null;
  delivery_complement?: string | null;
  delivery_neighborhood?: string | null;
  delivery_city?: string | null;
  delivery_state?: string | null;
  status: OrderStatus;
  payment_method?: string | null;
  cash_change_for_cents?: number | null;
  channel?: string | null;
  total_cents: number;
  pickup_code: string | null;
  mercadopago_order_id?: string | null;
  created_at: string;
  updated_at: string;
};

// Pago pelo Mercado Pago (Pix online ou maquininha): dá para estornar pela API.
// Se foi confirmado à mão, o servidor recusa e orienta a devolver no balcão.
function isRefundable(order: Order): boolean {
  return (
    Boolean(order.mercadopago_order_id) &&
    ["PAID", "PREPARING", "READY_FOR_PICKUP", "COMPLETED"].includes(
      order.status,
    ) &&
    order.payment_method !== "CASH"
  );
}

// Pedido "pagar na entrega" (cartão/dinheiro) que ainda não foi cobrado.
function isAwaitingInPersonPayment(order: Order): boolean {
  return (
    order.status === "PENDING" &&
    (order.payment_method === "CARD" || order.payment_method === "CASH")
  );
}

/**
 * Pix do site ainda não pago, em pedido dentro do motel: o hóspede pode acabar
 * pagando na maquininha (cartão ou Pix avulso), e a equipe confirma por aqui.
 */
function isUnpaidPixAtMotel(order: Order): boolean {
  return (
    order.status === "PENDING" &&
    order.payment_method === "PIX" &&
    order.delivery_method !== "HOME_DELIVERY"
  );
}

type SettleMethod = "CARD" | "CASH" | "PIX";

const SETTLE_COPY: Record<SettleMethod, { how: string; toast: string }> = {
  CARD: { how: "no cartão", toast: "Pago no cartão — pedido finalizado" },
  CASH: { how: "em dinheiro", toast: "Pago em dinheiro — pedido finalizado" },
  PIX: {
    how: "no Pix (maquininha)",
    toast: "Pago no Pix — pedido finalizado",
  },
};

/**
 * Pedido que a equipe precisa atender agora: Pix que acabou de ser pago
 * (o webhook passa de PENDING para PAID) ou "pagar na entrega" recém-criado
 * pelo site. Pedido lançado pela própria recepção não toca.
 */
function needsAttention(order: Order, previous: Order | undefined): boolean {
  if (previous) {
    return previous.status !== "PAID" && order.status === "PAID";
  }
  return (
    order.status === "PAID" ||
    (isAwaitingInPersonPayment(order) && order.channel !== "RECEPTION")
  );
}

function paymentSummary(order: Order): string {
  const method = order.payment_method ?? "PIX";
  if (method === "PIX") return PAYMENT_METHOD_LABELS.PIX;
  const label = describeInPersonPayment(method, order.cash_change_for_cents);
  const change = cashChangeDueCents(
    order.cash_change_for_cents,
    order.total_cents,
  );
  if (method === "CASH" && change && order.status === "PENDING") {
    return `${label} (levar ${formatCents(change)} de troco)`;
  }
  return label;
}

function deliveryShortLabel(order: Order): string {
  if (order.delivery_method === "MOTEL_PICKUP") return "Portaria";
  if (order.delivery_method === "HOME_DELIVERY") return "Domicílio";
  return `Quarto ${order.room_number ?? ""}`.trim();
}

function formatFullAddress(order: Order): string | null {
  if (order.delivery_method !== "HOME_DELIVERY") return null;
  const line1 = [order.delivery_street, order.delivery_number]
    .filter(Boolean)
    .join(", ");
  const withComplement = order.delivery_complement
    ? `${line1} - ${order.delivery_complement}`
    : line1;
  const line2 = [
    order.delivery_neighborhood,
    [order.delivery_city, order.delivery_state].filter(Boolean).join("/"),
  ]
    .filter(Boolean)
    .join(", ");
  const cep = order.delivery_cep ? `CEP ${order.delivery_cep}` : "";
  return [withComplement, line2, cep].filter(Boolean).join(" — ");
}

/**
 * Selo de status do card. O rótulo e o tom vêm de lib/order-status (público
 * "admin"); só dois casos da operação ganham rótulo próprio: "a cobrar"
 * (PENDING com pagamento presencial) e "pronto p/ entrega" (quarto/domicílio).
 */
function OrderCardStatus({
  order,
  awaitingInPerson,
  isRoomDelivery,
}: {
  order: Order;
  awaitingInPerson: boolean;
  isRoomDelivery: boolean;
}) {
  if (awaitingInPerson) {
    return (
      <StatusBadge
        tone="warning"
        data-status="TO_COLLECT"
        icon={<HandCoins aria-hidden />}
      >
        {order.delivery_method === "ROOM_DELIVERY"
          ? "A cobrar na entrega"
          : "A cobrar na retirada"}
      </StatusBadge>
    );
  }
  if (order.status === "READY_FOR_PICKUP" && isRoomDelivery) {
    const meta = getOrderStatus(order.status, "admin");
    return (
      <StatusBadge tone={meta.tone} data-status={meta.status} dot>
        Pronto p/ Entrega
      </StatusBadge>
    );
  }
  return <OrderStatusBadge status={order.status} audience="admin" dot />;
}

const FILTERS = [
  "ALL",
  "TO_COLLECT",
  "PAID",
  "PREPARING",
  "READY_FOR_PICKUP",
  "COMPLETED",
] as const;

/** Contadores do topo: tons do kit, sem cor crua. */
const STAT_TONE = {
  warning: "bg-warning-surface text-warning",
  info: "bg-info-surface text-info",
  brand: "bg-primary/45 text-brand dark:bg-pastel-rose",
  success: "bg-success-surface text-success",
  neutral: "bg-muted-surface text-muted-foreground",
} as const;

// Ação pendente de confirmação. `status` cobre tanto avanços normais quanto o
// cancelamento (status === "CANCELLED"); `delete` remove o pedido em definitivo.
type ConfirmAction =
  | { kind: "status"; orderId: string; newStatus: OrderStatus }
  | { kind: "delete"; orderId: string }
  | { kind: "settle"; orderId: string; method: SettleMethod }
  | { kind: "refund"; orderId: string; restock: boolean };

// "A cobrar" não é um status do banco: são os PENDING com pagamento presencial.
type OrderFilter = OrderStatus | "ALL" | "TO_COLLECT";

interface OrdersDashboardProps {
  initialOrders: Order[];
  isAdmin: boolean;
  pointEnabled: boolean;
}

export function OrdersDashboard({
  initialOrders,
  isAdmin,
  pointEnabled,
}: OrdersDashboardProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [pickupCodeInput, setPickupCodeInput] = useState("");
  const [completionError, setCompletionError] = useState("");
  const [completionSuccess, setCompletionSuccess] = useState("");
  const [loadingActions, setLoadingActions] = useState<Set<string>>(new Set());
  const [newOrderAlert, setNewOrderAlert] = useState(false);
  const [filter, setFilter] = useState<OrderFilter>("ALL");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  // Pedidos com cobrança aberta na maquininha (consultados até fechar).
  const [pointCharging, setPointCharging] = useState<Set<string>>(new Set());
  const pointPollsRef = useRef<Map<string, ReturnType<typeof setInterval>>>(
    new Map(),
  );

  useEffect(() => {
    const polls = pointPollsRef.current;
    return () => polls.forEach((timer) => clearInterval(timer));
  }, []);

  const [soundBlocked, setSoundBlocked] = useState(false);
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const unseenRef = useRef(0);
  const baseTitleRef = useRef("");

  // Alerta visual + som quando chega pedido que pede ação. Com a aba em
  // segundo plano, o título passa a contar os pedidos novos até ela voltar.
  // O push (celular/desktop) é enviado separadamente pelo servidor.
  const notifyNewOrders = useCallback((count: number) => {
    if (count <= 0) return;
    setNewOrderAlert(true);
    playNotificationSound();
    if (document.hidden) {
      unseenRef.current += count;
      document.title = `(${unseenRef.current}) Novo pedido • ${baseTitleRef.current}`;
    }
  }, []);

  // O navegador só libera som depois de um clique/toque na página. Ao
  // recarregar o painel o áudio volta bloqueado, então qualquer gesto serve.
  useEffect(() => {
    setSoundBlocked(!isAudioUnlocked());
    const unlock = () => {
      void primeAudio().then((ok) => {
        setSoundBlocked(!ok);
        if (ok) {
          window.removeEventListener("pointerdown", unlock);
          window.removeEventListener("keydown", unlock);
        }
      });
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Real-time subscription
  useEffect(() => {
    baseTitleRef.current = document.title;
    const supabase = createClient();
    let resyncTimer: ReturnType<typeof setTimeout> | null = null;
    let disconnected = false;

    // Recarrega a lista do banco. Cobre o que o realtime perdeu enquanto a
    // aba estava em segundo plano ou a conexão caiu, e toca para o que chegou.
    const resync = async () => {
      const { data, error } = await supabase
        .from("orders")
        .select(ADMIN_ORDER_COLUMNS)
        .order("created_at", { ascending: false })
        .limit(ADMIN_ORDER_LIMIT);
      if (error || !data) return;
      const fresh = data as Order[];
      const known = new Map(ordersRef.current.map((o) => [o.id, o]));
      const missed = fresh.filter((o) =>
        needsAttention(o, known.get(o.id)),
      ).length;
      setOrders(fresh);
      notifyNewOrders(missed);
    };

    const scheduleResync = () => {
      if (resyncTimer) clearTimeout(resyncTimer);
      resyncTimer = setTimeout(() => void resync(), 500);
    };

    const channel = supabase
      .channel("orders-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const newOrder = payload.new as Order;
            setOrders((prev) => [
              newOrder,
              ...prev.filter((o) => o.id !== newOrder.id),
            ]);
            if (needsAttention(newOrder, undefined)) notifyNewOrders(1);
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as Order;
            const previous = ordersRef.current.find((o) => o.id === updated.id);
            setOrders((prev) =>
              prev.map((o) => (o.id === updated.id ? updated : o)),
            );
            if (previous && needsAttention(updated, previous)) {
              notifyNewOrders(1);
            }
          } else if (payload.eventType === "DELETE") {
            const deleted = payload.old as { id: string };
            setOrders((prev) => prev.filter((o) => o.id !== deleted.id));
          }
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          // Reconectou depois de uma queda: busca o que passou nesse meio.
          if (disconnected) scheduleResync();
          disconnected = false;
        } else {
          disconnected = true;
        }
      });

    const onVisibility = () => {
      if (document.hidden) return;
      unseenRef.current = 0;
      document.title = baseTitleRef.current;
      scheduleResync();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (resyncTimer) clearTimeout(resyncTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.title = baseTitleRef.current;
      supabase.removeChannel(channel);
    };
  }, [notifyNewOrders]);

  const setLoading = useCallback((id: string, loading: boolean) => {
    setLoadingActions((prev) => {
      const next = new Set(prev);
      if (loading) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const handleStatusUpdate = async (orderId: string, newStatus: string) => {
    setLoading(orderId, true);

    // Optimistic update so UI reflects immediately
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: newStatus as OrderStatus, updated_at: new Date().toISOString() }
          : o,
      ),
    );

    const result = await updateOrderStatus({ id: orderId, status: newStatus });
    if (!result.ok) {
      // Revert optimistic update
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: orders.find((x) => x.id === orderId)?.status ?? o.status } : o)),
      );
      toast.error("Não foi possível atualizar o pedido", {
        description: result.error,
      });
    }

    setLoading(orderId, false);
  };

  const handleCompleteByCode = async () => {
    setCompletionError("");
    setCompletionSuccess("");

    if (!pickupCodeInput.trim()) {
      setCompletionError("Digite o código de retirada");
      return;
    }

    const result = await completeOrderByPickupCode(pickupCodeInput.trim());
    if (!result.ok) {
      setCompletionError(result.error);
    } else {
      setCompletionSuccess(
        `Pedido ${result.orderId?.slice(0, 8)} finalizado com sucesso!`,
      );
      setPickupCodeInput("");
      setTimeout(() => setCompletionSuccess(""), 5000);
    }
  };

  const stopPointPoll = (orderId: string) => {
    const timer = pointPollsRef.current.get(orderId);
    if (timer) clearInterval(timer);
    pointPollsRef.current.delete(orderId);
    setPointCharging((prev) => {
      const next = new Set(prev);
      next.delete(orderId);
      return next;
    });
  };

  // Manda a cobrança para a maquininha e consulta até o cliente pagar. O
  // realtime também traz a mudança quando o webhook fecha o pedido.
  const handleChargeOnPoint = async (orderId: string) => {
    setLoading(orderId, true);
    const result = await startPointPayment({ orderId });
    setLoading(orderId, false);
    if (!result.ok) {
      toast.error("Não foi possível cobrar na maquininha", {
        description: result.error,
      });
      return;
    }
    if (result.state === "paid") {
      toast.success("Pagamento já tinha entrado na maquininha");
      return;
    }
    toast.success("Cobrança enviada para a maquininha", {
      description: "Peça ao cliente para pagar com cartão ou Pix na Point.",
    });

    stopPointPoll(orderId);
    setPointCharging((prev) => new Set(prev).add(orderId));
    const startedAt = Date.now();
    const timer = setInterval(async () => {
      // A cobrança expira em 10 min no Mercado Pago.
      if (Date.now() - startedAt > 11 * 60_000) {
        stopPointPoll(orderId);
        return;
      }
      const check = await checkPointPayment({ orderId });
      if (!check.ok) return;
      if (check.state === "paid") {
        stopPointPoll(orderId);
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: (check.orderStatus as OrderStatus) ?? o.status,
                  payment_method: check.paymentMethod ?? o.payment_method,
                }
              : o,
          ),
        );
        toast.success(
          check.paymentMethod === "PIX"
            ? "Pago no Pix pela maquininha — pedido finalizado"
            : "Pago no cartão pela maquininha — pedido finalizado",
        );
      } else if (
        check.state !== "waiting" &&
        check.state !== "action_required"
      ) {
        stopPointPoll(orderId);
        toast.error("A cobrança na maquininha não foi paga", {
          description:
            check.state === "failed"
              ? "Pagamento recusado. Tente de novo ou receba de outro jeito."
              : "Cobrança cancelada ou expirada. Envie de novo se precisar.",
        });
      }
    }, 3000);
    pointPollsRef.current.set(orderId, timer);
  };

  const handleSettle = async (orderId: string, method: SettleMethod) => {
    setLoading(orderId, true);
    stopPointPoll(orderId);
    const result = await confirmInPersonPayment({
      orderId,
      method,
      complete: true,
    });
    if (!result.ok) {
      toast.error("Não foi possível confirmar o pagamento", {
        description: result.error,
      });
    } else {
      // O realtime também atualiza; aqui só evita o atraso na tela.
      const now = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: result.status,
                payment_method: method,
                updated_at: now,
              }
            : o,
        ),
      );
      toast.success(SETTLE_COPY[method].toast);
    }
    setLoading(orderId, false);
  };

  const handleRefund = async (orderId: string, restock: boolean) => {
    setLoading(orderId, true);
    const result = await refundOrder({ id: orderId, restock });
    if (!result.ok) {
      toast.error("Estorno não concluído", { description: result.error });
    } else {
      const now = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: "CANCELLED", updated_at: now }
            : o,
        ),
      );
      toast.success("Estorno feito no Mercado Pago", {
        description: result.restocked
          ? "Pedido cancelado e itens devolvidos ao estoque."
          : "Pedido cancelado. O estoque não foi alterado.",
      });
    }
    setLoading(orderId, false);
  };

  const handleDelete = async (orderId: string) => {
    setLoading(orderId, true);
    await deleteOrderByAdmin({ id: orderId });
    setLoading(orderId, false);
  };

  // Executa a ação pendente depois que o admin confirma no modal.
  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    if (action.kind === "delete") {
      await handleDelete(action.orderId);
    } else if (action.kind === "settle") {
      await handleSettle(action.orderId, action.method);
    } else if (action.kind === "refund") {
      await handleRefund(action.orderId, action.restock);
    } else {
      await handleStatusUpdate(action.orderId, action.newStatus);
    }
  };

  // Texto do modal conforme a ação. Cancelamento e exclusão recebem aviso
  // explícito de que NÃO há estorno automático no Mercado Pago.
  const confirmCopy = (() => {
    if (!confirmAction) return null;
    const order = orders.find((o) => o.id === confirmAction.orderId);
    const who = order?.customer_name ?? "o cliente";

    if (confirmAction.kind === "settle") {
      const total = order ? formatCents(order.total_cents) : "";
      const how = SETTLE_COPY[confirmAction.method].how;
      return {
        title: `Recebeu ${total} ${how}?`,
        description: `O pedido de ${who} será marcado como pago ${how} e finalizado, e o estoque dos produtos será baixado.`,
        confirmLabel: "Confirmar recebimento",
        destructive: false,
      };
    }

    if (confirmAction.kind === "refund") {
      const total = order ? formatCents(order.total_cents) : "";
      return {
        title: `Estornar ${total}?`,
        description: `O valor volta inteiro para ${who} pelo Mercado Pago (Pix ou cartão, como foi pago) e o pedido é cancelado. Não dá para desfazer.`,
        confirmLabel: "Estornar",
        destructive: true,
      };
    }

    if (confirmAction.kind === "delete") {
      return {
        title: "Excluir pedido?",
        description: `O pedido de ${who} será removido permanentemente do sistema. Esta ação não pode ser desfeita e não estorna o pagamento — use “Estornar” antes, se for o caso.`,
        confirmLabel: "Excluir pedido",
        destructive: true,
      };
    }

    if (
      confirmAction.newStatus === "CANCELLED" &&
      order &&
      isAwaitingInPersonPayment(order)
    ) {
      return {
        title: "Cancelar pedido?",
        description: `O pedido de ${who} ainda não foi pago nem saiu do estoque. Ele será marcado como Cancelado.`,
        confirmLabel: "Cancelar pedido",
        destructive: true,
      };
    }

    if (confirmAction.newStatus === "CANCELLED") {
      return {
        title: "Cancelar pedido?",
        description: `O pedido de ${who} será marcado como Cancelado. Atenção: isto NÃO estorna o pagamento nem devolve o estoque.${order && isRefundable(order) ? " Para devolver o dinheiro, use “Estornar”." : ""}`,
        confirmLabel: "Cancelar pedido",
        destructive: true,
      };
    }

    const statusLabel =
      getOrderStatus(confirmAction.newStatus, "admin").label;
    return {
      title: "Alterar status do pedido?",
      description: `O pedido de ${who} passará para "${statusLabel}". O cliente pode ser notificado por e-mail.`,
      confirmLabel: "Confirmar",
      destructive: false,
    };
  })();

  const toCollectCount = orders.filter(isAwaitingInPersonPayment).length;

  const filteredOrders =
    filter === "ALL"
      ? orders
      : filter === "TO_COLLECT"
        ? orders.filter(isAwaitingInPersonPayment)
        : orders.filter((o) => o.status === filter);

  const activeOrders = orders.filter(
    (o) => !["COMPLETED", "CANCELLED", "EXPIRED"].includes(o.status),
  );

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const stats = [
    { label: "A cobrar", value: toCollectCount, tone: "warning" },
    {
      label: "Pagos",
      value: orders.filter((o) => o.status === "PAID").length,
      tone: "info",
    },
    {
      label: "Preparando",
      value: orders.filter((o) => o.status === "PREPARING").length,
      tone: "brand",
    },
    {
      label: "Prontos",
      value: orders.filter((o) => o.status === "READY_FOR_PICKUP").length,
      tone: "success",
    },
    {
      label: "Finalizados",
      value: orders.filter((o) => o.status === "COMPLETED").length,
      tone: "neutral",
    },
  ] as const;

  return (
    <div className="space-y-5">
      {/* Contadores */}
      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={cn("min-w-0 rounded-2xl px-2.5 py-2.5 sm:px-3", STAT_TONE[stat.tone])}
          >
            <dd className="text-2xl font-semibold leading-8 tabular-nums">
              {stat.value}
            </dd>
            <dt className="truncate text-[11px] font-medium sm:text-xs">{stat.label}</dt>
          </div>
        ))}
      </dl>

      {soundBlocked && (
        <button
          type="button"
          onClick={() => void primeAudio().then((ok) => setSoundBlocked(!ok))}
          className="flex min-h-11 w-full items-center gap-2 rounded-2xl bg-warning-surface p-3 text-left text-sm text-warning outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BellOff className="size-4 shrink-0" aria-hidden />
          Som de novos pedidos bloqueado pelo navegador. Toque aqui (ou em
          qualquer lugar da página) para ativar.
        </button>
      )}

      {/* New order alert */}
      {newOrderAlert && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-info-surface p-3 pl-4"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Bell className="size-5 shrink-0 text-info" aria-hidden />
            <p className="text-sm font-medium text-info">
              Novo(s) pedido(s) recebido(s)!
            </p>
          </div>
          <Button variant="outline" onClick={() => setNewOrderAlert(false)}>
            Dispensar
          </Button>
        </div>
      )}

      {/* Finalizar por código */}
      <section
        aria-labelledby="pickup-code-title"
        className="space-y-3 rounded-2xl border border-border bg-card p-4"
      >
        <div className="space-y-1">
          <h3
            id="pickup-code-title"
            className="flex items-center gap-2 text-sm font-semibold"
          >
            <Search className="size-4" aria-hidden />
            Finalizar pedido por código
          </h3>
          <p className="text-xs text-muted-foreground">
            Para retiradas na portaria. Entregas no quarto são finalizadas
            direto no card do pedido, sem código.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <LabeledField label="Código de retirada" className="min-w-0 flex-1 sm:max-w-xs">
            <Input
              value={pickupCodeInput}
              onChange={(e) => setPickupCodeInput(e.target.value.toUpperCase())}
              placeholder="Ex: A3F7K2"
              className="h-11 font-mono uppercase tracking-widest"
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(e) => e.key === "Enter" && handleCompleteByCode()}
            />
          </LabeledField>
          <Button onClick={handleCompleteByCode} className="shrink-0">
            Finalizar
          </Button>
        </div>
        {completionError && (
          <p role="alert" className="text-sm text-danger">
            {completionError}
          </p>
        )}
        {completionSuccess && (
          <p role="status" className="text-sm text-success">
            {completionSuccess}
          </p>
        )}
      </section>

      {/* Filtros: fila que rola na horizontal */}
      <div
        role="group"
        aria-label="Filtrar pedidos"
        className="-mx-4 flex snap-x snap-proximity gap-2 overflow-x-auto overscroll-x-contain px-4 scroll-px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={filter === s}
            onClick={() => setFilter(s)}
            className={cn(
              "inline-flex h-11 shrink-0 snap-start items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
              "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              filter === s
                ? "bg-primary text-primary-foreground"
                : "bg-muted-surface text-muted-foreground hover:text-foreground",
            )}
          >
            {s === "ALL"
              ? `Todos (${orders.length})`
              : s === "TO_COLLECT"
                ? `A cobrar (${toCollectCount})`
                : `${getOrderStatus(s, "admin").label} (${orders.filter((o) => o.status === s).length})`}
          </button>
        ))}
      </div>

      {/* Lista de pedidos */}
      <div className="space-y-3">
        {filteredOrders.map((order) => {
          const isLoading = loadingActions.has(order.id);
          // Entrega no quarto e entrega a domicílio são "entregues" (sem
          // retirada por código); só a retirada na portaria usa o código.
          const isRoomDelivery =
            order.delivery_method === "ROOM_DELIVERY" ||
            order.delivery_method === "HOME_DELIVERY";
          const awaitingInPerson = isAwaitingInPersonPayment(order);
          const address = formatFullAddress(order);
          const titleId = `order-${order.id}-title`;

          return (
            <article
              key={order.id}
              aria-labelledby={titleId}
              className="space-y-3 rounded-2xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h4
                  id={titleId}
                  className="min-w-0 flex-1 truncate text-base font-semibold"
                >
                  {order.customer_name}
                </h4>
                <p className="shrink-0 text-base font-semibold tabular-nums text-brand">
                  {formatCents(order.total_cents)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <OrderCardStatus
                  order={order}
                  awaitingInPerson={awaitingInPerson}
                  isRoomDelivery={isRoomDelivery}
                />
                {order.pickup_code && (
                  <span className="rounded-md bg-muted-surface px-2 py-0.5 font-mono text-sm tracking-wider text-foreground">
                    <span className="sr-only">Código de retirada </span>
                    {order.pickup_code}
                  </span>
                )}
              </div>

              <div className="space-y-1 text-sm text-muted-foreground">
                <p>
                  {formatDate(order.created_at)} • {deliveryShortLabel(order)}
                </p>
                <p>
                  {paymentSummary(order)}
                  {order.channel === "RECEPTION"
                    ? " • lançado na recepção"
                    : ""}
                </p>
                {order.customer_email && (
                  <p className="break-all text-xs">{order.customer_email}</p>
                )}
                {address && (
                  <p className="flex gap-1.5 text-xs">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>{address}</span>
                  </p>
                )}
              </div>

              {/* Ações conforme o status (todas com 44px de altura) */}
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <OrderItemsButton
                  orderId={order.id}
                  customerName={order.customer_name}
                  totalCents={order.total_cents}
                />

                {/* Cobrar na maquininha integrada: confirma sozinho */}
                {pointEnabled &&
                  (awaitingInPerson || isUnpaidPixAtMotel(order)) && (
                    <Button
                      disabled={isLoading || pointCharging.has(order.id)}
                      onClick={() => handleChargeOnPoint(order.id)}
                      className="grow sm:grow-0"
                    >
                      {pointCharging.has(order.id) ? (
                        <Loader2 className="animate-spin" aria-hidden />
                      ) : (
                        <Smartphone aria-hidden />
                      )}
                      {pointCharging.has(order.id)
                        ? "Aguardando na maquininha"
                        : isLoading
                          ? "..."
                          : "Cobrar na maquininha"}
                    </Button>
                  )}

                {/* Pix do site pago por fora (maquininha avulsa ou cartão) */}
                {isUnpaidPixAtMotel(order) && (
                  <>
                    <Button
                      variant="secondary"
                      disabled={isLoading}
                      onClick={() =>
                        setConfirmAction({
                          kind: "settle",
                          orderId: order.id,
                          method: "PIX",
                        })
                      }
                      className="grow sm:grow-0"
                    >
                      <QrCode aria-hidden />
                      {isLoading ? "..." : "Recebi Pix na maquininha"}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={isLoading}
                      onClick={() =>
                        setConfirmAction({
                          kind: "settle",
                          orderId: order.id,
                          method: "CARD",
                        })
                      }
                      className="grow sm:grow-0"
                    >
                      <CreditCard aria-hidden />
                      {isLoading ? "..." : "Recebi no cartão"}
                    </Button>
                  </>
                )}

                {/* Pagar na entrega: a equipe cobra e entrega no mesmo momento */}
                {awaitingInPerson && (
                  <>
                    <Button
                      variant="secondary"
                      disabled={isLoading}
                      onClick={() =>
                        setConfirmAction({
                          kind: "settle",
                          orderId: order.id,
                          method: "CARD",
                        })
                      }
                      className="grow sm:grow-0"
                    >
                      <CreditCard aria-hidden />
                      {isLoading ? "..." : "Recebi no cartão"}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={isLoading}
                      onClick={() =>
                        setConfirmAction({
                          kind: "settle",
                          orderId: order.id,
                          method: "CASH",
                        })
                      }
                      className="grow sm:grow-0"
                    >
                      <Banknote aria-hidden />
                      {isLoading ? "..." : "Recebi em dinheiro"}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={isLoading}
                      onClick={() =>
                        setConfirmAction({
                          kind: "settle",
                          orderId: order.id,
                          method: "PIX",
                        })
                      }
                      className="grow sm:grow-0"
                    >
                      <QrCode aria-hidden />
                      {isLoading ? "..." : "Recebi no Pix"}
                    </Button>
                  </>
                )}

                {/* PAID → PREPARING */}
                {order.status === "PAID" && (
                  <Button
                    disabled={isLoading}
                    onClick={() =>
                      setConfirmAction({
                        kind: "status",
                        orderId: order.id,
                        newStatus: "PREPARING",
                      })
                    }
                    className="grow sm:grow-0"
                  >
                    {isLoading ? "..." : "Iniciar Preparo"}
                    <ArrowRight aria-hidden />
                  </Button>
                )}

                {/* PREPARING → READY_FOR_PICKUP */}
                {order.status === "PREPARING" && (
                  <Button
                    disabled={isLoading}
                    onClick={() =>
                      setConfirmAction({
                        kind: "status",
                        orderId: order.id,
                        newStatus: "READY_FOR_PICKUP",
                      })
                    }
                    className="grow sm:grow-0"
                  >
                    {isLoading
                      ? "..."
                      : isRoomDelivery
                        ? "Pronto p/ Entrega"
                        : "Pronto p/ Retirada"}
                    <ArrowRight aria-hidden />
                  </Button>
                )}

                {/* READY_FOR_PICKUP → COMPLETED. Entrega no quarto dispensa o
                    código (qualquer funcionário finaliza); retirada na
                    portaria exige o código — admin pode forçar direto. */}
                {(isAdmin || isRoomDelivery) &&
                  order.status === "READY_FOR_PICKUP" && (
                    <Button
                      disabled={isLoading}
                      onClick={() =>
                        setConfirmAction({
                          kind: "status",
                          orderId: order.id,
                          newStatus: "COMPLETED",
                        })
                      }
                      className="grow sm:grow-0"
                    >
                      {isLoading
                        ? "..."
                        : order.delivery_method === "ROOM_DELIVERY"
                          ? `Entregue no Quarto ${order.room_number ?? ""}`.trim()
                          : order.delivery_method === "HOME_DELIVERY"
                            ? "Confirmar Entrega"
                            : "Finalizar Entrega"}
                      <CheckCircle aria-hidden />
                    </Button>
                  )}

                {/* Cancelar: ADMIN sempre; STAFF só o "pagar na entrega" ainda
                    não cobrado (sem dinheiro nem estoque envolvidos). */}
                {(isAdmin || awaitingInPerson) &&
                  !["COMPLETED", "CANCELLED", "EXPIRED"].includes(order.status) && (
                  <Button
                    variant="ghost"
                    disabled={isLoading}
                    onClick={() =>
                      setConfirmAction({
                        kind: "status",
                        orderId: order.id,
                        newStatus: "CANCELLED",
                      })
                    }
                    className="text-muted-foreground hover:text-danger"
                  >
                    Cancelar
                  </Button>
                )}

                {isAdmin && isRefundable(order) && (
                  <Button
                    variant="ghost"
                    disabled={isLoading}
                    onClick={() =>
                      setConfirmAction({
                        kind: "refund",
                        orderId: order.id,
                        // Entregue: o produto provavelmente não voltou.
                        restock: order.status !== "COMPLETED",
                      })
                    }
                    className="text-muted-foreground hover:text-danger"
                  >
                    <Undo2 aria-hidden />
                    Estornar
                  </Button>
                )}

                {isAdmin && (
                  <IconButton
                    aria-label={`Excluir pedido de ${order.customer_name} (#${order.id.slice(0, 8)})`}
                    disabled={isLoading}
                    onClick={() =>
                      setConfirmAction({ kind: "delete", orderId: order.id })
                    }
                    className="ml-auto text-danger hover:bg-danger-surface hover:text-danger"
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                )}
              </div>
            </article>
          );
        })}

        {filteredOrders.length === 0 && (
          <EmptyState
            icon={<Package aria-hidden />}
            title="Nenhum pedido encontrado"
            size="sm"
          />
        )}
      </div>

      {/* Modal único de confirmação reutilizado por status, cancelamento e exclusão */}
      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
      >
        <AlertDialogContent>
          {confirmCopy && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{confirmCopy.title}</AlertDialogTitle>
                <AlertDialogDescription>
                  {confirmCopy.description}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {confirmAction?.kind === "refund" && (
                <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
                  <Checkbox
                    checked={confirmAction.restock}
                    onCheckedChange={(checked) =>
                      setConfirmAction({
                        ...confirmAction,
                        restock: checked === true,
                      })
                    }
                    className="mt-0.5"
                  />
                  <span>
                    Devolver os itens ao estoque
                    <span className="block text-xs text-muted-foreground">
                      Marque se o produto voltou ou nem chegou a sair.
                    </span>
                  </span>
                </label>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={runConfirmedAction}
                  className={
                    confirmCopy.destructive
                      ? buttonVariants({ variant: "destructive" })
                      : undefined
                  }
                >
                  {confirmCopy.confirmLabel}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
