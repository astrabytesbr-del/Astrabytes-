import { rpcOO, erroOO, dataHoraBR, dataBR } from '../../integracoes/orcaoneAdmin.js';
import { exigirSessao } from '../../integracoes/orcaone.js';
import { fichasDe } from '../orcaone/assinantesDados.js';

/* =========================================================
   RELATÓRIOS DO ORCAONE — peças comuns de leitura
   =========================================================
   Só leitura, ao vivo, nada vai para o store do AstraBytes.
   As telas da casa OrcaOne já têm as leituras de cada assunto
   (assinantesDados, CrescimentoDados, SegurancaDados,
   orcaoneNegocio); aqui ficam só as costuras que os relatórios
   precisam a mais: recorte por período, nome da conta a partir
   do código e máscaras (LGPD).
   ========================================================= */

export const DIA = 864e5;
export const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const inteiro = (v) => num(v).toLocaleString('pt-BR');
export const pct = (v) => `${num(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
export const quando = (iso) => (iso ? dataHoraBR(iso) : '—');
export const dia = (iso) => (iso ? dataBR(iso) : '—');
export const simNao = (b) => (b ? 'Sim' : 'Não');

/** O registro cai dentro do período? (sem período = tudo) */
export function noPeriodo(iso, ini, fim) {
  if (!ini && !fim) return true;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return (!ini || t >= ini.getTime()) && (!fim || t <= fim.getTime());
}

/** Filtro de período no servidor (PostgREST). */
export function comPeriodo(q, campo, ini, fim) {
  let r = q;
  if (ini) r = r.gte(campo, ini.toISOString());
  if (fim) r = r.lte(campo, fim.toISOString());
  return r;
}

/** Lê uma consulta de tabela; erro vira frase humana. */
export async function lerTabela(consulta, area) {
  await exigirSessao();
  const { data, error } = await consulta;
  if (error) throw erroOO(error, area);
  return data || [];
}

/** Dias corridos do início do período até hoje (RPCs que pedem "últimos N dias"). */
export function diasDoPeriodo(ini, padrao = 365) {
  if (!ini) return padrao;
  return Math.max(1, Math.min(3650, Math.ceil((Date.now() - ini.getTime()) / DIA)));
}

/** Nome da conta (negócio ou e-mail) para vários códigos de uma vez. */
export async function nomesDasContas(ids) {
  const unicos = [...new Set(ids.filter(Boolean))];
  const fichas = unicos.length ? await fichasDe(unicos) : {};
  return (id) => {
    if (!id) return 'Conta excluída';
    const f = fichas[id];
    return f?.business_name || f?.email || `Conta ${String(id).slice(0, 8)}`;
  };
}

/* Lista de assinantes, várias páginas (get_admin_users_list, área suporte). */
const BASE_LISTA = { p_search: null, p_plan_filter: null, p_date_from: null, p_date_to: null };
export async function listaDeContas({ de = null, ate = null, limite = 2000 } = {}) {
  const args = { ...BASE_LISTA, p_date_from: de ? de.toISOString() : null, p_date_to: ate ? ate.toISOString() : null };
  const todas = [];
  const pagina = 1000;
  for (let offset = 0; offset < limite; offset += pagina) {
    const parte = (await rpcOO('get_admin_users_list', { p_limit: Math.min(pagina, limite - offset), p_offset: offset, ...args }, 'suporte')) || [];
    todas.push(...parte);
    if (parte.length < pagina) break;
  }
  const total = num(await rpcOO('get_admin_users_count', args, 'suporte').catch(() => todas.length));
  return { contas: todas, total, recorte: total > todas.length ? `Lidas as ${todas.length} contas mais novas (de ${total}).` : '' };
}

/** Opções do filtro "Qual assinante?" — as contas mais novas, por nome. */
export async function opcoesDeAssinante() {
  const linhas = (await rpcOO('get_admin_users_list', { p_limit: 1000, p_offset: 0, ...BASE_LISTA }, 'suporte')) || [];
  return linhas
    .map((l) => ({ value: l.user_id, label: `${l.business_name || 'Sem nome'} · ${l.email || ''}` }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

/* ---------- máscaras (LGPD) ---------- */
/** IP com o fim escondido: 187.10.•.• */
export function mascararIp(ip) {
  if (!ip || ip === 'unknown') return '—';
  const s = String(ip);
  if (s.includes('.')) { const p = s.split('.'); return `${p[0]}.${p[1] || ''}.•.•`; }
  if (s.includes(':')) return `${s.split(':').slice(0, 2).join(':')}:•••`;
  return '•••';
}

/** Navegador e sistema em poucas palavras. */
export function navegador(ua) {
  if (!ua) return '—';
  const s = String(ua);
  const nav = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Chrome\//.test(s) ? 'Chrome' : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : s.split(/[ /]/)[0];
  const so = /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iOS' : /Windows/.test(s) ? 'Windows' : /Mac OS/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : '';
  return so ? `${nav} · ${so}` : nav;
}

/** Texto longo cortado para caber na tabela. */
export const curto = (t, n = 120) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s || '—'; };

/** Média de uma lista de números (ignora nulos). */
export function media(lista) {
  const v = lista.filter((x) => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Guarda números do lote inteiro junto das linhas (o resumo lê de qualquer linha). */
export function comContexto(linhas, ctx) {
  linhas.forEach((l) => Object.defineProperty(l, '_ctx', { value: ctx, enumerable: false, configurable: true }));
  return linhas;
}
export const ctxDe = (linhas) => linhas[0]?._ctx || {};
