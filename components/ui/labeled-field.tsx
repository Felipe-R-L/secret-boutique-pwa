'use client';

import * as React from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type ControlProps = {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
  required?: boolean;
};

type LabeledFieldProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  label: React.ReactNode;
  /** Dica abaixo do campo (ligada por aria-describedby). */
  hint?: React.ReactNode;
  /** Erro deste campo: marca aria-invalid e é anunciado (role=alert). */
  error?: React.ReactNode;
  /** id do controle; se omitido, é gerado. */
  id?: string;
  required?: boolean;
  /** Mostra "(opcional)" no rótulo. */
  optional?: boolean;
  /**
   * O controle. Um elemento recebe id/aria-* por cloneElement; uma função
   * recebe as props e devolve o controle (para Select, OTP etc.).
   */
  children:
    | React.ReactElement<Partial<ControlProps>>
    | ((props: ControlProps) => React.ReactNode);
};

/**
 * Campo do kit: rótulo + controle + dica + erro por campo, com
 * aria-describedby e aria-invalid ligados automaticamente.
 * (O nome evita conflito com o `Field` de layout do shadcn em field.tsx.)
 */
function LabeledField({
  label,
  hint,
  error,
  id: idProp,
  required,
  optional,
  className,
  children,
  ...props
}: LabeledFieldProps) {
  const autoId = React.useId();
  const id = idProp ?? `field-${autoId}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  const controlProps: ControlProps = {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': required ? true : undefined,
    required,
  };

  const control =
    typeof children === 'function'
      ? children(controlProps)
      : React.cloneElement(children, {
          ...controlProps,
          'aria-describedby':
            [children.props['aria-describedby'], describedBy]
              .filter(Boolean)
              .join(' ') || undefined,
        });

  return (
    <div
      data-slot='labeled-field'
      data-invalid={error ? true : undefined}
      className={cn('flex flex-col gap-1.5', className)}
      {...props}
    >
      <Label htmlFor={id} className='text-sm font-semibold text-foreground'>
        {label}
        {optional && (
          <span className='font-normal text-muted-foreground'>(opcional)</span>
        )}
      </Label>
      {control}
      {error ? (
        <p
          id={errorId}
          role='alert'
          className='flex items-start gap-1.5 text-[13px] leading-[18px] font-medium text-danger'
        >
          {error}
        </p>
      ) : null}
      {hint ? (
        <p
          id={hintId}
          className='text-[13px] leading-[18px] text-muted-foreground'
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type InputFieldProps = Omit<React.ComponentProps<typeof Input>, 'id'> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  id?: string;
  optional?: boolean;
  /** Classe do contêiner; `className` vai para o <input>. */
  fieldClassName?: string;
};

/**
 * Atalho para LabeledField + Input. Repassa autoComplete, inputMode,
 * enterKeyHint, type etc. direto para o <input>.
 */
function InputField({
  label,
  hint,
  error,
  id,
  required,
  optional,
  fieldClassName,
  ...inputProps
}: InputFieldProps) {
  return (
    <LabeledField
      label={label}
      hint={hint}
      error={error}
      id={id}
      required={required}
      optional={optional}
      className={fieldClassName}
    >
      <Input {...inputProps} />
    </LabeledField>
  );
}

export { LabeledField, InputField };
export type { LabeledFieldProps, InputFieldProps };
