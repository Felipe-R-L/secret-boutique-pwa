import type { Metadata } from 'next'
import { NO_INDEX } from '@/lib/seo'
import { GestosShowcase } from './gestos-showcase'

// Vitrine interna dos componentes de gesto do kit (testes E2E e revisão).
// Fora do índice e sem link no site.
export const metadata: Metadata = {
  title: 'Kit · gestos',
  robots: NO_INDEX,
}

export default function KitGestosPage() {
  return <GestosShowcase />
}
