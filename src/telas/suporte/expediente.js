import { store, CURRENT_USER, registrar, nomeColaborador } from '../../dados/store.js';
import { hojeBR, horaAgora } from '../../dados/datas.js';
import { situacaoAgora, escalaDe, horarioDoDia } from '../equipe/Presenca.jsx';
import { avisarNoCelular } from '../../integracoes/pushEnviar.js';

/* =========================================================
   REGRAS DO ATENDIMENTO — expediente, bloqueios e e-mail
   =========================================================
   Paridade com o RainByte: HorarioModal + foraDoHorario +
   proximoTurno + msgForaExpediente, wa_blocklist e
   email_blocklist, email_rules, assinatura do e-mail, opt-out
   (LGPD) e @menções.

   Tudo mora em Configurações → Suporte (settings.suporte), que
   persiste nos dois adaptadores do store. Nada aqui chama a
   integração: as funções são puras e servem tanto às telas
   quanto à sincronia (veja os PATCHES no relatório).
   ========================================================= */

const DIA_MS = 864e5;
const cfg = () => store.settings().suporte || {};
const salvar = (campos) => store.saveSettings('suporte', campos);

export const DIAS_SEMANA = [
  { value: 0, label: 'Dom' }, { value: 1, label: 'Seg' }, { value: 2, label: 'Ter' }, { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' }, { value: 5, label: 'Sex' }, { value: 6, label: 'Sáb' },
];

export const AUTO_RESPOSTA_PADRAO = 'Recebemos sua mensagem fora do horário de atendimento. Retornaremos no próximo dia útil. Obrigado!';
export const PLANTAO_PADRAO = 'Olá! Recebemos sua mensagem. Nossa equipe não está com o atendimento aberto agora, mas respondemos assim que possível.';
export const IDENTIFICACAO_PADRAO = 'Se puder, me diga o e-mail que você usa para acessar o sistema — assim já localizo seu cadastro e agilizo o atendimento.';

/** Horário de atendimento (HorarioModal), com os padrões do original. */
export function horarioAtendimento() {
  const s = cfg();
  return {
    horarioOn: !!s.horarioOn,
    inicio: s.horaInicio || '09:00',
    fim: s.horaFim || '18:00',
    dias: Array.isArray(s.diasAtendimento) && s.diasAtendimento.length ? s.diasAtendimento : [1, 2, 3, 4, 5],
    autoResposta: s.autoResposta || AUTO_RESPOSTA_PADRAO,
    pedirIdent: s.pedirIdent !== false,
    msgIdent: s.msgIdent || IDENTIFICACAO_PADRAO,
    // Plantão (wa-bridge): resposta quando ninguém está com o app aberto.
    plantaoOn: s.plantaoOn !== false,
    plantaoTexto: s.plantaoTexto || PLANTAO_PADRAO,
    plantaoHoras: Number(s.plantaoHoras) || 12,
  };
}

export function salvarHorario(h) {
  salvar({
    horarioOn: !!h.horarioOn, horaInicio: h.inicio, horaFim: h.fim, diasAtendimento: h.dias,
    autoResposta: h.autoResposta, pedirIdent: !!h.pedirIdent, msgIdent: h.msgIdent,
    plantaoOn: h.plantaoOn !== false, plantaoTexto: h.plantaoTexto, plantaoHoras: Number(h.plantaoHoras) || 12,
  });
}

const minutos = (hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** Pessoas ativas com escala definida no cadastro (Presença e jornada). */
const comEscala = () => store.list('colaboradores').filter((c) => c.ativo !== false && c.escala);

/** Fora do expediente agora? FONTE ÚNICA: a escala. Se ninguém está de
    turno, é fora. O horário fixo só vale quando ninguém tem escala. */
export function foraDoHorario(agora = new Date()) {
  const h = horarioAtendimento();
  if (!h.horarioOn) return false;
  const pessoas = comEscala();
  if (pessoas.length) {
    const ausencias = store.list('ausencias');
    return !pessoas.some((c) => situacaoAgora(c, ausencias, agora).turno);
  }
  if (!h.dias.includes(agora.getDay())) return true;
  const m = agora.getHours() * 60 + agora.getMinutes();
  return m < (minutos(h.inicio) ?? 540) || m >= (minutos(h.fim) ?? 1080);
}

/** Quando o atendimento volta? "amanhã às 08:00" — tira a ansiedade do cliente. */
export function proximoTurno(agora = new Date()) {
  const pessoas = store.list('colaboradores').filter((c) => c.ativo !== false);
  const ausencias = store.list('ausencias');
  let melhor = null;
  for (let d = 0; d <= 7; d += 1) {
    const dia = new Date(agora.getTime() + d * DIA_MS);
    pessoas.forEach((c) => {
      const e = escalaDe(c);
      if (!e.dias.includes(dia.getDay())) return;
      const fora = ausencias.some((a) => a.colaborador_id === c.id && a.status === 'aprovada' && a.inicio
        && dentroDe(dia, a.inicio, a.fim || a.inicio));
      if (fora) return;
      const ini = minutos(horarioDoDia(e, dia.getDay()).ini);
      if (ini == null) return;
      const dt = new Date(dia); dt.setHours(Math.floor(ini / 60), ini % 60, 0, 0);
      if (dt <= agora) return;
      if (!melhor || dt < melhor) melhor = dt;
    });
  }
  if (!melhor) return '';
  const h0 = new Date(agora); h0.setHours(0, 0, 0, 0);
  const d0 = new Date(melhor); d0.setHours(0, 0, 0, 0);
  const dif = Math.round((d0 - h0) / DIA_MS);
  const hh = melhor.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (dif === 0) return `hoje às ${hh}`;
  if (dif === 1) return `amanhã às ${hh}`;
  return `${['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][melhor.getDay()]} às ${hh}`;
}

function dentroDe(dia, inicioBR, fimBR) {
  const ler = (t) => { const [d, m, a] = String(t).split('/').map(Number); return a ? new Date(a, m - 1, d).getTime() : NaN; };
  const x = new Date(dia); x.setHours(12, 0, 0, 0);
  return x.getTime() >= ler(inicioBR) && x.getTime() <= ler(fimBR) + DIA_MS;
}

/** Mensagem ÚNICA de fora do expediente: aviso + quando voltamos +
    protocolo + (só para contato desconhecido) o pedido de identificação. */
export function mensagemForaDoExpediente(ch) {
  const h = horarioAtendimento();
  const quem = ch?.contato || '';
  const prox = proximoTurno();
  const vars = (t) => String(t || '')
    .replace(/\{cliente\}/gi, quem)
    .replace(/\{chamado\}/gi, ch?.codigo || '')
    .replace(/\{proximoTurno\}/gi, prox || 'em breve');
  const partes = [vars(h.autoResposta)];
  if (prox && !/\{proximoTurno\}/i.test(h.autoResposta)) partes.push(`Nosso atendimento retorna ${prox}.`);
  if (ch?.codigo) partes.push(`Seu chamado ${ch.codigo} já está registrado na fila e será respondido por ordem de chegada.`);
  if (!ch?.cliente_id && h.pedirIdent) partes.push(vars(h.msgIdent));
  return partes.join('\n\n');
}

/* ---------------- opt-out (LGPD) ---------------- */

const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** O contato pediu para não receber mais mensagens automáticas? */
export function pedeOptOut(texto) {
  const t = norm(texto);
  if (!t || t.length > 40) return false;
  return /^(pare|parar|sair|stop|cancelar|descadastr|remover|unsubscribe|opt-?out)\b/.test(t)
    || /\bnao quero (mais|receber)/.test(t) || /\bdescadastr/.test(t);
}

/* ---------------- lista de bloqueio ---------------- */

const soDigitos = (t) => String(t || '').replace(/\D/g, '');

export const bloqueadosWhatsapp = () => cfg().bloqueadosWa || [];
export const bloqueadosEmail = () => cfg().bloqueadosEmail || [];

/** Número bloqueado? Compara só os dígitos e tolera o 9º dígito/DDI. */
export function numeroBloqueado(numero) {
  const n = soDigitos(numero);
  if (!n) return false;
  return bloqueadosWhatsapp().some((b) => { const x = soDigitos(b.numero); return x && (x === n || (n.endsWith(x.slice(-8)) && x.endsWith(n.slice(-8)))); });
}

export function remetenteBloqueado(email) {
  const e = String(email || '').toLowerCase().trim();
  return !!e && bloqueadosEmail().some((b) => b.email === e);
}

/** Bloqueia/desbloqueia o contato do WhatsApp. `noWhatsapp` é a função
    da integração (blockContact) — tolera falha e mantém o bloqueio local. */
export async function bloquearNumero(ch, bloquear, noWhatsapp) {
  const numero = soDigitos(ch.telefone);
  if (!numero) return { erro: 'Essa conversa não tem telefone.' };
  const lista = bloqueadosWhatsapp().filter((b) => soDigitos(b.numero) !== numero);
  salvar({ bloqueadosWa: bloquear ? [{ numero, nome: ch.contato || '', quando: new Date().toISOString() }, ...lista] : lista });
  let r = { ok: false, motivo: 'WhatsApp não conectado' };
  try { if (noWhatsapp) r = await noWhatsapp(numero, bloquear); } catch (e) { r = { ok: false, motivo: e?.message || String(e) }; }
  registrar({ categoria: 'seguranca', acao: bloquear ? 'bloqueou' : 'desbloqueou', colecao: 'chamados', texto: `${bloquear ? 'bloqueou' : 'desbloqueou'} o contato ${ch.contato || numero} (WhatsApp)${bloquear && !r.ok ? ' — só no app' : ''}` });
  return r;
}

export function bloquearRemetente(email, bloquear = true) {
  const e = String(email || '').toLowerCase().trim();
  if (!e) return;
  const lista = bloqueadosEmail().filter((b) => b.email !== e);
  salvar({ bloqueadosEmail: bloquear ? [{ email: e, quando: new Date().toISOString() }, ...lista] : lista });
  registrar({ categoria: 'seguranca', acao: bloquear ? 'bloqueou' : 'desbloqueou', colecao: 'emails', texto: `${bloquear ? 'bloqueou' : 'desbloqueou'} o remetente ${e}` });
}

/* ---------------- regras de e-mail (EmailRulesModal) ---------------- */

export const regrasEmail = () => cfg().regrasEmail || [];

export function salvarRegrasEmail(regras) { salvar({ regrasEmail: regras }); }

/** Primeira regra que casa com o e-mail: remetente ou assunto contém o texto. */
export function regraDoEmail(e) {
  return regrasEmail().find((r) => {
    const onde = r.campo === 'assunto' ? (e.assunto || '') : `${e.de || ''} ${e.de_nome || ''}`;
    return r.contem && onde.toLowerCase().includes(r.contem.toLowerCase());
  }) || null;
}

/** O que a regra aplica (só classifica — não move): responsável, prioridade, etiqueta. */
export function classificacaoDaRegra(r) {
  if (!r) return {};
  return {
    ...(r.responsavel_id ? { responsavel_id: r.responsavel_id } : {}),
    ...(r.prioridade ? { prioridade: r.prioridade } : {}),
    ...(r.tag ? { tags: [r.tag] } : {}),
    regra_id: r.id,
  };
}

/* ---------------- pastas próprias da caixa ---------------- */

export const pastasEmail = () => cfg().pastasEmail || [];
export function criarPastaEmail(nome) {
  const n = String(nome || '').trim();
  if (!n) return { erro: 'Dê um nome para a pasta.' };
  if (pastasEmail().some((p) => p.toLowerCase() === n.toLowerCase())) return { erro: 'Já existe uma pasta com esse nome.' };
  salvar({ pastasEmail: [...pastasEmail(), n] });
  registrar({ categoria: 'comunicacao', acao: 'criou', colecao: 'emails', texto: `criou a pasta de e-mail ${n}` });
  return { nome: n };
}

/* ---------------- assinatura do e-mail ---------------- */

/** Assinatura do atendente ({nome} = quem responde) ou a das automáticas. */
export function assinaturaEmail({ auto = false } = {}) {
  const s = cfg();
  const bruto = auto ? (s.assinaturaAuto || '') : (s.assinaturaEmail || '');
  return bruto.replace(/\{\s*nome\s*\}|\[\s*nome( do usu[aá]rio)?\s*\]|\{\s*respons[aá]vel\s*\}/gi, CURRENT_USER.nome || '').trim();
}

/** Corpo com a assinatura no rodapé (sem repetir se já estiver lá). */
export function comAssinatura(texto, opts) {
  const sig = assinaturaEmail(opts);
  const corpo = String(texto || '').trim();
  return sig && !corpo.includes(sig) ? `${corpo}\n\n${sig}` : corpo;
}

export function salvarAssinaturas({ assinaturaEmail: a, assinaturaAuto: b }) { salvar({ assinaturaEmail: a, assinaturaAuto: b }); }

/* ---------------- @menções ---------------- */

/** @nome numa mensagem ou nota avisa o colega citado (original: addTicketMsg). */
export function avisarMencoes(ch, texto) {
  const citados = new Set();
  String(texto || '').replace(/@([\wÀ-ú.]{2,})/g, (_, tok) => {
    const t = tok.toLowerCase();
    const c = store.list('colaboradores').find((x) => { const nm = String(x.nome || '').toLowerCase(); return nm.split(' ')[0] === t || nm.replace(/\s/g, '').includes(t); });
    if (c && c.id !== CURRENT_USER.colaborador_id) citados.add(c.id);
    return _;
  });
  citados.forEach((id) => store.notificar({
    titulo: `${CURRENT_USER.nome.split(' ')[0]} citou ${nomeColaborador(id).split(' ')[0]} no chamado ${ch.codigo}`,
    detalhe: String(texto).slice(0, 80), categoria: 'Atendimento', rota: `atendimento/${ch.id}`,
  }));
  if (citados.size) avisarNoCelular({ para: [...citados], categoria: 'conversas', titulo: `${CURRENT_USER.nome.split(' ')[0]} citou você no chamado ${ch.codigo}`, corpo: String(texto).slice(0, 160), rota: `atendimento/${ch.id}`, tag: `ch:${ch.id}` });
  return citados.size;
}

/** Carimbo de "agora" no formato dos chamados. */
export const agoraBR = () => `${hojeBR()} ${horaAgora()}`;
