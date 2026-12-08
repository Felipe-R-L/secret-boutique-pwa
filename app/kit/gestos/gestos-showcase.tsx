'use client'

import * as React from 'react'

import { formatCents } from '@/lib/money'
import { Button } from '@/components/ui/button'
import { AppBar } from '@/components/ui/app-bar'
import { BottomDock } from '@/components/ui/bottom-dock'
import { PixPayment, type PixStatus } from '@/components/ui/pix-payment'
import { ProductGallery, type GalleryImage } from '@/components/ui/product-gallery'
import { ResponsiveSheet } from '@/components/ui/responsive-sheet'
import { ScrollRow } from '@/components/ui/scroll-row'

const IMAGES: GalleryImage[] = [
  { src: '/images/hero-sobre.webp', alt: 'Ambiente da boutique com luz baixa' },
  { src: '/images/hero-como-funciona.webp', alt: 'Embalagem discreta pronta para entrega' },
  { src: '/icon-512.png', alt: 'Coração-cadeado da Secret Boutique' },
  { src: '/logo.png', alt: 'Logotipo da Secret Boutique' },
  { src: '/placeholder.svg', alt: 'Foto de exemplo', unoptimized: true },
]

const PRICE_CENTS = 18990

/** QR ilustrativo (padrão fixo + marcadores de canto), só para a vitrine. */
function fakeQrDataUrl() {
  const n = 29
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let cells = ''
  const finder = (x: number, y: number) =>
    `<rect x="${x}" y="${y}" width="7" height="7" fill="#000"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#000"/>`
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const inFinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)
      if (!inFinder && rnd() > 0.52) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`
    }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/>${cells}${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="py-6">
      <h2 id={id} className="mb-3 px-5 font-display text-xl">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function GestosShowcase() {
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [handleOnlyOpen, setHandleOnlyOpen] = React.useState(false)
  const [pixStatus, setPixStatus] = React.useState<PixStatus>('waiting')
  const [dockVisible, setDockVisible] = React.useState(true)
  const qr = React.useMemo(fakeQrDataUrl, [])
  const expiresAt = React.useMemo(() => Date.now() + 29 * 60 * 1000, [])

  return (
    <div className="min-h-dvh bg-background pb-[calc(var(--dock-h,0px)+1rem)] text-foreground">
      <AppBar title="Kit · gestos" backHref="/" />

      <main className="mx-auto max-w-3xl">
        <Section id="kit-sheet" title="ResponsiveSheet">
          <div className="flex flex-wrap gap-3 px-5">
            <Button onClick={() => setSheetOpen(true)} data-testid="open-sheet">
              Abrir produto
            </Button>
            <Button
              variant="outline"
              className="h-11 rounded-full px-5"
              onClick={() => setHandleOnlyOpen(true)}
              data-testid="open-sheet-handle"
            >
              Sheet só pela alça
            </Button>
          </div>
        </Section>

        <Section id="kit-gallery" title="ProductGallery (autoplay, setas, miniaturas)">
          <div className="px-5">
            <ProductGallery
              images={IMAGES}
              autoplay={2000}
              arrows="always"
              thumbnails
              frame="arch"
              aspectRatio="4 / 5"
              sizes="(max-width: 768px) 90vw, 640px"
              priority
              data-testid="demo-gallery-autoplay"
            />
          </div>
        </Section>

        <Section id="kit-row" title="ScrollRow">
          <ScrollRow label="Produtos de exemplo" itemClassName="w-36" data-testid="demo-scroll-row">
            {Array.from({ length: 12 }, (_, i) => (
              <div
                key={i}
                data-testid="row-card"
                className="flex h-44 flex-col justify-end rounded-card bg-surface-raised p-3 shadow-paper"
              >
                <span className="font-display text-base">Item {i + 1}</span>
                <span className="text-sm tabular-nums text-brand">{formatCents(4990 + i * 1000)}</span>
              </div>
            ))}
          </ScrollRow>
        </Section>

        <Section id="kit-pix" title="PixPayment">
          <div className="flex flex-wrap gap-2 px-5 pb-3" role="group" aria-label="Estado do Pix">
            {(['waiting', 'paid', 'expired', 'error'] as const).map((s) => (
              <Button
                key={s}
                variant={pixStatus === s ? 'default' : 'outline'}
                aria-pressed={pixStatus === s}

                onClick={() => setPixStatus(s)}
              >
                {s}
              </Button>
            ))}
          </div>
          <div className="px-5">
            <PixPayment
              status={pixStatus}
              amountCents={10980}
              copyPasteCode="00020126580014br.gov.bcb.pix0136exemplo-de-codigo-pix-da-vitrine520400005303986540510980"
              qrCodeSrc={qr}
              expiresAt={expiresAt}
              summary="Pedido #A3F9 · 2 itens · quarto 21"
              // Mensagem técnica de propósito: o componente deve trocá-la pela amigável.
              errorMessage="Missing MELI_ACCESS_TOKEN"
              onRetry={() => setPixStatus('waiting')}
              onCheckPaid={() => setPixStatus('paid')}
            />
          </div>
        </Section>

        <Section id="kit-dock" title="BottomDock">
          <label className="flex min-h-11 items-center gap-3 px-5">
            <input
              type="checkbox"
              className="size-5"
              checked={dockVisible}
              onChange={(e) => setDockVisible(e.target.checked)}
              data-testid="toggle-dock"
            />
            Mostrar dock
          </label>
          <label className="mt-2 block px-5">
            <span className="text-sm text-muted-foreground">Campo (abrir o teclado esconde o dock)</span>
            <input className="mt-1 h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-base" />
          </label>
          <div className="h-[60vh]" aria-hidden />
        </Section>
      </main>

      <BottomDock
        hidden={!dockVisible}
        summary={
          <span>
            <span className="block text-muted-foreground">2 itens</span>
            <span className="font-semibold tabular-nums">{formatCents(10980)}</span>
          </span>
        }
        cta={<Button size="lg">Ver sacola</Button>}
      />

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Conjunto de Renda Aurora"
        description="Renda francesa, tamanhos P ao GG."
        data-testid="demo-sheet"
        footer={
          <Button size="lg" className="w-full" data-testid="sheet-cta">
            Pôr na sacola · {formatCents(PRICE_CENTS)}
          </Button>
        }
      >
        <ProductGallery
          images={IMAGES}
          peek
          frame="arch"
          aspectRatio="4 / 5"
          sizes="(max-width: 768px) 86vw, 560px"
          data-testid="sheet-gallery"
        />
        <div className="mt-4 space-y-3 text-sm leading-6" data-testid="sheet-long-content">
          {Array.from({ length: 24 }, (_, i) => (
            <p key={i}>
              Parágrafo {i + 1}. Texto longo para a área do sheet rolar por dentro enquanto o rodapé com o botão
              continua visível e acima da safe-area.
            </p>
          ))}
        </div>
      </ResponsiveSheet>

      <ResponsiveSheet
        open={handleOnlyOpen}
        onOpenChange={setHandleOnlyOpen}
        title="Só pela alça"
        hideTitle
        dragFrom="handle"
        data-testid="demo-sheet-handle"
      >
        <p className="py-6 text-sm">Neste sheet só a alça arrasta; o conteúdo nunca fecha o sheet.</p>
      </ResponsiveSheet>
    </div>
  )
}
