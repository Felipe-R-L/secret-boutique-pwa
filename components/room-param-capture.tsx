'use client';

import { useEffect } from 'react';
import { clearSavedRoom, isValidRoom, saveRoom } from '@/lib/room-session';

// Captura ?quarto=N (QR code fixado no quarto) em qualquer página de entrada
// e guarda na sessão para o checkout pré-selecionar a entrega no quarto.
// Depois remove o parâmetro da URL — assim o número do quarto não vaza se o
// visitante compartilhar o link.
// Carga sem o parâmetro NÃO apaga o quarto salvo: o hóspede que recarrega a
// página (ou volta depois de o navegador descartar a aba) continua no quarto.
// Só um ?quarto= novo troca o quarto, e um inválido o descarta.
export function RoomParamCapture() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('quarto') && !url.searchParams.has('room')) {
      return;
    }

    const room = (
      url.searchParams.get('quarto') ??
      url.searchParams.get('room') ??
      ''
    ).trim();

    if (isValidRoom(room)) saveRoom(room);
    else clearSavedRoom();

    url.searchParams.delete('quarto');
    url.searchParams.delete('room');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, []);

  return null;
}
