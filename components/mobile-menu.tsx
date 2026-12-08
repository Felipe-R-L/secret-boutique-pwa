"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { Drawer as DrawerPrimitive } from "vaul";
import { ChevronRight, Instagram, X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { WhatsappIcon } from "@/components/icons/whatsapp";
import { trackEvent } from "@/lib/analytics/client";
import {
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  WHATSAPP_NUMBER,
  WHATSAPP_URL,
  formatWhatsapp,
} from "@/lib/site-contact";
import { PICKUP_PLACE_NAME, STORE_HOURS_LABEL } from "@/lib/site";

type NavLink = { href: string; label: string };

/**
 * Menu lateral do celular (vaul, pela esquerda). Fica num chunk à parte: o
 * cabeçalho só carrega este arquivo quando a pessoa encosta no botão do menu,
 * para o vaul não pesar no primeiro carregamento de cada página.
 */
export default function MobileMenu({
  open,
  onOpenChange,
  links,
  onNavigate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  links: NavLink[];
  onNavigate: (e: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  return (
    <DrawerPrimitive.Root open={open} onOpenChange={onOpenChange} direction="left" autoFocus>
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-(--overlay-blur) motion-reduce:backdrop-blur-none" />
        <DrawerPrimitive.Content
          aria-describedby={undefined}
          data-testid="mobile-menu"
          className="fixed inset-y-0 left-0 z-50 flex h-full w-80 max-w-[85vw] flex-col rounded-r-sheet bg-surface text-foreground shadow-sheet outline-none pt-safe pb-safe pl-safe"
        >
          <div className="flex items-center justify-between gap-2 py-2 pl-5 pr-2">
            <DrawerPrimitive.Title className="text-h2 text-foreground">Menu</DrawerPrimitive.Title>
            <DrawerPrimitive.Close asChild>
              <IconButton aria-label="Fechar menu" className="text-muted-foreground hover:text-foreground">
                <X className="size-5" aria-hidden />
              </IconButton>
            </DrawerPrimitive.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            <nav aria-label="Menu" className="flex flex-col gap-1 px-3 pt-2">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={(e) => onNavigate(e, link.href)}
                  className="flex min-h-12 items-center rounded-lg px-3 text-base font-medium text-foreground transition-colors duration-(--dur-fast) hover:bg-muted-surface"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            {/* Contato: os mesmos perfis do rodapé, a um toque de quem está no celular. */}
            <section aria-labelledby="menu-contact" className="mt-4 border-t border-border px-3 pt-4">
              <h2 id="menu-contact" className="px-3 pb-1 text-caption text-muted-foreground">
                Fale com a gente
              </h2>
              <ul className="flex flex-col gap-1">
                <li>
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp"
                    onClick={() => trackEvent("whatsapp_click", { props: { from: "menu" } })}
                    className="flex min-h-14 items-center gap-3 rounded-lg px-3 transition-colors duration-(--dur-fast) hover:bg-muted-surface"
                  >
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-whatsapp text-white">
                      <WhatsappIcon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-medium text-foreground">WhatsApp</span>
                      <span className="block text-sm text-muted-foreground tnum">
                        {formatWhatsapp(WHATSAPP_NUMBER)}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </a>
                </li>
                <li>
                  <a
                    href={INSTAGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Instagram @${INSTAGRAM_HANDLE}`}
                    onClick={() => trackEvent("instagram_click", { props: { from: "menu" } })}
                    className="flex min-h-14 items-center gap-3 rounded-lg px-3 transition-colors duration-(--dur-fast) hover:bg-muted-surface"
                  >
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-pastel-rose/50 text-brand">
                      <Instagram className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-medium text-foreground">Instagram</span>
                      <span className="block truncate text-sm text-muted-foreground">@{INSTAGRAM_HANDLE}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </a>
                </li>
              </ul>
            </section>
          </div>

          <div className="border-t border-border px-5 py-3">
            <p className="text-xs leading-5 text-muted-foreground">
              Retirada anônima no {PICKUP_PLACE_NAME}, {STORE_HOURS_LABEL}.
            </p>
            <Link
              href="/privacidade"
              onClick={(e) => onNavigate(e, "/privacidade")}
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline"
            >
              Privacidade
            </Link>
          </div>
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
