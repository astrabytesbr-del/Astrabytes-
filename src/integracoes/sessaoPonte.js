/* =========================================================
   SESSÃO NAS PONTES (WhatsApp e e-mail)
   =========================================================
   O token das pontes (VITE_*_TOKEN) vai no JavaScript do site,
   então qualquer um que abra o site consegue lê-lo. A sessão de
   quem entrou no AstraBytes, não. As pontes (com EXIGIR_SESSAO=true)
   conferem essa sessão no Supabase antes de atender.

   - fetch: header `Authorization: Bearer <access_token>`;
   - SSE (EventSource não manda header): `&sessao=<access_token>`.
     A sessão vence em ~1 h; quando a conexão cai, reabre com a
     sessão nova em vez de insistir com a velha.
   ========================================================= */
import { supabase } from '../dados/supabase.js';

/* Liga só com VITE_PONTE_SESSAO=true (Cloudflare → Build). A ponte antiga
   (1.6) recusa o header Authorization no CORS: mandar a sessão antes de
   atualizar a VPS derrubaria o WhatsApp no painel. Ordem: atualizar as
   pontes → ligar esta variável → só então EXIGIR_SESSAO=true na VPS. */
const ATIVA = import.meta.env.VITE_PONTE_SESSAO === 'true';

export async function tokenSessao() {
  if (!ATIVA || !supabase) return '';
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  } catch { return ''; }
}

export async function cabecalhoSessao() {
  const t = await tokenSessao();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** EventSource que se reabre com a sessão atual. Devolve a função que fecha. */
export function sseComSessao(montarUrl, aoMensagem) {
  if (typeof EventSource === 'undefined') return () => {};
  let es = null;
  let fechado = false;
  let timer = null;
  const abrir = async () => {
    if (fechado) return;
    const t = await tokenSessao();
    if (fechado) return;
    try { es = new EventSource(montarUrl(t)); } catch { timer = setTimeout(abrir, 10000); return; }
    es.onmessage = aoMensagem;
    es.onerror = () => {
      try { es.close(); } catch { /* já fechou */ }
      if (!fechado) timer = setTimeout(abrir, 5000);
    };
  };
  abrir();
  return () => { fechado = true; clearTimeout(timer); try { es?.close(); } catch { /* nada */ } };
}
