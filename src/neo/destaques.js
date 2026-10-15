/* =========================================================
   CORES DE DESTAQUE (Fonte 37)
   =========================================================

   Destaque é o TERCEIRO eixo da aparência, independente do tema
   (Fonte 36) e do modo de layout. Trocar White, Dark ou Black
   preserva a família escolhida e resolve só as variantes seguras
   para o novo ambiente.

   Quatro fronteiras que este arquivo existe para não deixar
   ninguém cruzar:

   1. **destaque não é tema** — não se fabrica "tema verde"
      trocando o accent;
   2. **destaque não é marca** — logo, favicon e documento
      emitido não mudam de cor;
   3. **destaque não é cor semântica** — perigo continua coral
      mesmo com Rosa Quartzo escolhido;
   4. **destaque não é cor de módulo** — Financeiro continua
      dourado; o que usa o destaque é a seleção e a ação ao redor.

   A mesma amostra hexadecimal NÃO é aplicada cegamente nos três
   temas: cada família tem uma rampa validada por ambiente
   (seção 22). No White a cor é mais profunda para suportar texto
   branco; no Dark ela é mais luminosa com conteúdo azul-grafite;
   no Black ganha luminância mas perde glow.
   ========================================================= */

export const VERSAO_MANIFESTO = 1;

/**
 * Manifesto canônico das famílias oficiais.
 *
 * Um manifesto por família, versionado, resolvido por tema. A
 * mesma paleta não é duplicada em CSS, TypeScript, banco e
 * componente — tudo que a interface pinta sai daqui.
 */
export const FAMILIAS = [
  {
    id: 'ocean',
    nome: 'Azul Oceano',
    carater: 'institucional, claro e confiável',
    padrao: true,
    temas: {
      white: rampa('#087ac1', '#ffffff', '#0a6cb8', '#095ea1', '#e2f2fd', '#0b4b7f', '#1f8fd6', '#0e86cf'),
      dark: rampa('#5bc0ff', '#102738', '#78ceff', '#46abec', '#123449', '#bfe4ff', '#5bc0ff', '#7fd3ff'),
      black: rampa('#6ccbff', '#071b16', '#87d7ff', '#57b7ef', '#0a2231', '#cbe9ff', '#6ccbff', '#8ad9ff'),
    },
  },
  {
    id: 'mint',
    nome: 'Verde Menta',
    carater: 'acolhedor, fresco e calmo',
    temas: {
      white: rampa('#167c5a', '#ffffff', '#126e4f', '#0e6045', '#dff6ed', '#174f3c', '#249d76', '#178b66'),
      dark: rampa('#73d9b0', '#102738', '#88e2be', '#5fc79d', '#173f36', '#bcebd7', '#73d9b0', '#8ae8c1'),
      black: rampa('#86e5bf', '#071b16', '#98ebc9', '#70d4ad', '#102d26', '#c7f0df', '#86e5bf', '#a0efd0'),
    },
  },
  {
    id: 'turquoise',
    nome: 'Turquesa',
    carater: 'tecnológico, equilibrado e fluido',
    temas: {
      white: rampa('#087b83', '#ffffff', '#076e75', '#065f66', '#ddf5f6', '#0a5257', '#12a0aa', '#0a8c95'),
      dark: rampa('#5ad7df', '#102738', '#74e0e7', '#48c2ca', '#123c40', '#b9ecef', '#5ad7df', '#79e3ea'),
      black: rampa('#69e5ed', '#071b16', '#84ecf2', '#57d2da', '#0c2b2e', '#c6f3f6', '#69e5ed', '#8bedf3'),
    },
  },
  {
    id: 'lavender',
    nome: 'Lavanda',
    carater: 'criativo, premium e sereno',
    temas: {
      white: rampa('#6d4bc3', '#ffffff', '#5f40ad', '#523697', '#eee9fb', '#4a3283', '#8a6ed3', '#7756cf'),
      dark: rampa('#b9a1ff', '#102738', '#c8b4ff', '#a488f0', '#2a2547', '#ded2ff', '#b9a1ff', '#c9b6ff'),
      black: rampa('#c7b3ff', '#071b16', '#d4c4ff', '#b299f5', '#1d1934', '#e6ddff', '#c7b3ff', '#d6c8ff'),
    },
  },
  {
    id: 'gold',
    nome: 'Dourado',
    carater: 'quente, distinto e sóbrio',
    temas: {
      white: rampa('#8a6400', '#ffffff', '#7a5800', '#694b00', '#fbf1d8', '#5d4300', '#b08200', '#967000'),
      dark: rampa('#f3c450', '#102738', '#f7d073', '#dbaf3d', '#3a2f11', '#f7e2ae', '#f3c450', '#f9d67f'),
      black: rampa('#ffd263', '#071b16', '#ffdc85', '#e8bc4e', '#2b230c', '#ffeec1', '#ffd263', '#ffe08d'),
    },
  },
  {
    id: 'quartz',
    nome: 'Rosa Quartzo',
    carater: 'humano, elegante e expressivo',
    temas: {
      white: rampa('#a83c73', '#ffffff', '#963566', '#832d59', '#fbe8f1', '#7a2951', '#c65691', '#b44680'),
      dark: rampa('#f28dbb', '#102738', '#f7a5cb', '#dc78a6', '#3d2130', '#fbd2e4', '#f28dbb', '#f9a8cd'),
      black: rampa('#ff9ec8', '#071b16', '#ffb2d3', '#ef88b5', '#2e1722', '#ffd9ea', '#ff9ec8', '#ffb7d6'),
    },
  },
];

