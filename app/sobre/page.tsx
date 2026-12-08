import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Lock, Heart, Flower2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Sobre Nós",
  description:
    "A Secret Boutique nasceu dentro do JR Dallas Motel, em Pitangueiras, para levar bem-estar sexual e autocuidado com privacidade e sem julgamentos. Conheça nossa história.",
  path: "/sobre",
});

const values = [
  {
    icon: Lock,
    title: "Privacidade Total",
    description:
      "Pedimos apenas o essencial e nunca vendemos seus dados. Sua identidade é protegida do início ao fim.",
    color: "bg-pastel-lavender/25",
  },
  {
    icon: Heart,
    title: "Sem Julgamentos",
    description:
      "Para todas as pessoas, sem exceção. Aqui você é livre para explorar o que te faz bem.",
    color: "bg-pastel-rose/25",
  },
  {
    icon: Flower2,
    title: "Autocuidado",
    description:
      "Produtos selecionados com carinho para trazer mais prazer e bem-estar à sua vida.",
    color: "bg-pastel-peach/30",
  },
];

export default function SobrePage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="px-safe">
        {/* Hero */}
        <section className="relative overflow-hidden">
          {/* Imagem de fundo (Unsplash, uso livre), servida pelo próprio site */}
          <Image
            src="/images/hero-sobre.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
          {/* Véu creme para leitura: mais forte atrás do texto centralizado */}
          <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/85 to-background/70" />

          <div className="relative mx-auto max-w-3xl px-4 py-14 text-center md:px-6 md:py-24">
            <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-pastel-rose/40 px-3 py-1 text-xs font-medium text-foreground md:text-sm">
              <Heart className="size-3.5 text-brand" aria-hidden />
              Nossa história
            </p>
            <h1 className="text-h1 text-balance text-foreground md:text-4xl md:leading-tight lg:text-5xl">
              {/* Quebras fixas: com quebra livre a troca da fonte mudava o
                  número de linhas no celular (CLS 0,11). Cada trecho cabe em
                  320px; a 2ª quebra some a partir de 768px. */}
              Bem-estar sexual com
              <br /> <em>privacidade</em> e sem
              <br className="md:hidden" /> <em>julgamentos</em>
            </h1>
          </div>
        </section>

        {/* Story */}
        <section className="mx-auto max-w-2xl px-4 py-10 md:px-6 md:py-16">
          <div className="space-y-5">
            <p className="text-lg leading-relaxed text-foreground md:text-xl">
              A <strong>Secret Boutique</strong> nasceu dentro do{" "}
              <strong>Dallas Motel</strong>, em Pitangueiras, com uma missão
              simples e poderosa: trazer <em>bem-estar sexual e autocuidado</em>{" "}
              com total privacidade e sem julgamentos para qualquer pessoa.
            </p>
            <p className="text-base leading-relaxed text-muted-foreground md:text-lg">
              Acreditamos que cuidar de si é um ato de amor. Que explorar o
              prazer é natural, saudável e não deve ser motivo de vergonha. Por
              isso criamos um espaço onde você pode escolher seus produtos com
              calma, sem pressa e sem olhares.
            </p>
            <p className="text-base leading-relaxed text-muted-foreground md:text-lg">
              Aqui, não criamos cadastro. Quem paga no cartão ou em dinheiro na
              entrega não informa nenhum dado — só o número do quarto. Se
              preferir o Pix, pedimos nome e email para o comprovante, e o
              CPF, exigido por lei para o Pix, vai direto para o processador
              de pagamento, sem ficar guardado conosco. Simples assim. Porque
              privacidade não é um luxo, é um direito.
            </p>
          </div>
        </section>

        {/* Values */}
        <section className="bg-gradient-to-b from-background to-pastel-lavender/10">
          <div className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-16">
            <h2 className="mb-6 text-center text-h2 text-foreground md:mb-8 md:text-3xl md:leading-tight">
              Nossos valores
            </h2>
            <div className="grid gap-3 md:grid-cols-3 md:gap-4">
              {values.map((value) => (
                <div
                  key={value.title}
                  className={`rounded-card p-5 text-center md:p-6 ${value.color}`}
                >
                  <span
                    aria-hidden
                    className="mx-auto mb-3 grid h-14 w-12 place-items-center rounded-arch-sm bg-surface text-brand"
                  >
                    <value.icon className="size-6" />
                  </span>
                  <h3 className="mb-1 text-[17px] font-semibold leading-6 text-foreground">
                    {value.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {value.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-border/60 bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-10 text-center md:px-6 md:py-14">
            <h2 className="mb-2 text-h2 text-foreground md:text-3xl md:leading-tight">
              Pronta(o) para se cuidar?
            </h2>
            <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
              Explore nossos produtos selecionados com carinho para o seu
              bem-estar.
            </p>
            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center">
              <Button size="lg" className="group" asChild>
                <Link href="/">
                  Explorar Produtos
                  <ArrowRight className="transition-transform group-hover:translate-x-1" aria-hidden />
                </Link>
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <Link href="/como-funciona">Como Funciona</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
