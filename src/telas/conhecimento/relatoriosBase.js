import { store } from '../../dados/store.js';
import { lerBR } from '../../dados/datas.js';

/* =========================================================
   BASE DOS RELATÓRIOS — datas, períodos, durações e contagens
   usados por todos os arquivos relatorios*.js (e reexportados
   por relatoriosCentral.js, que é quem as telas importam).
   ========================================================= */

export const L = (c) => store.list(c);
export const dinheiro = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Data de um registro: "dd/mm/aaaa", "dd/mm/aaaa hh:mm", ISO, Date ou milissegundos. */
export function lerDataRelatorio(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number') return v > 1e11 ? new Date(v) : null;
  const br = lerBR(v);
  if (br) {
    const h = String(v).match(/\s(\d{1,2}):(\d{2})/);
    if (h) br.setHours(Number(h[1]), Number(h[2]));
    return br;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const PERIODOS = ['Tudo', 'Hoje', 'Esta semana', 'Este mês', 'Mês passado', 'Este trimestre', 'Este ano', 'Personalizado'];

/** Início e fim do período (fim às 23:59). `de`/`ate` em dd/mm/aaaa. */
export function intervaloDoPeriodo(periodo, de, ate) {
  const agora = new Date();
  const y = agora.getFullYear(); const m = agora.getMonth(); const d = agora.getDate();
  const fimDoDia = (x) => { const r = new Date(x); r.setHours(23, 59, 59, 999); return r; };
  switch (periodo) {
    case 'Hoje': return [new Date(y, m, d), fimDoDia(new Date(y, m, d))];
    case 'Esta semana': { const wd = (agora.getDay() + 6) % 7; return [new Date(y, m, d - wd), fimDoDia(new Date(y, m, d - wd + 6))]; }
    case 'Este mês': return [new Date(y, m, 1), fimDoDia(new Date(y, m + 1, 0))];
    case 'Mês passado': return [new Date(y, m - 1, 1), fimDoDia(new Date(y, m, 0))];
    case 'Este trimestre': { const q = Math.floor(m / 3); return [new Date(y, q * 3, 1), fimDoDia(new Date(y, q * 3 + 3, 0))]; }
    case 'Este ano': return [new Date(y, 0, 1), fimDoDia(new Date(y, 11, 31))];
    case 'Personalizado': return [lerBR(de), lerBR(ate) ? fimDoDia(lerBR(ate)) : null];
    default: return [null, null];
  }
}

/** Filtro de período para qualquer campo de data. Sem data legível, fica de fora. */
export function dentroDoPeriodo(valor, [ini, fim]) {
  if (!ini && !fim) return true;
  const dt = lerDataRelatorio(valor);
  if (!dt) return false;
  return (!ini || dt >= ini) && (!fim || dt <= fim);
}

/** "2 h 05 min" — duração legível (fmtDur do original). */
export function duracaoLegivel(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms > 0 && ms < 60000) return `${Math.max(1, Math.round(ms / 1000))} s`;
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${String(min % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** dd/mm/aaaa hh:mm de qualquer data legível. */
export function dataHora(v) {
  const d = lerDataRelatorio(v);
  return d ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}
export function soData(v) {
  const d = lerDataRelatorio(v);
  return d ? d.toLocaleDateString('pt-BR') : '';
}
/** ISO de qualquer data legível (para o `data(r)` dos relatórios). */
export const iso = (v) => lerDataRelatorio(v)?.toISOString() || '';

export const idPorNome = (nome) => L('colaboradores').find((c) => c.nome === nome)?.id || '';
export const nomes = (ids) => ids.map((id) => store.get('colaboradores', id)?.nome).filter(Boolean).join(', ');
export const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
export const media = (lista) => (lista.length ? lista.reduce((s, x) => s + x, 0) / lista.length : null);

/** Conta por chave → [{ rotulo, valor }] do maior para o menor. */
export function contarPor(lista, chave) {
  const m = new Map();
  lista.forEach((r) => { const k = chave(r) || '—'; m.set(k, (m.get(k) || 0) + 1); });
  return [...m.entries()].map(([rotulo, valor]) => ({ rotulo, valor })).sort((a, b) => b.valor - a.valor);
}

/** Gráfico de barras para o PDF a partir de pares { rotulo, valor }. */
export function barras(titulo, pares, max = 12) {
  const p = pares.filter((x) => x.valor > 0).slice(0, max);
  return p.length ? { titulo, rotulos: p.map((x) => String(x.rotulo)), valores: p.map((x) => Math.round(x.valor * 10) / 10) } : null;
}

/** Gráfico a partir das próprias linhas (uma barra por linha). */
export const barrasDasLinhas = (titulo, rotulo, valor, max = 12) => (linhas) =>
  barras(titulo, [...linhas].map((r) => ({ rotulo: typeof rotulo === 'function' ? rotulo(r) : r[rotulo], valor: Number(typeof valor === 'function' ? valor(r) : r[valor]) || 0 })).sort((a, b) => b.valor - a.valor), max);

/** Data no formato do nome do arquivo: 2026-10-31. */
export const diaArquivo = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