/**
 * Uma rampa completa. A Fonte 37 (seção 24) exige o conjunto
 * mínimo — hover, foco e seleção NÃO são derivados com opacity
 * arbitrária na rota, saem daqui prontos.
 */
function rampa(solid, onAccent, hover, pressed, soft, onSoft, border, focus) {
  return {
    solid, onAccent, hover, pressed, soft, onSoft, border, focus,
    shadow: comAlfa(solid, 0.26),
    glow: comAlfa(border || solid, 0.18),
    selection: comAlfa(solid, 0.22),
  };
}

/* ---------------------------------------------------------
   Cor: leitura, luminância e contraste (seções 36 a 39)
   --------------------------------------------------------- */

/** Normaliza `#abc`, `ABC123`, ` #AbC123 ` → `#aabbcc`. */
export function normalizarHex(entrada) {
  if (typeof entrada !== 'string') return null;
  const limpo = entrada.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(limpo)) return null;
  const seis = limpo.length === 3 ? limpo.split('').map((c) => c + c).join('') : limpo;
  return `#${seis.toLowerCase()}`;
}

export function paraRgb(hex) {
  const h = normalizarHex(hex) || '#000000';
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function comAlfa(hex, a) {
  const [r, g, b] = paraRgb(hex);
  return `rgb(${r} ${g} ${b} / ${Math.round(a * 100)}%)`;
}

/** Luminância relativa da WCAG 2.2. */
export function luminancia(hex) {
  const [r, g, b] = paraRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Razão de contraste entre duas cores.
 *
 * O resultado NÃO é arredondado para cima para declarar
 * aprovação (seção 36): 4,49 continua reprovado.
 */
export function contraste(a, b) {
  const la = luminancia(a);
  const lb = luminancia(b);
  const claro = Math.max(la, lb);
  const escuro = Math.min(la, lb);
  return Math.floor(((claro + 0.05) / (escuro + 0.05)) * 100) / 100;
}

/** Conteúdo claro ou escuro sobre a cor — decidido por medição. */
export function conteudoSobre(hex, claro = '#ffffff', escuro = '#102738') {
  return contraste(hex, claro) >= contraste(hex, escuro) ? claro : escuro;
}

/* ---------------------------------------------------------
   HSL de trabalho — a matiz é preservada, a luminância é
   adaptada (seção 32). Verde Menta não vira azul; Dourado não
   vira laranja de alerta.
   --------------------------------------------------------- */

export function paraHsl(hex) {
  const [r, g, b] = paraRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

export function deHsl(h, s, l) {
  const hh = ((h % 360) + 360) % 360 / 360;
  const ss = Math.min(1, Math.max(0, s));
  const ll = Math.min(1, Math.max(0, l));
  if (ss === 0) {
    const v = Math.round(ll * 255).toString(16).padStart(2, '0');
    return `#${v}${v}${v}`;
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const canal = (t0) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return `#${[canal(hh + 1 / 3), canal(hh), canal(hh - 1 / 3)]
    .map((v) => Math.round(v * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * Ajusta a luminância até o contraste alvo, preservando matiz.
 *
 * `direcao` diz para onde escurecer/clarear: no White o sólido
 * precisa ficar mais profundo; no Dark e no Black, mais luminoso.
 */
function ajustarAte(hex, alvoCor, razaoMinima, direcao) {
  const [h, s] = paraHsl(hex);
  let [, , l] = paraHsl(hex);
  let atual = hex;
  for (let i = 0; i < 60; i += 1) {
    if (contraste(atual, alvoCor) >= razaoMinima) return { cor: atual, ajustada: i > 0, passos: i };
    l += direcao * 0.012;
    if (l <= 0.02 || l >= 0.98) break;
    atual = deHsl(h, s, l);
  }
  return { cor: atual, ajustada: true, passos: 60, insuficiente: contraste(atual, alvoCor) < razaoMinima };
}

/**
 * Pipeline da Cor da empresa (seção 35).
 *
 * Recebe um hexadecimal autorizado e devolve uma família segura
 * para os três temas — sempre com o que foi ajustado declarado,
 * porque cor insegura não é aceita em silêncio (seção 41).
 */
export function gerarFamilia(entradaBruta, nome = 'Cor da empresa') {
  const entrada = normalizarHex(entradaBruta);
  if (!entrada) return { erro: 'Escreva uma cor no formato #RRGGBB, como #7A4BC9.' };

  const [h, s] = paraHsl(entrada);
  const temas = {};
  const notas = [];

  /* WHITE — sólido profundo o bastante para suportar o conteúdo.
     Antes de escurecer, o gerador tenta a saída mais barata: trocar
     o conteúdo para escuro. Um amarelo de marca continua amarelo
     com texto escuro; escurecê-lo até aceitar texto branco seria
     devolver um mostarda que ninguém reconhece. */
  {
    const melhorConteudo = conteudoSobre(entrada);
    let solid = entrada;
    let onAccent = melhorConteudo;

    if (contraste(entrada, melhorConteudo) < 4.5) {
      const r = ajustarAte(entrada, '#ffffff', 4.5, -1);
      solid = r.cor;
      onAccent = conteudoSobre(solid);
      if (r.ajustada) notas.push('White: escurecemos a cor para o texto do botão continuar legível.');
    } else if (melhorConteudo !== '#ffffff') {
      notas.push('White: o texto sobre esta cor ficou escuro, que é o que ela suporta.');
    }
    temas.white = rampa(
      solid, onAccent,
      deHsl(h, s, Math.max(0.06, paraHsl(solid)[2] - 0.05)),
      deHsl(h, s, Math.max(0.04, paraHsl(solid)[2] - 0.1)),
      deHsl(h, Math.min(0.85, s * 0.55), 0.94),
      deHsl(h, s, Math.max(0.16, paraHsl(solid)[2] - 0.08)),
      deHsl(h, s, Math.min(0.55, paraHsl(solid)[2] + 0.1)),
      solid,
    );
  }

  /* DARK — mais luminoso, conteúdo azul-grafite, sem virar neon */
  {
    const fundo = '#122333';
    const r = ajustarAte(entrada, fundo, 4.5, +1);
    const solid = deHsl(...(([hh, ss, ll]) => [hh, Math.min(ss, 0.72), ll])(paraHsl(r.cor)));
    if (r.ajustada) notas.push('Dark: clareamos a cor para ela se separar do azul-noite.');
    temas.dark = rampa(
      solid, conteudoSobre(solid, '#f1f7fb', '#102738'),
      deHsl(...(([hh, ss, ll]) => [hh, ss, Math.min(0.9, ll + 0.06)])(paraHsl(solid))),
      deHsl(...(([hh, ss, ll]) => [hh, ss, Math.max(0.2, ll - 0.06)])(paraHsl(solid))),
      deHsl(h, Math.min(0.5, s), 0.16),
      deHsl(h, Math.min(0.6, s), 0.82),
      solid, solid,
    );
  }

  /* BLACK — luminância sobre obsidiana, sem cor fluorescente */
  {
    const fundo = '#0a0e12';
    const r = ajustarAte(entrada, fundo, 4.5, +1);
    const solid = deHsl(...(([hh, ss, ll]) => [hh, Math.min(ss, 0.7), Math.min(0.82, ll)])(paraHsl(r.cor)));
    if (r.ajustada) notas.push('Black: aumentamos a luminosidade para a cor aparecer sobre o preto.');
    temas.black = rampa(
      solid, conteudoSobre(solid, '#f5f8fa', '#071b16'),
      deHsl(...(([hh, ss, ll]) => [hh, ss, Math.min(0.88, ll + 0.06)])(paraHsl(solid))),
      deHsl(...(([hh, ss, ll]) => [hh, ss, Math.max(0.2, ll - 0.06)])(paraHsl(solid))),
      deHsl(h, Math.min(0.45, s), 0.12),
      deHsl(h, Math.min(0.55, s), 0.85),
      solid, solid,
    );
  }

  const ajustada = notas.length > 0;
  const perto = familiaMaisProxima(entrada);

  return {
    id: 'custom',
    nome,
    entrada,
    temas,
    ajustada,
    notas,
    proxima: perto,
    /* A mensagem é a da seção 42: sem luminância, sem gamut. */
    mensagem: ajustada
      ? 'Ajustamos esta cor para manter textos e controles legíveis nos temas White, Dark e Black. A identidade foi preservada, mas a luminosidade pode variar.'
      : null,
  };
}

/** Família oficial de matiz mais próxima — a saída oferecida quando a cor não serve. */
export function familiaMaisProxima(hex) {
  const [h] = paraHsl(hex);
  let melhor = FAMILIAS[0];
  let menor = 999;
  for (const f of FAMILIAS) {
    const [fh] = paraHsl(f.temas.white.solid);
    const d = Math.min(Math.abs(fh - h), 360 - Math.abs(fh - h));
    if (d < menor) { menor = d; melhor = f; }
  }
  return melhor;
}

/**
 * Resolvedor (seção 97): puro, determinístico, sem tocar no DOM.
 *
 * Ausência de preferência, valor inválido ou falha de
 * sincronização resolve para Azul Oceano — e o padrão não
 * depende da cor do primeiro módulo acessado (seção 10).
 */
export function resolverDestaque({ tema = 'white', preferencia, familiaCustom }) {
  const seguro = ['white', 'dark', 'black'].includes(tema) ? tema : 'white';

  if (preferencia?.kind === 'custom' && familiaCustom?.temas) {
    return { id: 'custom', nome: familiaCustom.nome, tokens: familiaCustom.temas[seguro], custom: true };
  }
  const id = preferencia?.kind === 'official' ? preferencia.accentId : 'ocean';
  const familia = FAMILIAS.find((f) => f.id === id) || FAMILIAS[0];
  return { id: familia.id, nome: familia.nome, tokens: familia.temas[seguro], custom: false };
}

/** Os tokens públicos que o CSS consome. Nomes semânticos, nunca `--nc-blue-600`. */
export function tokensCss(tokens) {
  return {
    '--nc-accent-solid': tokens.solid,
    '--nc-on-accent': tokens.onAccent,
    '--nc-accent-hover': tokens.hover,
    '--nc-accent-pressed': tokens.pressed,
    '--nc-accent-soft': tokens.soft,
    '--nc-on-accent-soft': tokens.onSoft,
    '--nc-accent-border': tokens.border,
    '--nc-accent-focus': tokens.focus,
    '--nc-accent-selection': tokens.selection,
    '--nc-accent-shadow': tokens.shadow,
    '--nc-accent-glow': tokens.glow,
  };
}

/** Fundo de referência de cada tema — para medir o contraste real. */
export const FUNDO_DO_TEMA = { white: '#ffffff', dark: '#122333', black: '#0a0e12' };
