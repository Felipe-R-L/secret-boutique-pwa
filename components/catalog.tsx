"use client";

import { trackEvent } from "@/lib/analytics/client";
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { LayoutGrid, Search, X } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { ProductQuickView } from "@/components/product-quick-view";
import { HeroSection } from "@/components/hero-section";
import { FOCUS_SEARCH_EVENT } from "@/components/header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { ScrollRow } from "@/components/ui/scroll-row";
import { Product } from "@/lib/store/cart-store";
import { useAgeModeHydrated, useAgeModeStore } from "@/lib/store/age-mode-store";
import { slugify } from "@/lib/slug";
import { usePrefersReducedMotion } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

interface CatalogProps {
  products: Product[];
  categories: string[];
  featuredProducts: Product[];
  heroTitle: string;
  heroTitleLines?: number;
  heroSubtitle: string;
  stats: {
    completedOrdersCount: number;
    averageRating: number | null;
    totalReviews: number;
  };
}

const SEARCH_PARAM = "q";
const CATEGORY_PARAM = "categoria";

/** Sem acento e em minúsculas: "géis" acha "Geis" e vice-versa. */
function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Reflete busca (?q=) e categoria (?categoria=slug) na URL sem criar entrada
 * nova no histórico: recarregar ou compartilhar o link mantém o filtro.
 */
function writeParamToUrl(param: string, rawValue: string | null) {
  const url = new URL(window.location.href);
  const value = rawValue?.trim();
  if (value) url.searchParams.set(param, value);
  else url.searchParams.delete(param);
  const next = url.pathname + url.search + url.hash;
  if (next !== window.location.pathname + window.location.search + window.location.hash) {
    window.history.replaceState(window.history.state, "", next);
  }
}

