import { store, registrar, nomeColaborador } from '../../dados/store.js';
import { hojeBR, horaAgora } from '../../dados/datas.js';
import { evolutionReady, sendText } from '../../integracoes/evolution.js';
import { mailReady, sendEmail } from '../../integracoes/mailbridge.js';
import { destinoWhatsapp, quemNoChamado, remetenteAutomatico, saiuComId } from '../../integracoes/sincronia.js';
import {
  foraDoHorario, horarioAtendimento, mensagemForaDoExpediente, pedeOptOut, numeroBloqueado, remetenteBloqueado,
  regraDoEmail, classificacaoDaRegra, regrasEmail, comAssinatura,
} from './expediente.js';
import { iniciarAgendaEmail } from './agenda.js';
import { souLider } from './lider.js';

/* =========================================================
   AUTOMAÇÕES DO ATENDIMENTO — o que o RainByte fazia sozinho
   =========================================================
   Paridade com App.jsx (ingestWaGlobal · ingestWaMessage ·
   ingestEmails · scheduleBot · botTriagemStep · botAllowed ·
   applyOptOut · pausarBot) e com as regras do EmailboxView.

   A sincronia (src/integracoes) só traz a mensagem para o store.
   Daqui em diante, cada fala NOVA do cliente passa por:
     1. contato bloqueado → nada responde (a lista esconde);
     2. opt-out (LGPD) → marca o chamado e o cliente, confirma 1x;
     3. chamado novo fora do expediente → UMA mensagem automática
        (WhatsApp e e-mail), e a triagem fica para o horário comercial;
     4. WhatsApp sem atendente → robô de triagem (setor · nome ·
        é cliente? · empresa), com espera de 6 s para juntar as
        mensagens e trava contra laço (eco/teto/intervalo).
   E-mail que chega na entrada passa pelas regras automáticas.

   Só uma aba responde (trava do navegador, lider.js), como a
   aba-líder do original — evita resposta duplicada e banimento.
   Liga com iniciarAutomacoes(): as telas do suporte chamam ao
   abrir; o PATCH no relatório liga no app inteiro (main.jsx).
   ========================================================= */

const JANELA_MS = 15 * 60 * 1000;   // fala mais antiga que isso não dispara nada (hidratação, histórico)
const ESPERA_BOT_MS = 6000;        // o cliente "termina de falar" antes do robô responder
const BOT_INTERVALO_MS = 3000;
const BOT_MAX_10MIN = 8;          // respostas do robô numa conversa em 10 min
const BOT_MAX_DIA = 15;           // respostas do robô para o mesmo número em 24 h (somando conversas)
const BOT_ECO_MAX = 3;
const RESPOSTA_DE_ROBO_MS = 3000; // gente lê o menu antes de responder; robô responde na hora
const ROBO_RAPIDAS = 2;
const MAX_TENTATIVAS = 3;

const cfg = () => store.settings().suporte || {};
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const agoraBR = () => `${hojeBR()} ${horaAgora()}`;

/* ---------------- textos do robô (padrões do original) ---------------- */
export const BOT_PADRAO = {
  bemvindo: 'Olá! Bem-vindo ao atendimento RainByte.\nCom qual *departamento* você deseja falar?\n{departamentos}\n\nResponda com o número ou o nome.',
  pedirNome: 'Perfeito! E qual é o seu *nome*?',
  ehCliente: 'Obrigado, {nome}! Você já é nosso *cliente*?\n1 - Sim\n2 - Não\n(responda o número, ou escreva "sou cliente" / "não sou cliente")',
  pedirEmpresa: 'Show! Informe o *nome da empresa* ou seu *e-mail*:',
  finalizado: 'Tudo certo, {nome}!\nSeu atendimento foi registrado e está na *fila de pendentes*. Em breve alguém do *{dept}* vai te responder.',
  naoEntendi: 'Desculpe, não entendi. Vamos tentar de novo:',
};
export const OPT_OUT_PADRAO = 'Pronto — você não receberá mais mensagens automáticas nossas. Se precisar de atendimento, é só escrever que um atendente responde.';

