/**
 * Micro-interação de "pôr na sacola" (Direção B): um ponto vinho sai do botão
 * e voa até a sacola (560 ms, --ease-fly) e a sacola balança ao receber.
 * Só Web Animations API, sem dependência; nada acontece com
 * prefers-reduced-motion (aí só o número da sacola muda).
 *
 * Alvo: o 1º elemento visível com [data-bag-target] (sacola do dock no
 * celular) ou, sem ele, o link da sacola no cabeçalho.
 */
const TARGETS = ['[data-bag-target]', 'header a[href="/cart"]']

function visibleTarget(): HTMLElement | null {
  for (const selector of TARGETS) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) return el
    }
  }
  return null
}

export function flyToBag(origin?: Element | null) {
  if (typeof window === 'undefined' || !origin || typeof Element.prototype.animate !== 'function') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const from = origin.getBoundingClientRect()
  // O dock da sacola pode aparecer agora (1º item): espera um quadro para ele montar.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const target = visibleTarget()
      if (!target) return
      const to = target.getBoundingClientRect()
      const x0 = from.left + from.width / 2
      const y0 = from.top + from.height / 2
      const dx = to.left + to.width / 2 - x0
      const dy = to.top + to.height / 2 - y0

      const dot = document.createElement('span')
      dot.setAttribute('aria-hidden', 'true')
      dot.style.cssText = `position:fixed;left:${x0 - 6}px;top:${y0 - 6}px;width:12px;height:12px;border-radius:999px;background:var(--brand);z-index:60;pointer-events:none;`
      document.body.appendChild(dot)

      const styles = getComputedStyle(document.documentElement)
      const duration = parseFloat(styles.getPropertyValue('--dur-fly')) || 560
      // Arco: sobe um pouco antes de cair na sacola.
      const lift = Math.min(-40, dy * 0.25)
      const fly = dot.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 + lift}px) scale(0.9)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.6 },
        ],
        { duration, easing: 'cubic-bezier(0.5, 0, 0.25, 1)' },
      )
      const done = () => {
        dot.remove()
        target.animate(
          [
            { transform: 'rotate(0)' },
            { transform: 'rotate(-12deg)' },
            { transform: 'rotate(9deg)' },
            { transform: 'rotate(-5deg)' },
            { transform: 'rotate(0)' },
          ],
          { duration: 420, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
        )
      }
      fly.onfinish = done
      fly.oncancel = () => dot.remove()
    }),
  )
}
