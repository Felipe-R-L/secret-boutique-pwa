'use client'

import * as React from 'react'

/**
 * Integra um overlay (sheet, lightbox) ao histórico do navegador:
 * - ao abrir, empilha uma entrada (mesma URL) marcada com o id do overlay;
 * - o voltar do navegador/Android fecha o overlay em vez de sair da página;
 * - fechar pela UI desfaz a entrada com history.back(), uma vez só.
 *
 * O estado empilhado preserva o `history.state` atual (inclui os campos
 * internos do App Router), então o Next trata o popstate como restauração da
 * mesma página, sem recarregar. Overlays aninhados empilham ids em `__sbOverlays`.
 */
const KEY = '__sbOverlays'

/** ids cujo history.back() já foi pedido e ainda não chegou (popstate é assíncrono). */
const inFlight = new Map<string, Array<() => void>>()

function currentStack(): string[] {
  if (typeof window === 'undefined') return []
  const s = window.history.state as Record<string, unknown> | null
  const v = s?.[KEY]
  return Array.isArray(v) ? (v as string[]) : []
}

function backFor(id: string) {
  inFlight.set(id, [])
  const done = () => {
    window.removeEventListener('popstate', done)
    const queued = inFlight.get(id) ?? []
    inFlight.delete(id)
    queued.forEach((fn) => fn())
  }
  window.addEventListener('popstate', done)
  window.history.back()
}

export function useHistoryOverlay(open: boolean, onClose: () => void, enabled = true) {
  const id = React.useId()
  const onCloseRef = React.useRef(onClose)
  React.useEffect(() => {
    onCloseRef.current = onClose
  })

  React.useEffect(() => {
    if (!open || !enabled || typeof window === 'undefined') return
    let closedByPop = false
    let active = true

    const push = () => {
      if (!active || currentStack().includes(id)) return
      const prev = (window.history.state ?? {}) as Record<string, unknown>
      window.history.pushState({ ...prev, [KEY]: [...currentStack(), id] }, '')
    }
    // Reabriu antes do back() anterior assentar: empilha só depois dele.
    const queue = inFlight.get(id)
    if (queue) queue.push(push)
    else push()

    const onPop = () => {
      if (inFlight.has(id)) return
      if (!currentStack().includes(id)) {
        closedByPop = true
        onCloseRef.current()
      }
    }
    window.addEventListener('popstate', onPop)

    return () => {
      active = false
      window.removeEventListener('popstate', onPop)
      // Fechou pela UI (ou desmontou aberto) e nossa entrada ainda é a do topo:
      // volta uma vez. Se houve navegação para outra rota, a entrada do topo não
      // é nossa e o histórico fica como está.
      if (!closedByPop && !inFlight.has(id)) {
        const stack = currentStack()
        if (stack[stack.length - 1] === id) backFor(id)
      }
    }
  }, [open, enabled, id])
}
