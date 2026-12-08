"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { WHATSAPP_URL } from "@/lib/site-contact";
import { trackEvent } from "@/lib/analytics/client";
import { WhatsappIcon } from "@/components/icons/whatsapp";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useCartDock } from "@/hooks/use-cart-dock";
import { useDockStore } from "@/lib/store/dock-store";
import { cn } from "@/lib/utils";

// Botão é da vitrine/loja — não aparece no painel admin nem nas telas de
// auth, nem no carrinho/checkout, onde cobria as opções do formulário.
const HIDDEN_PREFIXES = ["/admin", "/auth", "/cart", "/checkout"];

/** Quanto tempo sem rolar para o botão voltar. */
const SCROLL_IDLE_MS = 260;
/** Folga ao redor do botão na checagem de sobreposição. */
const AVOID_MARGIN = 8;
/** Até quanto o botão (ou a aba) pode subir/descer da posição padrão para
 * achar uma faixa livre. Na 1ª tela da home, a busca e as pílulas caem na
 * faixa do FAB em quase todo celular (360×640, 375×667, 390×664…). */
const MAX_UP = 200;
const MAX_DOWN = 120;
/** Folga mínima até a borda de baixo da tela (botão / aba de 24px). */
const BOTTOM_GAP = 12;
const TAB_BOTTOM_GAP = 4;

/** Deslocamentos verticais em ordem de proximidade: 0, +8, −8, +16, −16… */
function verticalOffsets(): number[] {
  const out = [0];
  for (let d = 8; d <= Math.max(MAX_UP, MAX_DOWN); d += 8) {
    if (d <= MAX_DOWN) out.push(d);
    if (d <= MAX_UP) out.push(-d);
  }
  return out;
}
const OFFSETS = verticalOffsets();

/** WhatsApp dentro de um dock (sacola ou compra do produto): 44px, na mesma linha. */
export function DockWhatsappButton() {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar no WhatsApp"
      onClick={() => trackEvent("whatsapp_click", { props: { from: "dock" } })}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-whatsapp text-white shadow-paper outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <WhatsappIcon className="size-6" />
    </a>
  );
}

type Rect = { left: number; top: number; right: number; bottom: number };

/** O que o FAB nunca cobre: qualquer controle visível (botão, link, campo)
 * e o que estiver marcado com [data-fab-avoid] (ex.: fila de pílulas). Um
 * toque ali abriria o WhatsApp e tiraria a pessoa da loja. */
const AVOID_SELECTOR =
  "[data-fab-avoid], a[href], button, input, select, textarea, summary, [role=button]";

