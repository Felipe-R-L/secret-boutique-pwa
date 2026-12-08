"use client";

import { formatCents, parseBrlToCents } from "@/lib/money";
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  QrCode,
  ShieldCheck,
  AlertCircle,
  DoorOpen,
  Store,
  BedDouble,
  Bike,
  Loader2,
  CreditCard,
  Banknote,
  Check,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { InputField, LabeledField } from "@/components/ui/labeled-field";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { CheckoutStepper } from "@/components/ui/checkout-stepper";
import { BottomDock, useVirtualKeyboardOpen } from "@/components/ui/bottom-dock";
import { Price } from "@/components/ui/price";
import { TRUST_ITEMS, TrustBadges } from "@/components/ui/trust-badges";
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
import { cn } from "@/lib/utils";
import { useCartStore, type CartItem } from "@/lib/store/cart-store";
import { initializeCheckout } from "@/lib/actions/checkout";
import {
  DELIVERY_AREA_LABEL,
  DELIVERY_ZONES,
  MIN_HOME_DELIVERY_SUBTOTAL_CENTS,
  deliveryFeeCents as feeForZone,
  findDeliveryZone,
} from "@/lib/delivery-zones";
import { useOrderHistoryStore } from "@/lib/store/order-history-store";
import { fetchAddressByCep, formatCep } from "@/lib/viacep";
import { track } from "@vercel/analytics";
import { trackEvent } from "@/lib/analytics/client";
import { clearSavedRoom, useSavedRoom } from "@/lib/room-session";
import {
  cartSignature,
  forgetCheckoutOrder,
  readCheckoutOrder,
  rememberCheckoutOrder,
  settleCheckoutCart,
} from "@/lib/checkout-session";
import { usePrefersReducedMotion } from "@/hooks/use-media-query";

type DeliveryMethod = "MOTEL_PICKUP" | "ROOM_DELIVERY" | "HOME_DELIVERY";
type PaymentMethod = "CARD" | "CASH" | "PIX";

const FORM_ID = "checkout-form";

const STEPS = [
  { id: "entrega", label: "Entrega" },
  { id: "pagamento", label: "Pagamento" },
  { id: "revisao", label: "Revisão" },
];

/** "Pitangueiras R$ 5,00 (grátis acima de R$ 60,00)" etc., direto de lib/delivery-zones. */
const ZONE_FEES = DELIVERY_ZONES.map((zone) => ({
  city: zone.city,
  fee: formatCents(zone.feeCents),
  free:
    zone.freeShippingFromCents !== undefined
      ? `grátis acima de ${formatCents(zone.freeShippingFromCents)}`
      : null,
}));

const PAYMENT_OPTIONS: Array<{
  method: PaymentMethod;
  title: string;
  description: string;
  icon: typeof Store;
}> = [
  {
    method: "CARD",
    title: "Cartão na entrega",
    description: "Débito ou crédito na maquininha.",
    icon: CreditCard,
  },
  {
    method: "CASH",
    title: "Dinheiro na entrega",
    description: "Levamos troco se precisar.",
    icon: Banknote,
  },
  {
    method: "PIX",
    title: "Pix agora",
    description: "Pague online. Pede nome, CPF e e-mail.",
    icon: QrCode,
  },
];

type FieldKey =
  | "room"
  | "cep"
  | "street"
  | "number"
  | "neighborhood"
  | "city"
  | "uf"
  | "firstName"
  | "lastName"
  | "cpf"
  | "email";

/** id do campo no DOM e nome curto para o resumo de erros. */
const FIELD_META: Record<FieldKey, { id: string; label: string }> = {
  room: { id: "room-number", label: "número do quarto" },
  cep: { id: "cep", label: "CEP" },
  street: { id: "street", label: "rua" },
  number: { id: "address-number", label: "número" },
  neighborhood: { id: "neighborhood", label: "bairro" },
  city: { id: "city", label: "cidade" },
  uf: { id: "uf", label: "UF" },
  firstName: { id: "first-name", label: "nome" },
  lastName: { id: "last-name", label: "sobrenome" },
  cpf: { id: "cpf", label: "CPF" },
  email: { id: "customer-email", label: "e-mail" },
};

function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9)
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/**
 * Erro do envio em linguagem de gente. Mensagens do servidor já em português
 * (estoque, CEP, mínimo, troco, quarto) passam; ids de produto viram o nome;
 * texto técnico (inglês, banco, payload) vira uma frase genérica.
 */
function friendlySubmitError(raw: string, items: CartItem[]) {
  let message = raw;
  for (const item of items) {
    message = message.split(item.product.id).join(`“${item.product.name}”`);
  }
  const technical =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(message) ||
    /[A-Z]{2,}_[A-Z0-9_]{2,}/.test(message) ||
    /\b(could not|invalid|not found|payload|error|exception|fetch|violates|duplicate|null|undefined)\b/i.test(
      message,
    );
  return technical
    ? "Não conseguimos fechar o pedido agora. Tente de novo em instantes; sua sacola continua salva."
    : message;
}

const units = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;

type CheckoutFormProps = {
  /** Antes do formulário, na coluna principal (os itens da sacola). */
  before?: React.ReactNode;
  /** Depois do formulário (sugestões "leve junto"). */
  after?: React.ReactNode;
};

/**
 * Checkout em 3 etapas (Entrega → Pagamento → Revisão) que vive em /cart.
 * Celular: resumo com total + CTA da etapa num BottomDock; com o teclado
 * aberto o dock some e o CTA do próprio formulário aparece (e Enter avança).
 * Desktop: CTA no formulário e resumo fixo na coluna da direita.
 */
