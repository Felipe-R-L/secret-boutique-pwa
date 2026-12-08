'use client'

import * as React from 'react'
import Image from 'next/image'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'

import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/hooks/use-media-query'
import dynamic from 'next/dynamic'
import type { GalleryImage } from '@/components/ui/lightbox'

// A lightbox (gestos de pinça/zoom) só baixa quando a pessoa chega perto de
// usá-la: primeiro toque/hover/foco na galeria. Fica fora do JS inicial da
// página de produto (LCP).
const Lightbox = dynamic(() => import('@/components/ui/lightbox').then((m) => m.Lightbox), { ssr: false })

export type { GalleryImage }

export type ProductGalleryProps = {
  images: GalleryImage[]
  /** Proporção fixa do quadro (evita CLS). Ex.: "1 / 1", "4 / 5". */
  aspectRatio?: string
  /** contain mostra o produto inteiro (padrão); cover preenche o quadro. */
  fit?: 'contain' | 'cover'
  /** Moldura: arco (assinatura da Direção B), cantos arredondados ou nenhuma. */
  frame?: 'arch' | 'rounded' | 'none'
  /** Mostra uma "espiada" da próxima foto (slides com ~86% da largura). */
  peek?: boolean
  /** Intervalo do autoplay em ms. Desligado por padrão. */
  autoplay?: number | false
  /**
   * Botão de pausar/retomar o autoplay (WCAG 2.2.2). Com ele, retomar também
   * religa o autoplay depois que a pessoa trocou a foto à mão.
   */
  autoplayControl?: boolean
  showDots?: boolean
  /** Classes extras dos pontos (ex.: `md:hidden` para trocar por miniaturas no desktop). */
  dotsClassName?: string
  showCounter?: boolean
  /** auto = setas só em aparelhos com mouse; always = sempre; never = nunca. */
  arrows?: 'auto' | 'always' | 'never'
  thumbnails?: boolean
  /** Classes extras da fila de miniaturas (ex.: `hidden md:flex`). */
  thumbnailsClassName?: string
  /** Toque/duplo toque na foto abre a lightbox. Padrão: true. */
  lightbox?: boolean
  sizes?: string
  /** Carrega a 1ª foto com prioridade (LCP da página de produto). */
  priority?: boolean
  /** Índice controlado (opcional). */
  index?: number
  defaultIndex?: number
  onIndexChange?: (index: number) => void
  label?: string
  className?: string
  'data-testid'?: string
}

const frameClass = {
  arch: 'rounded-arch',
  rounded: 'rounded-card',
  none: '',
} as const

/**
 * Galeria de produto com embla.
 *
 * - Swipe horizontal troca a foto e não arrasta o sheet em volta: o bloco tem
 *   `data-vaul-no-drag` e para a propagação do pointerdown (o vaul nunca vê o
 *   gesto); o trilho usa `touch-action: pan-y pinch-zoom`, então um swipe
 *   vertical/diagonal rola a página/sheet em vez de fechar.
 * - Autoplay (opcional) pausa com o dedo pousado, com o mouse em cima, com a
 *   aba oculta, fora da tela e com prefers-reduced-motion; para de vez depois
 *   que a pessoa troca a foto por conta própria.
 * - Alternativas por toque: pontos (alvo de 44×44), setas de 44px e miniaturas.
 * - Celular deitado: o quadro nunca passa de 80dvh de altura (a largura sai
 *   da proporção), então a foto, as setas e os pontos cabem na tela.
 * - Moldura em arco sempre preenche (object-cover): com contain, foto
 *   horizontal deixaria a cúpula do arco vazia. A lightbox mostra inteira.
 * - Toque na foto abre a Lightbox (pinça, duplo toque, swipe, arrastar para fechar).
 */
