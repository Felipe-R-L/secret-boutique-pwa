'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Drawer as DrawerPrimitive } from 'vaul'
import { X } from 'lucide-react'

import { cn } from '@/lib/utils'
import { IconButton } from '@/components/ui/icon-button'
import { useIsMobile } from '@/hooks/use-media-query'
import { useHistoryOverlay } from '@/hooks/use-history-overlay'

/**
 * Bottom sheet (vaul) no celular e dialog centralizado a partir de 768px, com
 * uma API só. O rodapé fica sempre visível (fora da área que rola, acima da
 * safe-area) e a altura máxima é 92dvh, então o CTA nunca fica fora da tela.
 *
 * Arrasto para fechar: pela alça/cabeçalho, ou pelo corpo quando ele está
 * rolado até o topo (comportamento do vaul). Zonas com gesto próprio (galeria,
 * sliders, mapas) devem ter `data-vaul-no-drag` — a ProductGallery já tem.
 * Com `dragFrom="handle"`, só a alça arrasta.
 *
 * O voltar do navegador/Android fecha o sheet (ver useHistoryOverlay).
 * Girar o tablet de um lado do breakpoint para o outro troca sheet ↔ dialog
 * mantendo o estado aberto (o estado é do pai; o histórico fica aqui fora).
 */
export type ResponsiveSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Obrigatório para acessibilidade; use `hideTitle` para escondê-lo visualmente. */
  title: React.ReactNode
  hideTitle?: boolean
  description?: React.ReactNode
  hideDescription?: boolean
  /** Conteúdo extra do cabeçalho (não rola), abaixo do título. */
  header?: React.ReactNode
  /** Rodapé fixo (CTA). Sempre visível, acima da safe-area. */
  footer?: React.ReactNode
  children?: React.ReactNode
  /** auto = sheet < 768px, dialog ≥ 768px. */
  mode?: 'auto' | 'sheet' | 'dialog'
  /** auto = alça, cabeçalho e corpo no topo arrastam; handle = só a alça. */
  dragFrom?: 'auto' | 'handle'
  /** Integra com o histórico (voltar fecha). Padrão: true. */
  historyBack?: boolean
  showClose?: boolean
  closeLabel?: string
  /** Largura do dialog no desktop. */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  bodyClassName?: string
  footerClassName?: string
  'data-testid'?: string
}

const overlayClass =
  'fixed inset-0 z-50 bg-overlay backdrop-blur-(--overlay-blur) motion-reduce:backdrop-blur-none'

const dialogSize = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const

function CloseButton({ label }: { label: string }) {
  return (
    <DialogPrimitive.Close asChild>
      <IconButton aria-label={label} data-vaul-no-drag data-slot="sheet-close" className="shrink-0 text-muted-foreground hover:text-foreground">
        <X className="size-5" strokeWidth={1.75} aria-hidden />
      </IconButton>
    </DialogPrimitive.Close>
  )
}

