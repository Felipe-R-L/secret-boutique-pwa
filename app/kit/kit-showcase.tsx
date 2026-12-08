'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Banknote,
  BedDouble,
  Bike,
  Heart,
  KeyRound,
  Menu,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { HeartLockIcon } from '@/components/icons/heart-lock';
import { WhatsappIcon } from '@/components/icons/whatsapp';
import { Button } from '@/components/ui/button';
import { CheckoutStepper } from '@/components/ui/checkout-stepper';
import { ChoiceCard, ChoiceCardGroup } from '@/components/ui/choice-card';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { InputField, LabeledField } from '@/components/ui/labeled-field';
import { Price } from '@/components/ui/price';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { Rating } from '@/components/ui/rating';
import {
  OrderStatusBadge,
  StatusBadge,
  type StatusTone,
} from '@/components/ui/status-badge';
import { Textarea } from '@/components/ui/textarea';
import { TRUST_ITEMS, TrustBadges } from '@/components/ui/trust-badges';
import { ORDER_STATUSES } from '@/lib/order-status';
import { cn } from '@/lib/utils';

const VARIANTS = [
  'default',
  'secondary',
  'outline',
  'ghost',
  'link',
  'destructive',
] as const;
const SIZES = ['sm', 'default', 'lg', 'xl'] as const;
const TONES: StatusTone[] = [
  'neutral',
  'info',
  'success',
  'warning',
  'danger',
  'brand',
];

const STEPS = [
  { id: 'entrega', label: 'Entrega' },
  { id: 'dados', label: 'Seus dados' },
  { id: 'pagamento', label: 'Pagamento' },
];

// O mesmo conteúdo aparece no claro e no escuro: prefixo evita ids repetidos.
const ScopeContext = React.createContext('');

