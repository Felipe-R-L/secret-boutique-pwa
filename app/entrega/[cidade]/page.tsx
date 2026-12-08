import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bike, CreditCard, KeyRound, MapPin, Package } from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { ProductLinkGrid } from "@/components/product-link-card";
import { PageBreadcrumb } from "@/components/storefront/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { getCatalogData } from "@/lib/data/catalog";
import {
  DELIVERY_ZONES,
  MIN_HOME_DELIVERY_SUBTOTAL_CENTS,
  type DeliveryZone,
} from "@/lib/delivery-zones";
import { formatCents } from "@/lib/money";
import { pageMetadata } from "@/lib/seo";
import { PICKUP_PLACE_NAME, STORE_HOURS_LABEL } from "@/lib/site";
import { slugify } from "@/lib/slug";
import { cityPath } from "@/lib/storefront-paths";

type Params = { params: Promise<{ cidade: string }> };

export const revalidate = 300;
// dynamicParams precisa ser true mesmo com todas as cidades pré-geradas.
// Com false, um revalidatePath("/", "layout") (nova avaliação, produto salvo
// no admin) expira a tag do layout; o cache em arquivo do `next start` passa
// a devolver "sem entrada" para estas páginas e o Next, sem fallback, joga
// NoFallbackError: 404 em toda requisição até reiniciar o servidor. Com true
// a página é refeita na hora (blocking) e volta ao cache. Cidade fora de
// DELIVERY_ZONES continua 404 pelo notFound() abaixo.
export const dynamicParams = true;
export function generateStaticParams() {
  return DELIVERY_ZONES.map((zone) => ({ cidade: slugify(zone.city) }));
}

function findZone(slug: string): DeliveryZone | undefined {
  return DELIVERY_ZONES.find((zone) => slugify(zone.city) === slug);
}