export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  hideTitle,
  description,
  hideDescription,
  header,
  footer,
  children,
  mode = 'auto',
  dragFrom = 'auto',
  historyBack = true,
  showClose = true,
  closeLabel = 'Fechar',
  size = 'md',
  className,
  bodyClassName,
  footerClassName,
  'data-testid': testId,
}: ResponsiveSheetProps) {
  const isMobile = useIsMobile()
  const asSheet = mode === 'sheet' || (mode === 'auto' && isMobile)

  const onOpenChangeRef = React.useRef(onOpenChange)
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })
  const close = React.useCallback(() => onOpenChangeRef.current(false), [])
  useHistoryOverlay(open, close, historyBack)

  const describedBy = description ? undefined : { 'aria-describedby': undefined }

  // vaul reexporta os primitivos do Radix Dialog (mesma instância), então
  // Title/Description/Close servem para as duas variantes.
  const titleRow = (
    <div className="flex items-start gap-2">
      <div className={cn('min-w-0 flex-1', hideTitle && !description && 'min-h-0')}>
        <DialogPrimitive.Title
          className={cn(
            'font-display text-[1.375rem] leading-7 tracking-[-0.01em] text-foreground',
            hideTitle && 'sr-only',
          )}
        >
          {title}
        </DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description
            className={cn('mt-1 text-sm text-muted-foreground', hideDescription && 'sr-only')}
          >
            {description}
          </DialogPrimitive.Description>
        ) : null}
      </div>
      {showClose ? <CloseButton label={closeLabel} /> : null}
    </div>
  )

  const body = (
    <div
      data-slot="sheet-body"
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 [-webkit-overflow-scrolling:touch]',
        // Sem rodapé, o fim do conteúdo precisa ficar acima da safe-area.
        !footer && 'pb-[max(1rem,var(--safe-bottom))]',
        bodyClassName,
      )}
    >
      {children}
    </div>
  )

  const foot = footer ? (
    <div
      data-slot="sheet-footer"
      className={cn(
        'shrink-0 border-t border-border bg-surface px-5 pt-3',
        'pb-[max(0.75rem,var(--safe-bottom))] pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))]',
        footerClassName,
      )}
    >
      {footer}
    </div>
  ) : null

  if (asSheet) {
    return (
      <DrawerPrimitive.Root
        open={open}
        onOpenChange={onOpenChange}
        handleOnly={dragFrom === 'handle'}
        direction="bottom"
        // vaul desliga o autofoco por padrão (preventDefault no
        // onOpenAutoFocus): sem ele o foco fica no gatilho, atrás do sheet, e
        // o FocusScope do Radix não prende o Tab. Com autoFocus o foco entra
        // no primeiro controle (o botão Fechar) como no dialog do desktop.
        autoFocus
      >
        <DrawerPrimitive.Portal>
          <DrawerPrimitive.Overlay data-slot="sheet-overlay" className={overlayClass} />
          <DrawerPrimitive.Content
            data-slot="responsive-sheet"
            data-variant="sheet"
            data-testid={testId}
            {...describedBy}
            className={cn(
              'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-2xl flex-col outline-none',
              'rounded-t-sheet bg-surface text-foreground shadow-sheet',
              // Curva/tempo da identidade; com reduced motion vira fade.
              '[animation-duration:var(--dur-sheet,420ms)]! [animation-timing-function:var(--ease-sheet,cubic-bezier(.32,.72,0,1))]!',
              'data-[state=closed]:[animation-duration:var(--dur-sheet-exit,260ms)]!',
              'motion-reduce:data-[state=open]:[animation-name:fadeIn]! motion-reduce:data-[state=closed]:[animation-name:fadeOut]!',
              className,
            )}
          >
            <div data-slot="sheet-header" className="shrink-0 px-5 pt-1">
              {/* Alça: área de toque de 44px; visual de 36×5. */}
              <div className="flex h-6 items-center justify-center">
                <DrawerPrimitive.Handle
                  data-slot="sheet-handle"
                  className="h-[5px]! w-9! bg-border-strong/60! opacity-100!"
                />
              </div>
              {titleRow}
              {header}
            </div>
            <div className={cn('flex min-h-0 flex-1 flex-col', !hideTitle && 'pt-2')}>
              {body}
            </div>
            {foot}
          </DrawerPrimitive.Content>
        </DrawerPrimitive.Portal>
      </DrawerPrimitive.Root>
    )
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="sheet-overlay"
          className={cn(
            overlayClass,
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
          )}
        />
        <DialogPrimitive.Content
          data-slot="responsive-sheet"
          data-variant="dialog"
          data-testid={testId}
          {...describedBy}
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[min(88dvh,56rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col outline-none',
            dialogSize[size],
            'rounded-sheet bg-surface text-foreground shadow-sheet',
            'duration-[var(--dur-slow,360ms)] ease-[var(--ease-sheet,cubic-bezier(.32,.72,0,1))]',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97] data-[state=open]:slide-in-from-bottom-2',
            'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97]',
            'motion-reduce:data-[state=open]:zoom-in-100 motion-reduce:data-[state=open]:slide-in-from-bottom-0 motion-reduce:data-[state=closed]:zoom-out-100',
            className,
          )}
        >
          <div data-slot="sheet-header" className="shrink-0 px-5 pt-4">
            {titleRow}
            {header}
          </div>
          <div className="flex min-h-0 flex-1 flex-col pt-2">{body}</div>
          {foot}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
