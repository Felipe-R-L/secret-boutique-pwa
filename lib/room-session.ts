"use client";

import { useSyncExternalStore } from "react";

/**
 * Quarto do hóspede guardado na sessão (sessionStorage `sb-room`).
 *
 * Vem do QR fixado no quarto (`?quarto=N`, capturado pelo RoomParamCapture) ou
 * do número que a pessoa confirmou no checkout. Fica até a aba fechar: uma
 * recarga, o navegador descartando a aba ou um link novo não apagam mais o
 * quarto (antes qualquer carga sem `?quarto=` apagava). A pessoa pode trocar
 * ou esquecer o quarto no checkout.
 */
export const ROOM_KEY = "sb-room";
const EVENT = "sb-room-change";

/** Mesmo formato aceito no QR: 1 a 10 letras, números ou hífen. */
export function isValidRoom(room: string) {
  return /^[0-9A-Za-z-]{1,10}$/.test(room);
}

export function getSavedRoom(): string | null {
  try {
    const room = sessionStorage.getItem(ROOM_KEY)?.trim();
    return room ? room : null;
  } catch {
    // armazenamento bloqueado: segue sem quarto
    return null;
  }
}

function notify() {
  try {
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // sem window (SSR)
  }
}

export function saveRoom(room: string) {
  const value = room.trim();
  if (!isValidRoom(value)) return;
  try {
    sessionStorage.setItem(ROOM_KEY, value);
  } catch {
    // armazenamento bloqueado
  }
  notify();
}

export function clearSavedRoom() {
  try {
    sessionStorage.removeItem(ROOM_KEY);
  } catch {
    // armazenamento bloqueado
  }
  notify();
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Quarto salvo, reativo (null no servidor e até montar). */
export function useSavedRoom(): string | null {
  return useSyncExternalStore(subscribe, getSavedRoom, () => null);
}
