/* =========================================================
   MÁSCARAS, NORMALIZAÇÃO E VALIDAÇÃO
   =========================================================

   Fonte 13, seções 13, 19 e 20.

   Três verdades que este arquivo tenta não deixar esquecer:

   1. CPF, CNPJ, CEP, telefone, NCM, código de barras e número de
      endereço são TEXTO, não quantidade. Preservam zeros à
      esquerda e não aceitam aritmética.
   2. Máscara é apresentação; o que se guarda é o valor
      normalizado. A tela mostra `(35) 99999-9999`; o store
      recebe `35999999999`.
   3. Validade de algoritmo não prova propriedade. Um CPF com
      dígito verificador correto não é prova de que a pessoa é
      dona dele, e um e-mail sintaticamente válido não prova que
      a caixa existe. Quando a identidade importa, existe um
      processo de verificação — não uma função aqui.
   ========================================================= */

/* --------------------------------------------------------
   Normalização
   -------------------------------------------------------- */

/** Só os dígitos. É isto que vai para o store. */
export function digitos(v) {
  return String(v ?? '').replace(/\D+/g, '');
}

/** Tira espaço das extremidades e baixa a caixa — para e-mail. */
export function normalizarEmail(v) {
  return String(v ?? '').trim().toLowerCase();
}

/* --------------------------------------------------------
   Máscaras — aplicam durante a digitação, sem prender o cursor
   no fim quando o valor ainda está incompleto.
   -------------------------------------------------------- */

