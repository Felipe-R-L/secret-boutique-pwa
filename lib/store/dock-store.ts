import { create } from "zustand";

/**
 * Quem ocupa o rodapé fixo no celular. Só um dock por vez:
 * - a barra de compra da página de produto (quando o CTA da página sai da tela);
 * - senão, a barra da sacola (com itens, fora de /cart e /checkout).
 * O botão do WhatsApp lê daqui para entrar no dock em vez de flutuar sobre ele.
 */
interface DockStore {
  productDock: boolean;
  setProductDock: (visible: boolean) => void;
}

export const useDockStore = create<DockStore>()((set) => ({
  productDock: false,
  setProductDock: (visible) => set({ productDock: visible }),
}));

/** Rotas sem a barra da sacola (e sem o WhatsApp flutuante). */
export const CART_DOCK_HIDDEN_PREFIXES = ["/cart", "/checkout", "/admin", "/auth"];
