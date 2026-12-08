"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useAgeModeStore } from "@/lib/store/age-mode-store";

// Login e painel são da equipe, não da vitrine: o portão não cobre essas telas
// (aprovado). A rehidratação do modo continua rodando em qualquer rota.
const EXCLUDED_PREFIXES = ["/auth", "/admin"];

// O diálogo (Radix + botões) fica num chunk à parte: quem já escolheu o modo
// (a maioria das visitas) não baixa esse código. Na 1ª visita ele só aparece
// depois de ler o localStorage, como antes, então o chunk não atrasa nada que
// já estivesse na primeira pintura.
const AgeGateDialog = dynamic(() => import("@/components/age-gate-dialog"), {
  ssr: false,
});

/** Lê o modo salvo e abre a escolha 18+ quando ainda não há resposta. */
export function AgeGate() {
  const mode = useAgeModeStore((state) => state.mode);
  const [hydrated, setHydrated] = useState(false);
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    useAgeModeStore.persist.rehydrate();
    setHydrated(true);
  }, []);

  const excluded = EXCLUDED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!hydrated || mode !== "unset" || excluded) return null;

  return <AgeGateDialog />;
}
