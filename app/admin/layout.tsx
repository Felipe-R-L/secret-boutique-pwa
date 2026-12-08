import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, Store } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AuditTracker } from "@/components/admin/audit-tracker";
import { Button } from "@/components/ui/button";
import { getAdminContext } from "@/lib/auth/admin";
import { signOutAdmin } from "@/lib/actions/auth";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Painel",
  robots: NO_INDEX,
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await getAdminContext();

  if (!context) {
    redirect("/auth/login");
  }

  return (
    <div className="min-h-dvh bg-background print:min-h-0 print:bg-white">
      <AuditTracker />
      {/* Cabeçalho compacto: uma barra de 56px (título, conta e loja) e a fila
          de abas que rola na horizontal. Na recepção o celular é a ferramenta
          de trabalho, então o topo não pode comer a tela. */}
      <header
        data-testid="admin-header"
        className="sticky top-0 z-40 border-b border-border bg-background/95 pt-safe backdrop-blur print:hidden"
      >
        <div className="mx-auto w-full max-w-7xl">
          <div className="flex h-14 items-center gap-3 pl-[max(1rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))] md:px-6">
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-lg leading-6">
                Painel
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {context.email} ({context.role})
              </p>
            </div>

            {/* Loja e Sair com rótulo em todas as larguras: só o ícone de
                loja passava despercebido no celular. */}
            <div className="flex shrink-0 items-center gap-1">
              <Button
                asChild
                variant="ghost"
                className="min-w-11 px-3 text-muted-foreground has-[>svg]:px-3"
              >
                <Link href="/" aria-label="Voltar para a loja">
                  <Store aria-hidden />
                  <span>
                    <span className="sm:hidden">Loja</span>
                    <span className="hidden sm:inline">Voltar para a loja</span>
                  </span>
                </Link>
              </Button>

              <form action={signOutAdmin}>
                <Button
                  type="submit"
                  variant="ghost"
                  className="min-w-11 px-3 text-muted-foreground has-[>svg]:px-3"
                >
                  <LogOut aria-hidden />
                  <span>Sair</span>
                </Button>
              </form>
            </div>
          </div>

          <AdminNav role={context.role} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] pb-[max(1rem,var(--safe-bottom))] pt-4 md:p-6 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