export function Catalog({
  products,
  categories,
  featuredProducts,
  heroTitle,
  heroTitleLines,
  heroSubtitle,
  stats,
}: CatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  // Um estado só para o detalhe rápido: o ResponsiveSheet decide sheet
  // (celular) ou dialog (desktop), e girar o tablet não fecha o produto.
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  // Catálogo SFW: enquanto o visitante não confirma 18+ (modo "unset" ou
  // "sfw"), só produtos livres ficam visíveis — inclusive na busca.
  const ageMode = useAgeModeStore((state) => state.mode);
  const isAdultMode = ageMode === "adult";
  const setAgeMode = useAgeModeStore((state) => state.setMode);

  const visibleProducts = useMemo(
    () =>
      isAdultMode
        ? products
        : products.filter((product) => !(product.is_adult ?? true)),
    [products, isAdultMode],
  );

  const visibleFeatured = useMemo(
    () =>
      isAdultMode
        ? featuredProducts
        : featuredProducts.filter((product) => !(product.is_adult ?? true)),
    [featuredProducts, isAdultMode],
  );

  // Categorias sem nenhum produto visível somem dos pills no modo SFW.
  const visibleCategories = useMemo(
    () =>
      isAdultMode
        ? categories
        : categories.filter((category) =>
            visibleProducts.some(
              (product) => product.category.trim() === category,
            ),
          ),
    [categories, visibleProducts, isAdultMode],
  );

  useEffect(() => {
    if (selectedCategory && !visibleCategories.includes(selectedCategory)) {
      setSelectedCategory(null);
    }
  }, [selectedCategory, visibleCategories]);

  // Busca e categoria vindas da URL (recarregar, link compartilhado). A home
  // é estática (ISR), então os parâmetros são lidos no cliente depois de montar.
  // undefined = URL ainda não lida; string = categoria da URL esperando
  // aplicar; null = resolvida (a partir daí a escolha vai para a URL).
  const [pendingCategorySlug, setPendingCategorySlug] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const url = new URL(window.location.href);
    const initial = url.searchParams.get(SEARCH_PARAM);
    if (initial) setQuery(initial);
    setPendingCategorySlug(url.searchParams.get(CATEGORY_PARAM) || null);
  }, []);

  // A categoria da URL só é aplicada depois de ler o modo salvo: o HTML sai
  // com as categorias livres, e uma categoria +18 só existe no modo 18+.
  // Sem resposta ainda (age gate aberto), espera a escolha.
  const modeHydrated = useAgeModeHydrated();
  useEffect(() => {
    if (!pendingCategorySlug) return;
    const match = visibleCategories.find((category) => slugify(category) === pendingCategorySlug);
    if (match) {
      setSelectedCategory(match);
      setPendingCategorySlug(null);
    } else if (modeHydrated && ageMode !== "unset") {
      // Categoria que não existe (ou +18 no modo discreto): mostra tudo.
      setPendingCategorySlug(null);
    }
  }, [pendingCategorySlug, visibleCategories, modeHydrated, ageMode]);

  // Categoria escolhida → URL (depois de aplicar a da URL, para não apagá-la).
  useEffect(() => {
    if (pendingCategorySlug !== null) return;
    writeParamToUrl(CATEGORY_PARAM, selectedCategory ? slugify(selectedCategory) : null);
  }, [selectedCategory, pendingCategorySlug]);

  const focusSearch = useCallback(() => {
    const input = searchRef.current;
    if (!input) return;
    input.scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
    input.focus({ preventScroll: true });
  }, [reducedMotion]);

  // Lupa do cabeçalho: na home foca direto; de outra página chega com #busca.
  useEffect(() => {
    window.addEventListener(FOCUS_SEARCH_EVENT, focusSearch);
    if (window.location.hash === "#busca") {
      focusSearch();
      const url = new URL(window.location.href);
      url.hash = "";
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
    return () => window.removeEventListener(FOCUS_SEARCH_EVENT, focusSearch);
  }, [focusSearch]);

  const updateQuery = (value: string) => {
    setQuery(value);
    writeParamToUrl(SEARCH_PARAM, value);
  };

  const searchIndex = useMemo(
    () =>
      new Map(
        visibleProducts.map((product) => [
          product.id,
          normalize(`${product.name} ${product.category} ${product.description ?? ""}`),
        ]),
      ),
    [visibleProducts],
  );

  const tokens = useMemo(
    () => normalize(query).split(/\s+/).filter(Boolean),
    [query],
  );

  const filteredProducts = useMemo(() => {
    return visibleProducts.filter((product) => {
      if (selectedCategory && product.category !== selectedCategory) return false;
      if (tokens.length === 0) return true;
      const haystack = searchIndex.get(product.id) ?? "";
      return tokens.every((token) => haystack.includes(token));
    });
  }, [visibleProducts, selectedCategory, tokens, searchIndex]);

  const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];

    return visibleProducts
      .filter(
        (product) =>
          product.id !== selectedProduct.id &&
          product.category === selectedProduct.category,
      )
      .slice(0, 4);
  }, [visibleProducts, selectedProduct]);

  const handleProductSelect = (product: Product) => {
    trackEvent("product_view", {
      productId: product.id,
      valueCents: product.price_cents,
    });
    setSelectedProduct(product);
    setQuickViewOpen(true);
  };

  const handleRelatedProductSelect = (product: Product) => {
    trackEvent("product_view", {
      productId: product.id,
      valueCents: product.price_cents,
    });
    setSelectedProduct(product);
  };

  const selectCategory = (category: string | null, target: HTMLElement) => {
    if (category && category !== selectedCategory) {
      trackEvent("category_filter", { props: { category: category.slice(0, 60) } });
    }
    setSelectedCategory(category);
    // A pílula escolhida vai para o meio da fila (sem mexer na rolagem da página).
    const row = target.closest<HTMLElement>("[data-slot=scroll-row-track]");
    if (row) {
      const left =
        target.offsetLeft - row.offsetLeft - (row.clientWidth - target.offsetWidth) / 2;
      row.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
    }
  };

  // Métrica da busca: registra o termo quando a pessoa para de digitar (1,2 s),
  // uma vez por termo, com quantos produtos apareceram. Termo normalizado
  // (sem acento, minúsculo) e curto: só o que foi procurado, nada pessoal.
  const resultCount = filteredProducts.length;
  const lastTrackedTerm = useRef("");
  useEffect(() => {
    const term = tokens.join(" ").slice(0, 60);
    if (term.length < 2 || term === lastTrackedTerm.current) return;
    const timer = window.setTimeout(() => {
      lastTrackedTerm.current = term;
      trackEvent("search", { props: { term, results: resultCount } });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [tokens, resultCount]);

  const hasQuery = tokens.length > 0;
  const pillOptions: Array<{ value: string | null; label: string }> = [
    { value: null, label: "Todos" },
    ...visibleCategories.map((category) => ({ value: category, label: category })),
  ];

  return (
    <>
      <HeroSection
        onProductSelect={handleProductSelect}
        featuredProducts={visibleFeatured}
        heroTitle={heroTitle}
        heroTitleLines={heroTitleLines}
        heroSubtitle={heroSubtitle}
        stats={stats}
      />

      <section
        id="catalog"
        aria-labelledby="catalog-title"
        className="relative scroll-mt-16 pb-12 pt-2 md:pb-16 md:pt-6"
      >
        {/* Mesmo container do cabeçalho e do hero: margens alinhadas. */}
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <div className="mb-4 space-y-3 md:mb-6">
            {/* Busca no catálogo já carregado (sem servidor). */}
            {/* data-fab-avoid: o FAB do WhatsApp não para por cima da busca
                nem das pílulas (na 1ª tela dos celulares eles caem na faixa dele). */}
            <div role="search" data-fab-avoid className="relative md:max-w-md">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                ref={searchRef}
                id="busca"
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                aria-label="Buscar produtos"
                placeholder="Buscar gel, vibrador, lingerie…"
                value={query}
                onChange={(e) => updateQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query) {
                    e.preventDefault();
                    updateQuery("");
                  }
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="h-12 w-full scroll-mt-20 rounded-full border border-border-strong bg-surface-raised pl-11 pr-12 text-base text-foreground outline-none transition-[border-color,box-shadow] duration-(--dur-fast) placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <IconButton
                  aria-label="Limpar busca"
                  size="sm"
                  onClick={() => {
                    updateQuery("");
                    searchRef.current?.focus();
                  }}
                  className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </IconButton>
              )}
            </div>

            {/* Filtro por categoria: botões de alternância (aria-pressed) numa
                fila com snap, fade nas bordas e setas no desktop. */}
            {/* Até ler o modo salvo a fila fica reservada mas invisível: as
                categorias +18 entram no meio da fila e, agora que ela está na
                1ª dobra também no desktop, empurravam as pílulas (CLS 0,008). */}
            <div
              role="group"
              aria-label="Filtrar por categoria"
              data-fab-avoid
              className={cn("-mx-4 md:-mx-6", !modeHydrated && "invisible")}
            >
              <ScrollRow
                label="Categorias"
                snap="proximity"
                edgePadding={16}
                gap={8}
                data-testid="category-pills"
              >
                {pillOptions.map((option) => {
                  const pressed = selectedCategory === option.value;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      aria-pressed={pressed}
                      onClick={(e) => selectCategory(option.value, e.currentTarget)}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-foreground",
                        "bg-surface-raised shadow-[inset_0_0_0_1px_var(--border-strong)] transition-[box-shadow,background-color] duration-(--dur-fast) ease-standard",
                        "hover:shadow-[inset_0_0_0_1px_var(--brand)]",
                        "aria-pressed:bg-primary/30 aria-pressed:shadow-[inset_0_0_0_2px_var(--brand)]",
                        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      )}
                    >
                      {option.value === null && <LayoutGrid className="size-4" aria-hidden />}
                      {option.label}
                    </button>
                  );
                })}
              </ScrollRow>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <h2 id="catalog-title" className="text-h2 text-foreground">
                {hasQuery ? "Resultados" : "Nossos produtos"}
              </h2>
              {/* Contagem anunciada ao filtrar/buscar (role=status = polite). */}
              <p role="status" className="shrink-0 text-sm text-muted-foreground tnum">
                {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "produto" : "produtos"}
              </p>
            </div>

            {ageMode === "sfw" && (
              <div className="flex flex-wrap items-center gap-x-2 rounded-lg bg-pastel-sage/20 px-4 py-1.5">
                <p className="text-sm text-foreground">
                  Você está vendo o <strong>catálogo livre (SFW)</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setAgeMode("unset")}
                  className="min-h-11 px-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
                >
                  Mudar catálogo
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:gap-6">
            {/* Chave por posição, não por produto: o HTML estático sai no modo
                livre (o 18+ só é conhecido depois de ler o localStorage) e,
                com a grade agora na 1ª dobra, trocar a lista movia os mesmos
                cards de lugar (CLS 0,21). Com a chave por posição os cards
                ficam onde estão e só o conteúdo troca. */}
            {filteredProducts.map((product, index) => (
              <ProductCard
                key={index}
                product={product}
                onSelect={handleProductSelect}
                priority={index < 2}
              />
            ))}
          </div>

          {filteredProducts.length === 0 && (
            <EmptyState
              headingLevel="h3"
              title="Nenhum produto encontrado"
              description={
                hasQuery ? (
                  <>
                    Nada com “{query.trim()}” por aqui. Tente outra palavra
                    {selectedCategory ? " ou outra categoria" : ""}.
                    {ageMode !== "adult" && (
                      <>
                        {" "}
                        No modo discreto, itens +18 não aparecem na busca.
                      </>
                    )}
                  </>
                ) : (
                  "Tente selecionar outra categoria."
                )
              }
              action={
                hasQuery ? (
                  <Button variant="secondary" onClick={() => updateQuery("")}>
                    Limpar busca
                  </Button>
                ) : selectedCategory ? (
                  <Button variant="secondary" onClick={() => setSelectedCategory(null)}>
                    Ver todas as categorias
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      </section>

      {/* Detalhe rápido: bottom sheet no celular, dialog no desktop */}
      <ProductQuickView
        product={selectedProduct}
        relatedProducts={relatedProducts}
        open={quickViewOpen}
        onOpenChange={setQuickViewOpen}
        onRelatedProductSelect={handleRelatedProductSelect}
      />
    </>
  );
}
