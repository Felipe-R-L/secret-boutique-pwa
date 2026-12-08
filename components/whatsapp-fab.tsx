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
/** Alturas alternativas da aba (px, + = para baixo) quando a posição padrão
 * bate num CTA colado à borda direita (ex.: seta "Próximo destaque" do hero
 * em 320×568, onde o botão sumia na 1ª dobra). */
const TAB_OFFSETS = [0, 24, 44, -28, -56];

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

function overlapsAvoided(rect: Rect, margin = AVOID_MARGIN) {
  const avoid = document.querySelectorAll<HTMLElement>("[data-fab-avoid]");
  for (const el of Array.from(avoid)) {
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
 * um CTA ([data-fab-avoid]: "Pôr na sacola", "Ver opções", CTA do produto):
 * - com dock (sacola ou compra do produto), ele mora dentro do dock;
 * - rolando, some (sem capturar toque) e volta quando a rolagem para;
 * - parado sobre um CTA, recolhe numa aba de 24px colada à borda direita
 *   (fora da área dos botões); se nem a aba couber, espera a próxima parada.
 * No desktop fica como sempre, no canto.
 */
export function WhatsappFab() {
  const pathname = usePathname();
  const compact = useMediaQuery("(max-width: 1023px)");
  const cartDock = useCartDock();
  const productDock = useDockStore((state) => state.productDock);
  const [state, setState] = useState<"full" | "tab" | "hidden">("full");
  const [tabOffset, setTabOffset] = useState(0);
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
    const full: Rect = { left: right - 56, right, top: bottom - 56, bottom };
    if (!overlapsAvoided(full)) return setState("full");
    for (const dy of TAB_OFFSETS) {
      const tab: Rect = { left: vw - 24, right: vw, top: bottom - 50 + dy, bottom: bottom - 6 + dy };
      if (tab.bottom > window.innerHeight - 8) continue;
      if (!overlapsAvoided(tab, 2)) {
        setTabOffset(dy);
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
        shown === "tab" && tabOffset ? ({ "--fab-tab-y": `${tabOffset}px` } as CSSProperties) : undefined
      }
      onClick={() => trackEvent("whatsapp_click", { props: { from: "fab" } })}
      className={cn(
        "group fixed bottom-[5.5rem] right-[max(1rem,var(--safe-right))] z-40 flex size-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-lg shadow-black/20 lg:bottom-6 lg:right-6",
        "transition-[translate,scale,opacity] duration-(--dur-base) ease-standard hover:scale-105 active:scale-95",
        // Aba: o mesmo link, deslocado para a borda; sobra uma lingueta de 24px.
        shown === "tab" &&
          "translate-x-[calc(100%-1.5rem+max(1rem,var(--safe-right)))] translate-y-[var(--fab-tab-y,0px)] hover:scale-100 active:scale-100",
        shown === "hidden" && "pointer-events-none translate-y-2 scale-90 opacity-0",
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
