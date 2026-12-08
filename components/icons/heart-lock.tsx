import type { SVGProps } from 'react';

type HeartLockProps = SVGProps<SVGSVGElement> & {
  /** Lado em px (padrão 24). */
  size?: number | string;
  /** Texto para leitores de tela; sem ele o ícone é decorativo. */
  title?: string;
};

/**
 * Coração-cadeado do logo, desenhado no grid de 24px com traço 1,5 e
 * currentColor (mesma linguagem dos ícones lucide do kit).
 */
export function HeartLockIcon({
  size = 24,
  title,
  strokeWidth = 1.5,
  ...props
}: HeartLockProps) {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      width={size}
      height={size}
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth={strokeWidth}
      strokeLinecap='round'
      strokeLinejoin='round'
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <path d='M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' />
      <circle cx='12' cy='10.2' r='1.5' />
      <path d='M11.4 11.6 11 14.4h2l-.4-2.8' />
    </svg>
  );
}
