"use client";

import { trackEvent } from "@/lib/analytics/client";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeartLockIcon } from "@/components/icons/heart-lock";
import { useAgeModeStore } from "@/lib/store/age-mode-store";

// Variantes: [@media(max-height:500px)] = tela baixa (paisagem); o
// centralizado só vale em tela larga E alta, senão fica preso embaixo.
// (Classes escritas por extenso para o Tailwind encontrá-las.)

/**
 * Escolha de catálogo (Direção B). Diálogo modal do Radix: prende o foco,
 * trava a rolagem da página e não fecha com Esc nem com toque fora (a
 * escolha é obrigatória). O cartão rola por dentro quando a tela é baixa
 * (paisagem 844×390, 568×320) e, em telas baixas, os dois botões ficam lado
 * a lado. "Modo discreto" é o mesmo modo SFW de sempre (só itens livres,
 * nada +18 na tela); o botão de olho do cabeçalho liga o mesmo modo.
 */
export default function AgeGateDialog() {
  const setMode = useAgeModeStore((state) => state.setMode);

  const choose = (choice: "adult" | "sfw") => {
    trackEvent("age_gate_choice", { props: { choice } });
    setMode(choice);
  };

  return (
    <DialogPrimitive.Root open modal>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-(--overlay-blur) motion-reduce:backdrop-blur-none" />
        <DialogPrimitive.Content
          data-testid="age-gate"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className={[
            // Celular: cartão preso embaixo (alcance do polegar). ≥ sm: centralizado.
            "fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md outline-none",
            "max-h-dvh overflow-y-auto overscroll-contain",
            "rounded-t-sheet bg-surface text-center text-foreground shadow-sheet",
            "pt-6 pb-[max(1.25rem,var(--safe-bottom))] pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))]",
            "[@media(min-width:640px)_and_(min-height:501px)]:bottom-auto [@media(min-width:640px)_and_(min-height:501px)]:top-1/2 [@media(min-width:640px)_and_(min-height:501px)]:-translate-y-1/2 [@media(min-width:640px)_and_(min-height:501px)]:rounded-sheet [@media(min-width:640px)_and_(min-height:501px)]:pb-6",
            // Tela baixa (paisagem): mais largo, compacto e preso embaixo.
            "[@media(max-height:500px)]:max-w-xl [@media(max-height:500px)]:pt-4 [@media(max-height:500px)]:pb-[max(0.75rem,var(--safe-bottom))]",
            "animate-in fade-in slide-in-from-bottom-4 duration-(--dur-slow) motion-reduce:slide-in-from-bottom-0",
          ].join(" ")}
        >
          <span
            aria-hidden="true"
            className="mx-auto mb-3 grid h-14 w-12 place-items-center rounded-arch bg-primary text-primary-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--brand)_18%,transparent)] [@media(max-height:500px)]:hidden"
          >
            <HeartLockIcon size={24} />
          </span>
          <DialogPrimitive.Title className="text-h2 text-foreground">
            Só para maiores de 18.
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1.5 text-[15px] leading-6 text-muted-foreground">
            Como você quer ver a loja agora?
          </DialogPrimitive.Description>

          <div className="mt-5 flex flex-col gap-2.5 [@media(max-height:500px)]:mt-3 [@media(max-height:500px)]:flex-row">
            <Button
              autoFocus
              size="lg"
              className="h-auto min-h-12 w-full whitespace-normal py-3 [@media(max-height:500px)]:flex-[1.2]"
              onClick={() => choose("adult")}
            >
              Tenho 18+ · ver tudo
            </Button>
            <Button
              variant="secondary"
              size="lg"
              className="h-auto min-h-12 w-full whitespace-normal py-3 [@media(max-height:500px)]:flex-1"
              onClick={() => choose("sfw")}
            >
              <EyeOff aria-hidden />
              <span>
                Modo discreto ·{" "}
                <span className="whitespace-nowrap">sem itens +18</span>
              </span>
            </Button>
          </div>

          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Dá para trocar depois no olho, no topo da loja. Fica só neste
            aparelho, sem cookies de rastreamento ·{" "}
            <Link
              href="/privacidade"
              className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline"
            >
              Privacidade
            </Link>
          </p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