const preencher = (tpl, vars = {}) => String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
const menuSetores = (lista) => lista.map((d, i) => `${i + 1}. ${d}`).join('\n');

const SINONIMOS = {
  vendas: 'comercial', venda: 'comercial', comprar: 'comercial', orcamento: 'comercial',
  ajuda: 'suporte', tecnico: 'suporte', suport: 'suporte', problema: 'suporte', erro: 'suporte',
  cobranca: 'financeiro', pagamento: 'financeiro', fatura: 'financeiro', boleto: 'financeiro', financ: 'financeiro',
  vaga: 'rh', curriculo: 'rh', recrutamento: 'rh',
};

/** Setor pela resposta: número, nome, sinônimo ou um número no meio do texto. */
export function setorDaResposta(texto, lista) {
  const cru = String(texto || '').trim();
  if (!lista.length) return cru;
  const t = norm(cru);
  const so = cru.match(/^\s*(?:op(?:c|ç)[aã]o\s*)?(\d{1,2})\s*[.)-]?\s*$/i);
  if (so) { const n = Number(so[1]); if (n >= 1 && n <= lista.length) return lista[n - 1]; }
  let achou = lista.find((d) => { const nd = norm(d); return t.includes(nd) || nd.includes(t); });
  if (achou) return achou;
  for (const [palavra, termo] of Object.entries(SINONIMOS)) {
    if (t.includes(palavra)) { achou = lista.find((d) => norm(d).includes(termo)); if (achou) return achou; }
  }
  const num = Number((cru.match(/\d{1,2}/) || [])[0]);
  if (num >= 1 && num <= lista.length) return lista[num - 1];
  return '';
}

/** Sim/não: 1/2, "sou cliente", "não sou cliente"… */
export function simOuNao(texto) {
  const t = norm(texto).trim();
  if (/(^|\b)(2|nao|n|negativo|novo|ainda nao|sou novo|nao sou)(\b|$)/.test(t)) return 'nao';
  if (/(^|\b)(1|sim|s|positivo|claro|isso|ja sou|sou cliente|sou)(\b|$)/.test(t)) return 'sim';
  return 'outro';
}

const setores = () => {
  const doCadastro = store.list('cadastros').filter((c) => c.tipo === 'departamento').map((c) => c.nome);
  return doCadastro.length ? doCadastro : ['Suporte', 'Comercial', 'Financeiro'];
};