// "14700000" → "14700-000"
function formatCep(value: number) {
  const digits = String(value).padStart(8, "0");
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function shippingSentence(zone: DeliveryZone) {
  const fee = `Frete de ${formatCents(zone.feeCents)}`;
  return zone.freeShippingFromCents !== undefined
    ? `${fee}, grátis em pedidos a partir de ${formatCents(zone.freeShippingFromCents)}`
    : fee;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { cidade } = await params;
  const zone = findZone(cidade);
  if (!zone) return {};

  return pageMetadata({
    title: `Sex Shop em ${zone.city} com Entrega Discreta`,
    description: `Sex shop com entrega por motoboy em ${zone.city}/${zone.state}. ${shippingSentence(zone)}. Compra sem cadastro e embalagem neutra, sem identificação.`,
    path: cityPath(zone.city),
  });
}

export default async function CityDeliveryPage({ params }: Params) {
  const { cidade } = await params;
  const zone = findZone(cidade);
  if (!zone) notFound();

  const { featuredProducts, products } = await getCatalogData();
  const highlights = (featuredProducts.length ? featuredProducts : products).slice(0, 8);
  const isPickupCity = zone.city === "Pitangueiras";
  const otherZones = DELIVERY_ZONES.filter((item) => item.city !== zone.city);
  const path = cityPath(zone.city);

  const faq = [
    {
      q: `Quanto custa a entrega em ${zone.city}?`,
      a: `${shippingSentence(zone)}. O pedido mínimo para entrega é de ${formatCents(MIN_HOME_DELIVERY_SUBTOTAL_CENTS)} em produtos. O valor exato aparece no checkout assim que você informa o CEP.`,
    },
    {
      q: "Quais CEPs são atendidos?",
      a: `Entregamos em ${zone.city} nos CEPs de ${formatCep(zone.cepStart)} a ${formatCep(zone.cepEnd)}. Se o seu CEP estiver fora dessa faixa, o checkout avisa antes de você pagar.`,
    },
    {
      q: "Como é feito o pagamento na entrega em casa?",
      a: "Para entrega por motoboy o pagamento é via Pix, na hora do pedido. Pedimos nome e email só para o comprovante; o CPF exigido para o Pix vai direto para o processador de pagamento, sem ficar guardado conosco.",
    },
    {
      q: "A embalagem identifica a loja?",
      a: "Não. Tudo sai em embalagem neutra, sem logotipo, nome da loja ou descrição do conteúdo. O motoboy não sabe o que está entregando.",
    },
    ...(isPickupCity
      ? [
          {
            q: "Posso retirar em vez de receber em casa?",
            a: `Pode. A retirada é anônima no ${PICKUP_PLACE_NAME}, ${STORE_HOURS_LABEL}: você apresenta só o código do pedido, sem documento. Hóspedes recebem no quarto e podem pagar no cartão ou em dinheiro na entrega.`,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
        <PageBreadcrumb
          crumbs={[
            { name: "Loja", path: "/" },
            { name: `Entrega em ${zone.city}`, path },
          ]}
        />

        <section className="space-y-3 md:space-y-4">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-pastel-sage/30 px-3 py-1 text-xs font-medium text-foreground md:text-sm">
            <MapPin className="size-3.5 text-brand" aria-hidden />
            {zone.city}/{zone.state}
          </p>
          <h1 className="text-h1 text-balance text-foreground md:text-5xl md:leading-tight">
            Sex shop em {zone.city} com entrega discreta
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
            A The Secret Boutique entrega produtos de bem-estar íntimo em{" "}
            {zone.city} por motoboy, em embalagem neutra. Você escolhe pelo
            site, sem criar conta, e recebe em casa.{" "}
            {shippingSentence(zone)}.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/#catalog">Ver produtos</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/como-funciona">Como funciona</Link>
            </Button>
          </div>
        </section>

        <section
          aria-labelledby="como-funciona-entrega"
          className="mt-10 grid gap-3 md:mt-12 md:grid-cols-3 md:gap-4"
        >
          <h2 id="como-funciona-entrega" className="sr-only">
            Como funciona a entrega em {zone.city}
          </h2>
          {[
            {
              icon: Bike,
              title: "Motoboy até sua casa",
              text: `Entrega no endereço que você informar no checkout. ${shippingSentence(zone)}.`,
            },
            {
              icon: CreditCard,
              title: "Pagamento via Pix",
              text: `Pedido mínimo de ${formatCents(MIN_HOME_DELIVERY_SUBTOTAL_CENTS)}. O Pix é gerado no próprio checkout.`,
            },
            {
              icon: Package,
              title: "Embalagem neutra",
              text: "Sem logotipo nem descrição do conteúdo. Ninguém sabe o que tem dentro.",
            },
          ].map((item) => (
            <div key={item.title} className="rounded-3xl bg-card p-5 shadow-paper md:p-6">
              <item.icon className="mb-3 size-6 text-brand" aria-hidden />
              <h3 className="mb-1 text-[17px] font-semibold leading-6 text-foreground">
                {item.title}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </section>

        {isPickupCity && (
          <section
            className="mt-4 flex gap-4 rounded-3xl bg-pastel-lavender/20 p-5 md:mt-6 md:p-6"
          >
            <KeyRound className="mt-1 size-6 shrink-0 text-brand" aria-hidden />
            <div>
              <h2 className="mb-1 text-h2 text-foreground">
                Prefere retirar? É anônimo.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Em Pitangueiras você também pode retirar no {PICKUP_PLACE_NAME},{" "}
                {STORE_HOURS_LABEL}, apresentando só o código do pedido.
              </p>
            </div>
          </section>
        )}

        {highlights.length > 0 && (
          <section aria-labelledby="destaques" className="mt-12 md:mt-14">
            <h2 id="destaques" className="mb-4 text-h2 text-foreground md:mb-5">
              Destaques da loja
            </h2>
            <ProductLinkGrid products={highlights} />
          </section>
        )}

        <section aria-labelledby="perguntas" className="mt-12 md:mt-14">
          <h2 id="perguntas" className="mb-4 text-h2 text-foreground md:mb-5">
            Perguntas frequentes
          </h2>
          <div className="divide-y divide-border rounded-3xl bg-card shadow-paper">
            {faq.map((item) => (
              <details key={item.q} className="group px-5 py-2">
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-foreground">
                  {item.q}
                </summary>
                <p className="mb-3 mt-1 text-sm leading-relaxed text-muted-foreground">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {otherZones.length > 0 && (
          <p className="mt-10 text-sm text-muted-foreground">
            Também entregamos em{" "}
            {otherZones.map((item, index) => (
              <span key={item.city}>
                {index > 0 && " e "}
                <Link
                  href={cityPath(item.city)}
                  className="font-medium text-brand underline-offset-4 hover:underline"
                >
                  {item.city}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
      </main>

      <Footer />
    </div>
  );
}
