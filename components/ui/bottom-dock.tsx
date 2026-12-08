'use client'

import * as React from 'react'

import { cn } from '@/lib/utils'

export type BottomDockProps = {
  /** Resumo à esquerda (ex.: "2 itens · R$ 109,80"). */
  summary?: React.ReactNode
  /** Ação principal à direita. */
  cta?: React.ReactNode
  /** Conteúdo livre (substitui summary/cta). */
  children?: React.ReactNode
  /** Esconde o dock (rotas como /checkout passam true). */
  hidden?: boolean
  /** Esconde quando o teclado virtual está aberto. Padrão: true. */
  hideOnKeyboard?: boolean
  label?: string
  className?: string
  'data-testid'?: string
}

/** Id do dock que publicou o --dock-h atual. */
let dockOwner: string | null = null

/** Diferença entre layout e visual viewport acima disso = teclado aberto. */
const KEYBOARD_THRESHOLD = 150

/** true enquanto o teclado virtual está aberto (mesma regra que esconde o dock). */
export function useVirtualKeyboardOpen(enabled = true) {
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!enabled || !vv) return
    const check = () => {
      // Com zoom de pinça o visualViewport também encolhe; scale > 1 não é teclado.
      if (vv.scale > 1.01) return setOpen(false)
      setOpen(window.innerHeight - vv.height > KEYBOARD_THRESHOLD)
    }
    check()
    vv.addEventListener('resize', check)
    return () => vv.removeEventListener('resize', check)
  }, [enabled])
  return enabled && open
}

/**
 * Barra fixa no rodapé que respeita a safe-area e publica a própria altura em
 * `--dock-h` no <html> (0px quando escondida), para toasts, FABs e o fim do
 * conteúdo (`pb-[var(--dock-h)]`) não ficarem por baixo dela.
 */
export function BottomDock({
  summary,
  cta,
  children,
  hidden = false,
  hideOnKeyboard = true,
  label = 'Ações',
  className,
  'data-testid': testId = 'bottom-dock',
}: BottomDockProps) {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const keyboardOpen = useVirtualKeyboardOpen(hideOnKeyboard)
  const isHidden = hidden || keyboardOpen

  const id = React.useId()
  React.useEffect(() => {
    const root = document.documentElement
    const el = ref.current
    // Mais de um dock na página (sacola e compra do produto): só zera o
    // --dock-h quem o publicou, para um dock que some não apagar o do outro.
    const release = () => {
      if (dockOwner !== id) return
      dockOwner = null
      root.style.setProperty('--dock-h', '0px')
    }
    if (isHidden || !el) {
      release()
      if (!dockOwner) root.style.setProperty('--dock-h', '0px')
      return
    }
    const publish = () => {
      const h = Math.ceil(el.getBoundingClientRect().height)
      // display:none (ex.: lg:hidden no desktop) mede 0: não reivindica o posto.
      if (h === 0) return release()
      dockOwner = id
      root.style.setProperty('--dock-h', `${h}px`)
    }
    publish()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(publish) : null
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      release()
    }
  }, [isHidden, id])

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      aria-hidden={isHidden || undefined}
      inert={isHidden || undefined}
      data-testid={testId}
      data-state={isHidden ? 'hidden' : 'visible'}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md',
        'pb-safe px-safe',
        'transition-transform duration-[var(--dur-base,220ms)] ease-[var(--ease-standard,cubic-bezier(.2,0,0,1))] motion-reduce:transition-none',
        isHidden ? 'pointer-events-none translate-y-full' : 'shadow-sheet',
        className,
      )}
    >
      {children ?? (
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-3 px-4 py-2.5">
          {summary ? <div className="min-w-0 flex-1 text-sm">{summary}</div> : <div className="flex-1" />}
          {cta ? <div className="shrink-0">{cta}</div> : null}
        </div>
      )}
    </div>
  )
}
