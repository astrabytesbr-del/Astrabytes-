/* =========================================================
   INTERNACIONALIZAÇÃO, FUSOS, MOEDAS E UNIDADES (Fonte 45)
   =========================================================

   A frase que resume a fonte inteira: **as dimensões são
   independentes**.

     locale de exibição
     ≠ idioma do conteúdo
     ≠ território
     ≠ fuso
     ≠ moeda da transação
     ≠ moeda de apresentação
     ≠ sistema de unidades
     ≠ jurisdição

   Mudar uma não altera as outras sem escolha explícita. Quem
   mora no Porto e trabalha para uma empresa brasileira quer a
   interface em português de Portugal, o fuso de Lisboa e as
   notas em reais — e isso não é contradição, são três dimensões
   diferentes respondendo certo.
   ========================================================= */

/** Perfil de localização (seção 30). Uma escolha por dimensão. */
export const PERFIL_PADRAO = {
  uiLocale: 'pt-BR',
  contentLocales: ['pt-BR'],
  region: 'BR',
  timeZone: 'America/Sao_Paulo',
  calendar: 'gregory',
  numberingSystem: 'latn',
  displayCurrency: null,      // nulo = mostra a moeda da transação
  measurementSystem: 'metric',
  direction: 'ltr',
};

export const IDIOMAS = [
  { id: 'pt-BR', nome: 'Português (Brasil)', direcao: 'ltr' },
  { id: 'pt-PT', nome: 'Português (Portugal)', direcao: 'ltr' },
  { id: 'en-US', nome: 'English (United States)', direcao: 'ltr' },
  { id: 'es-MX', nome: 'Español (México)', direcao: 'ltr' },
  { id: 'ar-EG', nome: 'العربية (مصر)', direcao: 'rtl' },
];

export const FUSOS = [
  { id: 'America/Sao_Paulo', nome: 'São Paulo' },
  { id: 'Europe/Lisbon', nome: 'Lisboa' },
  { id: 'America/New_York', nome: 'Nova York' },
  { id: 'Asia/Tokyo', nome: 'Tóquio' },
];

export const MOEDAS = [
  { id: 'BRL', nome: 'Real', casas: 2 },
  { id: 'USD', nome: 'Dólar americano', casas: 2 },
  { id: 'EUR', nome: 'Euro', casas: 2 },
  { id: 'JPY', nome: 'Iene', casas: 0 },
  { id: 'CLP', nome: 'Peso chileno', casas: 0 },
];

/* ---------------------------------------------------------
   Dinheiro (seções 196 a 214)
   ---------------------------------------------------------
   Dinheiro é objeto tipado: valor exato em string e código
   ISO 4217. `float` com símbolo concatenado não é contrato
   monetário — e o número de casas NÃO é dois no mundo todo.
   --------------------------------------------------------- */

export function dinheiro(amount, currency) {
  return { amount: String(amount), currency };
}

export function formatarDinheiro(money, locale = 'pt-BR', { comCodigo = false } = {}) {
  if (!money) return '—';
  const nf = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    currencyDisplay: comCodigo ? 'code' : 'symbol',
  });
  return nf.format(Number(money.amount));
}

/**
 * Conversão para leitura (seção 201 e 207).
 *
 * O resultado é **derivado e rotulado**. Ele não altera a moeda
 * da transação, e nunca é apresentado como total a pagar.
 */
export function converterParaLeitura(money, cotacao) {
  if (!money || !cotacao) return null;
  const valor = Number(money.amount) * Number(cotacao.rate);
  return {
    aproximado: dinheiro(valor.toFixed(2), cotacao.quote),
    original: money,
    cotacao,
  };
}

/* ---------------------------------------------------------
   Tempo (seções 151 a 179)
   ---------------------------------------------------------
   Antes de criar um campo temporal, classifique. É esta
   classificação que evita o bug mais comum de sistema
   brasileiro: aniversário virando o dia anterior porque alguém
   converteu uma data civil para meia-noite UTC.
   --------------------------------------------------------- */

export const TAXONOMIA_TEMPORAL = [
  {
    id: 'instante',
    nome: 'Instante',
    exemplo: 'quando a nota foi autorizada',
    guarda: 'UTC inequívoco, com offset quando a prova exigir',
    erro: 'guardar sem fuso e descobrir depois qual era o dia',
  },
  {
    id: 'data-civil',
    nome: 'Data civil',
    exemplo: 'aniversário, competência, vencimento',
    guarda: '`YYYY-MM-DD`, sem fuso nenhum',
    erro: 'converter para meia-noite UTC — desloca o dia, e é proibido',
  },
  {
    id: 'hora-local',
    nome: 'Horário local',
    exemplo: 'a loja abre às 08:00',
    guarda: 'hora local + zona ou regra de aplicação',
    erro: 'guardar o instante de um dia de exemplo qualquer',
  },
  {
    id: 'futuro-local',
    nome: 'Data-hora local futura',
    exemplo: 'reunião marcada para 15/03 às 15:30',
    guarda: 'intenção civil + zona IANA + política de resolução',
    erro: 'guardar só UTC e perder a intenção quando a regra do fuso mudar',
  },
  {
    id: 'duracao',
    nome: 'Duração',
    exemplo: '1h30 de atendimento',
    guarda: 'quantidade, com a diferença entre duração real e civil declarada',
    erro: 'somar 24 h a um dia que teve 23 por causa do horário de verão',
  },
];

