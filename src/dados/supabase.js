/* =========================================================
   CLIENTE SUPABASE — OPCIONAL
   =========================================================

   Lê as chaves de `.env.local` (VITE_SUPABASE_URL e
   VITE_SUPABASE_ANON_KEY), as mesmas do RainByte. Sem chaves,
   `supabase` é null e o app roda inteiro em modo local.

   Só a chave anon/publishable vive aqui. service_role NUNCA.
   ========================================================= */

import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabasePronto = Boolean(url && chave);
export const supabase = supabasePronto ? createClient(url, chave) : null;

export async function entrar(email, senha) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) throw error;
  return data.user;
}

export async function sair() {
  if (supabase) { try { await supabase.auth.signOut(); } catch { /* segue */ } }
}

/** Perfil (public.users) — traz org_id, papel e nome. Mesmo do RainByte. */
export async function perfilAtual() {
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('users').select('*').eq('id', session.user.id).maybeSingle();
  if (error) throw error;   // tabela faltando, RLS… — a Entrada explica o motivo
  return data || { id: session.user.id, email: session.user.email, nome: (session.user.email || '').split('@')[0] };
}
