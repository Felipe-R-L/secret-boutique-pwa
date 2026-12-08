import React from 'react';
import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Toaster } from '@/components/ui/sonner';
import { ThemeProvider } from '@/components/theme-provider';
import { CartHydration } from '@/components/cart-hydration';
import { CartBar } from '@/components/cart-bar';
import { AgeGate } from '@/components/age-gate';
import { RoomParamCapture } from '@/components/room-param-capture';
import { WhatsappFab } from '@/components/whatsapp-fab';
import { PageViewTracker } from '@/components/analytics/page-view-tracker';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import './globals.css';

// Inter no corpo (font-sans) e Fraunces nos títulos (font-display). As
// variáveis entram no <html>; o @theme de globals.css as referencia, e o
// next/font gera as faces de fallback com métricas ajustadas (sem CLS).
//
// Peso (meta: transferência e LCP perto da linha de base com Playfair):
// - Fraunces só com o eixo opsz (o SOFT custava ~40 KB e era usado fixo).
// - O itálico é outra instância, SEM preload: só aparece nas palavras de
//   ênfase dos títulos e é baixado quando alguma aparece na tela.
// - Sem Geist Mono: font-mono usa a mono do sistema (códigos de pedido).
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  adjustFontFallback: true,
});
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  style: 'normal',
  axes: ['opsz'],
  display: 'swap',
  // Sem preload: os 67 KB disputavam banda com a foto do LCP no 4G. A face
  // de fallback tem métricas ajustadas, então a troca não gera CLS.
  preload: false,
  adjustFontFallback: true,
});
const frauncesItalic = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces-italic',
  style: 'italic',
  axes: ['opsz'],
  display: 'swap',
  preload: false,
  adjustFontFallback: true,
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf6f1' },
    { media: '(prefers-color-scheme: dark)', color: '#140c14' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  manifest: '/manifest.webmanifest',
  title: {
    default: `${SITE_NAME} | Sex Shop em Pitangueiras com Entrega Discreta`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'Sex shop e boutique de bem-estar íntimo em Pitangueiras/SP. Compre sem cadastro, receba em embalagem discreta e retire anonimamente no JR Dallas Motel ou receba por motoboy.',
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME }],
  openGraph: {
    siteName: SITE_NAME,
    locale: 'pt_BR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang='pt-BR'
      className={`${inter.variable} ${fraunces.variable} ${frauncesItalic.variable}`}
      suppressHydrationWarning
    >
      <body className='font-sans antialiased'>
        <ThemeProvider
          attribute='class'
          defaultTheme='light'
          enableSystem={false}
          disableTransitionOnChange
        >
          <CartHydration />
          <RoomParamCapture />
          <PageViewTracker />
          {children}
          <CartBar />
          <WhatsappFab />
          <AgeGate />
          <Toaster />
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