/** Um passo da triagem (original: botTriagemStep). { resposta, campos } ou null. */
export function passoDaTriagem(ch, texto, s = cfg(), lista = setores()) {
  if (s.botAtivo === false || !ch || ch.canal !== 'WhatsApp') return null;
  if (ch.status === 'resolvido' || ch.assumido) return null;
  const tr = ch.triagem || {};
  if (tr.done) return null;
  const msg = {
    bemvindo: s.botBemvindo || BOT_PADRAO.bemvindo,
    pedirNome: s.botPedirNome || BOT_PADRAO.pedirNome,
    ehCliente: s.botEhCliente || BOT_PADRAO.ehCliente,
    pedirEmpresa: s.botPedirEmpresa || BOT_PADRAO.pedirEmpresa,
    finalizado: s.botFinalizado || BOT_PADRAO.finalizado,
    naoEntendi: s.botNaoEntendi || BOT_PADRAO.naoEntendi,
  };
  // Fim da triagem: vai para a fila ("PENDENTE" → Esperando resposta) com assunto [setor] nome.
  const finalizar = (extra = {}, campos = {}) => ({
    resposta: preencher(msg.finalizado, { nome: tr.nome || '', dept: tr.dept || 'atendimento' }),
    campos: {
      triagem: { ...tr, etapa: 'done', done: true, ...extra },
      status: 'aguardando',
      contato: tr.nome || ch.contato || '',
      assunto: `[${tr.dept || 'Geral'}] ${tr.nome || 'Contato'}`,
      departamento: tr.dept || ch.departamento || '',
      ...campos,
    },
  });
  const naoCliente = () => finalizar({ cliente: false }, { tags: [...new Set([...(ch.tags || []), 'Suporte', tr.dept || 'Geral', 'NOVO'])] });

  if (!tr.etapa) {
    const dept0 = setorDaResposta(texto, lista);
    // A primeira mensagem já diz o setor? Pula o menu.
    if (dept0 && dept0 !== String(texto || '').trim()) return { resposta: msg.pedirNome, campos: { triagem: { etapa: 'nome', dept: dept0 } } };
    return { resposta: preencher(msg.bemvindo, { departamentos: menuSetores(lista) }), campos: { triagem: { etapa: 'departamento' } } };
  }
  if (tr.etapa === 'departamento') {
    const dept = setorDaResposta(texto, lista);
    if (!dept) {
      const tent = (tr.tDept || 0) + 1;
      if (tent >= MAX_TENTATIVAS) {
        const padrao = lista[0] || 'Geral';
        return { resposta: preencher(`Sem problemas — vou registrar como *{dept}*.\n${msg.pedirNome}`, { dept: padrao }), campos: { triagem: { ...tr, etapa: 'nome', dept: padrao } } };
      }
      return { resposta: `${msg.naoEntendi}\n${menuSetores(lista)}`, campos: { triagem: { ...tr, tDept: tent } } };
    }
    return { resposta: msg.pedirNome, campos: { triagem: { ...tr, etapa: 'nome', dept } } };
  }
  if (tr.etapa === 'nome') {
    const nome = String(texto || '').trim();
    return { resposta: preencher(msg.ehCliente, { nome }), campos: { triagem: { ...tr, etapa: 'ehcliente', nome } } };
  }
  if (tr.etapa === 'ehcliente') {
    const r = simOuNao(texto);
    if (r === 'nao') return naoCliente();
    if (r === 'sim') return { resposta: msg.pedirEmpresa, campos: { triagem: { ...tr, etapa: 'empresa', cliente: true } } };
    if (/\S+@\S+\.\S+/.test(String(texto))) return finalizar({ cliente: true, empresa: String(texto).trim() }, vincularCliente(String(texto).trim()));
    const tent = (tr.tCli || 0) + 1;
    if (tent >= MAX_TENTATIVAS) return naoCliente();
    return { resposta: `${msg.naoEntendi}\nResponda *1* para Sim ou *2* para Não.`, campos: { triagem: { ...tr, tCli: tent } } };
  }
  if (tr.etapa === 'empresa') {
    const empresa = String(texto || '').trim();
    return finalizar({ empresa }, vincularCliente(empresa));
  }
  return null;
}

/** "Empresa ou e-mail" que bate com um cliente cadastrado → já vincula. */
function vincularCliente(empresaOuEmail) {
  const t = norm(empresaOuEmail).trim();
  if (!t) return {};
  const cli = store.list('clientes').find((c) => (c.email && norm(c.email) === t) || norm(c.nome) === t);
  return cli ? { cliente_id: cli.id } : {};
}

/* ---------------- trava contra laço (original: botAllowed) ----------------
   Tudo contado a partir das falas guardadas (não de memória da aba):
   recarregar a página não zera a trava. Pausa o robô quando:
     eco       o cliente mandou o mesmo texto 3 vezes seguidas;
     teto      o robô já respondeu 8 vezes nesta conversa em 10 min;
     teto-dia  15 respostas para o mesmo número em 24 h (somando conversas:
               resolver e reabrir não reinicia a contagem);
     robo      do outro lado parece outro robô — frase típica de
               atendimento automático, ou respostas que chegam em menos de
               3 s depois da nossa (duas vezes). Robô × robô é o laço clássico. */
