'use client'

import * as React from 'react'
import { Check, ChevronDown, Copy, QrCode, RefreshCw, TriangleAlert, Clock } from 'lucide-react'

import { cn } from '@/lib/utils'
import { formatCents } from '@/lib/money'
import { Button } from '@/components/ui/button'

export type PixStatus = 'waiting' | 'paid' | 'expired' | 'error'

export type PixPaymentProps = {
  status: PixStatus
  /** Valor em centavos inteiros (nunca float em reais). */
  amountCents: number
  /** Código "copia e cola". */
  copyPasteCode?: string
  /** PNG em base64 como vem do provedor (com ou sem o prefixo data:). */
  qrCodeBase64?: string
  /** Alternativa: URL/data URL pronta da imagem do QR. */
  qrCodeSrc?: string
  expiresAt?: Date | string | number
  /** Chamado uma vez quando o prazo zera (o pai decide se muda o status). */
  onExpire?: () => void
  /** Gerar novo Pix / tentar de novo (expirado ou erro). */
  onRetry?: () => void
  retrying?: boolean
  /** "Já paguei, verificar" (opcional). */
  onCheckPaid?: () => void
  checking?: boolean
  /** Mensagem amigável para o estado de erro. Nunca passe o erro técnico cru. */
  errorMessage?: string
  /** Linha abaixo do valor (ex.: "Pedido #A3F9 · 2 itens · quarto 21"). */
  summary?: React.ReactNode
  /** Conteúdo extra no fim (ajuda no WhatsApp, trocar forma de pagamento…). */
  children?: React.ReactNode
  /**
   * customer (padrão): quem paga no próprio celular, copiar vem primeiro e o
   * QR fica recolhido no celular. counter: tela da recepção mostrada ao
   * cliente, QR grande e aberto em primeiro lugar, sem o passo a passo.
   */
  layout?: 'customer' | 'counter'
  className?: string
  'data-testid'?: string
}

const DEFAULT_ERROR = 'Não conseguimos gerar o Pix agora. Tente de novo em instantes; seu carrinho continua salvo.'

// Keyframes locais (React 19 deduplica e iça o <style> pelo href).
const KEYFRAMES = `
@keyframes sb-pix-draw{to{stroke-dashoffset:0}}
@keyframes sb-pix-pop{from{transform:scale(.85);opacity:0}to{transform:scale(1);opacity:1}}
.sb-pix-check-circle{animation:sb-pix-pop var(--dur-base,220ms) var(--ease-emph,cubic-bezier(.34,1.4,.64,1)) both}
.sb-pix-check-path{stroke-dasharray:24;stroke-dashoffset:24;animation:sb-pix-draw var(--dur-slow,360ms) var(--ease-standard,cubic-bezier(.2,0,0,1)) 120ms forwards}
@media (prefers-reduced-motion:reduce){.sb-pix-check-circle{animation:none}.sb-pix-check-path{animation:none;stroke-dashoffset:0}}
`

/** Mensagens que parecem erro técnico (variável de ambiente, stack, código) nunca chegam ao cliente. */
const TECHNICAL = /[A-Z]{2,}_[A-Z0-9_]{2,}|\b(error|exception|token|undefined|null|stack|fetch|ECONN\w*|status code)\b/i

export function friendlyPixError(message?: string) {
  const m = message?.trim()
  return m && !TECHNICAL.test(m) ? m : DEFAULT_ERROR
}

const STATUS_TEXT: Record<PixStatus, string> = {
  waiting: 'Aguardando pagamento do Pix.',
  paid: 'Pagamento confirmado.',
  expired: 'O código Pix expirou.',
  error: 'Não foi possível gerar o Pix.',
}

