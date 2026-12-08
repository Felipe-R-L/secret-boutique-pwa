"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useCallback, useState, type MouseEvent } from "react";
import { BedDouble, EyeOff, Menu, Search, ShoppingBag } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { useCartStore } from "@/lib/store/cart-store";
import { useAgeModeStore } from "@/lib/store/age-mode-store";
import { useSavedRoom } from "@/lib/room-session";
import { useHistoryOverlay } from "@/hooks/use-history-overlay";

// Menu lateral (vaul) num chunk à parte: só baixa quando a pessoa encosta no
// botão do menu (pointerdown/foco), não no primeiro carregamento da página.
const loadMobileMenu = () => import("@/components/mobile-menu");
const MobileMenu = dynamic(loadMobileMenu, { ssr: false });

const navLinks = [
  { href: "/", label: "Loja" },
  { href: "/pedidos", label: "Meus Pedidos" },
  { href: "/como-funciona", label: "Como Funciona" },
  { href: "/sobre", label: "Sobre Nós" },
];

/** Evento que a vitrine (Catalog) escuta para focar o campo de busca. */
export const FOCUS_SEARCH_EVENT = "sb-focus-search";

function isModifiedClick(e: MouseEvent) {
  return e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
}

/** Busca: na home foca o campo do catálogo; nas outras páginas leva até ele. */
function SearchButton({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <IconButton asChild aria-label="Buscar produtos" className={className}>
      <Link
        href="/#busca"
        onClick={(e) => {
          if (pathname !== "/" || isModifiedClick(e)) return;
          e.preventDefault();
          window.dispatchEvent(new Event(FOCUS_SEARCH_EVENT));
        }}
      >
        <Search className="size-5" aria-hidden />
      </Link>
    </IconButton>
  );
}

/**
 * Modo discreto = o mesmo catálogo livre (SFW) do AgeGate, com a mesma chave
 * (sb-age-mode) e os mesmos efeitos: itens +18 somem das listas e as fotos
 * +18 ficam borradas. Ligar é direto (alguém chegou perto); desligar volta
 * para a escolha 18+ do AgeGate, porque sair do modo livre exige declarar a
 * idade de novo (igual ao "Mudar catálogo").
 */
function DiscreetToggle() {
  const mode = useAgeModeStore((state) => state.mode);
  const setMode = useAgeModeStore((state) => state.setMode);
  const pressed = mode === "sfw";

  return (
    <IconButton
      aria-label="Modo discreto"
      aria-pressed={pressed}
      title={
        pressed
          ? "Modo discreto ligado: sem itens +18. Toque para ver tudo (18+)."
          : "Modo discreto: esconde os itens +18"
      }
      onClick={() => setMode(mode === "adult" ? "sfw" : "unset")}
      className="text-foreground aria-pressed:bg-primary/40 aria-pressed:text-brand aria-pressed:shadow-[inset_0_0_0_2px_var(--brand)]"
    >
      <EyeOff className="size-5" aria-hidden />
    </IconButton>
  );
}

export function Header() {
  const itemCount = useCartStore((state) => state.getItemCount());
  const room = useSavedRoom();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Monta o menu na 1ª abertura e o mantém montado (a animação de fechar roda).
  const [menuMounted, setMenuMounted] = useState(false);

  const closeMenu = useCallback(() => setMobileOpen(false), []);
  // Voltar do Android/navegador fecha o menu em vez de sair da página.
  useHistoryOverlay(mobileOpen, closeMenu);

  // Link do menu: fecha primeiro e navega depois que a entrada do histórico
  // do menu sai da pilha; assim o "voltar" da página nova não cai numa cópia
  // da página anterior.
  const navigateFromMenu = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    setMobileOpen(false);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      window.removeEventListener("popstate", go);
      router.push(href);
    };
    window.addEventListener("popstate", go);
    window.setTimeout(go, 400);
  };

  return (
    <>
      {/* Faixa do topo. Com o quarto do QR salvo, fala com o hóspede. */}
      <div className="bg-gradient-to-r from-pastel-rose/80 via-pastel-lavender/60 to-pastel-peach/80 pt-safe px-safe">
        <p
          data-testid={room ? "room-strip" : "announcement"}
          className="mx-auto flex h-8 max-w-7xl items-center justify-center gap-1.5 truncate px-4 text-xs font-medium text-foreground sm:text-sm"
        >
          {room ? (
            <>
              <BedDouble className="size-4 shrink-0 text-brand" aria-hidden />
              <span className="truncate">
                Entregamos no <strong className="font-semibold">quarto {room}</strong> · pague na entrega
              </span>
            </>
          ) : (
            <span className="truncate">Retirada 100% anônima · Sem contato · 14h às 5h</span>
          )}
        </p>
      </div>

      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 px-safe backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-2 sm:px-4 md:px-6 lg:h-18">
          {/* Celular: menu + busca | logo | olho + sacola (logo centralizado). */}
          <div className="flex flex-1 items-center lg:hidden">
            <IconButton
              aria-label="Abrir menu"
              onPointerDown={() => void loadMobileMenu()}
              onFocus={() => void loadMobileMenu()}
              onClick={() => {
                setMenuMounted(true);
                setMobileOpen(true);
              }}
            >
              <Menu className="size-5" aria-hidden />
            </IconButton>
            <SearchButton />
          </div>

          <Link href="/" className="flex shrink-0 items-center rounded-lg">
            <img
              src="/logo.png"
              alt="Secret Boutique"
              width={324}
              height={118}
              className="h-9 w-auto lg:h-12"
            />
          </Link>

          <nav aria-label="Principal" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-foreground/90 transition-colors duration-(--dur-fast) hover:bg-muted-surface hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex flex-1 items-center justify-end lg:flex-none">
            <SearchButton className="hidden lg:inline-flex" />
            <DiscreetToggle />
            <IconButton asChild aria-label="Ver carrinho" className="relative">
              <Link href="/cart">
                <ShoppingBag className="size-5" aria-hidden />
                {itemCount > 0 && (
                  <span
                    aria-hidden
                    className="absolute right-0.5 top-0.5 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-5 text-primary-foreground ring-2 ring-background tnum"
                  >
                    {itemCount > 9 ? "9+" : itemCount}
                  </span>
                )}
              </Link>
            </IconButton>
          </div>
        </div>
      </header>

      {/* Menu lateral: arrastar para a esquerda fecha (vaul), X de 44px. */}
      {menuMounted && (
        <MobileMenu
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          links={navLinks}
          onNavigate={navigateFromMenu}
        />
      )}
    </>
  );
}
