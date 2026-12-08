"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Image from "next/image";
import { ArrowRight, Bike, ChevronLeft, ChevronRight, MapPin, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Price } from "@/components/ui/price";
import { TrustBadges, TRUST_ITEMS } from "@/components/ui/trust-badges";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { Product } from "@/lib/store/cart-store";
import { getPrimaryProductImage } from "@/lib/product-images";
import { hasProductVariants } from "@/lib/product-variants";
import { cn } from "@/lib/utils";
import { useAgeModeHydrated } from "@/lib/store/age-mode-store";

interface HeroSectionProps {
  onProductSelect: (product: Product) => void;
  featuredProducts: Product[];
  heroTitle: string;
  /** Linhas do título na Fraunces a partir de 1024px (lib/hero-title-lines). */
  heroTitleLines?: number;
  heroSubtitle: string;
  stats: {
    completedOrdersCount: number;
    averageRating: number | null;
    totalReviews: number;
  };
}

const ROTATE_MS = 5000;

// Benefícios em chips (antes eram 4 linhas empilhadas no celular). Só
// promessas que a loja já faz no site.
const BENEFITS = [
  TRUST_ITEMS.payOnDelivery,
  TRUST_ITEMS.discreetPackaging,
  TRUST_ITEMS.anonymousPickup,
  { id: "motoboy", icon: Bike, title: "Motoboy na região" },
];

/**
 * Hero da home. No celular é compacto (título + subtítulo do admin, chips de
 * benefícios e uma faixa de destaques de ~90px) para o catálogo começar na
 * primeira dobra. A partir de 1024px volta o palco com o card grande.
 */
