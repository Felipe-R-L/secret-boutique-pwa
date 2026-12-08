'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

/**
 * Toaster global com as cores do kit.
 *
 * - Toasts padrão (`toast()`, `toast.success()`, ação "Desfazer"…) ganham
 *   fundo surface-raised, texto foreground, borda, sombra e raio do kit
 *   (variáveis --normal-* abaixo + regras `.toaster` em globals.css).
 *   Com `richColors`, success/error/warning/info usam os tokens de status.
 * - `toast.custom()` continua sem caixa (o sonner marca esses toasts com
 *   data-styled=false): o conteúdo custom desenha o próprio cartão.
 * - No celular (≤ 600px, regra do sonner) o toast ocupa a largura toda menos
 *   16px de cada lado (+ safe-area lateral), nunca maior que a tela (em 320px
 *   o `width: 100%` do sonner + left 16px empurrava a página para o lado; ver
 *   `.toaster` em globals.css), e fica acima do dock/cart-bar (--dock-h ou
 *   72px do cart-bar) e da área segura do iOS.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={(resolvedTheme as ToasterProps['theme']) ?? 'light'}
      className='toaster group'
      position='bottom-center'
      offset={{ bottom: 'calc(24px + var(--safe-bottom, 0px))' }}
      mobileOffset={{
        bottom:
          'calc(max(var(--dock-h, 0px), 72px) + 16px + var(--safe-bottom, 0px))',
        left: 'max(16px, var(--safe-left, 0px))',
        right: 'max(16px, var(--safe-right, 0px))',
      }}
      style={
        {
          '--normal-bg': 'var(--surface-raised)',
          '--normal-text': 'var(--foreground)',
          '--normal-border': 'var(--border)',
          '--success-bg': 'var(--success-surface)',
          '--success-text': 'var(--success)',
          '--success-border': 'var(--success-surface)',
          '--error-bg': 'var(--danger-surface)',
          '--error-text': 'var(--danger)',
          '--error-border': 'var(--danger-surface)',
          '--warning-bg': 'var(--warning-surface)',
          '--warning-text': 'var(--warning)',
          '--warning-border': 'var(--warning-surface)',
          '--info-bg': 'var(--info-surface)',
          '--info-text': 'var(--info)',
          '--info-border': 'var(--info-surface)',
          '--border-radius': 'var(--radius-lg)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
