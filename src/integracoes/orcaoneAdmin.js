import { useEffect, useState, useSyncExternalStore } from 'react';
import { registrar } from '../dados/store.js';
import { clienteOrcaone, conexaoOrcaone, chamarFuncao, exigirSessao, useOrcaone } from './orcaone.js';

/* =========================================================
   ORCAONE — BASE DA ADMINISTRAÇÃO COMPLETA (fase A)
   =========================================================
   Peças comuns às telas de admin do OrcaOne no AstraBytes
   (assinantes, dinheiro, crescimento, e-mails, segurança,
   recursos). Mesmas regras de sempre:

   • O OrcaOne é o dono do dado. Aqui se lê AO VIVO (cache curto
     em memória) e NADA de dado pessoal de assinante vai para o
     store do AstraBytes.
   • Só a chave pública + login de admin. Toda escrita passa por
     RPC de admin ou edge function `admin-*` do OrcaOne, que já
     checam o papel (assert_admin / has_admin_area) e gravam a
     auditoria DELE por trigger. Do lado de cá, `acaoOO` só deixa
     uma linha legível na Auditoria do AstraBytes ("quem fez").
   • Erro de permissão vira frase humana com a área que falta.
   ========================================================= */

const oo = () => clienteOrcaone();

const negado = (msg) => /access denied|permission denied|not allowed|unauthori|forbidden|assert_admin|sem permiss|acesso negado|admin only|row-level security|acesso restrito/i.test(msg || '');

/** Traduz erro do Supabase/edge em frase para pessoa. */
export function erroOO(e, area) {
  const msg = e?.message || String(e || '');
  if (negado(msg)) return new Error(area ? `Sua conta do OrcaOne não tem acesso à área "${area}".` : 'Sua conta do OrcaOne não tem permissão para isso.');
  if (/Failed to fetch|NetworkError|fetch failed/i.test(msg)) return new Error('OrcaOne fora do ar ou sem internet.');
  if (/function .* does not exist|Could not find the function/i.test(msg)) return new Error('Essa função ainda não existe no banco do OrcaOne (migração não aplicada).');
  return new Error(msg);
}

/** Chama uma RPC de admin. `area` só melhora a mensagem de erro. */
export async function rpcOO(nome, args = {}, area) {
  if (!oo()) throw new Error('OrcaOne não configurado (.env.local).');
  await exigirSessao();
  const { data, error } = await oo().rpc(nome, args);
  if (error) throw erroOO(error, area);
  return data;
}

/** Chama uma edge function (`admin-*`, `export-user-data`…). */
export async function funcaoOO(nome, body = {}, area) {
  try { return await chamarFuncao(nome, body); } catch (e) { throw erroOO(e, area); }
}

/** Acesso direto a tabela (quando o OrcaOne expõe por RLS de admin). */
export function tabelaOO(nome) {
  if (!oo()) throw new Error('OrcaOne não configurado (.env.local).');
  return oo().from(nome);
}

/* ---------- cache observável por chave ---------- */
const cache = new Map();      // chave → { valor, em }
const ouvintes = new Set();
let versao = 0;
const avisar = () => { versao += 1; ouvintes.forEach((fn) => fn()); };
const assinar = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };

/** Esquece leituras (todas, ou as que começam com o prefixo). */
export function invalidarOO(prefixo = '') {
  [...cache.keys()].forEach((k) => { if (!prefixo || k.startsWith(prefixo)) cache.delete(k); });
  avisar();
}

/**
 * Lê `carregar()` ao montar e quando `chave` muda. Retorna
 * { conexao, carregando, erro, valor, em, recarregar }.
 * `validade` em ms (padrão 60 s) — dentro dela usa o cache.
 */
export function useConsultaOO(chave, carregar, { validade = 60000, ativo = true } = {}) {
  useSyncExternalStore(assinar, () => versao);
  const { conexao } = useOrcaone();
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const item = cache.get(chave);

  const ler = () => {
    setCarregando(true);
    return carregar()
      .then((valor) => { cache.set(chave, { valor, em: Date.now() }); setErro(''); avisar(); return valor; })
      .catch((e) => { setErro(e.message); })
      .finally(() => setCarregando(false));
  };

  /* `temItem` entra nas dependências: depois de invalidarOO a chave
     some do cache e a tela aberta relê sozinha (não fica em "Lendo…"). */
  const temItem = Boolean(item);
  useEffect(() => {
    if (!ativo || conexao !== 'open') return;
    const c = cache.get(chave);
    if (c && Date.now() - c.em < validade) return;
    ler();
  }, [chave, conexao, ativo, temItem]); // eslint-disable-line react-hooks/exhaustive-deps

  return { conexao, carregando, erro, valor: item?.valor ?? null, em: item?.em ?? null, recarregar: ler };
}

/**
 * Executa uma ação de admin e deixa a linha legível na Auditoria
 * do AstraBytes. `invalidar` = prefixos de cache a reler depois.
 *   await acaoOO({ texto: 'mudou o plano de Studio Mar para Pro', executar: () => rpcOO(...), invalidar: ['assinantes'] })
 */
export async function acaoOO({ texto, executar, invalidar = [] }) {
  const r = await executar();
  registrar({ categoria: 'integracao', acao: 'orcaone', texto: `OrcaOne: ${texto}` });
  invalidar.forEach((p) => invalidarOO(p));
  return r;
}

export const conectadoOO = () => Boolean(oo()) && conexaoOrcaone() === 'open';

/* ---------- formatação comum ---------- */
export const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
export const dataHoraBR = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const reais = (v) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const PLANOS_OO = { free: 'Grátis', starter: 'Starter', pro: 'Pro', premium: 'Premium', business: 'Business', enterprise: 'Enterprise' };
export const nomePlano = (p) => PLANOS_OO[p] || (p ? String(p) : 'Grátis');