export function HeroSection({
  onProductSelect,
  featuredProducts,
  heroTitle,
  heroTitleLines = 3,
  heroSubtitle,
  stats,
}: HeroSectionProps) {
  const count = featuredProducts.length;
  const [api, setApi] = useState<CarouselApi>();
  const [selected, setSelected] = useState(0);
  const [paused, setPaused] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);
  // Pontos e contador só depois de ler o modo salvo: o HTML estático tem os
  // destaques livres (ex.: 4) e o 18+ tem mais (ex.: 8).
  const modeReady = useAgeModeHydrated();

  useEffect(() => {
    if (!api) return;

    const onSelect = () => setSelected(api.selectedScrollSnap());
    const onPointerDown = () => setUserInteracted(true);

    onSelect();
    api.on("select", onSelect);
    api.on("pointerDown", onPointerDown);

    return () => {
      api.off("select", onSelect);
      api.off("pointerDown", onPointerDown);
    };
  }, [api]);

  // Autoplay suave até o primeiro gesto do usuário (swipe/seta/dot);
  // depois disso o controle é só manual, e pausa no hover.
  useEffect(() => {
    if (!api || count <= 1 || paused || userInteracted) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = setInterval(() => api.scrollNext(), ROTATE_MS);
    return () => clearInterval(timer);
  }, [api, count, paused, userInteracted]);

  const slotAt = (offset: number) =>
    count > 0 ? featuredProducts[(selected + offset) % count] : undefined;

  const small1 = count > 1 ? slotAt(1) : undefined;
  const small2 = count > 2 ? slotAt(2) : undefined;

  const showOrders = stats.completedOrdersCount >= 20;
  const showRating = stats.averageRating !== null && stats.totalReviews > 0;

  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-pastel-rose/20 via-background to-pastel-sage/15" />
      <div className="absolute -left-32 -top-32 size-80 rounded-full bg-pastel-lavender/15 blur-3xl" />
      <div className="pointer-events-none absolute right-0 top-1/2 hidden size-[42rem] -translate-y-1/2 translate-x-1/4 rounded-full bg-pastel-rose/25 blur-3xl lg:block" />

      <div className="relative mx-auto max-w-7xl px-4 pb-3 pt-4 short-phone:pt-3 md:px-6 md:pb-8 md:pt-8 landscape-phone:pb-3 landscape-phone:pt-4 lg:py-8 xl:py-10">
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-12 xl:gap-16">
          <div className="flex min-w-0 flex-col justify-center gap-3 lg:gap-5">
            <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-pastel-rose/30 px-3 py-1 text-xs font-medium text-foreground short-phone:hidden md:text-sm landscape-phone:hidden">
              <MapPin className="size-3.5 text-brand" aria-hidden />
              Sex shop em Pitangueiras
              <span className="max-[359px]:hidden"> · entrega discreta</span>
            </p>

            <div className="space-y-1.5 lg:space-y-3">
              {/* Desktop: reserva as linhas que o título terá na Fraunces
                  (calculadas no servidor). A Fraunces entra sem preload
                  (decisão da It1, banda para o LCP) e o fallback, mais
                  estreito, quebrava em menos linhas: a troca empurrava o hero
                  (CLS 0,019 em 1440). Com a reserva exata, título curto não
                  deixa buraco. */}
              <h1
                id="hero-title"
                style={{ "--hero-title-lines": heroTitleLines } as CSSProperties}
                className="text-h1 text-balance text-foreground md:text-4xl md:leading-tight lg:min-h-[calc(var(--hero-title-lines)*1lh)] lg:text-5xl xl:text-6xl"
              >
                {heroTitle}
              </h1>
              <p className="line-clamp-2 max-w-lg text-sm leading-5 text-muted-foreground short-phone:line-clamp-1 md:line-clamp-none md:text-lg md:leading-relaxed lg:text-base lg:leading-7 landscape-phone:line-clamp-2 landscape-phone:text-sm landscape-phone:leading-5">
                {heroSubtitle}
              </p>
            </div>

            <TrustBadges
              items={BENEFITS}
              layout="row"
              aria-label="Benefícios da loja"
              data-fab-avoid
              className="-mx-4 px-4 [&>li]:text-[13px] md:mx-0 md:px-0"
            />

            {/* Prova social + CTA: empilhados até 1023px (contents); no
                desktop dividem a mesma linha para o catálogo subir. */}
            <div className="contents lg:flex lg:flex-wrap lg:items-center lg:gap-6">
              {/* Prova social: só com volume que convença. Linha miúda no
                celular, cartões a partir de 768px. */}
              {(showOrders || showRating) && (
                <div className="flex items-center gap-3 text-xs text-muted-foreground md:gap-6 landscape-phone:hidden">
                  {showOrders && (
                    <p className="md:rounded-2xl md:bg-pastel-lavender/20 md:px-4 md:py-3">
                      <span className="font-semibold text-foreground md:block md:font-display md:text-3xl md:font-medium">
                        +{stats.completedOrdersCount}
                      </span>{" "}
                      Retiradas Anônimas
                    </p>
                  )}
                  {showRating && (
                    <p className="inline-flex items-center gap-1 md:block md:rounded-2xl md:bg-pastel-peach/20 md:px-4 md:py-3">
                      <Star className="size-3.5 fill-current text-brand md:hidden" aria-hidden />
                      <span className="font-semibold text-foreground md:block md:font-display md:text-3xl md:font-medium tnum">
                        {stats.averageRating!.toLocaleString("pt-BR", {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}
                      </span>
                      <span className="md:hidden" aria-hidden>
                        {" "}
                        ·{" "}
                      </span>
                      <span className="sr-only md:not-sr-only"> </span>
                      {stats.totalReviews} {stats.totalReviews === 1 ? "avaliação" : "avaliações"}
                    </p>
                  )}
                </div>
              )}

              <div className="hidden md:flex landscape-phone:hidden">
                <Button
                  size="lg"
                  className="group h-12 px-6 md:h-14 md:px-8"
                  onClick={() => {
                    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  Explorar Catálogo
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-1"
                    aria-hidden
                  />
                </Button>
              </div>
            </div>
          </div>

          {/* Destaques */}
          <div
            className="relative min-w-0"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            {count > 0 && (
              <div
                aria-hidden
                className="absolute -inset-3 hidden -rotate-2 rounded-[2rem] bg-gradient-to-br from-pastel-rose/40 via-pastel-lavender/30 to-pastel-peach/40 lg:block"
              />
            )}

            {count > 0 && (
              <Carousel
                setApi={setApi}
                opts={{ loop: count > 1 }}
                aria-label="Destaques"
                className="relative"
              >
                <CarouselContent className="-ml-3">
                  {featuredProducts.map((product, index) => (
                    <CarouselItem key={product.id} className="pl-3 md:basis-1/2 lg:basis-full">
                      <button
                        type="button"
                        onClick={() => onProductSelect(product)}
                        className="group flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-card p-2 text-left shadow-paper transition-shadow duration-(--dur-base) hover:shadow-hover lg:block lg:rounded-3xl lg:p-0 lg:shadow-2xl"
                      >
                        <div className="relative size-20 shrink-0 overflow-hidden rounded-arch-sm bg-muted lg:aspect-[16/10] lg:size-auto lg:w-full lg:rounded-none">
                          <Image
                            src={getPrimaryProductImage(product)}
                            alt={product.name}
                            fill
                            className="object-cover transition-transform duration-700 group-hover:scale-105"
                            sizes="(max-width: 1023px) 80px, 50vw"
                            priority={index === 0}
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5 lg:space-y-2 lg:border-t lg:border-border lg:p-6">
                          <span className="block text-caption text-brand lg:inline-block lg:rounded-full lg:bg-pastel-rose/40 lg:px-3 lg:py-1 lg:text-foreground">
                            Em destaque
                          </span>
                          <div className="lg:flex lg:items-end lg:justify-between lg:gap-3">
                            <p className="line-clamp-2 text-[15px] font-medium leading-5 text-foreground lg:min-h-16 lg:font-display lg:text-2xl lg:leading-8">
                              {product.name}
                            </p>
                            <Price
                              cents={product.price_cents}
                              from={hasProductVariants(product)}
                              size="md"
                              className="shrink-0 lg:text-[26px] lg:leading-8"
                            />
                          </div>
                        </div>
                      </button>
                    </CarouselItem>
                  ))}
                </CarouselContent>

                {/* Controles: a fila (h-11, setas de 44px) sai já no HTML do
                    servidor, para nada mudar de lugar quando o modo 18+ é lido.
                    Só os pontos e o contador esperam o modo (a quantidade de
                    destaques muda: livres x 18+). Cada ponto é um botão de
                    24×44 com o ponto visual pequeno no meio. */}
                {count > 0 && (
                  <div className="mt-1 flex h-11 items-center justify-between lg:mt-4 lg:justify-center lg:gap-3">
                    <IconButton
                      aria-label="Destaque anterior"
                      className={cn(count <= 1 && "invisible")}
                      onClick={() => {
                        setUserInteracted(true);
                        api?.scrollPrev();
                      }}
                    >
                      <ChevronLeft className="size-5" aria-hidden />
                    </IconButton>
                    {modeReady && count > 1 && (
                      <div className="flex items-center">
                        {featuredProducts.map((product, index) => (
                          <button
                            key={product.id}
                            type="button"
                            aria-label={`Ver destaque ${index + 1}`}
                            aria-current={index === selected}
                            onClick={() => {
                              setUserInteracted(true);
                              api?.scrollTo(index);
                            }}
                            className="group/dot grid h-11 w-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "block h-2 rounded-full transition-all",
                                index === selected
                                  ? "w-5 bg-brand"
                                  : "w-2 bg-border-strong/50 group-hover/dot:bg-border-strong",
                              )}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                    {/* Contador: no canto do card até 1023px (a fila fica só com
                        setas e pontos, que cabem em 320px); no desktop vai para
                        a fila, porque o canto fica sob o card flutuante. Sobre o
                        card ele não captura toque (o toque abre o destaque). */}
                    {modeReady && count > 1 && (
                      <span
                        data-testid="hero-counter"
                        className="pointer-events-none absolute right-2.5 top-2 z-10 rounded-full bg-surface-raised/85 px-2 py-0.5 text-xs tnum text-muted-foreground lg:pointer-events-auto lg:static lg:order-none lg:bg-transparent lg:px-0"
                      >
                        {selected + 1}/{count}
                      </span>
                    )}
                    <IconButton
                      data-fab-avoid
                      aria-label="Próximo destaque"
                      className={cn("lg:order-last", count <= 1 && "invisible")}
                      onClick={() => {
                        setUserInteracted(true);
                        api?.scrollNext();
                      }}
                    >
                      <ChevronRight className="size-5" aria-hidden />
                    </IconButton>
                  </div>
                )}
              </Carousel>
            )}

            {/* Cards flutuantes (só desktop) */}
            {[small1, small2].map((item, i) =>
              item ? (
                <button
                  key={i}
                  type="button"
                  onClick={() => onProductSelect(item)}
                  className={cn(
                    "group absolute -top-5 z-10 hidden w-28 overflow-hidden rounded-2xl bg-card text-left shadow-xl ring-1 ring-border/30 transition-transform hover:-translate-y-1 lg:block",
                    i === 0 ? "-right-4 xl:-right-8 xl:w-36" : "-left-4 xl:-left-8 xl:w-32",
                  )}
                >
                  <div key={item.id} className="animate-in fade-in zoom-in-95 duration-500">
                    <div className="relative aspect-square">
                      <Image
                        src={getPrimaryProductImage(item)}
                        alt={item.name}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-110"
                        sizes="144px"
                      />
                    </div>
                    <div className="p-2 xl:p-3">
                      <p className="truncate text-xs font-medium text-foreground">{item.name}</p>
                      <Price
                        cents={item.price_cents}
                        from={hasProductVariants(item)}
                        size="sm"
                        tone="foreground"
                      />
                    </div>
                  </div>
                </button>
              ) : null,
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
