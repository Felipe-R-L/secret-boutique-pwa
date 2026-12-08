import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import {
  ShoppingBag,
  CreditCard,
  KeyRound,
  Package,
  Shield,
  Clock,
  Eye,
  EyeOff,
  ExternalLink,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import {
  DELIVERY_AREA_LABEL,
  MIN_HOME_DELIVERY_SUBTOTAL_CENTS,
} from "@/lib/delivery-zones";
import { formatCents } from "@/lib/money";
import { STORE_HOURS_LABEL } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Como Funciona a Compra Anônima",
  description:
    "Como comprar em sex shop sem se identificar: escolha sem cadastro, pague na entrega ou via Pix e retire só com o código no JR Dallas Motel, ou receba por motoboy.",
  path: "/como-funciona",
});

const steps = [
  {
    icon: ShoppingBag,
    number: "01",
    title: "Escolha seus produtos",
    description:
      "Navegue pelo catálogo e adicione ao carrinho os produtos que desejar. Sem cadastro, sem dados pessoais.",
    color: "bg-pastel-rose/60",
  },
  {
    icon: CreditCard,
    number: "02",
    title: "Finalize o pedido",
    description:
      "Pague no cartão ou em dinheiro quando receber, sem informar nenhum dado. Se preferir, pague na hora via Pix.",
    color: "bg-pastel-lavender/60",
  },
  {
    icon: KeyRound,
    number: "03",
    title: "Receba seu código",
    description:
      "Você recebe um número de pedido único e anônimo. Este código é a sua única forma de retirar o produto.",
    color: "bg-pastel-sage/70",
  },
  {
    icon: Package,
    number: "04",
    title: "Retire ou receba em casa",
    description: `Apresente apenas o código no Dallas Motel em Pitangueiras — ou receba em casa por motoboy em ${DELIVERY_AREA_LABEL}. Embalagem neutra, sem identificação.`,
    color: "bg-pastel-peach/70",
  },
];

const privacy = [
  {
    icon: EyeOff,
    title: "Mínimo de dados",
    text: "Só nome e email, para o pedido e o comprovante. O CPF vai direto para o gateway de pagamento e não fica guardado.",
    tone: "bg-pastel-rose/20",
  },
  {
    icon: KeyRound,
    title: "Código é único",
    text: "Seu número de pedido é a única forma de retirar. Não compartilhe com ninguém.",
    tone: "bg-pastel-lavender/20",
  },
  {
    icon: Eye,
    title: "Embalagem neutra",
    text: "Todos os produtos são entregues em embalagem sem identificação.",
    tone: "bg-pastel-sage/25",
  },
];

const faq = [
  {
    q: "Preciso criar conta ou informar documento?",
    a: "Não. A compra é feita sem cadastro. Pagando no cartão ou em dinheiro na entrega, você não informa nenhum dado pessoal. Na retirada, basta o código do pedido.",
  },
  {
    q: "Quais formas de pagamento vocês aceitam?",
    a: "Na retirada ou entrega no quarto: cartão (crédito ou débito) ou dinheiro, na hora. Também dá para pagar via Pix no checkout. Para entrega em casa por motoboy, o pagamento é via Pix.",
  },
  {
    q: "Em quais cidades vocês entregam?",
    a: `Entregamos por motoboy em ${DELIVERY_AREA_LABEL}. O frete é calculado pelo CEP no checkout e o pedido mínimo para entrega é de ${formatCents(MIN_HOME_DELIVERY_SUBTOTAL_CENTS)}.`,
  },
  {
    q: "A embalagem mostra o que tem dentro?",
    a: "Não. Todos os pedidos saem em embalagem neutra, sem logotipo, nome da loja ou descrição do conteúdo.",
  },
  {
    q: "Qual o horário de retirada?",
    a: `A retirada no JR Dallas Motel funciona ${STORE_HOURS_LABEL}, inclusive fins de semana e feriados.`,
  },
  {
    q: "Como acompanho meu pedido?",
    a: "Pela página Meus Pedidos. O histórico fica salvo neste aparelho, sem conta e sem login, e mostra o status e o código de cada pedido.",
  },
];

