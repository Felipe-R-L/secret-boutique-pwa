import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/seo';
import { KitShowcase } from './kit-showcase';

// Vitrine interna dos primitivos do kit (revisão visual e crítico).
// Fora do índice, bloqueada no robots e sem link no site.
export const metadata: Metadata = {
  title: 'Kit · primitivos',
  robots: NO_INDEX,
};

export default function KitPage() {
  return <KitShowcase />;
}
