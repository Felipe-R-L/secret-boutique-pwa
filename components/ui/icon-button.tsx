import * as React from 'react';

import { Button, type ButtonProps } from '@/components/ui/button';

type IconButtonProps = Omit<ButtonProps, 'size' | 'aria-label'> & {
  /** Obrigatório: botão só com ícone precisa de nome acessível. */
  'aria-label': string;
  /** md = 44×44 (padrão), sm = 40×40 com área de toque de 44, lg = 48×48. */
  size?: 'sm' | 'md' | 'lg';
};

const SIZE = { sm: 'icon-sm', md: 'icon', lg: 'icon-lg' } as const;

/**
 * Botão só com ícone, 44×44 por padrão. Variante padrão: ghost (o primário
 * rosa não deve ser usado só com ícone: sem rótulo ele perde contraste).
 */
function IconButton({
  size = 'md',
  variant = 'ghost',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <Button
      data-slot='icon-button'
      type={type}
      variant={variant}
      size={SIZE[size]}
      {...props}
    />
  );
}

export { IconButton };
export type { IconButtonProps };