/**
 * Nome IANA, nunca abreviação ambígua como CST ou IST (seção 156).
 *
 * Detalhe do ECMA-402 que derruba muita tela: `dateStyle` e
 * `timeStyle` **não podem** conviver com `timeZoneName` — a
 * combinação lança `Invalid option`. Quando o fuso precisa
 * aparecer, os componentes vão declarados um a um.
 */
export function formatarInstante(iso, { locale = 'pt-BR', timeZone = 'America/Sao_Paulo', comFuso = true } = {}) {
  const d = new Date(iso);
  if (!comFuso) {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone }).format(d);
  }
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
    timeZone, timeZoneName: 'short',
  }).format(d);
}

/** Data civil formatada SEM passar por fuso — é o ponto da seção 153. */
export function formatarDataCivil(yyyyMMdd, locale = 'pt-BR') {
  const [a, m, d] = String(yyyyMMdd).split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(a, m - 1, d)));
}

/** O que acontece quando a data civil vira instante — o bug em números. */
export function demonstrarDeslocamento(yyyyMMdd, timeZone) {
  const meiaNoiteUtc = new Date(`${yyyyMMdd}T00:00:00Z`);
  const local = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone }).format(meiaNoiteUtc);
  return { civil: yyyyMMdd.split('-').reverse().join('/'), lido: local, deslocou: local !== yyyyMMdd.split('-').reverse().join('/') };
}

export function offsetDe(iso, timeZone) {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date(iso));
  return partes.find((p) => p.type === 'timeZoneName')?.value || '';
}

/* ---------------------------------------------------------
   Números, plural e ordenação (seções 61 a 69, 104 a 108)
   --------------------------------------------------------- */

/**
 * Plural pelas categorias do CLDR (seção 66).
 *
 * `singular/plural` binário não atende todos os idiomas — árabe
 * tem seis categorias. E `zero` pode ter mensagem própria por
 * intenção de produto, o que é outra coisa (seção 68).
 */
export function plural(locale, quantidade, mensagens) {
  if (quantidade === 0 && mensagens.zeroProduto) return mensagens.zeroProduto;
  const cat = new Intl.PluralRules(locale).select(quantidade);
  return (mensagens[cat] || mensagens.other || '').replace('{n}', formatarNumero(quantidade, locale));
}

export function categoriasPlurais(locale) {
  const pr = new Intl.PluralRules(locale);
  const vistas = [];
  for (const n of [0, 1, 2, 3, 6, 11, 100, 1.5]) {
    const c = pr.select(n);
    if (!vistas.some((v) => v.categoria === c)) vistas.push({ categoria: c, exemplo: n });
  }
  return vistas;
}

export function formatarNumero(n, locale = 'pt-BR', opcoes) {
  return new Intl.NumberFormat(locale, opcoes).format(n);
}

export function formatarUnidade(valor, unidade, locale = 'pt-BR') {
  try {
    return new Intl.NumberFormat(locale, { style: 'unit', unit: unidade, unitDisplay: 'short' }).format(valor);
  } catch {
    return `${formatarNumero(valor, locale)} ${unidade}`;
  }
}

/** Ordenação por collator do locale, não por code point (seção 107). */
export function ordenar(lista, locale = 'pt-BR', chave = (x) => x) {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  return [...lista].sort((a, b) => collator.compare(chave(a), chave(b)));
}

/** A ordenação ingênua, para comparação lado a lado. */
export function ordenarIngenuo(lista, chave = (x) => x) {
  return [...lista].sort((a, b) => (chave(a) < chave(b) ? -1 : chave(a) > chave(b) ? 1 : 0));
}

/** Data e hora relativas (seção 167) — “há 2 horas”, “em 3 dias”. */
export function relativo(deltaSegundos, locale = 'pt-BR') {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const abs = Math.abs(deltaSegundos);
  if (abs < 60) return rtf.format(Math.round(deltaSegundos), 'second');
  if (abs < 3600) return rtf.format(Math.round(deltaSegundos / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(deltaSegundos / 3600), 'hour');
  return rtf.format(Math.round(deltaSegundos / 86400), 'day');
}

/** Primeiro dia da semana e fim de semana mudam com a região (seções 173 e 174). */
export function semanaDe(locale) {
  const info = { 'pt-BR': { primeiro: 'domingo', fds: 'sábado e domingo' },
    'pt-PT': { primeiro: 'segunda-feira', fds: 'sábado e domingo' },
    'en-US': { primeiro: 'domingo', fds: 'sábado e domingo' },
    'es-MX': { primeiro: 'domingo', fds: 'sábado e domingo' },
    'ar-EG': { primeiro: 'sábado', fds: 'sexta-feira e sábado' } };
  return info[locale] || info['pt-BR'];
}