function Section({
  id,
  title,
  children,
  className,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  const scope = React.useContext(ScopeContext);
  const sectionId = `${scope}${id}`;
  return (
    <section
      id={sectionId}
      aria-labelledby={`${sectionId}-title`}
      className={cn('scroll-mt-6 space-y-4', className)}
    >
      <h2
        id={`${sectionId}-title`}
        className='text-h2'
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className='space-y-2'>
      <p className='text-caption text-muted-foreground'>{label}</p>
      <div className='flex flex-wrap items-center gap-3'>{children}</div>
    </div>
  );
}

function Swatch({ name, className }: { name: string; className: string }) {
  return (
    <div className='flex w-28 flex-col gap-1.5'>
      <span
        className={cn(
          'h-12 rounded-sm shadow-[inset_0_0_0_1px_oklch(0.5_0_0/.12)]',
          className,
        )}
      />
      <code className='text-[11px] leading-4 text-muted-foreground'>
        {name}
      </code>
    </div>
  );
}

function Primitives() {
  const [qty, setQty] = React.useState(1);
  const [qtyMax, setQtyMax] = React.useState(3);
  const [delivery, setDelivery] = React.useState('quarto');
  const [step, setStep] = React.useState(1);
  const [name, setName] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  return (
    <div className='space-y-14'>
      <Section id='buttons' title='Button'>
        {VARIANTS.map(variant => (
          <Row key={variant} label={`variant="${variant}"`}>
            {SIZES.map(size => (
              <Button key={size} variant={variant} size={size}>
                {variant === 'default' ? 'Pôr na sacola' : 'Ação'} · {size}
              </Button>
            ))}
            <Button variant={variant}>
              <ShoppingBag /> Com ícone
            </Button>
            <Button variant={variant} disabled>
              Desabilitado
            </Button>
            <Button variant={variant} loading>
              Carregando
            </Button>
          </Row>
        ))}
        <Row label='loading interativo · asChild (Link) · largura total'>
          <Button
            loading={loading}
            onClick={() => {
              setLoading(true);
              window.setTimeout(() => setLoading(false), 1600);
            }}
          >
            Fechar o pedido
          </Button>
          <Button asChild variant='secondary'>
            <Link href='/kit#buttons'>
              Link como botão <ArrowRight />
            </Link>
          </Button>
          <Button size='lg' className='w-full sm:w-80'>
            Pôr na sacola · <Price cents={4990} tone='inherit' />
          </Button>
        </Row>
      </Section>

      <Section id='icon-button' title='IconButton'>
        <Row label='sm (40 + área 44) · md 44 · lg 48'>
          <IconButton size='sm' aria-label='Abrir menu'>
            <Menu />
          </IconButton>
          <IconButton aria-label='Buscar'>
            <Search />
          </IconButton>
          <IconButton size='lg' aria-label='Fechar'>
            <X />
          </IconButton>
          <IconButton variant='outline' aria-label='Favoritar'>
            <Heart />
          </IconButton>
          <IconButton variant='secondary' aria-label='Sacola'>
            <ShoppingBag />
          </IconButton>
          <IconButton variant='destructive' aria-label='Remover item'>
            <Trash2 />
          </IconButton>
          <IconButton aria-label='Desabilitado' disabled>
            <X />
          </IconButton>
        </Row>
      </Section>

      <Section id='price' title='Price'>
        <Row label='sm · md · lg · xl (centavos inteiros)'>
          <Price cents={990} size='sm' />
          <Price cents={4990} />
          <Price cents={12990} size='lg' />
          <Price cents={129990} size='xl' />
        </Row>
        <Row label='a partir de · preço anterior · tom neutro · zero'>
          <Price cents={3990} from />
          <Price cents={7990} compareAtCents={9990} size='lg' />
          <Price cents={1500} tone='foreground' />
          <Price cents={0} />
        </Row>
      </Section>

      <Section id='rating' title='Rating'>
        <Row label='sm · md · lg · meia estrela · sem contagem'>
          <Rating value={4.8} count={12} size='sm' />
          <Rating value={4.5} count={1} />
          <Rating value={3.2} count={230} size='lg' />
          <Rating value={5} showValue={false} />
          <Rating value={0} count={0} />
        </Row>
      </Section>

      <Section id='status' title='StatusBadge'>
        <Row label='tons'>
          {TONES.map(tone => (
            <StatusBadge key={tone} tone={tone}>
              {tone}
            </StatusBadge>
          ))}
          <StatusBadge tone='success' dot size='sm'>
            Com ponto · sm
          </StatusBadge>
        </Row>
        <Row label='pedido · cliente'>
          {ORDER_STATUSES.map(s => (
            <OrderStatusBadge key={s} status={s} />
          ))}
        </Row>
        <Row label='pedido · recepção (admin)'>
          {ORDER_STATUSES.map(s => (
            <OrderStatusBadge key={s} status={s} audience='admin' />
          ))}
        </Row>
      </Section>

      <Section id='choice' title='ChoiceCard'>
        <ChoiceCardGroup
          aria-label='Forma de entrega'
          value={delivery}
          onValueChange={setDelivery}
          className='max-w-md'
        >
          <ChoiceCard
            value='quarto'
            icon={<BedDouble />}
            title='Entrega no quarto'
            description='Levamos até a porta, em embalagem discreta.'
            meta='Grátis'
          />
          <ChoiceCard
            value='retirada'
            icon={<KeyRound />}
            title='Retirada anônima'
            description='Retire na recepção com o código do pedido.'
            meta='Grátis'
          />
          <ChoiceCard
            value='motoboy'
            icon={<Bike />}
            title='Motoboy'
            description='Só com Pix.'
            meta={<Price cents={800} size='sm' tone='foreground' />}
          />
          <ChoiceCard
            value='indisponivel'
            icon={<Banknote />}
            title='Opção desabilitada'
            description='Indisponível agora.'
            disabled
          />
          <ChoiceCard value='sem-icone' title='Sem ícone' />
        </ChoiceCardGroup>
      </Section>

      <Section id='field' title='LabeledField / InputField'>
        <div className='grid max-w-2xl gap-5 sm:grid-cols-2'>
          <InputField
            label='Seu nome'
            autoComplete='name'
            value={name}
            onChange={e => setName(e.target.value)}
            hint='Só o primeiro nome já basta.'
          />
          <InputField
            label='WhatsApp'
            type='tel'
            inputMode='tel'
            autoComplete='tel'
            required
            defaultValue='1699'
            error='Digite o número com DDD.'
          />
          <InputField
            label='CEP'
            inputMode='numeric'
            autoComplete='postal-code'
            optional
            placeholder='00000-000'
          />
          <InputField label='Desabilitado' disabled defaultValue='Quarto 21' />
          <LabeledField
            label='Observações'
            hint='Render-prop: qualquer controle recebe id e aria-*.'
            optional
            className='sm:col-span-2'
          >
            {props => <Textarea {...props} rows={3} />}
          </LabeledField>
        </div>
      </Section>

      <Section id='quantity' title='QuantityStepper'>
        <Row label='min 1 · max 3 (estoque) · lg · desabilitado'>
          <QuantityStepper value={qty} onChange={setQty} itemName='Gel X' />
          <QuantityStepper value={qtyMax} onChange={setQtyMax} max={3} />
          <QuantityStepper value={2} onChange={() => {}} size='lg' />
          <QuantityStepper value={1} onChange={() => {}} disabled />
        </Row>
      </Section>

      <Section id='stepper' title='CheckoutStepper'>
        <div className='max-w-md space-y-6'>
          <CheckoutStepper steps={STEPS} current={step} onStepClick={setStep} />
          <div className='flex gap-2'>
            <Button
              variant='outline'
              size='sm'
              disabled={step === 0}
              onClick={() => setStep(s => Math.max(0, s - 1))}
            >
              Voltar
            </Button>
            <Button
              size='sm'
              disabled={step === STEPS.length - 1}
              onClick={() => setStep(s => Math.min(STEPS.length - 1, s + 1))}
            >
              Continuar
            </Button>
          </div>
          <CheckoutStepper
            steps={STEPS}
            current={0}
            aria-label='Estado inicial'
          />
          <CheckoutStepper
            steps={STEPS}
            current={2}
            aria-label='Última etapa'
          />
        </div>
      </Section>

      <Section id='empty' title='EmptyState'>
        <div className='grid gap-4 sm:grid-cols-2'>
          <div className='rounded-card bg-surface shadow-paper'>
            <EmptyState
              title='Sacola vazia, por enquanto.'
              description='Olhe com calma. Ninguém está com pressa.'
              action={<Button variant='secondary'>Ver a coleção</Button>}
            />
          </div>
          <div className='rounded-card bg-surface shadow-paper'>
            <EmptyState
              size='sm'
              headingLevel='h3'
              icon={<QrCode className='size-[22px]' />}
              title='Nenhum pedido ainda'
              description='Seus pedidos aparecem aqui.'
            />
          </div>
        </div>
      </Section>

      <Section id='trust' title='TrustBadges'>
        <Row label='row'>
          <TrustBadges
            items={[
              TRUST_ITEMS.discreetPackaging,
              TRUST_ITEMS.payOnDelivery,
              TRUST_ITEMS.noSignup,
            ]}
          />
        </Row>
        <TrustBadges
          layout='grid'
          items={[
            TRUST_ITEMS.discreetPackaging,
            TRUST_ITEMS.roomDelivery,
            TRUST_ITEMS.anonymousPickup,
          ]}
        />
        <TrustBadges
          layout='stack'
          className='max-w-sm'
          items={[
            {
              ...TRUST_ITEMS.discreetPackaging,
              description: 'Com descrição opcional.',
            },
            TRUST_ITEMS.payOnDelivery,
          ]}
        />
      </Section>

      <Section id='icons' title='Ícones'>
        <Row label='coração-cadeado 18 · 24 · 32 · WhatsApp'>
          <HeartLockIcon size={18} className='text-brand' />
          <HeartLockIcon className='text-brand' />
          <HeartLockIcon
            size={32}
            className='text-brand'
            title='Secret Boutique'
          />
          <WhatsappIcon className='size-6 text-whatsapp' />
          <span className='grid h-[72px] w-16 place-items-center rounded-arch bg-primary text-primary-foreground'>
            <HeartLockIcon size={28} />
          </span>
        </Row>
      </Section>

      <Section id='toast' title='Toast (sonner)'>
        <Row label='padrão · com ação · sucesso · erro'>
          <Button
            variant='outline'
            onClick={() =>
              toast('Item removido do carrinho', {
                action: { label: 'Desfazer', onClick: () => {} },
              })
            }
          >
            Item removido + Desfazer
          </Button>
          <Button
            variant='outline'
            onClick={() =>
              toast('Guardado na sacola', {
                description: 'Gel Esquenta Morango',
              })
            }
          >
            Com descrição
          </Button>
          <Button
            variant='outline'
            onClick={() =>
              toast.success('Status atualizado', { richColors: true })
            }
          >
            Sucesso
          </Button>
          <Button
            variant='outline'
            onClick={() =>
              toast.error('Não deu para atualizar', { richColors: true })
            }
          >
            Erro
          </Button>
        </Row>
      </Section>
    </div>
  );
}

function Tokens() {
  return (
    <div className='space-y-10'>
      <Section id='colors' title='Cores'>
        <div className='flex flex-wrap gap-3'>
          <Swatch name='background' className='bg-background' />
          <Swatch name='surface' className='bg-surface' />
          <Swatch name='surface-raised' className='bg-surface-raised' />
          <Swatch name='muted-surface' className='bg-muted-surface' />
          <Swatch name='foreground' className='bg-foreground' />
          <Swatch name='muted-foreground' className='bg-muted-foreground' />
          <Swatch name='primary' className='bg-primary' />
          <Swatch name='primary-hover' className='bg-primary-hover' />
          <Swatch name='brand' className='bg-brand' />
          <Swatch name='secondary' className='bg-secondary' />
          <Swatch name='accent' className='bg-accent' />
          <Swatch name='border' className='bg-border' />
          <Swatch name='border-strong' className='bg-border-strong' />
          <Swatch name='ring' className='bg-ring' />
          <Swatch name='overlay' className='bg-overlay' />
          <Swatch name='success' className='bg-success' />
          <Swatch name='success-surface' className='bg-success-surface' />
          <Swatch name='warning' className='bg-warning' />
          <Swatch name='warning-surface' className='bg-warning-surface' />
          <Swatch name='danger' className='bg-danger' />
          <Swatch name='danger-surface' className='bg-danger-surface' />
          <Swatch name='info' className='bg-info' />
          <Swatch name='info-surface' className='bg-info-surface' />
          <Swatch name='pastel-rose' className='bg-pastel-rose' />
          <Swatch name='pastel-lavender' className='bg-pastel-lavender' />
          <Swatch name='pastel-sage' className='bg-pastel-sage' />
          <Swatch name='pastel-peach' className='bg-pastel-peach' />
        </div>
      </Section>

      <Section id='type' title='Tipografia'>
        <div className='space-y-3'>
          <p className='text-display'>
            Feito para ficar <em>entre nós</em>
          </p>
          <h1 className='text-h1'>
            h1 · Fraunces 27/32 · 500
          </h1>
          <h2 className='text-h2'>
            h2 · Fraunces 22/28 · 500
          </h2>
          <h3 className='text-[17px] leading-6 font-semibold tracking-[-0.01em]'>
            h3 · Inter 17/24
          </h3>
          <p className='text-base'>Corpo · Inter 16/24. Olhe com calma.</p>
          <p className='text-sm text-muted-foreground'>Small · Inter 14/20</p>
          <p className='text-caption text-muted-foreground'>
            Caption · caixa alta
          </p>
          <p className='font-mono text-sm'>font-mono · AB12-CD34</p>
        </div>
      </Section>

      <Section id='shape' title='Raios e sombras'>
        <div className='flex flex-wrap items-end gap-4'>
          {(
            [
              ['rounded-sm', 'sm 8'],
              ['rounded-md', 'md 14'],
              ['rounded-lg', 'lg 16'],
              ['rounded-card', 'card 28'],
              ['rounded-t-sheet', 'sheet 32'],
              ['rounded-arch', 'arch'],
              ['rounded-arch-sm', 'arch-sm'],
            ] as const
          ).map(([cls, label]) => (
            <div key={cls} className='flex flex-col items-center gap-1.5'>
              <span className={cn('block h-20 w-16 bg-accent', cls)} />
              <code className='text-[11px] text-muted-foreground'>{label}</code>
            </div>
          ))}
          {(
            [
              'shadow-paper',
              'shadow-hover',
              'shadow-sheet',
              'shadow-cta',
            ] as const
          ).map(cls => (
            <div key={cls} className='flex flex-col items-center gap-1.5'>
              <span
                className={cn(
                  'block h-20 w-24 rounded-lg bg-surface-raised',
                  cls,
                )}
              />
              <code className='text-[11px] text-muted-foreground'>{cls}</code>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

/**
 * /kit: vitrine de todos os primitivos e tokens, no tema claro (B) e no
 * escuro "Abajur" (o bloco escuro usa a classe .dark localmente; o site em
 * si continua no claro).
 */
export function KitShowcase() {
  return (
    <main className='pb-safe'>
      <header className='border-b border-border bg-surface px-5 py-8 pt-[calc(2rem+var(--safe-top))]'>
        <div className='mx-auto max-w-5xl'>
          <p className='text-caption text-muted-foreground'>
            Secret Boutique · kit
          </p>
          <h1 className='mt-1 text-h1'>
            Bilhete <em>Pastel</em>
          </h1>
          <nav
            aria-label='Seções'
            className='mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm'
          >
            {[
              'buttons',
              'icon-button',
              'price',
              'rating',
              'status',
              'choice',
              'field',
              'quantity',
              'stepper',
              'empty',
              'trust',
              'icons',
              'toast',
              'colors',
              'type',
              'shape',
              'abajur',
            ].map(id => (
              <a
                key={id}
                href={`#${id}`}
                className='inline-flex min-h-11 items-center text-brand underline underline-offset-4'
              >
                {id}
              </a>
            ))}
            <Link
              href='/kit/gestos'
              className='inline-flex min-h-11 items-center text-brand underline underline-offset-4'
            >
              gestos →
            </Link>
          </nav>
        </div>
      </header>

      <div className='mx-auto max-w-5xl space-y-14 px-5 py-10'>
        <Primitives />
        <Tokens />
      </div>

      <div
        id='abajur'
        className='dark scroll-mt-0 bg-background px-5 py-10 text-foreground'
      >
        <div className='mx-auto max-w-5xl space-y-14'>
          <div>
            <p className='text-caption text-muted-foreground'>Tema escuro</p>
            <h2 className='text-h1'>
              Abajur <em>(classe .dark)</em>
            </h2>
          </div>
          <ScopeContext.Provider value='abajur-'>
            <Tokens />
            <Primitives />
          </ScopeContext.Provider>
        </div>
      </div>
    </main>
  );
}
