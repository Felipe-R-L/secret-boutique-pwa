"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Encerra a sessão do painel neste aparelho (limpa os cookies do Supabase) e
 * volta ao login. Escopo local: a recepção pode estar logada com a mesma
 * conta em outro celular, e o padrão (global) derrubaria todos.
 */
export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/auth/login");
}
