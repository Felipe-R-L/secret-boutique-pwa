'use client'

import * as React from 'react'
import { flushSync } from 'react-dom'
import Image from 'next/image'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useHistoryOverlay } from '@/hooks/use-history-overlay'
import { usePrefersReducedMotion } from '@/hooks/use-media-query'

export type GalleryImage = {
  src: string
  alt: string
  width?: number
  height?: number
  /** Para SVG/data URL ou imagens que não devem passar pelo otimizador. */
  unoptimized?: boolean
  blurDataURL?: string
}

export type LightboxProps = {
  images: GalleryImage[]
  open: boolean
  onOpenChange: (open: boolean) => void
  index: number
  onIndexChange: (index: number) => void
  /** Voltar do navegador fecha a lightbox. Padrão: true. */
  historyBack?: boolean
  maxScale?: number
  'data-testid'?: string
}

const MIN_SCALE = 1
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_SCALE = 2.5
const SWIPE_COMMIT_PX = 60
const CLOSE_COMMIT_PX = 120
const FLICK_VELOCITY = 0.45 // px/ms

type Pt = { x: number; y: number }
type Mode = 'idle' | 'pending' | 'pan' | 'swipe-x' | 'swipe-y' | 'pinch' | 'ignore'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/**
 * Foto em tela cheia: pinça e toque duplo para zoom (com limite e arrasto
 * quando ampliada), swipe lateral troca a foto e swipe para baixo fecha
 * quando não há zoom. Teclado: setas, +/−, 0 e Esc. Alternativas por toque:
 * botões de 44px para fechar, anterior/próxima e zoom.
 *
 * Gestos com Pointer Events + transform (sem dependência). O palco usa
 * `touch-action: none`, então o navegador não rola/da zoom na página por baixo.
 */