export const PARECE_ROBO = /(assistente virtual|atendimento autom[aá]tico|mensagem autom[aá]tica|resposta autom[aá]tica|digite (o )?(n[uú]mero|1)\b|selecione uma op[cç][aã]o|escolha uma das op[cç][oõ]es|n[aã]o responda (a )?esta|this is an automated|auto-?reply|sou um rob[oô]|sou o rob[oô]|chatbot)/i;
const normTexto = (x) => norm(x).replace(/\s+/g, ' ').trim();
function botPode(ch, texto) {
  const agora = Date.now();
  const falas = store.list('falas').filter((f) => f.chamado_id === ch.id && Number(f.em) > 0).sort((a, b) => a.em - b.em);
  const doRobo = falas.filter((f) => f.de === 'bot');
  const deles = falas.filter((f) => f.de === 'deles');
  if (PARECE_ROBO.test(String(texto || ''))) return { ok: false, motivo: 'robo' };
  const ultimas = deles.slice(-BOT_ECO_MAX).map((f) => normTexto(f.texto));
  if (ultimas.length === BOT_ECO_MAX && ultimas[0] && ultimas.every((x) => x === ultimas[0])) return { ok: false, motivo: 'eco' };
  // Respostas instantâneas logo depois de uma fala do robô.
  const rapidas = deles.filter((f) => agora - f.em < 600000 && doRobo.some((b) => { const saiu = Number(b.saiu_em || b.em); return f.em >= saiu - 1000 && f.em - saiu < RESPOSTA_DE_ROBO_MS; })).length;
  if (rapidas >= ROBO_RAPIDAS) return { ok: false, motivo: 'robo' };
  if (doRobo.filter((f) => agora - f.em < 600000).length >= BOT_MAX_10MIN) return { ok: false, motivo: 'teto' };
  const tel = String(ch.telefone || '').replace(/\D/g, '').slice(-8);
  if (tel) {
    const doNumero = new Set(store.list('chamados').filter((c) => String(c.telefone || '').replace(/\D/g, '').slice(-8) === tel).map((c) => c.id));
    const noDia = store.list('falas').filter((f) => f.de === 'bot' && doNumero.has(f.chamado_id) && agora - Number(f.em) < 864e5).length;
    if (noDia >= BOT_MAX_DIA) return { ok: false, motivo: 'teto-dia' };
  }
  const ultimaDoRobo = doRobo[doRobo.length - 1];
  if (ultimaDoRobo && agora - ultimaDoRobo.em < BOT_INTERVALO_MS) return { ok: false, motivo: 'intervalo' };
  return { ok: true };
}
const MOTIVO_PAUSA = {
  eco: ['mensagens repetidas', 'mensagens repetidas, possível laço'],
  teto: ['muitas respostas em 10 min', 'muitas respostas em 10 minutos'],
  'teto-dia': ['muitas respostas no dia para o mesmo número', 'o robô já respondeu demais a esse número hoje'],
  robo: ['parece outro robô do outro lado', 'do outro lado parece um atendimento automático — robô com robô vira laço'],
};

/** Robô pausado no chamado (laço/flood) — um humano assume. */
function pausarRobo(ch, motivo) {
  store.update('chamados', ch.id, { triagem: { ...(ch.triagem || {}), done: true, botPausado: motivo }, atualizado: agoraBR() });
  const [curto, longo] = MOTIVO_PAUSA[motivo] || MOTIVO_PAUSA.teto;
  registrar({ categoria: 'seguranca', acao: 'pausou', colecao: 'chamados', texto: `pausou o robô no chamado ${ch.codigo} (${curto})` });
  store.notificar({
    titulo: `Robô pausado no chamado ${ch.codigo} — assuma o atendimento`,
    detalhe: `${quemNoChamado(ch)} · ${longo}`,
    categoria: 'Atendimento', prioridade: 'atencao', rota: `atendimento/${ch.id}`,
  });
}

/* ---------------- falar como robô ---------------- */

/** Mensagem automática no WhatsApp: bolha "Resposta automática" + envio sem assinatura. */
function falarComoRobo(ch, texto) {
  const fala = store.insert('falas', { chamado_id: ch.id, de: 'bot', texto, hora: horaAgora(), em: Date.now(), envio: 'enviando' });
  const tel = destinoWhatsapp(ch);
  if (!evolutionReady || !tel) { store.update('falas', fala.id, { envio: 'falhou', erro: 'sem WhatsApp conectado' }); return; }
  sendText(tel, texto)
    .then((r) => store.update('falas', fala.id, { ...saiuComId(r), saiu_em: Date.now() }))
    .catch((e) => store.update('falas', fala.id, { envio: 'falhou', erro: e.message }));
}

