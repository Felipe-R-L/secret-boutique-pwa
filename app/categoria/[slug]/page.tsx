import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { ProductLinkGrid } from "@/components/product-link-card";
import { PageBreadcrumb } from "@/components/storefront/page-breadcrumb";
import { ScrollRow } from "@/components/ui/scroll-row";
import { getCatalogData } from "@/lib/data/catalog";
import { DELIVERY_AREA_LABEL } from "@/lib/delivery-zones";
import { pageMetadata } from "@/lib/seo";
import { slugify } from "@/lib/slug";
import { categoryPath } from "@/lib/storefront-paths";

type Params = { params: Promise<{ slug: string }> };

export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

async function findCategory(slug: string) {
  const data = await getCatalogData();
  const category = data.categories.find((item) => slugify(item) === slug);
  if (!category) return null;
  const products = data.products.filter(
    (product) => product.category.trim() === category,
  );
  return { category, products, categories: data.categories };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const result = await findCategory(slug);
  if (!result) return { title: "Categoria não encontrada" };

  const { category, products } = result;
  return pageMetadata({
    title: `${category} em Pitangueiras`,
    description: `${products.length} ${products.length === 1 ? "opção" : "opções"} de ${category.toLowerCase()} com compra sem cadastro e embalagem discreta. Retirada anônima ou entrega em ${DELIVERY_AREA_LABEL}.`,
    path: categoryPath(category),
  });
}

export default async function CategoryPage({ params }: Params) {
  const { slug } = await params;
  const result = await findCategory(slug);
  // Categoria sem produto em estoque não vira página vazia indexável.
  if (!result || result.products.length === 0) notFound();

  const { category, products, categories } = result;
  const otherCategories = categories.filter((item) => item !== category);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10">
        <PageBreadcrumb
          crumbs={[
            { name: "Loja", path: "/" },
            { name: category, path: categoryPath(category) },
          ]}
        />

        <header className="mb-6 space-y-2 md:mb-8 md:space-y-3">
          <h1 className="text-h1 text-foreground md:text-4xl md:leading-tight">
            {category}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {products.length} {products.length === 1 ? "produto" : "produtos"}{" "}
            em {category.toLowerCase()}, escolhidos pela curadoria da loja.
            Compre sem cadastro, retire de forma anônima no JR Dallas Motel ou
            receba em casa por motoboy em {DELIVERY_AREA_LABEL}.
          </p>
        </header>

        <ProductLinkGrid products={products} />

        {otherCategories.length > 0 && (
          <nav aria-labelledby="outras-categorias" className="mt-12 md:mt-14">
            <h2 id="outras-categorias" className="mb-3 text-h2 text-foreground">
              Outras categorias
            </h2>
            {/* Fila com snap; 1º item a 16px da borda (gesto de voltar do iOS). */}
            <ScrollRow
              label="Outras categorias"
              snap="proximity"
              edgePadding={16}
              gap={8}
              className="-mx-4 md:-mx-6"
            >
              {otherCategories.map((item) => (
                <Link
                  key={item}
                  href={categoryPath(item)}
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-surface-raised px-4 text-sm font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border-strong)] transition-shadow duration-(--dur-fast) hover:shadow-[inset_0_0_0_1px_var(--brand)]"
                >
                  {item}
                </Link>
              ))}
            </ScrollRow>
          </nav>
        )}
      </main>

      <Footer />
    </div>
  );
}
