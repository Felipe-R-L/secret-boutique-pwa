'use client'

import * as React from 'react'

/** Breakpoint único do kit: abaixo disso é "celular" (bottom sheet, dock etc.). */
export const MOBILE_BREAKPOINT = 768

function subscribeTo(query: string) {
  return (onChange: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {}
    const mql = window.matchMedia(query)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }
}

/**
 * Media query segura para SSR (useSyncExternalStore): no servidor e na
 * hidratação devolve `serverValue` (padrão false); depois segue o navegador e
 * reage a rotação/redimensionamento sem efeito extra.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = React.useMemo(() => subscribeTo(query), [query])
  return React.useSyncExternalStore(
    subscribe,
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : serverValue),
    () => serverValue,
  )
}

export function useIsMobile(): boolean {
  return useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}

/** true em aparelhos com mouse/trackpad (setas e controles "de desktop"). */
export function useCanHover(): boolean {
  return useMediaQuery('(hover: hover) and (pointer: fine)')
}
