'use client'

import * as React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/hooks/use-media-query'

export type ScrollRowProps = {
  children: React.ReactNode
  /** Rótulo acessível da lista (ex.: "Categorias", "Combina com"). */
  label: string
  /** mandatory = sempre para num item; proximity = só perto; none = livre. */
  snap?: 'mandatory' | 'proximity' | 'none'
  /** Alinhamento do snap de cada item. */
  snapAlign?: 'start' | 'center'
  /**
   * Margem lateral (px). O 1º item não encosta na borda da tela, o que evita
   * brigar com o gesto de voltar pela borda do iOS e mostra que a fila rola.
   */
  edgePadding?: number
  /** Espaço entre itens (px). */
  gap?: number
  /** Esmaece as bordas quando há mais conteúdo daquele lado. */
  fadeEdges?: boolean
  /** auto = setas só em aparelhos com mouse; always; never. */
  controls?: 'auto' | 'always' | 'never'
  className?: string
  /** Classes de cada item (largura, por exemplo). */
  itemClassName?: string
  'data-testid'?: string
}

/**
 * Fila horizontal com scroll-snap nativo (inércia do sistema),
 * `overscroll-behavior-x: contain` (o arrasto não vira "voltar" nem rola o pai)
 * e margem interna com scroll-padding para o 1º item não ficar colado na borda.
 * Setas de 44px como alternativa ao arrasto no desktop.
 */
export function ScrollRow({
  children,
  label,
  snap = 'mandatory',
  snapAlign = 'start',
  edgePadding = 20,
  gap = 12,
  fadeEdges = true,
  controls = 'auto',
  className,
  itemClassName,
  'data-testid': testId = 'scroll-row',
}: ScrollRowProps) {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [atStart, setAtStart] = React.useState(true)
  const [atEnd, setAtEnd] = React.useState(false)

  const measure = React.useCallback(() => {
    const el = ref.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    setAtStart(el.scrollLeft <= 2)
    setAtEnd(el.scrollLeft >= max - 2)
  }, [])

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    return () => {
      el.removeEventListener('scroll', measure)
      ro?.disconnect()
    }
  }, [measure])

  const scrollByPage = (dir: -1 | 1) => {
    const el = ref.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(120, el.clientWidth - edgePadding * 2) * 0.9, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  const fade = 32
  const mask = fadeEdges
    ? `linear-gradient(to right, ${atStart ? '#000' : 'transparent'} 0, #000 ${fade}px, #000 calc(100% - ${fade}px), ${atEnd ? '#000' : 'transparent'} 100%)`
    : undefined

  const controlVisibility =
    controls === 'never'
      ? 'hidden'
      : controls === 'always'
        ? 'inline-flex'
        : 'hidden [@media(hover:hover)_and_(pointer:fine)]:inline-flex'
  const btn = cn(
    'absolute top-1/2 z-10 size-11 -translate-y-1/2 items-center justify-center rounded-full',
    'bg-surface-raised text-foreground shadow-paper',
    'transition-opacity duration-[var(--dur-fast,140ms)] disabled:pointer-events-none disabled:opacity-0',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    controlVisibility,
  )

  const items = React.Children.toArray(children).filter(Boolean)

  return (
    <div className={cn('relative', className)} data-testid={testId} data-at-start={atStart} data-at-end={atEnd}>
      <div
        ref={ref}
        role="list"
        aria-label={label}
        data-slot="scroll-row-track"
        className={cn(
          'flex overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]',
          '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          snap === 'mandatory' && 'snap-x snap-mandatory',
          snap === 'proximity' && 'snap-x snap-proximity',
        )}
        style={{
          gap,
          paddingInline: edgePadding,
          scrollPaddingInline: edgePadding,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      >
        {items.map((child, i) => (
          <div
            key={React.isValidElement(child) && child.key != null ? child.key : i}
            role="listitem"
            className={cn(
              'shrink-0',
              snap !== 'none' && (snapAlign === 'center' ? 'snap-center' : 'snap-start'),
              itemClassName,
            )}
          >
            {child}
          </div>
        ))}
      </div>
      <button type="button" aria-label="Rolar para a esquerda" onClick={() => scrollByPage(-1)} disabled={atStart} className={cn(btn, 'left-1')}>
        <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden />
      </button>
      <button type="button" aria-label="Rolar para a direita" onClick={() => scrollByPage(1)} disabled={atEnd} className={cn(btn, 'right-1')}>
        <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  )
}