function overlapsAvoided(rect: Rect, margin = AVOID_MARGIN) {
  const avoid = document.querySelectorAll<HTMLElement>(AVOID_SELECTOR);
  for (const el of Array.from(avoid)) {
    // O próprio FAB, a barra escondida (inert) e o que está atrás de um modal.
    if (el.closest("[data-testid=whatsapp-fab], [inert], [aria-hidden=true]")) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (
      r.left < rect.right + margin &&
      r.right > rect.left - margin &&
      r.top < rect.bottom + margin &&
      r.bottom > rect.top - margin
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Botão flutuante do WhatsApp. No celular/tablet ele nunca fica por cima de
 * um controle (AVOID_SELECTOR: CTAs, busca, pílulas, links, campos):
 * - com dock (sacola ou compra do produto), ele mora dentro do dock;
 * - rolando, some (sem capturar toque) e volta quando a rolagem para;
 * - parado, procura a posição livre mais próxima da padrão (sobe até 200px,
 *   desce até 120px); sem nenhuma, recolhe numa aba de 24px colada à borda
 *   direita; se nem a aba couber, espera a próxima parada.
 * No desktop fica como sempre, no canto.
 */
export function WhatsappFab() {
  const pathname = usePathname();
  const compact = useMediaQuery("(max-width: 1023px)");
  const cartDock = useCartDock();
  const productDock = useDockStore((state) => state.productDock);
  const [state, setState] = useState<"full" | "tab" | "hidden">("full");
  const [offset, setOffset] = useState(0);
  const ref = useRef<HTMLAnchorElement | null>(null);
  const hiddenRoute = HIDDEN_PREFIXES.some((prefix) => pathname?.startsWith(prefix));
  const inDock = compact && (cartDock.visible || productDock);
  const floating = compact && !hiddenRoute && !inDock;

  const settle = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const vw = document.documentElement.clientWidth;
    const css = getComputedStyle(el);
    const bottom = window.innerHeight - parseFloat(css.bottom || "0");
    const right = vw - parseFloat(css.right || "0");
    const maxBottom = window.innerHeight - BOTTOM_GAP;
    // 1º o botão inteiro, na posição mais próxima da padrão que não cubra
    // nenhum [data-fab-avoid]; depois a aba de 24px na borda; senão some.
    for (const dy of OFFSETS) {
      const full: Rect = { left: right - 56, right, top: bottom - 56 + dy, bottom: bottom + dy };
      if (full.bottom > maxBottom || full.top < 0) continue;
      if (!overlapsAvoided(full)) {
        setOffset(dy);
        return setState("full");
      }
    }
    for (const dy of OFFSETS) {
      // A aba é o mesmo link com 44px de altura, deslocado para a borda.
      const tab: Rect = { left: vw - 24, right: vw, top: bottom - 44 + dy, bottom: bottom + dy };
      if (tab.bottom > window.innerHeight - TAB_BOTTOM_GAP || tab.top < 0) continue;
      if (!overlapsAvoided(tab, 2)) {
        setOffset(dy);
        return setState("tab");
      }
    }
    setState("hidden");
  }, []);

  useEffect(() => {
    if (!floating) {
      setState("full");
      return;
    }
    let timer = 0;
    const onScroll = () => {
      setState("hidden");
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, SCROLL_IDLE_MS);
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, SCROLL_IDLE_MS);
    };
    settle();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", later);
    // A grade muda sem rolar (filtro de categoria, imagens carregando).
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(later) : null;
    ro?.observe(document.body);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", later);
      ro?.disconnect();
    };
  }, [floating, settle, pathname]);

  if (hiddenRoute || inDock) return null;

  const shown = floating ? state : "full";

  return (
    <a
      ref={ref}
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar no WhatsApp"
      data-state={shown}
      data-testid="whatsapp-fab"
      inert={shown === "hidden" || undefined}
      style={
        floating && shown !== "hidden" && offset ? ({ "--fab-y": `${offset}px` } as CSSProperties) : undefined
      }
      onClick={() => trackEvent("whatsapp_click", { props: { from: "fab" } })}
      className={cn(
        "group fixed bottom-[5.5rem] right-[max(1rem,var(--safe-right))] z-40 translate-y-[var(--fab-y,0px)] flex items-center justify-center rounded-full bg-whatsapp text-white shadow-lg shadow-black/20 lg:bottom-6 lg:right-6",
        "transition-[translate,scale,opacity] duration-(--dur-base) ease-standard hover:scale-105 active:scale-95",
        // Aba: o mesmo link, deslocado para a borda; sobra uma lingueta de 24px.
        shown === "tab" ? "h-11 w-14" : "size-14",
        shown === "tab" &&
          "translate-x-[calc(100%-1.5rem+max(1rem,var(--safe-right)))] hover:scale-100 active:scale-100",
        shown === "hidden" && "pointer-events-none scale-90 opacity-0",
      )}
    >
      <WhatsappIcon
        className={cn(
          "size-7 transition-[translate,scale] duration-(--dur-base)",
          shown === "tab" && "-translate-x-4 scale-75",
        )}
      />
      <span
        className={cn(
          "pointer-events-none absolute inset-0 -z-10 rounded-full bg-whatsapp opacity-60 motion-safe:animate-ping-soft",
          shown !== "full" && "hidden",
        )}
      />
    </a>
  );
}
