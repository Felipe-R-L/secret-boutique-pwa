'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { cn } from '@/lib/utils'
import { IconButton } from '@/components/ui/icon-button'

export type AppBarProps = {
  title?: React.ReactNode
  /** Mostra o botão Voltar. Padrão: true. */
  back?: boolean
  /** Destino quando não há página anterior no site (entrou direto pelo link/QR). */
  backHref?: string
  backLabel?: string
  /** Ações à direita (IconButtons de 44px). */
  actions?: React.ReactNode
  /** Conteúdo abaixo da linha principal (abas, busca). */
  children?: React.ReactNode
  className?: string
  /** Classes da linha interna (largura/recuo), para alinhar com a coluna da página. */
  innerClassName?: string
  'data-testid'?: string
}

/** Entrou no site por esta página? Então router.back() sairia da loja. */
function hasInAppHistory() {
  if (typeof window === 'undefined') return false
  // Navigation API (Chromium): as entradas só incluem páginas da mesma origem,
  // então canGoBack já significa "a anterior é da loja".
  const nav = (window as Window & { navigation?: { canGoBack?: boolean } }).navigation
  if (nav && typeof nav.canGoBack === 'boolean') return nav.canGoBack
  if (window.history.length <= 1) return false
  try {
    return !!document.referrer && new URL(document.referrer).origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Barra superior fixa (sticky) com Voltar de 44px, título e ações; respeita a
 * safe-area do topo (notch). Voltar usa router.back() quando a página anterior
 * é da loja e cai no `backHref` quando a pessoa chegou direto.
 */
export function AppBar({
  title,
  back = true,
  backHref = '/',
  backLabel = 'Voltar',
  actions,
  children,
  className,
  innerClassName,
  'data-testid': testId = 'app-bar',
}: AppBarProps) {
  const router = useRouter()

  const onBack = () => {
    if (hasInAppHistory()) router.back()
    else router.push(backHref)
  }

  return (
    <header
      data-testid={testId}
      className={cn(
        'sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md',
        'pt-safe px-safe',
        className,
      )}
    >
      <div className={cn('mx-auto flex h-14 max-w-5xl items-center gap-1 px-1.5', innerClassName)}>
        {back ? (
          <IconButton aria-label={backLabel} onClick={onBack} className="shrink-0">
            <ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden />
          </IconButton>
        ) : (
          <span className="w-2 shrink-0" />
        )}
        <div className="min-w-0 flex-1 truncate px-1 font-display text-lg leading-6 text-foreground">
          {typeof title === 'string' ? <h1 className="truncate">{title}</h1> : title}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {children}
    </header>
  )
}

/** Logo que leva à loja, para a AppBar no desktop (no celular a seta basta). */
export function AppBarHomeLink({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        'hidden h-11 items-center rounded-full px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex',
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Secret Boutique" width={324} height={118} className="h-9 w-auto" />
    </Link>
  )
}