function toSrc(base64?: string, src?: string) {
  if (src) return src
  if (!base64) return undefined
  return base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`
}

function useCountdown(expiresAt: PixPaymentProps['expiresAt'], onExpire?: () => void) {
  const target = expiresAt == null ? null : new Date(expiresAt).getTime()
  const [now, setNow] = React.useState<number | null>(null)
  const fired = React.useRef(false)
  const onExpireRef = React.useRef(onExpire)
  React.useEffect(() => {
    onExpireRef.current = onExpire
  })

  React.useEffect(() => {
    if (target == null || Number.isNaN(target)) return
    fired.current = false
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [target])

  const remaining = target == null || now == null ? null : Math.max(0, Math.floor((target - now) / 1000))
  React.useEffect(() => {
    if (remaining === 0 && !fired.current) {
      fired.current = true
      onExpireRef.current?.()
    }
  }, [remaining])
  return remaining
}

function formatRemaining(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/**
 * Pagamento Pix só visual (sem chamadas ao Mercado Pago): o pai passa o
 * status e os dados. No celular o "Copiar código Pix" (48px) vem primeiro e o
 * QR fica recolhido em "Pagar em outro aparelho"; no desktop o QR é o
 * principal. Erros aparecem sempre com mensagem amigável.
 */
export function PixPayment({
  status,
  amountCents,
  copyPasteCode,
  qrCodeBase64,
  qrCodeSrc,
  expiresAt,
  onExpire,
  onRetry,
  retrying,
  onCheckPaid,
  checking,
  errorMessage,
  summary,
  children,
  layout = 'customer',
  className,
  'data-testid': testId = 'pix-payment',
}: PixPaymentProps) {
  const counter = layout === 'counter'
  const qrSrc = toSrc(qrCodeBase64, qrCodeSrc)
  const remaining = useCountdown(status === 'waiting' ? expiresAt : undefined, onExpire)
  const [copyState, setCopyState] = React.useState<'idle' | 'copied' | 'manual'>('idle')
  const [qrOpen, setQrOpen] = React.useState(false)
  const codeRef = React.useRef<HTMLInputElement | null>(null)
  const qrPanelId = React.useId()
  const resetTimer = React.useRef<number | undefined>(undefined)

  React.useEffect(() => () => window.clearTimeout(resetTimer.current), [])

  const copy = async () => {
    if (!copyPasteCode) return
    window.clearTimeout(resetTimer.current)
    try {
      await navigator.clipboard.writeText(copyPasteCode)
      setCopyState('copied')
      try {
        navigator.vibrate?.(12)
      } catch {}
    } catch {
      // Sem permissão de clipboard: deixa o código selecionado para copiar à mão.
      codeRef.current?.focus()
      codeRef.current?.select()
      setCopyState('manual')
    }
    resetTimer.current = window.setTimeout(() => setCopyState('idle'), 5000)
  }

  const amount = (
    <div className="min-w-0">
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.09em] text-muted-foreground">Total a pagar</p>
      <p className="font-sans text-3xl font-semibold tabular-nums leading-tight text-brand" data-testid="pix-amount">
        {formatCents(amountCents)}
      </p>
    </div>
  )
  // Resumo em linha própria, na largura toda: ao lado do prazo ele quebrava
  // no meio da frase em 390px.
  const summaryLine = summary ? (
    <div className="mt-1 text-sm text-muted-foreground" data-slot="pix-summary">
      {summary}
    </div>
  ) : null

  return (
    <section
      data-testid={testId}
      data-status={status}
      data-layout={layout}
      aria-label="Pagamento Pix"
      className={cn('rounded-card bg-surface p-4 text-foreground shadow-paper sm:p-6', className)}
    >
      <style href="sb-pix-payment" precedence="default">
        {KEYFRAMES}
      </style>

      <div className="flex items-start justify-between gap-3">
        {amount}
        {status === 'waiting' ? (
          <div className="flex shrink-0 flex-col items-end gap-1 text-right">
            <span className="inline-flex items-center gap-2 rounded-full bg-warning-surface px-2.5 py-1 text-xs font-semibold text-warning">
              <span aria-hidden className="inline-flex size-2.5 rounded-full bg-primary animate-breath motion-reduce:animate-none" />
              Aguardando pagamento
            </span>
            {remaining != null ? (
              <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground" data-testid="pix-countdown">
                <Clock className="size-3.5" aria-hidden />
                {remaining > 0 ? `Expira em ${formatRemaining(remaining)}` : 'Prazo encerrado'}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {summaryLine}

      <p className="sr-only" aria-live="polite">
        {STATUS_TEXT[status]}
      </p>

      <div className="mt-5">
        {status === 'waiting' ? (
          <div className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)] md:items-start md:gap-8">
            {/* Copiar: CTA principal no celular (vem primeiro); à direita no desktop. */}
            <div className={cn('md:order-2', counter && 'order-2')}>
              <Button
                type="button"
                onClick={copy}
                disabled={!copyPasteCode}
                size="lg"
                className="w-full font-semibold"
                data-testid="pix-copy"
              >
                {copyState === 'copied' ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
                {copyState === 'copied' ? 'Código copiado' : 'Copiar código Pix'}
              </Button>
              <p role="status" aria-live="polite" className="mt-2 min-h-5 text-center text-sm text-muted-foreground" data-testid="pix-copy-feedback">
                {copyState === 'copied'
                  ? 'Copiado! Agora abra o app do banco.'
                  : copyState === 'manual'
                    ? 'Toque e segure no código abaixo para copiar.'
                    : 'Funciona em qualquer banco, sem escanear nada.'}
              </p>
              {copyPasteCode ? (
                <label className="mt-2 block">
                  <span className="sr-only">Código Pix copia e cola</span>
                  <input
                    ref={codeRef}
                    readOnly
                    value={copyPasteCode}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-11 w-full truncate rounded-xl border border-border bg-surface-raised px-3 font-mono text-base text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
              ) : null}
              <ol className={cn('mt-4 space-y-2 text-sm', counter && 'hidden')}>
                {[
                  <>Toque em <strong>Copiar código Pix</strong></>,
                  <>Abra o app do banco → Pix → <strong>Copia e Cola</strong></>,
                  <>Cole, confira <strong className="tabular-nums">{formatCents(amountCents)}</strong> e confirme</>,
                ].map((text, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{text}</span>
                  </li>
                ))}
              </ol>
              {onCheckPaid ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onCheckPaid}
                  size="lg"
                  loading={checking}
                  loadingLabel="Verificando pagamento"
                  className="mt-5 w-full"
                >
                  Já paguei, verificar
                </Button>
              ) : null}
            </div>

            {/* QR: recolhido no celular (quem paga no próprio aparelho não lê o QR), aberto no desktop. */}
            {qrSrc ? (
              <div className={cn('md:order-1', counter && 'order-1')}>
                <button
                  type="button"
                  aria-expanded={qrOpen}
                  aria-controls={qrPanelId}
                  onClick={() => setQrOpen((v) => !v)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-xl border border-border px-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden',
                    counter && 'hidden',
                  )}
                  data-testid="pix-qr-toggle"
                >
                  <QrCode className="size-5 text-muted-foreground" aria-hidden />
                  <span className="flex-1">Pagar em outro aparelho</span>
                  <ChevronDown
                    className={cn('size-4 transition-transform duration-[var(--dur-base,220ms)] motion-reduce:transition-none', qrOpen && 'rotate-180')}
                    aria-hidden
                  />
                </button>
                <div id={qrPanelId} className={cn(qrOpen || counter ? 'block' : 'hidden', 'md:block')} data-testid="pix-qr">
                  <div
                    className={cn(
                      'flex items-center gap-4 md:mt-0 md:flex-col md:items-center md:gap-3',
                      counter ? 'flex-col gap-3' : 'mt-3',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- data URL do QR, sem otimização */}
                    <img
                      src={qrSrc}
                      alt="QR Code do Pix"
                      width={220}
                      height={220}
                      className={cn(
                        'shrink-0 rounded-xl border border-border bg-white p-2 [image-rendering:pixelated] md:size-56',
                        counter ? 'size-56 max-w-full' : 'size-36',
                      )}
                    />
                    <p className={cn('text-sm text-muted-foreground md:max-w-56 md:text-center', counter && 'text-center')}>
                      {counter
                        ? 'Mostre ao cliente: ele escaneia com o app do banco. A tela muda sozinha quando o pagamento cair.'
                        : 'Escaneie com o app do banco em outro aparelho. O QR expira junto com o código.'}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {status === 'paid' ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center" data-testid="pix-paid">
            <svg viewBox="0 0 48 48" className="size-16 text-success" aria-hidden>
              <circle className="sb-pix-check-circle origin-center [transform-box:fill-box]" cx="24" cy="24" r="22" fill="currentColor" opacity="0.14" />
              <path
                className="sb-pix-check-path"
                d="M15 24.5l6 6 12-13"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={24}
              />
            </svg>
            <p className="font-display text-xl">Pagamento confirmado</p>
            <p className="text-sm text-muted-foreground">Recebemos seu Pix. Já estamos separando seu pedido.</p>
          </div>
        ) : null}

        {status === 'expired' || status === 'error' ? (
          <div className="flex flex-col items-center gap-3 py-2 text-center" data-testid={`pix-${status}`}>
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-warning-surface text-warning">
              {status === 'expired' ? <Clock className="size-6" aria-hidden /> : <TriangleAlert className="size-6" aria-hidden />}
            </span>
            <p className="font-display text-xl">
              {status === 'expired' ? 'O código Pix expirou' : 'Não deu para gerar o Pix'}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {status === 'expired'
                ? 'Sem problema: gere um código novo. Seu pedido e seu carrinho continuam salvos.'
                : friendlyPixError(errorMessage)}
            </p>
            {onRetry ? (
              <Button
                type="button"
                onClick={onRetry}
                size="lg"
                loading={retrying}
                loadingLabel="Gerando novo Pix"
                className="mt-1 w-full max-w-sm font-semibold"
              >
                <RefreshCw className="size-4" aria-hidden />
                {status === 'expired' ? 'Gerar novo Pix' : 'Tentar de novo'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {children ? <div className="mt-5 border-t border-border pt-4">{children}</div> : null}
    </section>
  )
}
