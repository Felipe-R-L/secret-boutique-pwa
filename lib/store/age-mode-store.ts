import { create } from "zustand";
import { useSyncExternalStore } from "react";
import { createJSONStorage, persist } from "zustand/middleware";

// Modo de catálogo escolhido pelo visitante:
// - "unset": ainda não respondeu (modal aberta; por segurança, só SFW visível)
// - "adult": declarou 18+ → catálogo completo
// - "sfw":   catálogo livre / "modo discreto" → apenas produtos livres
//            (is_adult = false). Vem do AgeGate ou do olho do cabeçalho;
//            sair dele sempre passa de novo pela escolha 18+ ("unset").
export type AgeMode = "unset" | "adult" | "sfw";

interface AgeModeStore {
  mode: AgeMode;
  setMode: (mode: AgeMode) => void;
}

export const useAgeModeStore = create<AgeModeStore>()(
  persist(
    (set) => ({
      mode: "unset",
      setMode: (mode) => set({ mode }),
    }),
    {
      name: "sb-age-mode",
      storage: createJSONStorage(() => localStorage),
      // Rehidratação manual pós-mount (AgeGate) para não divergir do SSR.
      skipHydration: true,
    },
  ),
);

function subscribeHydration(onChange: () => void) {
  const offFinish = useAgeModeStore.persist.onFinishHydration(onChange);
  const offStart = useAgeModeStore.persist.onHydrate(onChange);
  return () => {
    offFinish();
    offStart();
  };
}

/**
 * true depois que o modo salvo (localStorage) foi lido. Antes disso a vitrine
 * mostra o catálogo livre do HTML estático; contadores que mudam com o modo
 * (ex.: pontos dos destaques) esperam por isto para não piscar o valor errado.
 */
export function useAgeModeHydrated(): boolean {
  return useSyncExternalStore(
    subscribeHydration,
    () => useAgeModeStore.persist.hasHydrated(),
    () => false,
  );
}