export function CheckoutForm({ before, after }: CheckoutFormProps) {
  const router = useRouter();
  const reducedMotion = usePrefersReducedMotion();
  const keyboardOpen = useVirtualKeyboardOpen();
  const savedRoom = useSavedRoom();

  const [step, setStep] = useState(1);
  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMethod>("MOTEL_PICKUP");
  const [roomNumber, setRoomNumber] = useState("");
  const [confirmRoomOpen, setConfirmRoomOpen] = useState(false);

  // Endereço (entrega a domicílio)
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState("");

  // Quarto salvo na sessão (QR do quarto): pré-seleciona a entrega no quarto
  // uma vez, quando aparece. Depois a pessoa troca à vontade.
  const roomPrefilled = useRef(false);
  useEffect(() => {
    if (roomPrefilled.current || !savedRoom) return;
    roomPrefilled.current = true;
    setRoomNumber(savedRoom);
    setDeliveryMethod("ROOM_DELIVERY");
  }, [savedRoom]);
  const roomFromQr = !!savedRoom && roomNumber.trim() === savedRoom;

  // Dentro do motel o padrão é pagar na entrega, sem cadastro. Pix fica como
  // opção (e é obrigatório na entrega a domicílio).
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CARD");
  const [cashChangeFor, setCashChangeFor] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Validação no toque: erros aparecem no campo depois de sair dele ou de
  // tentar avançar a etapa.
  const [touched, setTouched] = useState<ReadonlySet<FieldKey>>(new Set());
  const [attempted, setAttempted] = useState<Record<number, boolean>>({});
  const touch = (key: FieldKey) =>
    setTouched((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));

  const items = useCartStore((state) => state.items);
  const clearCart = useCartStore((state) => state.clearCart);
  const subtotalCents = useCartStore((state) => state.getTotalCents());
  const itemCount = useCartStore((state) => state.getItemCount());
  const addOrderToHistory = useOrderHistoryStore((s) => s.addOrder);

  const isHome = deliveryMethod === "HOME_DELIVERY";
  const isRoom = deliveryMethod === "ROOM_DELIVERY";
  const cepDigitsOnly = cep.replace(/\D/g, "");
  const deliveryZone = isHome ? findDeliveryZone(cepDigitsOnly) : null;
  const cepOutsideArea = isHome && cepDigitsOnly.length === 8 && !deliveryZone;
  const belowHomeMinimum =
    isHome && subtotalCents < MIN_HOME_DELIVERY_SUBTOTAL_CENTS;
  const deliveryFeeCents = deliveryZone
    ? feeForZone(deliveryZone, subtotalCents)
    : 0;
  const feePending = isHome && !deliveryZone;
  const orderTotalCents = subtotalCents + deliveryFeeCents;
  // Entrega a domicílio só aceita Pix.
  const effectivePayment: PaymentMethod = isHome ? "PIX" : paymentMethod;
  const isPix = effectivePayment === "PIX";
  const cashChangeCents = parseBrlToCents(cashChangeFor);
  const cashChangeInvalid =
    effectivePayment === "CASH" &&
    cashChangeCents !== null &&
    cashChangeCents < orderTotalCents;

  const cpfDigits = cpf.replace(/\D/g, "");

  // Mesmas regras de antes (o botão deixou de ficar cinza em silêncio: agora
  // diz o que falta).
  const fieldErrors: Partial<Record<FieldKey, string>> = {};
  if (isRoom) {
    const room = roomNumber.trim();
    // Mesma regra de antes para o quarto digitado: não vazio, até 10
    // caracteres (maxLength do campo). A regra mais estrita fica só no QR.
    if (!room) fieldErrors.room = "Informe o número do quarto.";
  }
  if (isHome) {
    if (cepDigitsOnly.length !== 8)
      fieldErrors.cep = "Informe o CEP com 8 números.";
    else if (cepOutsideArea)
      fieldErrors.cep = `Ainda não entregamos nesse CEP. O motoboy atende ${DELIVERY_AREA_LABEL}.`;
    if (!street.trim()) fieldErrors.street = "Informe a rua.";
    if (!addressNumber.trim())
      fieldErrors.number = "Informe o número (ou S/N).";
    if (!neighborhood.trim()) fieldErrors.neighborhood = "Informe o bairro.";
    if (!city.trim()) fieldErrors.city = "Informe a cidade.";
    if (!uf.trim()) fieldErrors.uf = "Informe a UF.";
  }
  if (isPix) {
    if (firstName.trim().length <= 1)
      fieldErrors.firstName = "Escreva seu nome.";
    if (lastName.trim().length <= 1)
      fieldErrors.lastName = "Escreva seu sobrenome.";
    if (cpfDigits.length !== 11)
      fieldErrors.cpf = "O CPF tem 11 números.";
    if (!customerEmail.includes("@"))
      fieldErrors.email = "Confira o e-mail (ex.: voce@email.com).";
  }
  const STEP_FIELDS: Record<number, FieldKey[]> = {
    1: ["room", "cep", "street", "number", "neighborhood", "city", "uf"],
    2: ["firstName", "lastName", "cpf", "email"],
  };
  const stepFieldErrors = (n: number) =>
    (STEP_FIELDS[n] ?? []).filter((key) => fieldErrors[key]);
  /** Bloqueios que não são de um campo (mínimo do motoboy, troco). */
  const stepGeneralErrors = (n: number) => {
    const list: string[] = [];
    if (n === 1 && belowHomeMinimum) list.push("o pedido mínimo do motoboy");
    if (n === 2 && cashChangeInvalid) list.push("o valor do troco");
    return list;
  };
  const showError = (key: FieldKey) =>
    fieldErrors[key] && (touched.has(key) || attempted[step])
      ? fieldErrors[key]
      : undefined;

  // Funil: cada etapa vista conta (a 1 é abrir o checkout). Os valores de
  // entrega/pagamento vão junto para saber em que combinação a pessoa parou.
  const lastTrackedStep = useRef(0);
  useEffect(() => {
    if (lastTrackedStep.current === step) return;
    lastTrackedStep.current = step;
    trackEvent("checkout_step", {
      props: {
        step,
        delivery: deliveryMethod,
        payment: step >= 2 ? effectivePayment : null,
      },
    });
    // Só a troca de etapa dispara; mudar opção dentro da etapa não.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Troca de etapa: leva o topo do formulário (etapas + título) para baixo
  // da barra fixa e põe o foco no título, para leitor de tela e teclado.
  const topRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stepChanged = useRef(false);
  useEffect(() => {
    if (!stepChanged.current) return;
    stepChanged.current = false;
    topRef.current?.scrollIntoView({
      block: "start",
      behavior: reducedMotion ? "auto" : "smooth",
    });
    headingRef.current?.focus({ preventScroll: true });
  }, [step, reducedMotion]);
  const goToStep = (next: number) => {
    stepChanged.current = true;
    setSubmitError("");
    setStep(next);
  };

  // Pix já gerado para esta mesma sacola (a pessoa voltou do Pix): oferece
  // retomar o pagamento em vez de criar outro pedido.
  const signature = cartSignature(items);
  const [pendingPix, setPendingPix] = useState<{ orderId: string } | null>(
    null,
  );
  const [duplicatePrompt, setDuplicatePrompt] = useState(false);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  useEffect(() => {
    const record = readCheckoutOrder();
    if (!record || record.payment !== "PIX" || items.length === 0) {
      setPendingPix(null);
      return;
    }
    if (record.signature !== signature) {
      setPendingPix(null);
      return;
    }
    let alive = true;
    fetch(`/api/orders/${record.orderId}/status`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!alive) return;
        const status: string | undefined = json?.data?.status;
        if (status === "PENDING") {
          setPendingPix({ orderId: record.orderId });
        } else {
          setPendingPix(null);
          if (status && status !== "CANCELLED" && status !== "EXPIRED") {
            // Pago em outro aparelho/aba: o pedido terminou.
            settleCheckoutCart(record.orderId);
          } else if (status) {
            forgetCheckoutOrder(record.orderId);
          }
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [signature, items.length]);

  const handleCepLookup = async (rawCep: string) => {
    setCepError("");
    const digits = rawCep.replace(/\D/g, "");
    if (digits.length !== 8) return;

    setCepLoading(true);
    try {
      const address = await fetchAddressByCep(digits);
      setStreet(address.street);
      setNeighborhood(address.neighborhood);
      setCity(address.city);
      setUf(address.state);
    } catch (error) {
      setCepError(
        error instanceof Error ? error.message : "Erro ao consultar o CEP",
      );
    } finally {
      setCepLoading(false);
    }
  };

  const deliveryLabel = (() => {
    if (isRoom) return `Entrega no Quarto (${roomNumber.trim()})`;
    if (isHome) {
      return deliveryZone
        ? `Entrega por motoboy (${deliveryZone.city})`
        : "Entrega por motoboy";
    }
    return "Retirar na recepção";
  })();

  const paymentLabel = (() => {
    if (effectivePayment === "PIX") return "Pix (pagamento online)";
    const where = isRoom ? "na entrega" : "na retirada";
    if (effectivePayment === "CARD") return `Cartão ${where}`;
    return cashChangeCents
      ? `Dinheiro ${where} — troco para ${formatCents(cashChangeCents)}`
      : `Dinheiro ${where} — sem troco`;
  })();

  /** Tenta avançar: com erro, marca os campos, foca o 1º e não sai da etapa. */
  const validateStep = (n: number) => {
    const fields = stepFieldErrors(n);
    const general = stepGeneralErrors(n);
    if (fields.length === 0 && general.length === 0) return true;
    setAttempted((prev) => ({ ...prev, [n]: true }));
    const first = fields[0];
    if (first) {
      requestAnimationFrame(() => {
        const el = document.getElementById(FIELD_META[first].id);
        el?.focus({ preventScroll: true });
        el?.scrollIntoView({
          block: "center",
          behavior: reducedMotion ? "auto" : "smooth",
        });
      });
    }
    return false;
  };

  const handleContinueFromStepOne = () => {
    if (!validateStep(1)) return;
    // Quarto que veio do QR já está confirmado; digitado à mão, confirma.
    if (isRoom && !roomFromQr) {
      setConfirmRoomOpen(true);
      return;
    }
    goToStep(2);
  };

  const handleContinueFromStepTwo = () => {
    if (!validateStep(2)) return;
    goToStep(3);
  };

  const placeOrder = async () => {
    setSubmitError("");

    if (items.length === 0) {
      setSubmitError("Sua sacola está vazia.");
      return;
    }

    if (isPix && pendingPix && !allowDuplicate) {
      setDuplicatePrompt(true);
      return;
    }

    setIsSubmitting(true);
    track("begin_checkout", {
      items: items.length,
      totalCents: orderTotalCents,
      payment: effectivePayment,
    });

    const pixPayer = isPix
      ? {
          customerName: `${firstName.trim()} ${lastName.trim()}`,
          customerEmail: customerEmail.trim(),
          payerFirstName: firstName.trim(),
          payerLastName: lastName.trim(),
          payerCpf: cpfDigits,
        }
      : {};

    const orderedItems = items;
    const result = await initializeCheckout({
      deliveryMethod,
      roomNumber: isRoom ? roomNumber.trim() : undefined,
      deliveryCep: isHome ? cepDigitsOnly : undefined,
      deliveryStreet: isHome ? street.trim() : undefined,
      deliveryNumber: isHome ? addressNumber.trim() : undefined,
      deliveryComplement: isHome ? complement.trim() || undefined : undefined,
      deliveryNeighborhood: isHome ? neighborhood.trim() : undefined,
      deliveryCity: isHome ? city.trim() : undefined,
      deliveryState: isHome ? uf.trim().toUpperCase() : undefined,
      ...pixPayer,
      paymentMethod: effectivePayment,
      cashChangeForCents:
        effectivePayment === "CASH" && cashChangeCents
          ? cashChangeCents
          : undefined,
      items: orderedItems.map((item) => ({
        productId: item.product.id,
        variantId: item.variant?.id,
        quantity: item.quantity,
      })),
    });

    if (!result.ok) {
      setIsSubmitting(false);
      setSubmitError(friendlySubmitError(result.error, orderedItems));
      trackEvent("checkout_error", {
        props: { reason: result.error.slice(0, 120) },
      });
      return;
    }

    trackEvent("order_created", {
      valueCents: result.totalCents,
      props: { payment: effectivePayment, delivery: deliveryMethod },
    });

    // Pix: a sacola NÃO é esvaziada aqui, só quando o Pix é pago (um erro na
    // geração devolve a pessoa à sacola intacta). Pagamento na entrega: o
    // pedido já está com a recepção, então a sacola sai já (como antes), para
    // uma falha ao abrir o sucesso não deixar criar um 2º pedido.
    rememberCheckoutOrder({
      orderId: result.orderId,
      signature: cartSignature(orderedItems),
      payment: result.paymentMethod,
      totalCents: result.totalCents,
      createdAt: new Date().toISOString(),
    });

    if (!isPix) {
      // Sem pagamento online: o pedido já está com a recepção.
      addOrderToHistory({
        orderId: result.orderId,
        pickupCode: result.pickupCode,
        email: "",
        totalCents: result.totalCents,
        date: new Date().toISOString(),
        status: "PENDING",
        paymentMethod: result.paymentMethod,
        deliveryMethod,
        roomNumber: isRoom ? roomNumber.trim() : null,
      });
      clearCart();
      router.push(`/checkout/success?orderId=${result.orderId}`);
      return;
    }

    // Dados do pagador só para a tela do Pix (sessão; não vão para o banco).
    sessionStorage.setItem(
      `payer_${result.orderId}`,
      JSON.stringify({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        cpf: cpfDigits,
        email: customerEmail.trim(),
        // Opcional: vai só para o antifraude do Mercado Pago, não fica no banco.
        phone: phone.replace(/\D/g, ""),
      }),
    );

    // Pix pendente já entra em "Meus pedidos", com o caminho de volta ao QR.
    // O código de retirada só aparece depois de pago.
    addOrderToHistory({
      orderId: result.orderId,
      pickupCode: null,
      email: "",
      totalCents: result.totalCents,
      date: new Date().toISOString(),
      status: "PENDING",
      paymentMethod: "PIX",
      deliveryMethod,
      roomNumber: isRoom ? roomNumber.trim() : null,
    });

    router.push(`/checkout/${result.orderId}`);
  };

  // Enter num campo (ou o CTA, que é submit) avança a etapa atual.
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (step === 1) handleContinueFromStepOne();
    else if (step === 2) handleContinueFromStepTwo();
    else void placeOrder();
  };

  // Teclado aberto: o campo focado sobe para o meio da área visível.
  const handleFocus = (e: React.FocusEvent<HTMLFormElement>) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    window.setTimeout(() => {
      const vv = window.visualViewport;
      if (!vv || document.activeElement !== target) return;
      const rect = target.getBoundingClientRect();
      if (rect.bottom > vv.height - 72 || rect.top < 64) {
        target.scrollIntoView({ block: "center", behavior: "auto" });
      }
    }, 300);
  };

  // Rótulo diz para onde o toque leva; na etapa 3, a ação e o total.
  const ctaLabel =
    step === 3
      ? isPix
        ? "Gerar Pix"
        : "Confirmar pedido"
      : step === 2
        ? "Revisar pedido"
        : "Continuar para pagamento";
  /** Versão curta para o dock compacto (tela baixa / teclado aberto). */
  const ctaShortLabel =
    step === 3
      ? isPix
        ? "Gerar Pix"
        : "Confirmar"
      : step === 2
        ? "Revisar"
        : "Continuar";
  /** Nome acessível estável nos dois modos (contém o texto visível). */
  const ctaName =
    step === 3 ? `${ctaLabel} · ${formatCents(orderTotalCents)}` : ctaLabel;
  const ctaContent =
    step === 3 ? (
      <>
        {ctaLabel}{" "}
        <span aria-hidden="true">·</span>{" "}
        <Price cents={orderTotalCents} tone="inherit" size="md" />
      </>
    ) : (
      ctaLabel
    );
  const generalAlert = (() => {
    if (!attempted[step]) return null;
    const missing = [
      ...stepFieldErrors(step).map((key) => FIELD_META[key].label),
      ...stepGeneralErrors(step),
    ];
    if (missing.length === 0) return null;
    return `Para continuar, confira: ${missing.join(", ")}.`;
  })();

  const feeText = feePending
    ? "frete a calcular"
    : deliveryFeeCents > 0
      ? `frete ${formatCents(deliveryFeeCents)}`
      : "frete grátis";

  const backLabel = step === 2 ? "Voltar à entrega" : "Voltar ao pagamento";

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
        <div className="min-w-0 space-y-10">
          {before}

          <section aria-labelledby="checkout-title" className="space-y-5">
            <div
              ref={topRef}
              className="scroll-mt-[calc(4.5rem+var(--safe-top,0px))] space-y-4"
            >
              <h2 id="checkout-title" className="text-h2 text-foreground">
                Fechar o pedido
              </h2>
              <CheckoutStepper
                steps={STEPS}
                current={step - 1}
                onStepClick={(index) => {
                  if (!isSubmitting) goToStep(index + 1);
                }}
              />
            </div>

            {pendingPix && (
              <div
                role="region"
                aria-label="Pix em aberto"
                className="space-y-3 rounded-card bg-warning-surface p-4 text-sm text-foreground"
              >
                <p>
                  <strong className="font-semibold">
                    Você já gerou um Pix para esta sacola
                  </strong>{" "}
                  (pedido #{pendingPix.orderId.slice(0, 8)}). Retome o
                  pagamento para não criar outro pedido, ou escolha outra forma
                  de pagamento abaixo.
                </p>
                <Button asChild size="lg" className="h-auto min-h-12 w-full whitespace-normal py-2.5 text-center leading-5">
                  <Link href={`/checkout/${pendingPix.orderId}`}>
                    <QrCode aria-hidden="true" />
                    Retomar pagamento do pedido #{pendingPix.orderId.slice(0, 8)}
                  </Link>
                </Button>
              </div>
            )}

            <form
              id={FORM_ID}
              onSubmit={handleSubmit}
              onFocus={handleFocus}
              noValidate
              className="space-y-5"
            >
              {step === 1 && (
                <div className="space-y-4">
                  <h3
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-[17px] font-semibold leading-6 text-foreground outline-none"
                  >
                    Como você quer receber?
                  </h3>

                  <ChoiceCardGroup
                    aria-label="Forma de entrega"
                    value={deliveryMethod}
                    onValueChange={(value) =>
                      setDeliveryMethod(value as DeliveryMethod)
                    }
                  >
                    <ChoiceCard
                      value="ROOM_DELIVERY"
                      icon={<BedDouble />}
                      title="Entrega no quarto"
                      description={
                        savedRoom
                          ? `Entregamos no quarto ${savedRoom}. Pague na entrega: cartão, dinheiro ou Pix.`
                          : "Levamos até a sua porta. Pague na entrega: cartão, dinheiro ou Pix."
                      }
                      meta="Grátis"
                    />
                    <ChoiceCard
                      value="MOTEL_PICKUP"
                      icon={<Store />}
                      title="Retirar na recepção"
                      description="Retire e pague na portaria, das 14h às 5h."
                      meta="Grátis"
                    />
                    <ChoiceCard
                      value="HOME_DELIVERY"
                      icon={<Bike />}
                      title="Entrega por motoboy"
                      meta="Só Pix"
                      description={
                        <>
                          Só Pix · pedido mínimo{" "}
                          {formatCents(MIN_HOME_DELIVERY_SUBTOTAL_CENTS)}.
                          <span className="mt-1 block">
                            {ZONE_FEES.map((zone, index) => (
                              <span key={zone.city} className="block">
                                {zone.city}: {zone.fee}
                                {zone.free ? ` (${zone.free})` : ""}
                                {index < ZONE_FEES.length - 1 ? "" : "."}
                              </span>
                            ))}
                          </span>
                        </>
                      }
                    />
                  </ChoiceCardGroup>

                  {isRoom && (
                    <div className="space-y-3 rounded-card bg-surface p-4 shadow-paper">
                      <LabeledField
                        label="Número do quarto"
                        error={showError("room")}
                        hint={
                          roomFromQr
                            ? "Quarto identificado pelo QR Code — confira se é o seu."
                            : "Confira o número na porta ou na chave do quarto."
                        }
                        id="room-number"
                        className="items-center text-center"
                      >
                        <Input
                          name="room"
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          enterKeyHint="next"
                          placeholder="000"
                          maxLength={10}
                          value={roomNumber}
                          onChange={(e) => setRoomNumber(e.target.value)}
                          onBlur={() => touch("room")}
                          className="size-24 rounded-2xl border-2 text-center tnum !text-3xl font-semibold tracking-wider md:size-28"
                        />
                      </LabeledField>
                      {roomFromQr && (
                        <p className="flex flex-wrap items-center justify-center gap-x-2 text-sm">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-surface px-3 py-1 font-medium text-success">
                            <Check className="size-4" aria-hidden="true" />
                            Quarto {savedRoom} · pelo QR
                          </span>
                          <Button
                            type="button"
                            variant="link"
                            className="h-11"
                            onClick={() => {
                              clearSavedRoom();
                              setRoomNumber("");
                            }}
                          >
                            Não é o meu quarto
                          </Button>
                        </p>
                      )}
                    </div>
                  )}

                  {isHome && (
                    <div className="space-y-4 rounded-card bg-surface p-4 shadow-paper">
                      <div className="space-y-1.5">
                        <LabeledField
                          label="CEP"
                          id="cep"
                          error={
                            cepOutsideArea ? fieldErrors.cep : showError("cep")
                          }
                        >
                          {(controlProps) => (
                            <div className="relative">
                              <Input
                                {...controlProps}
                                name="postal-code"
                                type="text"
                                inputMode="numeric"
                                autoComplete="postal-code"
                                enterKeyHint="next"
                                placeholder="00000-000"
                                value={cep}
                                maxLength={9}
                                onChange={(e) => {
                                  const masked = formatCep(e.target.value);
                                  setCep(masked);
                                  if (masked.replace(/\D/g, "").length === 8) {
                                    void handleCepLookup(masked);
                                  }
                                }}
                                onBlur={(e) => {
                                  touch("cep");
                                  void handleCepLookup(e.target.value);
                                }}
                                className="h-12 pr-10"
                              />
                              {cepLoading && (
                                <Loader2
                                  className="absolute right-3 top-3.5 size-5 animate-spin text-muted-foreground"
                                  aria-label="Buscando o endereço"
                                />
                              )}
                            </div>
                          )}
                        </LabeledField>
                        {/* Frete do CEP: anunciado quando muda. */}
                        <p
                          role="status"
                          aria-live="polite"
                          className="min-h-0 text-[13px] leading-[18px] text-muted-foreground empty:hidden"
                        >
                          {!cepOutsideArea && cepError ? (
                            <span className="flex items-center gap-1 text-danger">
                              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                              {cepError}
                            </span>
                          ) : deliveryZone ? (
                            <>
                              Frete para {deliveryZone.city}:{" "}
                              <strong className="text-foreground">
                                {deliveryFeeCents > 0
                                  ? formatCents(deliveryFeeCents)
                                  : "grátis"}
                              </strong>
                              {deliveryFeeCents > 0 &&
                                deliveryZone.freeShippingFromCents !==
                                  undefined &&
                                ` (grátis a partir de ${formatCents(
                                  deliveryZone.freeShippingFromCents,
                                )} em produtos)`}
                            </>
                          ) : null}
                        </p>
                        {belowHomeMinimum && (
                          <p className="flex items-start gap-1.5 text-[13px] font-medium leading-[18px] text-danger">
                            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Pedido mínimo para entrega por motoboy:{" "}
                              {formatCents(MIN_HOME_DELIVERY_SUBTOTAL_CENTS)} em
                              produtos.
                            </span>
                          </p>
                        )}
                      </div>

                      <InputField
                        label="Rua / Logradouro"
                        id="street"
                        name="address-line1"
                        type="text"
                        autoComplete="address-line1"
                        enterKeyHint="next"
                        placeholder="Rua, avenida..."
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        onBlur={() => touch("street")}
                        error={showError("street")}
                        className="h-12"
                      />

                      <div className="grid grid-cols-3 gap-3">
                        <InputField
                          label="Número"
                          id="address-number"
                          name="address-number"
                          type="text"
                          inputMode="text"
                          autoComplete="on"
                          enterKeyHint="next"
                          placeholder="123"
                          value={addressNumber}
                          onChange={(e) => setAddressNumber(e.target.value)}
                          onBlur={() => touch("number")}
                          error={showError("number")}
                          className="h-12"
                        />
                        <InputField
                          label="Complemento"
                          optional
                          id="complement"
                          name="address-line2"
                          type="text"
                          autoComplete="address-line2"
                          enterKeyHint="next"
                          placeholder="Apto, bloco..."
                          value={complement}
                          onChange={(e) => setComplement(e.target.value)}
                          fieldClassName="col-span-2"
                          className="h-12"
                        />
                      </div>

                      <InputField
                        label="Bairro"
                        id="neighborhood"
                        name="address-level3"
                        type="text"
                        autoComplete="address-level3"
                        enterKeyHint="next"
                        placeholder="Bairro"
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        onBlur={() => touch("neighborhood")}
                        error={showError("neighborhood")}
                        className="h-12"
                      />

                      <div className="grid grid-cols-3 gap-3">
                        <InputField
                          label="Cidade"
                          id="city"
                          name="address-level2"
                          type="text"
                          autoComplete="address-level2"
                          enterKeyHint="next"
                          placeholder="Cidade"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          onBlur={() => touch("city")}
                          error={showError("city")}
                          fieldClassName="col-span-2"
                          className="h-12"
                        />
                        <InputField
                          label="UF"
                          id="uf"
                          name="address-level1"
                          type="text"
                          autoComplete="address-level1"
                          enterKeyHint="done"
                          placeholder="UF"
                          maxLength={2}
                          value={uf}
                          onChange={(e) =>
                            setUf(e.target.value.toUpperCase().slice(0, 2))
                          }
                          onBlur={() => touch("uf")}
                          error={showError("uf")}
                          className="h-12 uppercase"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <h3
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-[17px] font-semibold leading-6 text-foreground outline-none"
                  >
                    {isHome ? "Seus dados para o Pix" : "Como você quer pagar?"}
                  </h3>

                  {isHome ? (
                    <p className="rounded-card bg-info-surface p-3 text-sm text-info">
                      Entregas por motoboy são pagas online, via Pix.
                    </p>
                  ) : (
                    <ChoiceCardGroup
                      aria-label="Forma de pagamento"
                      value={paymentMethod}
                      onValueChange={(value) => {
                        // Uma vez por troca real (clique, toque ou setas).
                        if (value === paymentMethod) return;
                        setPaymentMethod(value as PaymentMethod);
                        trackEvent("payment_selected", {
                          props: { method: value },
                        });
                      }}
                    >
                      {PAYMENT_OPTIONS.map((option) => {
                        const Icon = option.icon;
                        const description =
                          option.method === "PIX"
                            ? option.description
                            : `${option.description} ${isRoom ? "Na porta do quarto." : "Na recepção."}`;
                        return (
                          <ChoiceCard
                            key={option.method}
                            value={option.method}
                            icon={<Icon />}
                            title={option.title}
                            description={description}
                          />
                        );
                      })}
                    </ChoiceCardGroup>
                  )}

                  {!isPix && (
                    <p className="flex items-start gap-3 rounded-card bg-accent/40 p-3 text-[13px] leading-[18px] text-muted-foreground">
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                      <span>
                        <strong className="text-foreground">Sem cadastro.</strong>{" "}
                        Não pedimos nome, CPF nem e-mail — você só paga quando
                        receber o pedido, em embalagem discreta.
                      </span>
                    </p>
                  )}

                  {effectivePayment === "CASH" && (
                    <InputField
                      label="Troco para quanto? (opcional)"
                      id="cash-change"
                      name="cash-change"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      enterKeyHint="done"
                      placeholder={`Ex.: ${formatCents(Math.ceil(orderTotalCents / 5000) * 5000 || 5000)}`}
                      value={cashChangeFor}
                      onChange={(e) => setCashChangeFor(e.target.value)}
                      error={
                        cashChangeInvalid
                          ? `O valor precisa ser maior que o total (${formatCents(orderTotalCents)}).`
                          : undefined
                      }
                      hint={
                        cashChangeInvalid
                          ? undefined
                          : "Deixe em branco se for pagar o valor exato."
                      }
                      className="h-12"
                    />
                  )}

                  {isPix && (
                    <>
                      <p className="flex items-start gap-3 rounded-card bg-accent/40 p-3 text-[13px] leading-[18px] text-muted-foreground">
                        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                        <span>
                          O <strong className="text-foreground">Banco Central</strong>{" "}
                          exige nome e CPF no Pix.{" "}
                          <strong className="text-foreground">Não guardamos</strong>{" "}
                          esses dados: eles vão direto para o processador de
                          pagamento.
                        </span>
                      </p>

                      <div className="grid grid-cols-2 gap-3">
                        <InputField
                          label="Nome"
                          id="first-name"
                          name="given-name"
                          type="text"
                          autoComplete="given-name"
                          autoCapitalize="words"
                          enterKeyHint="next"
                          placeholder="Seu nome"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          onBlur={() => touch("firstName")}
                          error={showError("firstName")}
                          className="h-12"
                        />
                        <InputField
                          label="Sobrenome"
                          id="last-name"
                          name="family-name"
                          type="text"
                          autoComplete="family-name"
                          autoCapitalize="words"
                          enterKeyHint="next"
                          placeholder="Seu sobrenome"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          onBlur={() => touch("lastName")}
                          error={showError("lastName")}
                          className="h-12"
                        />
                      </div>

                      <InputField
                        label="CPF"
                        id="cpf"
                        name="cpf"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        enterKeyHint="next"
                        placeholder="000.000.000-00"
                        value={cpf}
                        onChange={(e) => setCpf(formatCpf(e.target.value))}
                        onBlur={() => touch("cpf")}
                        error={showError("cpf")}
                        className="h-12"
                        maxLength={14}
                      />

                      <InputField
                        label="Email"
                        id="customer-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="next"
                        placeholder="voce@email.com"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        onBlur={() => touch("email")}
                        error={showError("email")}
                        hint="Enviamos o comprovante para cá."
                        className="h-12"
                      />

                      <InputField
                        label="Celular"
                        optional
                        id="payer-phone"
                        name="tel-national"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        enterKeyHint="done"
                        placeholder="(00) 00000-0000"
                        value={phone}
                        onChange={(e) => setPhone(formatPhone(e.target.value))}
                        hint="Ajuda o Mercado Pago a aprovar o pagamento. Não guardamos."
                        className="h-12"
                        maxLength={15}
                      />
                    </>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <h3
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-[17px] font-semibold leading-6 text-foreground outline-none"
                  >
                    Revise e confirme
                  </h3>

                  <div className="flex items-center gap-3 rounded-card bg-primary/20 p-4">
                    {effectivePayment === "PIX" ? (
                      <QrCode className="size-6 shrink-0 text-brand" aria-hidden="true" />
                    ) : effectivePayment === "CARD" ? (
                      <CreditCard className="size-6 shrink-0 text-brand" aria-hidden="true" />
                    ) : (
                      <Banknote className="size-6 shrink-0 text-brand" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand">
                        {paymentLabel}
                      </p>
                      <p className="text-[13px] leading-[18px] text-muted-foreground">
                        {isPix
                          ? "O código Pix aparece na próxima tela, para copiar e colar no app do banco."
                          : isRoom
                            ? "Você paga quando o pedido chegar ao quarto."
                            : "Você paga quando retirar o pedido na recepção."}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1 rounded-card bg-surface p-4 text-sm shadow-paper">
                    <p className="font-medium">Entrega: {deliveryLabel}</p>
                    {isHome && (
                      <p className="text-[13px] leading-[18px] text-muted-foreground">
                        {street.trim()}, {addressNumber.trim()}
                        {complement.trim() ? ` - ${complement.trim()}` : ""} —{" "}
                        {neighborhood.trim()}, {deliveryZone?.city ?? city.trim()}/
                        {deliveryZone?.state ?? uf.trim().toUpperCase()} — CEP{" "}
                        {cep.trim()}
                      </p>
                    )}
                    {isPix && (
                      <>
                        <p className="font-medium">
                          Cliente: {firstName.trim()} {lastName.trim()}
                        </p>
                        <p className="break-all font-medium">
                          Email: {customerEmail.trim()}
                        </p>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="link"
                      className="h-11 px-0 has-[>svg]:px-0"
                      onClick={() => goToStep(isPix ? 2 : 1)}
                    >
                      {isPix ? "Editar dados" : "Editar entrega"}
                    </Button>
                  </div>

                  <dl className="space-y-2 border-t border-border pt-4 text-sm">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <dt>Subtotal · {units(itemCount)}</dt>
                      <dd className="tnum">{formatCents(subtotalCents)}</dd>
                    </div>
                    <div className="flex items-center justify-between text-muted-foreground">
                      <dt>Frete</dt>
                      <dd className="tnum">
                        {deliveryFeeCents > 0
                          ? formatCents(deliveryFeeCents)
                          : "Grátis"}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <dt className="font-semibold">Total</dt>
                      <dd className="tnum text-[22px] font-[650] leading-7 text-brand">
                        {formatCents(orderTotalCents)}
                      </dd>
                    </div>
                  </dl>

                  {submitError && (
                    <p
                      role="alert"
                      className="flex items-start gap-2 rounded-card bg-danger-surface p-3 text-sm font-medium text-danger"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>{submitError}</span>
                    </p>
                  )}

                  {duplicatePrompt && pendingPix && (
                    <div
                      role="alert"
                      className="space-y-3 rounded-card bg-warning-surface p-4 text-sm text-foreground"
                    >
                      <p>
                        Este Pix já foi gerado (pedido #
                        {pendingPix.orderId.slice(0, 8)}). Retome o pagamento
                        para não pagar duas vezes.
                      </p>
                      <Button asChild size="lg" className="h-auto min-h-12 w-full whitespace-normal py-2.5 text-center leading-5">
                        <Link href={`/checkout/${pendingPix.orderId}`}>
                          Retomar pagamento do pedido #
                          {pendingPix.orderId.slice(0, 8)}
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="lg"
                        className="w-full"
                        onClick={() => {
                          setAllowDuplicate(true);
                          setDuplicatePrompt(false);
                        }}
                      >
                        Criar outro pedido mesmo assim
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {generalAlert && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-card bg-danger-surface p-3 text-sm font-medium text-danger"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{generalAlert}</span>
                </p>
              )}

              {/* Ações no formulário. No celular o CTA mora no dock; aqui ele só
                  aparece com o teclado aberto (o dock some) ou no desktop. */}
              <div
                className={cn(
                  "grid gap-3",
                  step > 1 && "lg:grid-cols-2",
                  step > 1 && keyboardOpen && "grid-cols-2",
                )}
              >
                {step > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full"
                    onClick={() => goToStep(step - 1)}
                    disabled={isSubmitting}
                  >
                    {backLabel}
                  </Button>
                )}
                <Button
                  type="submit"
                  size="lg"
                  aria-label={ctaName}
                  className={cn("w-full", !keyboardOpen && "max-lg:hidden")}
                  loading={isSubmitting}
                  loadingLabel="Enviando pedido"
                >
                  {ctaContent}
                </Button>
              </div>
            </form>

            {/* Confirmação do quarto digitado — evita pedido na porta errada */}
            <AlertDialog open={confirmRoomOpen} onOpenChange={setConfirmRoomOpen}>
              <AlertDialogContent className="max-h-[calc(100dvh-2rem)] max-w-xs overflow-y-auto rounded-card text-center">
                <AlertDialogHeader className="items-center">
                  <div className="grid h-12 w-11 place-items-center rounded-arch-sm bg-accent text-accent-foreground">
                    <DoorOpen className="size-6" aria-hidden="true" />
                  </div>
                  <AlertDialogTitle className="text-h2">
                    Confirme o quarto
                  </AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div>
                      <span className="block tnum text-4xl font-semibold tracking-wider text-foreground">
                        {roomNumber.trim()}
                      </span>
                      <span className="mt-2 block text-sm">
                        Seu pedido será entregue neste quarto. O número está
                        correto?
                      </span>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
                  <AlertDialogAction
                    className="h-12 w-full rounded-full"
                    onClick={() => goToStep(2)}
                  >
                    Sim, é esse
                  </AlertDialogAction>
                  <AlertDialogCancel className="h-12 w-full rounded-full">
                    Corrigir número
                  </AlertDialogCancel>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </section>

          {after}
        </div>

        {/* Desktop: resumo fixo com o total sempre à vista. */}
        <aside
          aria-label="Resumo do pedido"
          className="hidden rounded-card bg-surface p-6 shadow-paper lg:sticky lg:top-[calc(5rem+var(--safe-top,0px))] lg:block"
        >
          <h2 className="text-h2 text-foreground">Resumo</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-muted-foreground">
              <dt>Subtotal · {units(itemCount)}</dt>
              <dd className="tnum">{formatCents(subtotalCents)}</dd>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <dt>Frete</dt>
              <dd className="tnum" aria-live="polite">
                {feePending
                  ? "a calcular"
                  : deliveryFeeCents > 0
                    ? formatCents(deliveryFeeCents)
                    : "Grátis"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-border pt-3">
              <dt className="font-semibold text-foreground">Total</dt>
              <dd>
                <Price cents={orderTotalCents} size="xl" />
              </dd>
            </div>
          </dl>
          {isRoom && roomNumber.trim() && (
            <p className="mt-4 flex items-center gap-2 text-sm text-foreground">
              <BedDouble className="size-4 text-brand" aria-hidden="true" />
              Entregamos no quarto {roomNumber.trim()}
            </p>
          )}
          <TrustBadges
            layout="inline"
            className="mt-4"
            items={[
              TRUST_ITEMS.discreetPackaging,
              ...(isPix ? [] : [TRUST_ITEMS.payOnDelivery]),
              TRUST_ITEMS.noSignup,
            ]}
          />
        </aside>
      </div>

      {/* Celular: total sempre visível + CTA da etapa (some com o teclado). */}
      <div aria-hidden="true" className="h-(--dock-h) lg:hidden" />
      <BottomDock
        label="Total e próxima etapa"
        data-testid="checkout-dock"
        className="lg:hidden"
      >
        {/* Tela baixa (teclado aberto em navegadores que encolhem o layout,
            celular deitado): uma linha só com o total e o CTA curto, que
            nunca encolhe nem sai da tela. */}
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 pb-3 pt-2.5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:py-2">
          <div className="flex items-baseline justify-between gap-3 text-sm [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:flex-1">
            <span className="min-w-0 truncate text-muted-foreground [@media(max-height:500px)]:hidden">
              {units(itemCount)} ·{" "}
              <span aria-live="polite">{feeText}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-muted-foreground [@media(max-height:500px)_and_(max-width:359px)]:sr-only">
                Total
              </span>
              <Price cents={orderTotalCents} size="lg" />
            </span>
          </div>
          <Button
            type="submit"
            form={FORM_ID}
            size="lg"
            aria-label={ctaName}
            className="w-full [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:min-w-36 [@media(max-height:500px)]:shrink-0"
            loading={isSubmitting}
            loadingLabel="Enviando pedido"
          >
            <span className="contents [@media(max-height:500px)]:hidden">
              {ctaContent}
            </span>
            <span className="hidden [@media(max-height:500px)]:inline">
              {ctaShortLabel}
            </span>
          </Button>
        </div>
      </BottomDock>
    </>
  );
}