/** Resposta automática por e-mail, no mesmo fio, com a assinatura das automáticas. */
function responderEmailComoRobo(ch, fala, texto) {
  const corpo = comAssinatura(texto, { auto: true });
  const registro = store.insert('falas', { chamado_id: ch.id, de: 'bot', texto: corpo, hora: horaAgora(), em: Date.now(), envio: 'enviando' });
  const para = ch.email;
  if (!mailReady || !para) { store.update('falas', registro.id, { envio: 'falhou', erro: 'e-mail não conectado' }); return; }
  const base = fala.assunto || ch.assunto || 'Atendimento';
  sendEmail({ to: para, subject: /^re:/i.test(base) ? base : `Re: ${base}`, text: corpo, inReplyTo: fala.msg_id || undefined, references: fala.msg_id ? [fala.msg_id] : undefined, auto: true })
    .then((r) => store.update('falas', registro.id, { envio: 'enviada', msg_id: r?.messageId || null }))
    .catch((e) => store.update('falas', registro.id, { envio: 'falhou', erro: e.message }));
}

/* ---------------- opt-out (original: applyOptOut) ---------------- */
export function aplicarOptOut(ch, { confirmar = true } = {}) {
  if (!ch || ch.opt_out) return;
  store.update('chamados', ch.id, {
    opt_out: true, opt_out_em: agoraBR(),
    triagem: { ...(ch.triagem || {}), done: true, botPausado: 'opt-out' },
    tags: [...new Set([...(ch.tags || []), 'OPT-OUT'])], atualizado: agoraBR(),
  });
  if (ch.cliente_id) {
    const cli = store.get('clientes', ch.cliente_id);
    if (cli && !cli.opt_out_wa) store.update('clientes', cli.id, { opt_out_wa: true });
  }
  registrar({ categoria: 'seguranca', acao: 'opt-out', colecao: 'chamados', texto: `${quemNoChamado(ch)} pediu para não receber mensagens automáticas (${ch.codigo})` });
  if (confirmar && ch.canal === 'WhatsApp' && cfg().optOutConfirm !== false) falarComoRobo(ch, cfg().optOutMsg || OPT_OUT_PADRAO);
  store.notificar({
    titulo: `Contato pediu opt-out (LGPD) no chamado ${ch.codigo} — robô pausado`,
    detalhe: `${quemNoChamado(ch)}${ch.responsavel_id ? ` · com ${nomeColaborador(ch.responsavel_id)}` : ''}`,
    categoria: 'Atendimento', rota: `atendimento/${ch.id}`,
  });
}

/* ---------------- uma fala nova do cliente ---------------- */
const esperas = new Map();   // chamadoId → { textos, timer }

function agendarRobo(chamadoId, texto) {
  if (cfg().botAtivo === false || !String(texto || '').trim()) return;
  const buf = esperas.get(chamadoId) || { textos: [], timer: null };
  buf.textos.push(String(texto).trim());
  clearTimeout(buf.timer);
  buf.timer = setTimeout(() => {
    esperas.delete(chamadoId);
    if (!souLider()) return;
    const juntas = buf.textos.join('\n').trim();
    const ch = store.get('chamados', chamadoId);
    if (!juntas || !ch || ch.canal !== 'WhatsApp' || ch.triagem?.done || ch.assumido || ch.opt_out) return;
    const trava = botPode(ch, juntas);
    if (!trava.ok) { if (trava.motivo !== 'intervalo') pausarRobo(ch, trava.motivo); return; }
    const passo = passoDaTriagem(ch, juntas);
    if (!passo) return;
    if (passo.campos) store.update('chamados', ch.id, { ...passo.campos, atualizado: agoraBR() });
    if (passo.resposta) falarComoRobo(store.get('chamados', ch.id), passo.resposta);
  }, ESPERA_BOT_MS);
  esperas.set(chamadoId, buf);
}

