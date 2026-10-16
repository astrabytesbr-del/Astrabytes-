/* =========================================================
   CLIENTE SUPABASE — OPCIONAL
   =========================================================

   Lê as chaves de `.env.local` (VITE_SUPABASE_URL e
   VITE_SUPABASE_ANON_KEY), as mesmas do RainByte. Sem chaves,
   `supabase` é null e o app roda inteiro em modo local.

   Só a chave anon/publishable vive aqui. service_role NUNCA.
   ========================================================= */

import { createClient } from '@supabase/supabase-js';

/* Valor colado no painel de deploy às vezes chega com aspas, espaço ou
   o próprio nome da variável ("VITE_X=..."). Limpa antes de usar. */
function limpar(v, nome) {
  const semAspas = (t) => t.trim().replace(/^["']|["']$/g, '').trim();
  return semAspas(semAspas(String(v || '')).replace(new RegExp(`^${nome}\\s*=\\s*`), ''));
}
const urlBruta = limpar(import.meta.env.VITE_SUPABASE_URL, 'VITE_SUPABASE_URL').replace(/\/+$/, '');
const chave = limpar(import.meta.env.VITE_SUPABASE_ANON_KEY, 'VITE_SUPABASE_ANON_KEY');
const urlValida = /^https?:\/\/[^\s/]+/.test(urlBruta);

/** Configuração quebrada (URL inválida): a Entrada mostra o motivo em vez de tela branca. */
export const supabaseErroConfig = urlBruta && !urlValida
  ? 'VITE_SUPABASE_URL não é um endereço válido. No painel de deploy, o valor deve ser só https://<projeto>.supabase.co (sem aspas e sem o nome da variável).'
  : (urlBruta && !chave ? 'Falta a VITE_SUPABASE_ANON_KEY no deploy.' : '');
if (supabaseErroConfig) console.error('[supabase]', supabaseErroConfig);

export const supabasePronto = Boolean(urlValida && chave);
export const supabase = supabasePronto ? createClient(urlBruta, chave) : null;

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
