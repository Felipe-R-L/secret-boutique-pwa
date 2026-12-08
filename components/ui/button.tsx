import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2Icon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * Botão do kit (Direção B · Bilhete Pastel).
 *
 * Alvos de toque: default 44px, lg 48px, xl 56px, icon 44×44. O `sm` (40px)
 * e o `icon-sm` (40px) ganham uma área de toque invisível de 44px via
 * ::after, então nenhum tamanho fica abaixo de 44px no toque.
 *
 * Variantes: primário rosa com rótulo vinho e contorno interno vinho a 18%
 * (nunca use o primário só com ícone: o rótulo é o que dá contraste);
 * secondary = contorno vinho; outline = neutro; ghost; link; destructive.
 * `loading` mostra o spinner, mantém a largura, marca aria-busy e desabilita.
 */
const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold select-none',
    'transition-[background-color,box-shadow,color,transform] duration-(--dur-fast) ease-standard active:scale-[0.97]',
    "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-[18px] [&_svg]:shrink-0",
    // <Price> dentro do botão segue o on-color do botão (rótulo vinho no
    // primário, ameixa escura no escuro), nunca o text-brand de fora.
    '[&_[data-slot=price]_*]:text-current',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:cursor-not-allowed disabled:data-loading:opacity-100',
    'aria-invalid:ring-2 aria-invalid:ring-danger/40',
  ],
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-cta hover:bg-primary-hover disabled:bg-muted-surface disabled:text-muted-foreground disabled:shadow-none disabled:data-loading:bg-primary disabled:data-loading:text-primary-foreground disabled:data-loading:shadow-cta',
        secondary:
          'bg-transparent text-brand shadow-[inset_0_0_0_1.5px_var(--brand)] hover:bg-brand/6 disabled:opacity-50',
        outline:
          'border border-border-strong bg-surface-raised text-foreground hover:bg-muted-surface disabled:opacity-50',
        ghost:
          'bg-transparent hover:bg-muted-surface hover:text-foreground disabled:opacity-50',
        link: 'bg-transparent px-1 text-brand underline decoration-1 underline-offset-4 hover:decoration-2 active:scale-100 disabled:opacity-50',
        destructive:
          'bg-danger-surface text-danger shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--danger)_30%,transparent)] hover:bg-danger hover:text-white disabled:opacity-50',
      },
      size: {
        default: 'h-11 px-5 text-[15px] has-[>svg]:px-4',
        sm: "h-10 gap-1.5 px-3.5 text-sm has-[>svg]:px-3 after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
        lg: 'h-12 px-6 text-base has-[>svg]:px-5',
        xl: 'h-14 px-7 text-base has-[>svg]:px-6',
        icon: 'size-11',
        'icon-sm': "size-10 after:absolute after:-inset-0.5 after:content-['']",
        'icon-lg': 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Mostra o spinner, desabilita e marca aria-busy. Ignorado com asChild. */
    loading?: boolean;
    /** Texto para leitores de tela enquanto carrega (padrão: "Carregando"). */
    loadingLabel?: string;
  };

function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  loadingLabel = 'Carregando',
  disabled,
  children,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot
        data-slot='button'
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {children}
      </Slot>
    );
  }

  return (
    <button
      data-slot='button'
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading ? (
        <>
          {/* display:contents mantém o layout (e a largura) do conteúdo */}
          <span className='invisible contents' aria-hidden='true'>
            {children}
          </span>
          <span className='absolute inset-0 grid place-items-center'>
            <Loader2Icon className='size-[18px] animate-spin' aria-hidden />
            <span className='sr-only'>{loadingLabel}</span>
          </span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };
