'use client'

import * as React from 'react'
import { usePathname } from 'next/navigation'

import { useCartStore } from '@/lib/store/cart-store'
import { CART_DOCK_HIDDEN_PREFIXES, useDockStore } from '@/lib/store/dock-store'

/**
 * Regras de visibilidade da barra da sacola no celular (as mesmas do antigo
 * cart-bar): com itens, depois de montar no cliente, fora de /cart,
 * /checkout, /admin e /auth. Cede o lugar à barra de compra da página de
 * produto enquanto ela estiver visível.
 */
export function useCartDock() {
  const pathname = usePathname()
  const itemCount = useCartStore((state) => state.getItemCount())
  const totalCents = useCartStore((state) => state.getTotalCents())
  const productDock = useDockStore((state) => state.productDock)
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])

  const routeAllowed = !CART_DOCK_HIDDEN_PREFIXES.some((prefix) => pathname?.startsWith(prefix))
  const active = mounted && itemCount > 0 && routeAllowed
  return { itemCount, totalCents, routeAllowed, active, visible: active && !productDock }
}
