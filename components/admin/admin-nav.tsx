"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { AdminRole } from "@/lib/auth/admin";

const links: Array<{ href: string; label: string; adminOnly: boolean }> = [
  { href: "/admin/orders", label: "Pedidos", adminOnly: false },
  { href: "/admin/recepcao", label: "Recepção", adminOnly: false },
  { href: "/admin/cardapio", label: "Cardápio", adminOnly: false },
  { href: "/admin/dashboard", label: "Dashboard", adminOnly: true },
  { href: "/admin/analytics", label: "Métricas", adminOnly: true },
  { href: "/admin/products", label: "Produtos", adminOnly: true },
  { href: "/admin/inventory", label: "Estoque", adminOnly: true },
  { href: "/admin/settings", label: "Configurações", adminOnly: true },
  { href: "/admin/audit", label: "Auditoria", adminOnly: true },
];

/**
 * Abas do painel numa fila só, que rola na horizontal (com snap) no celular.
 * Todos os destinos continuam na fila; a aba atual entra na área visível ao
 * abrir a página.
 */
export function AdminNav({ role }: { role: AdminRole }) {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement | null>(null);
  const visibleLinks =
    role === "ADMIN" ? links : links.filter((link) => !link.adminOnly);

  // Rola só a fila (scrollLeft), nunca a página, para mostrar a aba atual
  // inteira. A posição escolhida é um ponto de snap (início de uma aba, com o
  // scroll-padding de 16px); senão o snap realinhava a fila depois e a aba
  // ativa voltava a ficar cortada na borda direita (Produtos e Estoque em
  // 390). O <ul> é `relative`, então offsetLeft dos <li> já é relativo a ele.
  useEffect(() => {
    const list = listRef.current;
    const activeItem = list
      ?.querySelector<HTMLElement>("[aria-current=page]")
      ?.closest<HTMLElement>("li");
    if (!list || !activeItem) return;
    const pad = 16;
    const maxScroll = list.scrollWidth - list.clientWidth;
    const start = activeItem.offsetLeft;
    const end = start + activeItem.offsetWidth;
    const fits = (pos: number) => start >= pos + pad - 1 && end <= pos + list.clientWidth - pad + 1;
    if (fits(list.scrollLeft)) return;
    const snaps = Array.from(list.children, (li) => Math.min(Math.max((li as HTMLElement).offsetLeft - pad, 0), maxScroll));
    const target = snaps.find(fits) ?? Math.min(Math.max(start - pad, 0), maxScroll);
    list.scrollLeft = target;
  }, [pathname]);

  return (
    <nav aria-label="Seções do painel">
      <ul
        ref={listRef}
        data-testid="admin-nav-list"
        className={cn(
          "relative flex snap-x snap-proximity gap-1 overflow-x-auto overscroll-x-contain pb-2",
          "pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] scroll-px-4 md:px-6",
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {visibleLinks.map((link) => {
          const isActive = pathname === link.href;

          return (
            <li key={link.href} className="shrink-0 snap-start">
              <Link
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
                  "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted-surface hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
