import Link from "next/link";
import { Shield, Package, Lock, Heart, Instagram } from "lucide-react";
import {
  INSTAGRAM_URL,
  INSTAGRAM_HANDLE,
  WHATSAPP_NUMBER,
  WHATSAPP_URL,
  formatWhatsapp,
} from "@/lib/site-contact";
import { DELIVERY_ZONES } from "@/lib/delivery-zones";
import { cityPath } from "@/lib/storefront-paths";
import { WhatsappIcon } from "@/components/icons/whatsapp";
import {
  CONTACT_EMAIL,
  PICKUP_PLACE_NAME,
  STORE_ADDRESS,
  STORE_HOURS_LABEL,
} from "@/lib/site";
import { TrackedLink } from "@/components/analytics/tracked-link";

const trustBadges = [
  {
    icon: Package,
    title: "Embalagem Discreta",
    description: "Embalagem neutra sem identificação",
    iconBg: "bg-pastel-peach/40",
  },
  {
    icon: Shield,
    title: "Compra Segura",
    description: "Proteção total dos seus dados",
    iconBg: "bg-pastel-sage/40",
  },
  {
    icon: Lock,
    title: "Privacidade",
    description: "Sua privacidade é nossa prioridade",
    iconBg: "bg-pastel-lavender/40",
  },
  {
    icon: Heart,
    title: "Qualidade Premium",
    description: "Produtos selecionados com cuidado",
    iconBg: "bg-pastel-rose/40",
  },
];

const navLinks = [
  { href: "/", label: "Loja" },
  { href: "/como-funciona", label: "Como Funciona" },
  { href: "/sobre", label: "Sobre Nós" },
  { href: "/privacidade", label: "Privacidade" },
];

export function Footer() {
  return (
    <footer className="border-t border-border bg-card px-safe pb-safe">
      {/* Selos de confiança: linhas compactas (ícone + texto) em vez de
          quatro cartões altos — no celular ocupavam uma tela inteira. */}
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8 lg:py-10">
        <ul className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {trustBadges.map(badge => (
            <li key={badge.title} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={`grid h-10 w-9 shrink-0 place-items-center rounded-arch-sm text-brand ${badge.iconBg}`}
              >
                <badge.icon className="size-[18px]" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {badge.title}
                </p>
                <p
                  className="text-xs text-muted-foreground"
                >
                  {badge.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Navigation links */}
      <div className="border-t border-border/60 bg-gradient-to-b from-card to-pastel-lavender/10">
        <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
          <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between">
            <div className="flex flex-col items-center gap-2 md:items-start">
              <img
                src="/logo.png"
                alt="Secret Boutique"
                width={324}
                height={118}
                className="h-10 w-auto opacity-70"
              />
              <p
                className="text-xs text-muted-foreground"
              >
                Bem-estar sexual com privacidade e sem julgamentos
              </p>

              {/* Dados de contato visíveis: mesmos do Perfil no Google. */}
              <address
                className="mt-1 space-y-0.5 text-center text-xs not-italic text-muted-foreground md:text-left"
              >
                <p>
                  Retirada: {PICKUP_PLACE_NAME} · {STORE_ADDRESS.streetAddress},{" "}
                  {STORE_ADDRESS.addressLocality}/{STORE_ADDRESS.addressRegion}
                </p>
                <p>Atendimento {STORE_HOURS_LABEL}</p>
                <p>
                  WhatsApp {formatWhatsapp(WHATSAPP_NUMBER)} ·{" "}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </p>
              </address>

              <div className="mt-2 flex items-center gap-3">
                <TrackedLink
                  event="instagram_click"
                  from="footer"
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Instagram @${INSTAGRAM_HANDLE}`}
                  className="flex size-11 items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-pastel-rose/40"
                >
                  <Instagram className="size-4" />
                </TrackedLink>
                <TrackedLink
                  event="whatsapp_click"
                  from="footer"
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="flex size-11 items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-whatsapp/15 hover:text-whatsapp"
                >
                  <WhatsappIcon className="size-4" />
                </TrackedLink>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2 md:items-end">
              <nav aria-label="Rodapé" className="flex flex-wrap justify-center gap-x-4 md:gap-x-6">
                {navLinks.map(link => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="py-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <nav
                aria-label="Cidades com entrega"
                className="flex flex-wrap items-center justify-center gap-x-4 text-sm text-muted-foreground md:justify-end"
              >
                <span>Entregamos em</span>
                {DELIVERY_ZONES.map(zone => (
                  <Link
                    key={zone.city}
                    href={cityPath(zone.city)}
                    className="py-3 transition-colors hover:text-foreground"
                  >
                    {zone.city}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
        </div>
      </div>

      {/* Copyright section */}
      <div className="border-t border-border/60">
        <div className="mx-auto max-w-7xl px-4 py-5 md:px-6">
          <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
            <p
              className="text-sm text-muted-foreground"
            >
              &copy; {new Date().getFullYear()} The Secret Boutique. Todos os
              direitos reservados.
            </p>
            <p
              className="text-xs text-muted-foreground"
            >
              Somente para maiores de 18 anos
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