/** Atendente falou: o robô pendente desiste (original: addTicketMsg mata o buffer). */
export function cancelarRobo(chamadoId) {
  const buf = esperas.get(chamadoId);
  if (buf) { clearTimeout(buf.timer); esperas.delete(chamadoId); }
}

function aoChegar(f) {
  const ch = store.get('chamados', f.chamado_id);
  if (!ch) return;
  const anteriores = store.list('falas').filter((x) => x.chamado_id === ch.id && x.id !== f.id);
  const novo = anteriores.length === 0;

  if (ch.canal === 'WhatsApp') {
    if (numeroBloqueado(ch.telefone)) return;               // bloqueado: ninguém responde
    if (ch.assumido && !pedeOptOut(f.texto)) return;
    const cli = ch.cliente_id ? store.get('clientes', ch.cliente_id) : null;
    if (pedeOptOut(f.texto)) { aplicarOptOut(ch); return; }
    if (ch.opt_out || cli?.opt_out_wa) {
      if (novo && !ch.opt_out) aplicarOptOut(ch, { confirmar: false });
      return;
    }
    if (novo && horarioAtendimento().horarioOn && foraDoHorario()) {
      // Fora do expediente: UMA mensagem (aviso + retorno + identificação). O menu fica para o horário comercial.
      falarComoRobo(ch, mensagemForaDoExpediente(ch));
      store.update('chamados', ch.id, { triagem: { done: true, foraExpediente: true } });
      registrar({ categoria: 'comunicacao', acao: 'respondeu', colecao: 'chamados', texto: `resposta automática de fora do expediente no ${ch.codigo} (WhatsApp)` });
      return;
    }
    if (!ch.triagem?.done) agendarRobo(ch.id, f.texto);
    return;
  }

  if (ch.canal === 'E-mail') {
    if (remetenteBloqueado(ch.email)) return;
    if (novo && horarioAtendimento().horarioOn && foraDoHorario() && !remetenteAutomatico(ch.email)) {
      responderEmailComoRobo(ch, f, mensagemForaDoExpediente(ch));
      registrar({ categoria: 'comunicacao', acao: 'respondeu', colecao: 'chamados', texto: `resposta automática de fora do expediente no ${ch.codigo} (e-mail)` });
    }
  }
}

/* ---------------- laço ---------------- */
const vistas = new Set();
let pendente = false;

function processarFalas() {
  if (pendente) return;
  pendente = true;
  // Fora da escrita que disparou o aviso: aqui também se escreve no store.
  setTimeout(() => {
    pendente = false;
    const agora = Date.now();
    const lider = souLider();
    store.list('falas').forEach((f) => {
      if (vistas.has(f.id)) return;
      vistas.add(f.id);
      // Só o que veio da integração, agora (nada de histórico nem semente).
      if (f.de !== 'deles' || !(f.wa_id || f.msg_id) || !(Number(f.em) > agora - JANELA_MS)) return;
      if (!lider) return;
      try { aoChegar(f); } catch (e) { console.warn('[automações]', e); }
    });
  }, 0);
}

/** Regras automáticas da caixa (EmailRulesModal): classifica o que chega na entrada. */
export function classificarEntrada() {
  if (!regrasEmail().length) return;
  store.list('emails').filter((e) => e.pasta === 'entrada' && !e.regra_id).forEach((e) => {
    const r = regraDoEmail(e);
    if (r) store.update('emails', e.id, classificacaoDaRegra(r));
  });
}

let iniciada = false;
let pendenteEmail = false;
/** Liga as automações (idempotente). */
export function iniciarAutomacoes() {
  if (iniciada) return;
  iniciada = true;
  souLider();   // já entra na fila da trava de aba-líder
  store.list('falas').forEach((f) => vistas.add(f.id));
  store.subscribe('falas', processarFalas);
  store.subscribe('emails', () => {
    if (pendenteEmail) return;
    pendenteEmail = true;
    setTimeout(() => { pendenteEmail = false; classificarEntrada(); }, 0);
  });
  classificarEntrada();
  iniciarAgendaEmail();
}