export function ProductGallery({
  images,
  aspectRatio = '1 / 1',
  fit = 'contain',
  frame = 'rounded',
  peek = false,
  autoplay = false,
  autoplayControl = false,
  showDots = true,
  dotsClassName,
  showCounter = true,
  arrows = 'auto',
  thumbnails = false,
  thumbnailsClassName,
  lightbox = true,
  sizes = '(max-width: 768px) 100vw, 50vw',
  priority = false,
  index: indexProp,
  defaultIndex = 0,
  onIndexChange,
  label = 'Fotos do produto',
  className,
  'data-testid': testId = 'product-gallery',
}: ProductGalleryProps) {
  const count = images.length
  const [emblaRef, api] = useEmblaCarousel({
    loop: false,
    align: peek ? 'start' : 'center',
    containScroll: 'trimSnaps',
    startIndex: indexProp ?? defaultIndex,
    duration: 24,
  })
  const [selected, setSelected] = React.useState(indexProp ?? defaultIndex)
  const [canPrev, setCanPrev] = React.useState(false)
  const [canNext, setCanNext] = React.useState(count > 1)
  const [lightboxOpen, setLightboxOpen] = React.useState(false)
  const [lightboxWanted, setLightboxWanted] = React.useState(false)
  const wantLightbox = () => {
    if (lightbox && !lightboxWanted) setLightboxWanted(true)
  }

  // ---- estado do autoplay ---------------------------------------------------
  const reduced = usePrefersReducedMotion()
  const [held, setHeld] = React.useState(false)
  const [hovering, setHovering] = React.useState(false)
  const [focusWithin, setFocusWithin] = React.useState(false)
  const [hidden, setHidden] = React.useState(false)
  const [inView, setInView] = React.useState(true)
  const [stopped, setStopped] = React.useState(false)
  const userDriven = React.useRef(false)
  const rootRef = React.useRef<HTMLElement | null>(null)

  const onIndexChangeRef = React.useRef(onIndexChange)
  React.useEffect(() => {
    onIndexChangeRef.current = onIndexChange
  })

  React.useEffect(() => {
    if (!api) return
    const sync = () => {
      const i = api.selectedScrollSnap()
      setSelected(i)
      setCanPrev(api.canScrollPrev())
      setCanNext(api.canScrollNext())
      onIndexChangeRef.current?.(i)
    }
    const onSelect = () => {
      // Troca feita pelo dedo/mouse: o autoplay para de vez.
      if (userDriven.current) setStopped(true)
      sync()
    }
    const onDown = () => {
      userDriven.current = true
    }
    const onUp = () => {
      userDriven.current = false
    }
    sync()
    api.on('select', onSelect).on('reInit', sync).on('pointerDown', onDown).on('pointerUp', onUp)
    return () => {
      api.off('select', onSelect).off('reInit', sync).off('pointerDown', onDown).off('pointerUp', onUp)
    }
  }, [api])

  // Índice controlado.
  React.useEffect(() => {
    if (api && indexProp != null && indexProp !== api.selectedScrollSnap()) api.scrollTo(indexProp)
  }, [api, indexProp])

  React.useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === 'hidden')
    onVis()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  React.useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const autoplayMs = typeof autoplay === 'number' && autoplay > 0 ? autoplay : 0
  const autoplayState: 'off' | 'running' | 'paused' | 'stopped' = !autoplayMs || count < 2
    ? 'off'
    : stopped
      ? 'stopped'
      : reduced || held || hovering || focusWithin || hidden || !inView || lightboxOpen
        ? 'paused'
        : 'running'

  React.useEffect(() => {
    if (autoplayState !== 'running' || !api) return
    const t = window.setTimeout(() => {
      if (api.canScrollNext()) api.scrollNext()
      else api.scrollTo(0)
    }, autoplayMs)
    return () => window.clearTimeout(t)
  }, [autoplayState, autoplayMs, api, selected])

  const goTo = (i: number) => {
    setStopped(true)
    api?.scrollTo(i)
  }
  const prev = () => {
    setStopped(true)
    api?.scrollPrev()
  }
  const next = () => {
    setStopped(true)
    api?.scrollNext()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget && (e.target as HTMLElement).dataset.slot !== 'gallery-slide') return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      next()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      prev()
    }
  }

  const arrowVisibility =
    arrows === 'never' ? 'hidden' : arrows === 'always' ? 'inline-flex' : 'hidden [@media(hover:hover)_and_(pointer:fine)]:inline-flex'
  const arrowBtn = cn(
    'absolute top-1/2 z-10 size-11 -translate-y-1/2 items-center justify-center rounded-full',
    'bg-surface-raised/90 text-foreground shadow-paper backdrop-blur-sm',
    'transition-[opacity,background-color] duration-[var(--dur-fast,140ms)] hover:bg-surface-raised disabled:pointer-events-none disabled:opacity-0',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    arrowVisibility,
  )

  if (count === 0) return null

  return (
    <section
      ref={rootRef}
      aria-roledescription="carrossel"
      aria-label={label}
      data-testid={testId}
      data-index={selected}
      data-autoplay={autoplayState}
      // Gestos da galeria nunca arrastam o sheet/drawer em volta.
      data-vaul-no-drag
      onPointerDown={(e) => {
        e.stopPropagation()
        wantLightbox()
        // Dedo pousado pausa o autoplay até sair da tela (pointerup/cancel),
        // mesmo num toque longo que vire menu de contexto.
        if (e.pointerType !== 'mouse') setHeld(true)
      }}
      onPointerUp={(e) => e.pointerType !== 'mouse' && setHeld(false)}
      onPointerCancel={(e) => e.pointerType !== 'mouse' && setHeld(false)}
      onPointerEnter={(e) => {
        wantLightbox()
        if (e.pointerType === 'mouse') setHovering(true)
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovering(false)}
      onFocus={(e) => {
        wantLightbox()
        // Só foco por teclado pausa (toque também foca o botão do slide).
        if ((e.target as HTMLElement).matches?.(':focus-visible')) setFocusWithin(true)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusWithin(false)
      }}
      onKeyDown={onKeyDown}
      className={cn('relative select-none', className)}
    >
      <div
        className="relative mx-auto w-full"
        // Teto de altura (paisagem): largura máx. = 80dvh × proporção.
        style={{ maxWidth: `calc(80dvh * (${aspectRatio}))` }}
      >
        <div
          ref={emblaRef}
          data-testid="gallery-viewport"
          className={cn('overflow-hidden [touch-action:pan-y_pinch-zoom]', !peek && frameClass[frame])}
        >
          <div className={cn('flex', peek && 'gap-2')}>
            {images.map((img, i) => (
              <div
                key={`${i}-${img.src}`}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} de ${count}`}
                aria-hidden={i !== selected ? true : undefined}
                className={cn('min-w-0 shrink-0 grow-0', peek ? 'basis-[86%]' : 'basis-full')}
              >
                <button
                  type="button"
                  data-slot="gallery-slide"
                  tabIndex={i === selected ? 0 : -1}
                  disabled={!lightbox}
                  aria-label={lightbox ? `Ampliar foto ${i + 1} de ${count}: ${img.alt}` : img.alt}
                  onClick={() => {
                    if (!lightbox) return
                    wantLightbox()
                    setLightboxOpen(true)
                  }}
                  className={cn(
                    'relative block w-full overflow-hidden bg-surface outline-none disabled:cursor-default',
                    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                    lightbox && 'cursor-zoom-in',
                    peek && frameClass[frame],
                  )}
                  style={{ aspectRatio }}
                >
                  <Image
                    src={img.src}
                    alt={img.alt}
                    fill
                    sizes={peek ? sizes.replace(/100vw/g, '86vw') : sizes}
                    priority={priority && i === 0}
                    loading={priority && i === 0 ? undefined : 'lazy'}
                    placeholder={img.blurDataURL ? 'blur' : 'empty'}
                    blurDataURL={img.blurDataURL}
                    unoptimized={img.unoptimized}
                    draggable={false}
                    className={cn('pointer-events-none', fit === 'contain' && frame !== 'arch' ? 'object-contain' : 'object-cover')}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>

        {count > 1 && showCounter ? (
          <span
            aria-hidden
            data-testid="gallery-counter"
            className="pointer-events-none absolute right-3 top-3 rounded-full bg-surface-raised/85 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground backdrop-blur-sm"
          >
            {selected + 1}/{count}
          </span>
        ) : null}

        {autoplayControl && autoplayMs && count > 1 && !reduced ? (
          <button
            type="button"
            data-testid="gallery-autoplay-toggle"
            aria-label={stopped ? 'Reproduzir carrossel automaticamente' : 'Pausar carrossel automático'}
            onClick={() => setStopped((s) => !s)}
            className={cn(
              'absolute bottom-2 left-2 z-10 inline-flex size-11 items-center justify-center rounded-full outline-none',
              'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            )}
          >
            <span className="grid size-8 place-items-center rounded-full bg-surface-raised/90 text-foreground shadow-paper backdrop-blur-sm">
              {stopped ? (
                <Play className="size-3.5 fill-current" aria-hidden />
              ) : (
                <Pause className="size-3.5 fill-current" aria-hidden />
              )}
            </span>
          </button>
        ) : null}

        {count > 1 ? (
          <>
            <button type="button" aria-label="Foto anterior" onClick={prev} disabled={!canPrev} className={cn(arrowBtn, 'left-2')}>
              <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden />
            </button>
            <button type="button" aria-label="Próxima foto" onClick={next} disabled={!canNext} className={cn(arrowBtn, 'right-2')}>
              <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      <p className="sr-only" aria-live="polite">
        Foto {selected + 1} de {count}
      </p>

      {count > 1 && showDots ? (
        <div className={cn('flex flex-wrap justify-center', dotsClassName)} data-testid="gallery-dots">
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ver foto ${i + 1} de ${count}`}
              aria-current={i === selected ? 'true' : undefined}
              onClick={() => goTo(i)}
              className="group inline-flex size-11 items-center justify-center outline-none"
            >
              <span
                className={cn(
                  'block h-1.5 rounded-full transition-all duration-[var(--dur-base,220ms)]',
                  'group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2',
                  i === selected ? 'w-4 bg-brand' : 'w-1.5 bg-border-strong/50',
                )}
              />
            </button>
          ))}
        </div>
      ) : null}

      {count > 1 && thumbnails ? (
        <div
          className={cn(
            'mx-auto flex w-full gap-2 overflow-x-auto overscroll-x-contain px-1 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            thumbnailsClassName,
          )}
          // Mesma largura máx. do quadro: em paisagem as miniaturas ficam
          // alinhadas com a foto (centralizada), não presas à esquerda.
          style={{ maxWidth: `calc(80dvh * (${aspectRatio}) + 0.5rem)` }}
          data-testid="gallery-thumbnails"
        >
          {images.map((img, i) => (
            <button
              key={`${i}-${img.src}`}
              type="button"
              aria-label={`Ver foto ${i + 1} de ${count}`}
              aria-current={i === selected ? 'true' : undefined}
              onClick={() => goTo(i)}
              className={cn(
                'relative size-14 shrink-0 overflow-hidden bg-surface outline-none',
                frame === 'arch' ? 'rounded-arch' : 'rounded-lg',
                'ring-offset-2 ring-offset-background transition-shadow duration-[var(--dur-fast,140ms)]',
                'focus-visible:ring-2 focus-visible:ring-ring',
                i === selected ? 'ring-2 ring-brand' : 'ring-1 ring-border opacity-80 hover:opacity-100',
              )}
            >
              <Image
                src={img.src}
                alt=""
                fill
                sizes="56px"
                unoptimized={img.unoptimized}
                draggable={false}
                className="pointer-events-none object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}

      {lightbox && (lightboxWanted || lightboxOpen) ? (
        <Lightbox
          images={images}
          open={lightboxOpen}
          onOpenChange={setLightboxOpen}
          index={selected}
          onIndexChange={(i) => {
            setStopped(true)
            api?.scrollTo(i, true)
            setSelected(i)
          }}
        />
      ) : null}
    </section>
  )
}
