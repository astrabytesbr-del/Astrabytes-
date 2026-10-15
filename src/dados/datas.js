/* =========================================================
   DATAS — um formato só no app inteiro
   =========================================================
   Datas civis moram como texto "dd/mm/aaaa" (é o que o NcData
   lê e escreve). Toda comparação passa por aqui; nenhuma tela
   faz conta com data por conta própria.
   ========================================================= */

const pad = (n) => String(n).padStart(2, '0');

export function paraBR(data) {
  return `${pad(data.getDate())}/${pad(data.getMonth() + 1)}/${data.getFullYear()}`;
}

export function hojeBR() {
  return paraBR(new Date());
}

/** Data `dias` à frente (negativo = atrás), em "dd/mm/aaaa". */
export function dataRelativa(dias) {
  const agora = new Date();
  return paraBR(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + dias));
}

/** "dd/mm/aaaa" → Date à meia-noite local; null se inválida. */
export function lerBR(texto) {
  const m = String(texto || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

/** Chave ordenável "aaaammdd". */
export function chaveBR(texto) {
  const m = String(texto || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}${m[2]}${m[1]}` : '';
}

/** Dias entre hoje e a data (positivo = no futuro). */
export function diasAte(texto) {
  const alvo = lerBR(texto);
  if (!alvo) return null;
  const agora = new Date();
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  return Math.round((alvo - hoje) / 86400000);
}

/** "hoje", "amanhã", "ontem", "em 5 dias", "há 3 dias". */
export function quando(texto) {
  const n = diasAte(texto);
  if (n == null) return texto || '—';
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`;
}

/** Mesmo mês e ano de hoje. */
export function noMesAtual(texto) {
  const d = lerBR(texto);
  const h = new Date();
  return !!d && d.getMonth() === h.getMonth() && d.getFullYear() === h.getFullYear();
}

export function nomeDoMes(data = new Date()) {
  const s = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function saudacao(data = new Date()) {
  const h = data.getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function hojePorExtenso(data = new Date()) {
  const s = data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function horaAgora() {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Comparador por campo de data "dd/mm/aaaa" (mais recente primeiro por padrão). */
export function cmpData(campo = 'data', recentePrimeiro = true) {
  return (a, b) => {
    const x = chaveBR(a[campo]);
    const y = chaveBR(b[campo]);
    return recentePrimeiro ? y.localeCompare(x) : x.localeCompare(y);
  };
}