export default function ComoFuncionaPage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="px-safe">
        {/* Hero */}
        <section className="relative overflow-hidden">
          {/* Imagem de fundo (Unsplash, uso livre), servida pelo próprio site */}
          <Image
            src="/images/hero-como-funciona.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
          {/* Véu creme para leitura: mais forte atrás do texto centralizado */}
          <div className="absolute inset-0 bg-gradient-to-b from-background/75 via-background/88 to-background/72" />

          <div className="relative mx-auto max-w-3xl px-4 py-12 text-center md:px-6 md:py-20">
            <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-pastel-sage/40 px-3 py-1 text-xs font-medium text-foreground md:text-sm">
              <Shield className="size-3.5 text-brand" aria-hidden />
              Privacidade total
            </p>
            <h1 className="text-h1 text-balance text-foreground md:text-4xl md:leading-tight lg:text-5xl">
              {/* Quebra fixa: sem ela a troca da fonte mudava o título de 1
                  para 2 linhas no desktop (CLS 0,05). */}
              Como funciona a<br /> <em>retirada anônima</em>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Compre com total privacidade. Pedimos apenas o essencial — seu
              código é a única coisa que você precisa para retirar.
            </p>
            <Button size="lg" className="mt-6" asChild>
              <Link href="/#catalog">Explorar Produtos</Link>
            </Button>
          </div>
        </section>

        {/* Passo a passo */}
        <section
          aria-labelledby="passos"
          className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-16"
        >
          <h2 id="passos" className="sr-only">
            Passo a passo da compra
          </h2>
          <ol className="grid gap-3 md:grid-cols-2 md:gap-4">
            {steps.map((step) => (
              <li
                key={step.number}
                className="rounded-card bg-surface p-5 shadow-paper md:p-6"
              >
                <div className="mb-3 flex items-center gap-3">
                  <span
                    aria-hidden
                    className={`grid h-14 w-12 place-items-center rounded-arch-sm text-brand ${step.color}`}
                  >
                    <step.icon className="size-6" />
                  </span>
                  <span
                    aria-hidden
                    className="font-display text-3xl font-medium text-muted-foreground/50 tnum"
                  >
                    {step.number}
                  </span>
                </div>
                <h3 className="mb-1 text-[17px] font-semibold leading-6 text-foreground">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Horário */}
        <section className="bg-gradient-to-b from-background to-pastel-lavender/10">
          <div className="mx-auto max-w-4xl px-4 py-10 md:px-6 md:py-16">
            <div className="rounded-card bg-surface p-5 shadow-paper md:p-10">
              <div className="flex flex-col items-center gap-6 md:flex-row md:gap-8">
                <div className="flex shrink-0 flex-col items-center gap-3">
                  <div
                    aria-hidden
                    className="flex size-28 items-center justify-center rounded-full bg-gradient-to-br from-pastel-peach to-pastel-rose md:size-36"
                  >
                    <Clock className="size-11 text-brand md:size-14" />
                  </div>
                  <p className="rounded-full bg-pastel-sage/40 px-3 py-1 text-sm font-semibold text-foreground">
                    Todos os dias
                  </p>
                </div>

                <div className="min-w-0 flex-1 text-center md:text-left">
                  <h2 className="mb-3 text-h2 text-foreground md:text-3xl md:leading-tight">
                    Horário de retirada
                  </h2>
                  <div className="mb-4 flex items-center justify-center gap-3 md:justify-start">
                    <span className="rounded-lg bg-pastel-rose/40 px-4 py-2 font-display text-2xl font-medium text-brand tnum">
                      14h
                    </span>
                    <span className="text-sm text-muted-foreground">até</span>
                    <span className="rounded-lg bg-pastel-rose/40 px-4 py-2 font-display text-2xl font-medium text-brand tnum">
                      5h
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    A retirada funciona todos os dias, incluindo finais de
                    semana e feriados. Basta apresentar seu código de pedido —
                    nenhum documento é necessário.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Privacidade */}
        <section
          aria-labelledby="privacidade"
          className="mx-auto max-w-4xl px-4 py-10 md:px-6 md:py-16"
        >
          <h2
            id="privacidade"
            className="mb-6 text-center text-h2 text-balance text-foreground md:mb-8 md:text-3xl md:leading-tight"
          >
            Sua privacidade é <em>inegociável</em>
          </h2>
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            {privacy.map((item) => (
              <div
                key={item.title}
                className={`rounded-card p-5 text-center md:p-6 ${item.tone}`}
              >
                <item.icon className="mx-auto mb-3 size-7 text-brand" aria-hidden />
                <h3 className="mb-1 text-[17px] font-semibold leading-6 text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Perguntas frequentes — respostas curtas e autocontidas */}
        <section
          aria-labelledby="faq"
          className="mx-auto max-w-3xl px-4 pb-10 md:px-6 md:pb-16"
        >
          <h2
            id="faq"
            className="mb-4 text-center text-h2 text-foreground md:mb-6 md:text-3xl md:leading-tight"
          >
            Perguntas frequentes
          </h2>
          <div className="divide-y divide-border rounded-card bg-surface shadow-paper">
            {faq.map((item) => (
              <details key={item.q} className="group px-5 py-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--dur-fast) group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className="mb-3 mt-1 text-sm leading-relaxed text-muted-foreground">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Ponto de retirada */}
        <section className="border-t border-border/60 bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-10 text-center md:px-6 md:py-14">
            <h2 className="mb-2 text-h2 text-foreground">
              Dallas Motel — Pitangueiras, SP
            </h2>
            <p className="mx-auto mb-6 max-w-lg text-sm leading-relaxed text-muted-foreground">
              Tradição e discrição. O ponto de retirada da Secret Boutique.
            </p>
            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center">
              <Button size="lg" asChild>
                <Link href="/">Explorar Produtos</Link>
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <a
                  href="https://www.jrdallasmotel.com.br"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Conhecer o Dallas
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