export function Lightbox({
  images,
  open,
  onOpenChange,
  index,
  onIndexChange,
  historyBack = true,
  maxScale = 4,
  'data-testid': testId = 'lightbox',
}: LightboxProps) {
  const reduced = usePrefersReducedMotion()
  const count = images.length
  const hasPrev = index > 0
  const hasNext = index < count - 1

  const onOpenChangeRef = React.useRef(onOpenChange)
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })
  const close = React.useCallback(() => onOpenChangeRef.current(false), [])
  useHistoryOverlay(open, close, historyBack)

  // Estado de gesto em refs: escrito direto no DOM a cada frame, sem re-render.
  const stageRef = React.useRef<HTMLDivElement | null>(null)
  const trackRef = React.useRef<HTMLDivElement | null>(null)
  const zoomRef = React.useRef<HTMLDivElement | null>(null)
  const backdropRef = React.useRef<HTMLDivElement | null>(null)
  const g = React.useRef({
    pointers: new Map<number, Pt>(),
    mode: 'idle' as Mode,
    start: { x: 0, y: 0 } as Pt,
    startT: { x: 0, y: 0 } as Pt,
    startTime: 0,
    pinchDist: 1,
    pinchScale: 1,
    pinchQ: { x: 0, y: 0 } as Pt, // ponto do conteúdo sob o centro da pinça
    scale: 1,
    t: { x: 0, y: 0 } as Pt,
    sx: 0,
    sy: 0,
    lastTap: { time: 0, x: 0, y: 0 },
    last: { x: 0, y: 0, time: 0 },
    vx: 0,
    vy: 0,
  })
  const [zoomed, setZoomed] = React.useState(false)
  const [settling, setSettling] = React.useState(false)

  const stageSize = () => {
    const r = stageRef.current?.getBoundingClientRect()
    return { w: r?.width ?? window.innerWidth, h: r?.height ?? window.innerHeight, left: r?.left ?? 0, top: r?.top ?? 0 }
  }
  /** Ponto da tela → coordenadas relativas ao centro do palco. */
  const local = (p: Pt) => {
    const s = stageSize()
    return { x: p.x - s.left - s.w / 2, y: p.y - s.top - s.h / 2 }
  }

  const clampT = (t: Pt, scale: number): Pt => {
    const { w, h } = stageSize()
    const mx = ((scale - 1) * w) / 2
    const my = ((scale - 1) * h) / 2
    return { x: clamp(t.x, -mx, mx), y: clamp(t.y, -my, my) }
  }

  const apply = React.useCallback((animate = false) => {
    const s = g.current
    const ms = animate && !reduced ? 'var(--dur-base,220ms)' : '0ms'
    const ease = 'var(--ease-sheet,cubic-bezier(.32,.72,0,1))'
    if (zoomRef.current) {
      zoomRef.current.style.transition = `transform ${ms} ${ease}`
      zoomRef.current.style.transform = `translate3d(${s.t.x}px, ${s.t.y}px, 0) scale(${s.scale})`
    }
    if (trackRef.current) {
      trackRef.current.style.transition = `transform ${ms} ${ease}`
      trackRef.current.style.transform = `translate3d(${s.sx}px, ${s.sy}px, 0)`
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = `opacity ${ms} linear`
      backdropRef.current.style.opacity = String(clamp(1 - s.sy / 500, 0.35, 1))
    }
    if (stageRef.current) stageRef.current.dataset.scale = s.scale.toFixed(2)
  }, [reduced])

  const setScale = React.useCallback(
    (scale: number, focus: Pt | null, animate: boolean) => {
      const s = g.current
      const next = clamp(scale, MIN_SCALE, maxScale)
      if (focus) {
        // Mantém o ponto `focus` (relativo ao centro) parado na tela.
        const q = { x: (focus.x - s.t.x) / s.scale, y: (focus.y - s.t.y) / s.scale }
        s.t = clampT({ x: focus.x - next * q.x, y: focus.y - next * q.y }, next)
      } else {
        s.t = clampT(s.t, next)
      }
      s.scale = next
      if (next <= 1.001) s.t = { x: 0, y: 0 }
      setZoomed(next > 1.001)
      apply(animate)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apply, maxScale],
  )

  const resetZoom = React.useCallback(
    (animate = false) => {
      const s = g.current
      s.scale = 1
      s.t = { x: 0, y: 0 }
      s.sx = 0
      s.sy = 0
      setZoomed(false)
      apply(animate)
    },
    [apply],
  )

  // Nova foto ou reabertura: começa sem zoom.
  React.useLayoutEffect(() => {
    if (open) resetZoom(false)
  }, [open, index, resetZoom])

  const go = React.useCallback(
    (dir: -1 | 1) => {
      const target = index + dir
      if (target < 0 || target >= count) return
      const s = g.current
      if (reduced) {
        onIndexChange(target)
        return
      }
      // Desliza o trilho até a próxima foto e só então troca o índice.
      const { w } = stageSize()
      s.sx = -dir * w
      setSettling(true)
      apply(true)
      window.setTimeout(() => {
        // Troca o índice e zera o trilho no mesmo frame (sem piscar a foto antiga).
        flushSync(() => {
          onIndexChange(target)
          setSettling(false)
        })
        s.sx = 0
        apply(false)
      }, 230)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, count, reduced, apply, onIndexChange],
  )

  // ---- Pointer Events ------------------------------------------------------
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (settling) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const s = g.current
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (s.pointers.size === 2) {
      const [a, b] = [...s.pointers.values()]
      s.mode = 'pinch'
      s.pinchDist = Math.max(1, dist(a, b))
      s.pinchScale = s.scale
      const m = local(mid(a, b))
      s.pinchQ = { x: (m.x - s.t.x) / s.scale, y: (m.y - s.t.y) / s.scale }
      s.sx = 0
      s.sy = 0
      apply(false)
      return
    }
    if (s.pointers.size === 1) {
      s.mode = 'pending'
      s.start = { x: e.clientX, y: e.clientY }
      s.startT = { ...s.t }
      s.startTime = performance.now()
      s.last = { x: e.clientX, y: e.clientY, time: s.startTime }
      s.vx = 0
      s.vy = 0
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = g.current
    if (!s.pointers.has(e.pointerId)) return
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = performance.now()
    const dt = Math.max(1, now - s.last.time)
    s.vx = (e.clientX - s.last.x) / dt
    s.vy = (e.clientY - s.last.y) / dt
    s.last = { x: e.clientX, y: e.clientY, time: now }

    if (s.mode === 'pinch' && s.pointers.size >= 2) {
      const [a, b] = [...s.pointers.values()]
      const next = clamp((s.pinchScale * dist(a, b)) / s.pinchDist, MIN_SCALE * 0.85, maxScale * 1.15)
      const m = local(mid(a, b))
      s.scale = next
      // O conteúdo sob o centro da pinça acompanha os dedos (zoom + arrasto).
      s.t = { x: m.x - next * s.pinchQ.x, y: m.y - next * s.pinchQ.y }
      apply(false)
      return
    }

    const dx = e.clientX - s.start.x
    const dy = e.clientY - s.start.y
    if (s.mode === 'pending') {
      if (Math.hypot(dx, dy) < 8) return
      if (s.scale > 1.001) s.mode = 'pan'
      else if (Math.abs(dx) > Math.abs(dy)) s.mode = 'swipe-x'
      else if (dy > 0) s.mode = 'swipe-y'
      else s.mode = 'ignore'
    }
    if (s.mode === 'pan') {
      s.t = clampT({ x: s.startT.x + dx, y: s.startT.y + dy }, s.scale)
      apply(false)
    } else if (s.mode === 'swipe-x') {
      const edge = (dx > 0 && !hasPrev) || (dx < 0 && !hasNext)
      s.sx = edge ? dx * 0.3 : dx
      apply(false)
    } else if (s.mode === 'swipe-y') {
      s.sy = Math.max(0, dy)
      apply(false)
    }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = g.current
    if (!s.pointers.has(e.pointerId)) return
    s.pointers.delete(e.pointerId)
    const now = performance.now()

    if (s.mode === 'pinch') {
      if (s.pointers.size === 1) {
        // Sobrou um dedo: continua como arrasto a partir daqui.
        const [p] = [...s.pointers.values()]
        s.mode = s.scale > 1.001 ? 'pan' : 'ignore'
        s.start = p
        s.startT = { ...s.t }
        setScale(s.scale, null, false)
        return
      }
      s.mode = 'idle'
      setScale(s.scale, null, true)
      return
    }
    if (s.pointers.size > 0) return

    const dx = e.clientX - s.start.x
    const dy = e.clientY - s.start.y
    const mode = s.mode
    s.mode = 'idle'

    if (mode === 'pending') {
      // Toque: dois toques rápidos no mesmo lugar = zoom 2,5× ↔ 1×.
      const isQuick = now - s.startTime < 350
      const lt = s.lastTap
      if (isQuick && now - lt.time < DOUBLE_TAP_MS && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 40) {
        s.lastTap = { time: 0, x: 0, y: 0 }
        if (s.scale > 1.001) setScale(1, null, true)
        else setScale(DOUBLE_TAP_SCALE, local({ x: e.clientX, y: e.clientY }), true)
      } else if (isQuick) {
        s.lastTap = { time: now, x: e.clientX, y: e.clientY }
      }
      return
    }
    if (mode === 'swipe-x') {
      const commit = Math.abs(dx) > SWIPE_COMMIT_PX || Math.abs(s.vx) > FLICK_VELOCITY
      const dir: -1 | 1 = dx < 0 ? 1 : -1
      if (commit && ((dir === 1 && hasNext) || (dir === -1 && hasPrev))) {
        go(dir)
        return
      }
      s.sx = 0
      apply(true)
      return
    }
    if (mode === 'swipe-y') {
      if (dy > CLOSE_COMMIT_PX || s.vy > FLICK_VELOCITY) {
        onOpenChange(false)
        return
      }
      s.sy = 0
      apply(true)
    }
  }

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = g.current
    s.pointers.delete(e.pointerId)
    if (s.pointers.size === 0) {
      s.mode = 'idle'
      s.sx = 0
      s.sy = 0
      setScale(s.scale, null, true)
    }
  }

  // Roda do mouse / pinça do trackpad (ctrl+wheel) dão zoom no desktop.
  React.useEffect(() => {
    const el = stageRef.current
    if (!open || !el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const s = g.current
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025))
      setScale(s.scale * factor, local({ x: e.clientX, y: e.clientY }), false)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, setScale])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      go(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go(-1)
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      setScale(g.current.scale * 1.5, null, true)
    } else if (e.key === '-') {
      e.preventDefault()
      setScale(g.current.scale / 1.5, null, true)
    } else if (e.key === '0') {
      e.preventDefault()
      setScale(1, null, true)
    }
  }

  const panel = (i: number, offset: number) => {
    const img = images[i]
    if (!img) return null
    const isCurrent = offset === 0
    return (
      <div
        key={`${i}-${img.src}`}
        aria-hidden={!isCurrent}
        className="absolute inset-0"
        style={{ transform: `translate3d(${offset * 100}%, 0, 0)` }}
      >
        <div ref={isCurrent ? zoomRef : undefined} className="relative size-full will-change-transform">
          <Image
            src={img.src}
            alt={isCurrent ? img.alt : ''}
            fill
            sizes="100vw"
            draggable={false}
            unoptimized={img.unoptimized}
            priority={isCurrent}
            className="pointer-events-none select-none object-contain"
          />
        </div>
      </div>
    )
  }

  const iconBtn =
    'inline-flex size-11 items-center justify-center rounded-full bg-background/12 text-background backdrop-blur-sm ' +
    'transition-colors duration-[var(--dur-fast,140ms)] hover:bg-background/24 disabled:opacity-35 ' +
    'outline-none focus-visible:ring-2 focus-visible:ring-background focus-visible:ring-offset-2 focus-visible:ring-offset-foreground'

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          data-testid={testId}
          data-slot="lightbox"
          aria-describedby={undefined}
          onKeyDown={onKeyDown}
          className={cn(
            'fixed inset-0 z-[70] flex flex-col text-background outline-none',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
            'duration-[var(--dur-base,220ms)]',
          )}
        >
          {/* Opaco: a tela de baixo (sheet, CTA) não compete com a foto. No arrasto
              para fechar a opacidade cai (ver apply) e ela reaparece. */}
          <div ref={backdropRef} aria-hidden className="absolute inset-0 bg-foreground" />
          <DialogPrimitive.Title className="sr-only">
            Foto {index + 1} de {count}
          </DialogPrimitive.Title>

          <div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,var(--safe-top))]">
            <p aria-live="polite" className="rounded-full bg-background/12 px-3 py-1 text-sm tabular-nums">
              {index + 1} / {count}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={iconBtn}
                aria-label={zoomed ? 'Reduzir zoom' : 'Ampliar'}
                onClick={() => (zoomed ? setScale(1, null, true) : setScale(DOUBLE_TAP_SCALE, null, true))}
              >
                {zoomed ? <ZoomOut className="size-5" aria-hidden /> : <ZoomIn className="size-5" aria-hidden />}
              </button>
              <DialogPrimitive.Close className={iconBtn} aria-label="Fechar foto" data-testid="lightbox-close">
                <X className="size-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div
            ref={stageRef}
            data-testid="lightbox-stage"
            data-scale="1.00"
            data-index={index}
            className="relative z-0 min-h-0 flex-1 touch-none select-none overflow-hidden"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          >
            <div ref={trackRef} className="absolute inset-0 will-change-transform">
              {panel(index - 1, -1)}
              {panel(index, 0)}
              {panel(index + 1, 1)}
            </div>
          </div>

          {count > 1 ? (
            <div className="relative z-10 flex items-center justify-center gap-6 px-3 pb-[max(1rem,var(--safe-bottom))] pt-3">
              <button type="button" className={iconBtn} aria-label="Foto anterior" disabled={!hasPrev} onClick={() => go(-1)}>
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button type="button" className={iconBtn} aria-label="Próxima foto" disabled={!hasNext} onClick={() => go(1)}>
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </div>
          ) : (
            <div className="h-[max(1rem,var(--safe-bottom))]" />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