export function mascaraCpf(v) {
  const d = digitos(v).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function mascaraCnpj(v) {
  const d = digitos(v).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Aceita os dois e decide pelo comprimento — como o usuário pensa. */
export function mascaraDocumento(v) {
  return digitos(v).length > 11 ? mascaraCnpj(v) : mascaraCpf(v);
}

export function mascaraCep(v) {
  const d = digitos(v).slice(0, 8);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

/**
 * Telefone brasileiro. Celular e fixo têm estruturas diferentes e
 * a fonte é explícita: não obrigar todo número a começar com 9,
 * e não forçar serviço, gratuito ou ramal à máscara de celular.
 */
export function mascaraTelefone(v) {
  const d = digitos(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function mascaraData(v) {
  const d = digitos(v).slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

export function mascaraHora(v) {
  const d = digitos(v).slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

/* --------------------------------------------------------
   Números — apresentação brasileira, canônica no envio
   -------------------------------------------------------- */

/** Formata para leitura: 1750.5 → "1.750,500" com 3 casas. */
export function formatarDecimal(valor, casas = 2) {
  if (valor === '' || valor === null || valor === undefined || Number.isNaN(valor)) return '';
  return Number(valor).toLocaleString('pt-BR', {
    minimumFractionDigits: casas, maximumFractionDigits: casas,
  });
}

/** Lê o que a pessoa digitou em português e devolve número. */
export function lerDecimal(texto) {
  const limpo = String(texto ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  const n = Number(limpo);
  return Number.isNaN(n) ? null : n;
}

/** Dinheiro em centavos: digitar "12345" vira 123,45. */
export function mascaraMoeda(v) {
  const d = digitos(v).slice(0, 12);
  if (!d) return '';
  return formatarDecimal(Number(d) / 100, 2);
}

/* --------------------------------------------------------
   Validação
   --------------------------------------------------------

   Cada função devolve `null` quando está tudo bem, ou uma
   mensagem pronta para o usuário. A mensagem diz o que corrigir
   e dá um exemplo — "Inválido" e "Erro 422" são proibidos
   (Fonte 13, seção 23).
   -------------------------------------------------------- */

export function validarCpf(v) {
  const d = digitos(v);
  if (!d) return null;
  if (d.length !== 11) return 'O CPF tem 11 dígitos, como 123.456.789-09.';
  if (/^(\d)\1{10}$/.test(d)) return 'Este CPF não existe — os dígitos são todos iguais.';
  const dv = (base, peso) => {
    const soma = base.split('').reduce((s, n, i) => s + Number(n) * (peso - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  if (dv(d.slice(0, 9), 10) !== Number(d[9]) || dv(d.slice(0, 10), 11) !== Number(d[10])) {
    return 'Confira os números: este CPF não passa na verificação.';
  }
  return null;
}

export function validarCnpj(v) {
  const d = digitos(v);
  if (!d) return null;
  if (d.length !== 14) return 'O CNPJ tem 14 dígitos, como 12.345.678/0001-95.';
  if (/^(\d)\1{13}$/.test(d)) return 'Este CNPJ não existe — os dígitos são todos iguais.';
  const dv = (base) => {
    let peso = base.length - 7;
    const soma = base.split('').reduce((s, n) => {
      const p = peso--;
      if (peso < 2) peso = 9;
      return s + Number(n) * p;
    }, 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  if (dv(d.slice(0, 12)) !== Number(d[12]) || dv(d.slice(0, 13)) !== Number(d[13])) {
    return 'Confira os números: este CNPJ não passa na verificação.';
  }
  return null;
}

export function validarDocumento(v) {
  const d = digitos(v);
  if (!d) return null;
  return d.length > 11 ? validarCnpj(v) : validarCpf(v);
}

/**
 * E-mail: estrutura, sem regex punitiva. Endereços legítimos com
 * `+`, apóstrofo ou domínio longo precisam passar.
 */
export function validarEmail(v) {
  const e = normalizarEmail(v);
  if (!e) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) {
    return 'Digite um e-mail completo, como nome@empresa.com.br.';
  }
  return null;
}

export function validarTelefone(v) {
  const d = digitos(v);
  if (!d) return null;
  if (d.length < 10) return 'Digite o telefone com DDD, como (35) 99999-9999.';
  if (d.length > 11) return 'Este número tem dígitos demais para um telefone brasileiro.';
  return null;
}

export function validarCep(v) {
  const d = digitos(v);
  if (!d) return null;
  if (d.length !== 8) return 'O CEP tem 8 dígitos, como 37540-000.';
  return null;
}

export function validarData(v, politica = 'any') {
  const d = digitos(v);
  if (!d) return null;
  if (d.length !== 8) return 'Use o formato dia/mês/ano, como 07/08/2026.';
  const dia = Number(d.slice(0, 2));
  const mes = Number(d.slice(2, 4));
  const ano = Number(d.slice(4));
  const data = new Date(ano, mes - 1, dia);
  if (data.getDate() !== dia || data.getMonth() !== mes - 1) {
    return 'Este dia não existe no mês escolhido.';
  }
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  if (politica === 'past-only' && data >= hoje) return 'Escolha uma data que já passou.';
  if (politica === 'today-or-future' && data < hoje) return 'Escolha hoje ou uma data futura.';
  if (politica === 'future-only' && data <= hoje) return 'Escolha uma data futura.';
  return null;
}

export function validarHora(v) {
  const d = digitos(v);
  if (!d) return null;
  if (d.length !== 4) return 'Use o formato horas:minutos, como 15:30.';
  if (Number(d.slice(0, 2)) > 23) return 'A hora vai de 00 a 23.';
  if (Number(d.slice(2)) > 59) return 'Os minutos vão de 00 a 59.';
  return null;
}

export function validarInteiro(v, { min, max } = {}) {
  if (v === '' || v === null || v === undefined) return null;
  if (!/^-?\d+$/.test(String(v))) return 'Informe um número inteiro, sem vírgula.';
  const n = Number(v);
  if (min !== undefined && n < min) return `O mínimo é ${min}.`;
  if (max !== undefined && n > max) return `O máximo é ${max}.`;
  return null;
}

/**
 * Requisitos de senha. A fonte pede informar ANTES do envio: por
 * isso a função devolve a lista inteira com o estado de cada
 * item, não só o primeiro erro.
 */
export function requisitosSenha(senha) {
  const s = String(senha ?? '');
  return [
    { texto: 'Pelo menos 10 caracteres', ok: s.length >= 10 },
    { texto: 'Uma letra maiúscula', ok: /[A-ZÀ-Þ]/.test(s) },
    { texto: 'Um número', ok: /\d/.test(s) },
    { texto: 'Um símbolo, como ! ou #', ok: /[^\w\s]/.test(s) },
  ];
}

export function forcaSenha(senha) {
  const ok = requisitosSenha(senha).filter((r) => r.ok).length;
  if (!senha) return { nivel: 0, rotulo: '—', tone: 'gray' };
  if (ok <= 1) return { nivel: 25, rotulo: 'Fraca', tone: 'coral' };
  if (ok === 2) return { nivel: 50, rotulo: 'Razoável', tone: 'orange' };
  if (ok === 3) return { nivel: 75, rotulo: 'Boa', tone: 'blue' };
  return { nivel: 100, rotulo: 'Forte', tone: 'green' };
}

/* --------------------------------------------------------
   Consulta de CEP simulada
   --------------------------------------------------------
   A falha do serviço nunca bloqueia o preenchimento manual, e o
   que volta continua revisável (Fonte 13, seção 13.2).
   -------------------------------------------------------- */

const CEPS = {
  '37540000': { logradouro: 'Rua das Acácias', bairro: 'Centro', cidade: 'Santa Rita do Sapucaí', uf: 'MG' },
  '01310100': { logradouro: 'Avenida Paulista', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'SP' },
  '30130010': { logradouro: 'Avenida Afonso Pena', bairro: 'Centro', cidade: 'Belo Horizonte', uf: 'MG' },
};

export function consultarCep(cep) {
  const d = digitos(cep);
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (d === '99999999') { reject(new Error('servico-indisponivel')); return; }
      resolve(CEPS[d] || null);
    }, 700);
  });
}
