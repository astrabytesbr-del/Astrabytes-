import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mail, Inbox, Reply, ShieldAlert, Archive, MessagesSquare, PenLine, RefreshCw, MailX, Forward, UserPlus,
  Link2, CircleCheck, RotateCcw, Trash2, Paperclip, Save, Star, Printer, FolderInput, FolderPlus, AlarmClock,
  Ban, Filter, FileText, Send, CalendarX, Copy, ReplyAll, ListChecks, Search, MailCheck, SlidersHorizontal, Plus, MessageSquareQuote,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcSpacer, NcButton, NcList, NcRow, NcAvatar, NcChip,
  NcTag, NcEmpty, NcSection, NcDock, NcModal, NcSelect,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcEmail, NcData, NcHora, NcSegmentado, NcSwitch } from '../../neo/NcFields.jsx';
import { ModalRespostaPronta } from './RespostaPronta.jsx';
import { NcMore } from '../../neo/NcMore.jsx';
import { useComposicao } from '../../neo/composicao.jsx';
import { NcAnexo } from '../../neo/NcFiles.jsx';
import { useCollection, useSettings, store, iniciaisDe, nomeCliente, nomeColaborador, CURRENT_USER, registrar } from '../../dados/store.js';
import { horaAgora, hojeBR, quando, chaveBR, lerBR, paraBR } from '../../dados/datas.js';
import { opColaboradores } from '../../app/opcoes.js';
import { flagEmail, searchEmails } from '../../integracoes/mailbridge.js';
import { enviarComCopia } from './agenda.js';
import { iniciarAutomacoes } from './automacoes.js';
import {
  regrasEmail, salvarRegrasEmail, criarPastaEmail,
  bloquearRemetente, bloqueadosEmail, comAssinatura, assinaturaEmail, salvarAssinaturas,
} from './expediente.js';
import { PRIO } from './chamado.js';
import { quemNoChamado } from '../../integracoes/sincronia.js';
import { fechado, reabrir } from './chamado.js';
import { ModalFinalizar } from './ModaisChamado.jsx';
import {
  mailReady, useConexoes, marcarLido, moverEmail, emailViraChamado, sincronizarEmails,
} from '../../integracoes/sincronia.js';
import { SinalEmail, AnexosDoEmail } from '../../integracoes/Conexoes.jsx';
import { qtd } from '../../dados/texto.js';

/* Caixa de e-mail do suporte — a visão "carta" da caixa. A
   conversa com o cliente mora em Conversas: lá cada e-mail do
   fio vira uma bolha. Aqui fica a caixa crua (spam, arquivo,
   enviados) e o que não abriu conversa sozinho (antigo ou
   remetente automático) pode virar conversa à mão.

   Caixa de e-mail do suporte. Com o email-bridge no ar (IMAP/SMTP),
   a caixa é a de verdade: chega por IDLE + SSE, sai por SMTP no
   mesmo fio, lido/spam/arquivo refletem no servidor. Sem ele, a
   caixa é a do store (semente). Responder mantém a conversa e,
   se o e-mail virou chamado, a resposta entra no chamado. */

/* As pastas do MAIL_FOLDERS do RainByte. São muitas para abas:
   viram um seletor na barra (como o TelaRegistros faz acima de 5). */
const ehRA = (e) => /reclameaqui|hugme/i.test(e.de || '') || /reclame\s*aqui/i.test(e.assunto || '');
const chamadoDe = (e) => (e.chamado_id ? store.get('chamados', e.chamado_id) : null);
/* E-mail movido para uma pasta própria sai da entrada e só aparece lá
   (original: email_meta.folder). */
const naEntrada = (e) => e.pasta === 'entrada' && !e.pasta_local;
const PASTAS = [
  { id: 'entrada', label: 'Entrada', filtro: naEntrada },
  { id: 'naolidos', label: 'Não lidos', filtro: (e) => naEntrada(e) && !e.lido },
  { id: 'lidos', label: 'Lidos', filtro: (e) => naEntrada(e) && e.lido },
  { id: 'respondidos', label: 'Respondidos', filtro: (e) => naEntrada(e) && e.respondido },
  { id: 'naorespondidos', label: 'Não respondidos', filtro: (e) => naEntrada(e) && !e.respondido },
  { id: 'enviados', label: 'Enviados', filtro: (e) => e.pasta === 'enviados' },
  { id: 'agendados', label: 'Agendados', filtro: (e) => e.pasta === 'agendados' },
  { id: 'rascunhos', label: 'Rascunhos', filtro: (e) => e.pasta === 'rascunhos' },
  { id: 'arquivo', label: 'Arquivados', filtro: (e) => e.pasta === 'arquivo' },
  { id: 'adiados', label: 'Adiados', filtro: (e) => !!e.adiado_ate },
  { id: 'reclameaqui', label: 'Reclame Aqui', filtro: (e) => naEntrada(e) && ehRA(e) },
  { id: 'spam', label: 'Spam', filtro: (e) => e.pasta === 'spam' },
  { id: 'lixeira', label: 'Lixeira', filtro: (e) => e.pasta === 'lixeira' },
  { id: 'encerrados', label: 'Encerrados', filtro: (e) => { const ch = chamadoDe(e); return !!ch && fechado(ch); } },
];
const filtroPasta = Object.fromEntries(PASTAS.map((p) => [p.id, p.filtro]));
const filtroDe = (id) => (id.startsWith('local:') ? (e) => e.pasta_local === id.slice(6) : filtroPasta[id] || (() => false));
const rotuloPasta = (id) => (id.startsWith('local:') ? id.slice(6) : PASTAS.find((p) => p.id === id)?.label || id);
const NOVO = { para: '', cc: '', bcc: '', assunto: '', corpo: '', anexos: [], rascunho_id: null, comCopia: false, agendarDia: '', agendarHora: '' };

/* Recortes da lista (o original: status · responsável · cliente). */
const MOSTRAR = [
  { value: '', label: 'Tudo' },
  { value: 'naolidos', label: 'Não lidos' },
  { value: 'lidos', label: 'Lidos' },
  { value: 'respondidos', label: 'Respondidos' },
  { value: 'favoritos', label: 'Favoritos' },
  { value: 'meus', label: 'Comigo' },
  { value: 'alta', label: 'Urgência alta' },
  { value: 'comchamado', label: 'Com chamado' },
  { value: 'semchamado', label: 'Sem chamado' },
];
const ORDEM = [
  { value: 'data', label: 'Mais novos primeiro' },
  { value: 'data-asc', label: 'Mais antigos primeiro' },
  { value: 'remetente', label: 'Por remetente' },
  { value: 'naolidos', label: 'Não lidos primeiro' },
];
const ADIAR = [
  { id: 'adiar1', nome: 'Adiar 1 hora', horas: 1 },
  { id: 'adiar3', nome: 'Adiar 3 horas', horas: 3 },
  { id: 'adiar16', nome: 'Adiar até amanhã', horas: 16 },
];
/* Pasta → caixa do servidor, para a busca no servidor (original: BOX_OF). */
const CAIXA_DA_PASTA = { enviados: 'sent', spam: 'spam', arquivo: 'archive', lixeira: 'trash' };
const normAssunto = (x) => String(x || '').replace(/^((re|res|enc|fwd?|fw|rv|tr)\s*:\s*)+/i, '').trim().toLowerCase();
const RESPOSTA_VAZIA = { texto: '', cc: '', comCopia: false, anexos: [] };

/* Resultado da busca no servidor: só leitura (não está no store). */
function daBusca(m) {
  const d = m.date ? new Date(m.date) : new Date();
  return {
    id: `busca:${m.box || ''}:${m.uid || m.id}`, busca: true, origem: 'imap', pasta: 'busca', msg_id: m.id, uid: m.uid, box: m.box,
    de: m.from || '', de_nome: m.fromName || m.from || '', para: m.to || '', assunto: m.subject || '(sem assunto)',
    corpo: String(m.text || ''), data: d.toLocaleDateString('pt-BR'), hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    em: d.getTime(), lido: !!m.seen, respondido: !!m.answered, favorito: !!m.flagged,
    anexos: (m.attachments || []).map((a) => ({ index: a.index, nome: a.filename, tipo: a.contentType, tamanho: a.size, uid: m.uid, box: m.box })),
  };
}

const escapar = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const LIMITE_ANEXO = 10 * 1024 * 1024;

function lerArquivo(f) {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok({ filename: f.name, contentType: f.type || 'application/octet-stream', contentBase64: String(r.result).split(',')[1] || '', size: f.size });
    r.onerror = falha;
    r.readAsDataURL(f);
  });
}
const chaveEmail = (e) => e.em || Number(chaveBR(e.data) + String(e.hora).replace(':', ''));

const clienteDoEmail = (email) => store.list('clientes').find((c) => c.email && c.email.toLowerCase() === String(email).toLowerCase());

export default function Emails({ nav, onAviso, onIr, canal, param }) {
  const todos = useCollection('emails');
  // Com o bridge, só a caixa real (a semente some); sem ele, a do store.
  // Rascunhos e agendados são locais nos dois modos.
  const emails = useMemo(() => (mailReady ? todos.filter((e) => e.origem === 'imap' || e.pasta === 'rascunhos' || e.pasta === 'agendados') : todos), [todos]);
  const chamados = useCollection('chamados');
  const clientes = useCollection('clientes');
  const colaboradores = useCollection('colaboradores');
  const modelos = useCollection('cadastros').filter((c) => c.tipo === 'resposta_pronta' || c.tipo === 'modelo_email');
  const { mail, conta } = useConexoes();
  const remetente = conta || 'suporte@rainbyte.com.br';
  const [enviando, setEnviando] = useState(false);
  const [pasta, setPasta] = useState('entrada');
  const [termo, setTermo] = useState('');
  const [aberto, setAberto] = useState(param || null);
  const [resposta, setResposta] = useState(RESPOSTA_VAZIA);
  const [escrevendo, setEscrevendo] = useState(false);
  const [novo, setNovo] = useState(NOVO);
  const [vincular, setVincular] = useState(null);
  const [alvoChamado, setAlvoChamado] = useState('');
  const [finalizando, setFinalizando] = useState(null);
  const [mostrar, setMostrar] = useState('');
  const [ordem, setOrdem] = useState('data');
  const [painel, setPainel] = useState(null);   // 'regras' | 'modelos' | 'bloqueados' | 'pasta'
  const [movendo, setMovendo] = useState(null);   // e-mail a mover para uma pasta própria
  const [tentouEnviar, setTentouEnviar] = useState(false);
  const [fResp, setFResp] = useState('');        // original: filtro por responsável
  const [fCliente, setFCliente] = useState('');  // original: filtro por cliente
  const [agruparFio, setAgruparFio] = useState(false);
  const [marcando, setMarcando] = useState(false);   // seleção para ação em massa
  const [marcados, setMarcados] = useState([]);
  const [srv, setSrv] = useState(null);               // busca no servidor: { escopo, itens }
  const [buscando, setBuscando] = useState(false);
  const [filtrando, setFiltrando] = useState(false);       // folha "Filtrar e ordenar"
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const { estreita } = useComposicao();
  const anexoResp = useRef(null);
  const cfgSuporte = useSettings()[0].suporte || {};
  const pastasProprias = cfgSuporte.pastasEmail || [];
  const arquivo = useRef(null);

  const lista = useMemo(() => emails
    .filter(filtroDe(pasta))
    .filter((e) => !termo || `${e.assunto} ${e.de_nome} ${e.de} ${e.para || ''} ${e.corpo}`.toLowerCase().includes(termo.toLowerCase()))
    .filter((e) => !mostrar
      || (mostrar === 'naolidos' && !e.lido)
      || (mostrar === 'lidos' && e.lido)
      || (mostrar === 'respondidos' && e.respondido)
      || (mostrar === 'favoritos' && e.favorito)
      || (mostrar === 'meus' && e.responsavel_id === CURRENT_USER.colaborador_id)
      || (mostrar === 'alta' && e.prioridade === 'alta')
      || (mostrar === 'comchamado' && !!e.chamado_id)
      || (mostrar === 'semchamado' && !e.chamado_id))
    .filter((e) => !fResp || e.responsavel_id === fResp)
    .filter((e) => !fCliente || clienteDoEmail(e.pasta === 'enviados' ? e.para : e.de)?.id === fCliente)
    .sort((a, b) => {
      if (ordem === 'remetente') return String(a.de_nome || a.de || '').localeCompare(String(b.de_nome || b.de || ''));
      if (ordem === 'naolidos') return Number(!!a.lido) - Number(!!b.lido) || chaveEmail(b) - chaveEmail(a);
      if (ordem === 'data-asc') return chaveEmail(a) - chaveEmail(b);
      return chaveEmail(b) - chaveEmail(a);
    }), [emails, pasta, termo, mostrar, ordem, fResp, fCliente]);

  /* "Agrupar": um item por conversa (mesmo assunto), o mais novo na frente. */
  const exibidos = useMemo(() => {
    const base = srv ? srv.itens : lista;
    if (!agruparFio) return base.map((e) => ({ e, n: 1 }));
    const grupos = new Map();
    base.forEach((e) => { const k = normAssunto(e.assunto) || e.id; grupos.set(k, [...(grupos.get(k) || []), e]); });
    return [...grupos.values()].map((g) => ({ e: g[0], n: g.length }));
  }, [lista, srv, agruparFio]);
  const opResp = [...new Set(emails.map((e) => e.responsavel_id).filter(Boolean))].map((id) => ({ value: id, label: nomeColaborador(id) }));
  const opCli = [...new Map(emails.map((e) => clienteDoEmail(e.pasta === 'enviados' ? e.para : e.de)).filter(Boolean).map((c) => [c.id, c])).values()].map((c) => ({ value: c.id, label: c.nome }));

  const email = emails.find((e) => e.id === aberto) || srv?.itens.find((e) => e.id === aberto) || null;
  const naoLidos = emails.filter((e) => naEntrada(e) && !e.lido).length;
  const cliente = email ? clienteDoEmail(email.pasta === 'enviados' ? email.para : email.de) : null;
  const chamadoDoEmail = email ? chamadoDe(email) : null;
  const contaPasta = (id) => emails.filter(filtroDe(id)).length;
  const opPastas = [
    ...PASTAS.map((p) => ({ value: p.id, label: `${p.label} (${contaPasta(p.id)})` })),
    ...pastasProprias.map((n) => ({ value: `local:${n}`, label: `${n} (${contaPasta(`local:${n}`)})` })),
  ];

  /* Regras automáticas (classificam o que chega na entrada), agendados que
     saem na hora e adiados que voltam: automacoes.js, uma aba só, no app
     inteiro depois que alguém abre o suporte (PATCH em main.jsx no relatório). */
  useEffect(() => { iniciarAutomacoes(); }, []);
  useEffect(() => { setMarcados([]); setSrv(null); }, [pasta]);
  const contatos = [
    ...clientes.filter((c) => c.email).map((c) => ({ value: c.email, label: `${c.nome} · cliente` })),
    ...colaboradores.filter((c) => c.email).map((c) => ({ value: c.email, label: `${c.nome} · ${c.dept || 'equipe'}` })),
  ];

  function abrir(e) {
    if (e.pasta === 'rascunhos') { setNovo({ ...NOVO, para: e.para || '', cc: e.cc || '', bcc: e.bcc || '', comCopia: !!(e.cc || e.bcc), assunto: e.assunto || '', corpo: e.corpo || '', rascunho_id: e.id }); setTentouEnviar(false); setEscrevendo(true); return; }
    if (marcando && !e.busca) { setMarcados((m) => (m.includes(e.id) ? m.filter((x) => x !== e.id) : [...m, e.id])); return; }
    setAberto(e.id);
    setResposta(RESPOSTA_VAZIA);
    if (!e.lido && !e.busca) marcarLido(e);
  }

  /* Resposta no mesmo fio, com Cc ("Responder a todos") e anexos (original: enviarResposta). */
  async function responder(ev) {
    ev?.preventDefault?.();
    const t = resposta.texto.trim();
    if (!t || !email || enviando) return;
    setEnviando(true);
    try {
      const assunto = /^re:/i.test(email.assunto) ? email.assunto : `Re: ${email.assunto}`;
      const anexos = resposta.anexos.map(({ size, ...a }) => a);
      await enviarComCopia({ para: email.de, cc: resposta.comCopia ? resposta.cc.trim() : '', assunto, texto: comAssinatura(t), anexos, emResposta: email, chamadoId: email.chamado_id });
      store.update('emails', email.id, { respondido: true });
      if (email.chamado_id) {
        store.insert('falas', {
          chamado_id: email.chamado_id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto: t, hora: horaAgora(), em: Date.now(), envio: mailReady ? 'enviada' : 'local',
          ...(resposta.anexos.length ? { anexos: resposta.anexos.map((a, i) => ({ index: i, nome: a.filename, tipo: a.contentType, tamanho: a.size, local: true })) } : {}),
        });
        store.update('chamados', email.chamado_id, { status: 'andamento' });
      }
      registrar({ categoria: 'comunicacao', acao: 'respondeu', colecao: 'emails', texto: `respondeu o e-mail de ${email.de}` });
      setResposta(RESPOSTA_VAZIA);
      onAviso(email.chamado_id ? 'Resposta enviada e registrada no chamado.' : 'Resposta enviada.');
    } catch (err) {
      onAviso(`Não saiu: ${err.message}`);
    }
    setEnviando(false);
  }

  function virarChamado() {
    const ch = emailViraChamado(email);
    // A classificação do e-mail (regra ou atribuição) vai junto (original: novoChamadoDoEmail).
    const ra = ehRA(email);
    store.update('chamados', ch.id, {
      // Original (novoChamadoDoEmail): aberto já em atendimento, com o texto do e-mail como descrição.
      status: 'andamento',
      descricao: email.corpo || '',
      responsavel_id: email.responsavel_id || CURRENT_USER.colaborador_id,
      prioridade: email.prioridade || (ra ? 'alta' : ch.prioridade),
      categoria: ra ? 'Reclame Aqui' : (ch.categoria || 'Suporte'),
      tags: [...new Set([...(ra ? ['Reclame Aqui', 'SLA'] : ['Suporte', 'E-mail']), ...(email.tags || [])])],
    });
    onAviso(`Virou a conversa ${ch.codigo}.`);
    onIr(`atendimento/${ch.id}`);
  }

  async function mover(destino, aviso) {
    try {
      await moverEmail(email, destino);
      setAberto(null);
      onAviso(aviso);
    } catch (err) { onAviso(`O servidor recusou: ${err.message}`); }
  }

  /* ComposeEmailModal: Para e Mensagem obrigatórios; assunto vazio vira "(sem assunto)". */
  const agendarPara = () => {
    if (!novo.agendarDia) return null;
    const d = lerBR(novo.agendarDia);
    if (!d) return NaN;
    const [h, m] = String(novo.agendarHora || '08:00').split(':').map(Number);
    d.setHours(h || 0, m || 0, 0, 0);
    return d.getTime();
  };
  const quandoAgendado = agendarPara();
  const erroAgenda = novo.agendarDia && (Number.isNaN(quandoAgendado) || quandoAgendado <= Date.now()) ? 'Escolha uma data e hora no futuro.' : null;

  async function enviarNovo() {
    setTentouEnviar(true);
    if (!novo.para.trim() || !novo.corpo.trim()) { onAviso('Diga para quem e escreva a mensagem.'); return; }
    if (erroAgenda || enviando) return;
    const dados = { para: novo.para.trim(), cc: novo.cc.trim(), bcc: novo.bcc.trim(), assunto: novo.assunto.trim() || '(sem assunto)', texto: comAssinatura(novo.corpo), anexos: novo.anexos.map(({ size, ...a }) => a) };
    if (quandoAgendado) {
      const quandoTxt = new Date(quandoAgendado).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      store.insert('emails', { pasta: 'agendados', de: remetente, de_nome: 'Você', para: dados.para, cc: dados.cc, bcc: dados.bcc, assunto: dados.assunto, corpo: dados.texto, anexos_envio: dados.anexos, agendado_para: quandoAgendado, data: paraBR(new Date(quandoAgendado)), hora: novo.agendarHora || '08:00', em: quandoAgendado, lido: true, respondido: false });
      if (novo.rascunho_id) store.remove('emails', novo.rascunho_id);
      setEscrevendo(false);
      setNovo(NOVO);
      onAviso(`E-mail agendado para ${quandoTxt}.`);
      return;
    }
    setEnviando(true);
    try {
      await enviarComCopia(dados);
      registrar({ categoria: 'comunicacao', acao: 'enviou', colecao: 'emails', texto: `enviou um e-mail para ${dados.para}` });
      if (novo.rascunho_id) store.remove('emails', novo.rascunho_id);
      setEscrevendo(false);
      setNovo(NOVO);
      onAviso('E-mail enviado.');
    } catch (err) { onAviso(`Não saiu: ${err.message}`); }
    setEnviando(false);
  }

  function salvarRascunho() {
    if (!novo.para.trim() && !novo.assunto.trim() && !novo.corpo.trim()) { onAviso('Rascunho vazio — nada a salvar.'); return; }
    const dados = { pasta: 'rascunhos', de: remetente, de_nome: 'Você', para: novo.para.trim(), cc: novo.cc.trim(), bcc: novo.bcc.trim(), assunto: novo.assunto.trim() || '(sem assunto)', corpo: novo.corpo, data: hojeBR(), hora: horaAgora(), em: Date.now(), lido: true, respondido: false };
    if (novo.rascunho_id) store.update('emails', novo.rascunho_id, dados);
    else store.insert('emails', dados);
    setEscrevendo(false);
    setNovo(NOVO);
    onAviso('Rascunho salvo.');
  }

  async function anexar(ev) {
    const arquivos = [...(ev.target.files || [])];
    ev.target.value = '';
    const grandes = arquivos.filter((f) => f.size > LIMITE_ANEXO);
    if (grandes.length) onAviso(`${grandes.map((f) => f.name).join(', ')}: passa de 10 MB e ficou de fora.`);
    const lidos = await Promise.all(arquivos.filter((f) => f.size <= LIMITE_ANEXO).map(lerArquivo));
    setNovo((n) => ({ ...n, anexos: [...n.anexos, ...lidos] }));
  }

  function encaminhar() {
    const corpo = `\n\n----- Mensagem encaminhada -----\nDe: ${email.de_nome ? `${email.de_nome} ` : ''}<${email.de}>\nData: ${email.data} ${email.hora}\nAssunto: ${email.assunto || ''}\n\n${email.corpo || ''}`;
    setNovo({ ...NOVO, assunto: /^fwd:/i.test(email.assunto || '') ? email.assunto : `Fwd: ${email.assunto || ''}`, corpo });
    setEscrevendo(true);
  }

  /* "+ Cadastrar cliente": o remetente vira cliente com este e-mail. */
  function cadastrarCliente() {
    const c = store.insert('clientes', { nome: email.de_nome || email.de, email: email.de, contato: email.de_nome || '', cargo: '', documento: '', telefone: '', cidade: '', sistema: '', status: 'ativo', contrato_fim: null, obs: '' });
    onAviso(`${c.nome} cadastrado com este e-mail.`);
  }

  /* "⤴ Vincular a chamado": o e-mail entra como fala do cliente num chamado aberto. */
  function vincularAoChamado() {
    const ch = store.get('chamados', alvoChamado);
    if (!ch) return;
    store.insert('falas', { chamado_id: ch.id, de: 'deles', texto: email.corpo || '', hora: email.hora, em: email.em || Date.now(), msg_id: email.msg_id, assunto: email.assunto, ...(email.anexos?.length ? { anexos: email.anexos } : {}) });
    store.update('emails', email.id, { chamado_id: ch.id });
    store.update('chamados', ch.id, { nao_lidas: (ch.nao_lidas || 0) + 1, atualizado: `${hojeBR()} ${horaAgora()}` });
    setVincular(null);
    onAviso(`E-mail vinculado ao chamado ${ch.codigo}.`);
  }

  /* ---------- meta do e-mail (o IMAP não guarda) ---------- */
  function classificar(campos) {
    store.update('emails', email.id, campos);
  }

  function favoritar(e) {
    const favorito = !e.favorito;
    store.update('emails', e.id, { favorito });
    if (mailReady && e.origem === 'imap' && e.uid) flagEmail({ uid: e.uid, box: e.box, flagged: favorito }).catch(() => {});
  }

  async function adiar(e, horas, rotulo) {
    try {
      if (e.pasta === 'entrada') await moverEmail(e, 'archive');
      store.update('emails', e.id, { adiado_ate: Date.now() + horas * 36e5 });
      setAberto(null);
      onAviso(`E-mail adiado (${rotulo.toLowerCase().replace('adiar ', '')}). Ele volta para a entrada sozinho.`);
    } catch (err) { onAviso(`Não deu para adiar: ${err.message}`); }
  }

  async function bloquear(e) {
    bloquearRemetente(e.de);
    await mover('spam', `Remetente ${e.de} bloqueado — os próximos e-mails dele não abrem conversa.`);
  }

  /** Pasta própria (original: email_meta.folder). `alvo` é um e-mail ou uma lista. */
  function moverParaPasta(alvo, nome) {
    const lista = Array.isArray(alvo) ? alvo : [alvo];
    lista.forEach((e) => store.update('emails', e.id, { pasta_local: nome || null }));
    registrar({ categoria: 'comunicacao', acao: 'moveu', colecao: 'emails', texto: nome ? `moveu ${lista.length} e-mail(s) para a pasta ${nome}` : 'tirou um e-mail da pasta' });
    setMovendo(null);
    setAberto(null);
    setMarcados([]);
    onAviso(nome ? `${lista.length > 1 ? `${lista.length} e-mails movidos` : 'Movido'} para ${nome}.` : 'De volta à entrada.');
  }

  /* Ação em massa (original: bulkLido · bulkNaoLido · bulkMover). */
  async function emMassa(acao, rotulo) {
    const alvos = emails.filter((e) => marcados.includes(e.id));
    if (!alvos.length) { onAviso('Marque os e-mails primeiro.'); return; }
    for (const e of alvos) {
      try {
        if (acao === 'lido') marcarLido(e, true);
        else if (acao === 'naolido') marcarLido(e, false);
        else await moverEmail(e, acao);
      } catch { /* segue com os outros */ }
    }
    registrar({ categoria: acao === 'lido' || acao === 'naolido' ? 'leitura' : 'comunicacao', acao: 'em massa', colecao: 'emails', texto: `${rotulo} ${alvos.length} e-mail(s) de uma vez` });
    setMarcados([]);
    setAberto(null);
    onAviso(`${alvos.length} e-mail(s) ${rotulo}.`);
  }

  /* Busca no servidor (inclui o corpo): nesta pasta ou em todas. */
  async function buscarNoServidor(escopo) {
    if (!termo.trim()) { onAviso('Escreva o que procurar na busca.'); return; }
    setBuscando(true);
    try {
      const r = await searchEmails({ q: termo.trim(), scope: escopo, box: CAIXA_DA_PASTA[pasta] || 'INBOX' });
      const doStore = new Map(emails.filter((e) => e.msg_id).map((e) => [e.msg_id, e]));
      setSrv({ escopo, itens: r.map((m) => doStore.get(m.id) || daBusca(m)) });
      setAberto(null);
      onAviso(`${r.length} ${qtd(r.length, 'resultado', 'resultados')} no servidor.`);
    } catch (err) { onAviso(`A busca no servidor falhou: ${err.message}`); }
    setBuscando(false);
  }

  function responderTodos() {
    const meus = String(remetente).toLowerCase();
    const outros = String(email.para || '').split(/[,;]/).map((x) => x.trim()).filter((x) => x && !x.toLowerCase().includes(meus));
    setResposta((r) => ({ ...r, comCopia: true, cc: outros.join(', ') }));
  }

  async function anexarNaResposta(ev) {
    const arquivos = [...(ev.target.files || [])];
    ev.target.value = '';
    const grandes = arquivos.filter((f) => f.size > LIMITE_ANEXO);
    if (grandes.length) onAviso(`${grandes.map((f) => f.name).join(', ')}: passa de 10 MB e ficou de fora.`);
    const lidos = await Promise.all(arquivos.filter((f) => f.size <= LIMITE_ANEXO).map(lerArquivo));
    setResposta((r) => ({ ...r, anexos: [...r.anexos, ...lidos] }));
  }

  function modeloNaResposta(id) {
    const m = modelos.find((x) => x.id === id);
    if (!m) return;
    const nomeCli = (cliente?.nome || email.de_nome || '').split(' ')[0];
    const texto = String(m.texto || m.nome).replace(/\{\s*cliente\s*\}/gi, nomeCli).replace(/\{\s*nome\s*\}/gi, CURRENT_USER.nome.split(' ')[0]);
    setResposta((r) => ({ ...r, texto: `${r.texto ? `${r.texto}\n` : ''}${texto}` }));
  }

  function imprimir(e) {
    const w = window.open('', '_blank', 'width=820,height=920');
    if (!w) { onAviso('Permita janelas novas para imprimir ou salvar em PDF.'); return; }
    w.document.write(`<html><head><meta charset="utf-8"><title>${escapar(e.assunto || 'E-mail')}</title></head><body><h2>${escapar(e.assunto || '(sem assunto)')}</h2><p><b>De:</b> ${escapar(e.de_nome || '')} &lt;${escapar(e.de)}&gt;</p><p><b>Para:</b> ${escapar(e.para || '')}</p><p><b>Data:</b> ${escapar(`${e.data} ${e.hora}`)}</p><hr><div>${escapar(e.corpo).replace(/\n/g, '<br>')}</div></body></html>`);
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* janela fechada */ } }, 350);
    registrar({ categoria: 'exportacao', acao: 'imprimiu', colecao: 'emails', texto: `imprimiu o e-mail ${e.assunto || ''}` });
  }

  async function enviarAgendadoAgora(e) {
    try {
      await enviarComCopia({ para: e.para, cc: e.cc, bcc: e.bcc, assunto: e.assunto, texto: e.corpo, anexos: e.anexos_envio || [] });
      store.remove('emails', e.id);
      setAberto(null);
      onAviso(`Enviado para ${e.para}.`);
    } catch (err) { onAviso(`Não saiu: ${err.message}`); }
  }

  function inserirModelo(id) {
    const m = modelos.find((x) => x.id === id);
    if (!m) return;
    const cli = clienteDoEmail(novo.para.trim());
    const texto = String(m.texto || m.nome).replace(/\{\s*cliente\s*\}/gi, cli?.nome?.split(' ')[0] || '').replace(/\{\s*nome\s*\}/gi, CURRENT_USER.nome.split(' ')[0]);
    setNovo((n) => ({ ...n, corpo: `${n.corpo ? `${n.corpo}\n` : ''}${texto}` }));
  }

  const filtrosAtivos = [mostrar, ordem !== 'data', fResp, fCliente, agruparFio].filter(Boolean).length;

  /* A ação que o e-mail pede agora — uma só no cabeçalho. */
  const principal = !email ? null
    : email.pasta === 'agendados' ? { nome: 'Enviar agora', Icon: Send, onClick: () => enviarAgendadoAgora(email) }
      : email.chamado_id ? { nome: 'Ver na conversa', Icon: MessagesSquare, onClick: () => onIr(`atendimento/${email.chamado_id}`) }
        : email.pasta === 'entrada' ? { nome: 'Abrir conversa', Icon: MessagesSquare, onClick: virarChamado }
          : email.pasta === 'spam' ? { nome: 'Não é spam', Icon: Inbox, onClick: () => mover('inbox', 'De volta à entrada.') }
            : email.pasta === 'arquivo' ? { nome: 'Voltar à entrada', Icon: Inbox, onClick: () => mover('inbox', 'De volta à entrada.') }
              : email.pasta === 'lixeira' ? { nome: 'Restaurar', Icon: Inbox, onClick: () => mover('inbox', 'De volta à entrada.') }
                : null;
  const maisDoEmail = !email ? [] : [
    email.pasta === 'agendados' && { id: 'cancelar', nome: 'Cancelar agendamento', Icon: CalendarX, perigosa: true, onClick: () => { store.remove('emails', email.id); setAberto(null); onAviso('Agendamento cancelado.'); } },
    chamadoDoEmail && !fechado(chamadoDoEmail) && { id: 'finalizar', nome: 'Finalizar atendimento', Icon: CircleCheck, onClick: () => setFinalizando(chamadoDoEmail) },
    chamadoDoEmail && fechado(chamadoDoEmail) && { id: 'reabrir', nome: 'Reabrir atendimento', Icon: RotateCcw, onClick: () => { reabrir(chamadoDoEmail); onAviso(`Chamado ${chamadoDoEmail.codigo} reaberto.`); } },
    email.pasta === 'entrada' && !email.chamado_id && chamados.some((c) => !fechado(c)) && { id: 'vincular', nome: 'Vincular a um chamado', Icon: Link2, onClick: () => { setAlvoChamado(''); setVincular(email); } },
    !cliente && email.de && email.pasta !== 'enviados' && { id: 'cadastrar', nome: 'Cadastrar cliente', Icon: UserPlus, onClick: cadastrarCliente },
    email.pasta !== 'agendados' && { id: 'encaminhar', nome: 'Encaminhar', Icon: Forward, onClick: encaminhar },
    email.pasta !== 'agendados' && !email.busca && { id: 'favorito', nome: email.favorito ? 'Tirar dos favoritos' : 'Favoritar', Icon: Star, onClick: () => favoritar(email) },
    email.pasta === 'entrada' && email.lido && { id: 'naolido', nome: 'Marcar não lido', Icon: MailX, onClick: () => { marcarLido(email, false); setAberto(null); } },
    estreita && email.pasta === 'entrada' && { id: 'arquivar', nome: 'Arquivar', Icon: Archive, onClick: () => mover('archive', 'Arquivado.') },
    estreita && ['entrada', 'spam', 'arquivo'].includes(email.pasta) && { id: 'lixeira', nome: 'Mover para a lixeira', Icon: Trash2, onClick: () => mover('trash', 'Movido para a lixeira.') },
    email.pasta === 'entrada' && { id: 'spam', nome: 'É spam', Icon: ShieldAlert, onClick: () => mover('spam', 'Movido para o spam.') },
    email.pasta !== 'agendados' && !email.busca && { id: 'pasta', nome: email.pasta_local ? `Tirar da pasta ${email.pasta_local}` : 'Mover para uma pasta', Icon: FolderInput, onClick: () => (email.pasta_local ? moverParaPasta(email, null) : setMovendo(email)) },
    ...(['entrada', 'arquivo'].includes(email.pasta) ? ADIAR.map((a) => ({ id: a.id, nome: a.nome, Icon: AlarmClock, onClick: () => adiar(email, a.horas, a.nome) })) : []),
    email.pasta !== 'agendados' && { id: 'imprimir', nome: 'Imprimir ou salvar em PDF', Icon: Printer, onClick: () => imprimir(email) },
    email.pasta !== 'enviados' && email.pasta !== 'agendados' && email.de && !email.busca && { id: 'bloquear', nome: 'Bloquear o remetente', Icon: Ban, onClick: () => bloquear(email) },
  ].filter(Boolean);

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Caixa de e-mail" subtitle={naoLidos ? `${naoLidos} não lido(s) na entrada` : 'Tudo lido'} />
        <NcPanel
          flush
          toolbar={
            <>
              <NcSelect compacto label="Qual pasta?" value={pasta} onChange={(p) => { setPasta(p); setAberto(null); }} options={opPastas} />
              {/* Mostrar, ordenar, quem cuida, cliente e agrupar: numa folha só.
                  O chip diz quantos recortes estão valendo. */}
              <NcChip Icon={SlidersHorizontal} active={filtrosAtivos > 0} onClick={() => setFiltrando(true)}>{filtrosAtivos ? `Filtros (${filtrosAtivos})` : 'Filtros'}</NcChip>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar e-mails" label="Buscar e-mails" />
              {srv && <NcChip Icon={Search} active onClick={() => setSrv(null)}>{`No servidor: ${srv.itens.length} · voltar à pasta`}</NcChip>}
              {marcando && <NcChip Icon={ListChecks} active onClick={() => { setMarcando(false); setMarcados([]); }}>{`${marcados.length} ${qtd(marcados.length, 'marcado', 'marcados')} · sair`}</NcChip>}
              {marcando && (
                <NcMore
                  rotulo="os e-mails marcados"
                  acoes={[
                    { id: 'todos', nome: marcados.length === lista.length ? 'Desmarcar todos' : `Marcar todos desta lista (${lista.length})`, Icon: ListChecks, onClick: () => setMarcados(marcados.length === lista.length ? [] : lista.map((e) => e.id)) },
                    { id: 'lido', nome: 'Marcar como lido', Icon: MailCheck, onClick: () => emMassa('lido', 'marcado(s) como lido') },
                    { id: 'naolido', nome: 'Marcar como não lido', Icon: MailX, onClick: () => emMassa('naolido', 'marcado(s) como não lido') },
                    { id: 'pasta', nome: 'Mover para uma pasta', Icon: FolderInput, onClick: () => (marcados.length ? setMovendo(emails.filter((e) => marcados.includes(e.id))) : onAviso('Marque os e-mails primeiro.')) },
                    { id: 'arquivar', nome: 'Arquivar', Icon: Archive, onClick: () => emMassa('archive', 'arquivado(s)') },
                    { id: 'spam', nome: 'É spam', Icon: ShieldAlert, onClick: () => emMassa('spam', 'movido(s) para o spam') },
                    { id: 'lixeira', nome: 'Mover para a lixeira', Icon: Trash2, onClick: () => emMassa('trash', 'movido(s) para a lixeira') },
                  ]}
                />
              )}
              <NcSpacer />
              {mailReady && <SinalEmail />}
              <NcMore
                rotulo="a caixa de e-mail"
                acoes={[
                  mailReady && mail === 'open' && { id: 'sync', nome: 'Sincronizar agora', Icon: RefreshCw, onClick: () => sincronizarEmails({ todas: true }).then((n) => onAviso(n ? `${n} e-mail(s) novo(s).` : 'Caixa em dia.')) },
                  !marcando && { id: 'marcar', nome: 'Selecionar vários', Icon: ListChecks, onClick: () => { setMarcando(true); setMarcados([]); setAberto(null); } },
                  mailReady && { id: 'srv', nome: buscando ? 'Buscando no servidor…' : 'Buscar no servidor (esta pasta)', Icon: Search, onClick: () => buscarNoServidor('atual') },
                  mailReady && { id: 'srvtodas', nome: 'Buscar no servidor (todas as pastas)', Icon: Search, onClick: () => buscarNoServidor('todas') },
                  { id: 'pasta', nome: 'Nova pasta', Icon: FolderPlus, onClick: () => setPainel('pasta') },
                  { id: 'regras', nome: `Regras automáticas${regrasEmail().length ? ` (${regrasEmail().length})` : ''}`, Icon: Filter, onClick: () => setPainel('regras') },
                  { id: 'modelos', nome: 'Modelos e assinatura', Icon: FileText, onClick: () => setPainel('modelos') },
                  { id: 'bloqueados', nome: `Remetentes bloqueados${bloqueadosEmail().length ? ` (${bloqueadosEmail().length})` : ''}`, Icon: Ban, onClick: () => setPainel('bloqueados') },
                ].filter(Boolean)}
              />
            </>
          }
        >
          <NcSplit wide>
            <div className="nc-pane">
              {exibidos.length === 0 ? <NcEmpty Icon={srv ? Search : Inbox} title={srv ? 'Nada no servidor' : 'Nada nesta pasta'} /> : (
                <NcList>
                  {exibidos.map(({ e, n }) => (
                    <NcRow key={e.id} selected={marcando ? marcados.includes(e.id) : aberto === e.id} onClick={() => abrir(e)}>
                      <span className="nc-row-lead"><NcAvatar iniciais={iniciaisDe(e.pasta === 'enviados' ? e.para : e.de_nome)} size="sm" /></span>
                      <span className="nc-row-main">
                        <strong>{e.assunto}</strong>
                        <small>{e.pasta === 'enviados' ? `para ${e.para}` : e.de_nome} · {quando(e.data)} {e.hora}</small>
                      </span>
                      <span className="nc-row-side">
                        {marcando && marcados.includes(e.id) && <NcTag tone="blue">Marcado</NcTag>}
                        {n > 1 && <NcTag tone="gray">{`${n} na conversa`}</NcTag>}
                        {e.favorito && <NcTag tone="gold">Favorito</NcTag>}
                        {e.pasta === 'agendados' && <NcTag tone={e.agendado_falhou ? 'coral' : 'purple'}>{e.agendado_falhou ? 'Não saiu' : 'Agendado'}</NcTag>}
                        {e.prioridade === 'alta' && <NcTag tone="coral">Urgente</NcTag>}
                        {!e.lido && <NcTag tone="blue" dot>Novo</NcTag>}
                        {ehRA(e) && <NcTag tone="coral">Reclame Aqui</NcTag>}
                        {e.respondido && <NcTag tone="green">Respondido</NcTag>}
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </div>
            {email ? (
              <div className="nc-chat">
                <div className="nc-chat-head">
                  <NcAvatar iniciais={iniciaisDe(email.de_nome)} />
                  <span className="nc-row-main">
                    <strong>{email.assunto}</strong>
                    <small>{email.pasta === 'enviados' ? `para ${email.para}` : `${email.de_nome} <${email.de}>`} · {email.data} {email.hora}</small>
                  </span>
                  {/* Uma ação principal (a que o contexto pede), arquivar e
                      lixeira à mão; o resto no ⋮. */}
                  <span className="nc-chat-acoes">
                    {principal && <NcButton size="sm" Icon={principal.Icon} aria-label={principal.nome} onClick={principal.onClick}><span className="nc-rotulo-longo">{principal.nome}</span></NcButton>}
                    {!estreita && email.pasta === 'entrada' && <NcButton size="sm" variant="quiet" Icon={Archive} aria-label="Arquivar" title="Arquivar" onClick={() => mover('archive', 'Arquivado.')} />}
                    {!estreita && ['entrada', 'spam', 'arquivo'].includes(email.pasta) && <NcButton title="Mover para a lixeira" size="sm" variant="quiet" Icon={Trash2} aria-label="Mover para a lixeira" onClick={() => mover('trash', 'Movido para a lixeira.')} />}
                    {maisDoEmail.length > 0 && <NcMore rotulo="o e-mail" acoes={maisDoEmail} />}
                  </span>
                </div>
                <div className="nc-chat-body">
                  {email.busca && <NcTag tone="purple">Resultado da busca no servidor — só leitura</NcTag>}
                  {/* Quem cuida, cliente, chamado, cópias: uma linha de dados,
                      não um formulário — o e-mail é o que se lê aqui. */}
                  <div className="nc-meta-linha">
                    {email.pasta === 'entrada' && (
                      <>
                        <span className="nc-meta-item"><small>Quem cuida</small><NcSelect compacto label="Responsável" value={email.responsavel_id || ''} onChange={(v) => classificar({ responsavel_id: v || null })} options={opColaboradores('Ninguém ainda')} /></span>
                        <span className="nc-meta-item"><small>Urgência</small><NcSelect compacto label="Urgência" value={email.prioridade || ''} onChange={(v) => classificar({ prioridade: v })} options={[{ value: '', label: 'Sem urgência' }, ...Object.entries(PRIO).map(([value, [label]]) => ({ value, label }))]} /></span>
                      </>
                    )}
                    {cliente && <span className="nc-meta-item"><small>Cliente</small><button type="button" className="nc-link" onClick={() => onIr(`clientes/${cliente.id}`)}>{nomeCliente(cliente.id)}</button></span>}
                    {chamadoDoEmail && <span className="nc-meta-item"><small>Chamado</small><button type="button" className="nc-link" onClick={() => onIr(`chamados/${chamadoDoEmail.id}`)}>{`${chamadoDoEmail.codigo} · ${fechado(chamadoDoEmail) ? 'encerrado' : 'aberto'}`}</button></span>}
                    {email.pasta === 'agendados' && <span className="nc-meta-item"><small>Sai em</small>{new Date(email.agendado_para).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>}
                    {email.agendado_falhou && <span className="nc-meta-item"><small>Não saiu</small>{email.erro || 'o servidor recusou'}</span>}
                    {email.cc && <span className="nc-meta-item"><small>Com cópia</small>{email.cc}</span>}
                    {email.bcc && <span className="nc-meta-item"><small>Cópia oculta</small>{email.bcc}</span>}
                    {(email.tags || []).length > 0 && <span className="nc-meta-item"><small>Etiquetas</small>{email.tags.join(', ')}</span>}
                    {email.regra_id && <NcTag tone="gray">Classificado por regra</NcTag>}
                    {email.favorito && <NcTag tone="gold">Favorito</NcTag>}
                  </div>
                  <AnexosDoEmail email={email} onAviso={onAviso} />
                  <p className="nc-leitura">{email.corpo}</p>
                </div>
                {/* Resposta (original: mbx-reply). Uma linha: "+" (responder a
                    todos, anexar, resposta pronta), o texto e Responder. */}
                {email.pasta === 'entrada' && (
                  <div className="nc-composer coluna">
                    {resposta.comCopia && (
                      <NcTexto label="Com cópia (Cc)" value={resposta.cc} onChange={(v) => setResposta((r) => ({ ...r, cc: v }))} placeholder="Separe por vírgula" opcional />
                    )}
                    {resposta.anexos.map((a, i) => (
                      <NcAnexo key={`${a.filename}${i}`} nome={a.filename} tamanho={a.size} estado="selecionado" onRemover={() => setResposta((r) => ({ ...r, anexos: r.anexos.filter((_, j) => j !== i) }))} />
                    ))}
                    {mailReady && <input ref={anexoResp} type="file" multiple hidden onChange={anexarNaResposta} aria-hidden="true" tabIndex={-1} />}
                    <div className="nc-composer-linha">
                      <NcMore
                        acima
                        grande
                        Icone={Plus}
                        rotulo="a resposta"
                        nomeBotao="Mais opções da resposta"
                        acoes={[
                          !resposta.comCopia && { id: 'todos', nome: 'Responder a todos', Icon: ReplyAll, onClick: responderTodos },
                          mailReady && { id: 'anexar', nome: 'Anexar arquivo', Icon: Paperclip, onClick: () => anexoResp.current?.click() },
                          modelos.length > 0 && { id: 'modelo', nome: 'Inserir resposta pronta', Icon: MessageSquareQuote, onClick: () => setEscolhendoModelo(true) },
                        ].filter(Boolean)}
                      />
                      <label className="nc-compositor-texto">
                        <textarea
                          rows={Math.min(6, Math.max(1, resposta.texto.split('\n').length))}
                          value={resposta.texto}
                          disabled={enviando}
                          placeholder={enviando ? 'Enviando…' : estreita ? `Responder para ${String(email.de_nome || '').split(' ')[0]}` : `Responder para ${email.de_nome}${assinaturaEmail() ? ' — a assinatura entra sozinha' : ''}`}
                          aria-label="Escreva a resposta"
                          onChange={(ev) => setResposta((r) => ({ ...r, texto: ev.target.value }))}
                        />
                      </label>
                      <NcButton variant="solid" Icon={Reply} aria-label="Responder" onMouseDown={(e) => e.preventDefault()} onClick={responder} disabled={!resposta.texto.trim() || enviando}>
                        <span className="nc-rotulo-longo">{enviando ? 'Enviando…' : 'Responder'}</span>
                      </NcButton>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="nc-pane"><NcEmpty Icon={Mail} title="Escolha um e-mail">Ele abre aqui, com o campo de resposta.</NcEmpty></div>
            )}
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: Mail, title: `${rotuloPasta(pasta)} — ${lista.length}`, subtitle: `${naoLidos} não lido(s) · ${remetente}` }}
        action={{ Icon: PenLine, title: 'Escrever e-mail', subtitle: 'Mensagem nova', onClick: () => { setNovo(NOVO); setTentouEnviar(false); setEscrevendo(true); } }}
      />

      {escrevendo && (
        <NcModal title="Escrever e-mail" description={`Sai de ${remetente}${mailReady ? ' pelo SMTP.' : ' (modo local, não sai de verdade).'}${assinaturaEmail() ? ' Sua assinatura entra sozinha no fim.' : ''}`} fecharLabel="Cancelar" acaoLabel={enviando ? 'Enviando…' : quandoAgendado && !erroAgenda ? 'Agendar' : 'Enviar'} acaoDisabled={enviando} acao={enviarNovo} onClose={() => setEscrevendo(false)}>
          {contatos.length > 0 && (
            <NcSelect label="Escolher um contato" value="" onChange={(v) => v && setNovo({ ...novo, para: v })} options={[{ value: '', label: 'Clientes e equipe…' }, ...contatos]} />
          )}
          <NcEmail label="Para quem?" value={novo.para} onChange={(v) => setNovo({ ...novo, para: v })} autoFocus erro={tentouEnviar && !novo.para.trim() ? 'Diga para quem vai o e-mail.' : null} />
          {novo.comCopia ? (
            <div className="nc-form-row">
              <NcTexto label="Com cópia (Cc)" value={novo.cc} onChange={(v) => setNovo({ ...novo, cc: v })} placeholder="Separe por vírgula" opcional />
              <NcTexto label="Cópia oculta (Cco)" value={novo.bcc} onChange={(v) => setNovo({ ...novo, bcc: v })} placeholder="Não aparece para os outros" opcional />
            </div>
          ) : (
            <div className="nc-chips"><NcButton size="sm" variant="quiet" Icon={Copy} onClick={() => setNovo({ ...novo, comCopia: true })}>Cc / Cco</NcButton></div>
          )}
          <NcTexto label="Qual é o assunto?" value={novo.assunto} onChange={(v) => setNovo({ ...novo, assunto: v })} opcional />
          {modelos.length > 0 && (
            <NcSelect label="Inserir modelo" value="" onChange={inserirModelo} options={[{ value: '', label: 'Resposta pronta…' }, ...modelos.map((m) => ({ value: m.id, label: m.nome }))]} />
          )}
          <NcTextoLongo label="Mensagem" value={novo.corpo} onChange={(v) => setNovo({ ...novo, corpo: v })} erro={tentouEnviar && !novo.corpo.trim() ? 'Escreva a mensagem.' : null} />
          <div className="nc-form-row">
            <NcData label="Agendar para (opcional)" value={novo.agendarDia} onChange={(v) => setNovo({ ...novo, agendarDia: v })} politica="today-or-future" opcional erro={erroAgenda} ajuda="Vazio = enviar agora." />
            {novo.agendarDia && <NcHora label="Que horas?" value={novo.agendarHora || '08:00'} onChange={(v) => setNovo({ ...novo, agendarHora: v })} />}
          </div>
          {novo.anexos.map((a, i) => (
            <NcAnexo key={`${a.filename}${i}`} nome={a.filename} tamanho={a.size} estado="selecionado" onRemover={() => setNovo((n) => ({ ...n, anexos: n.anexos.filter((_, j) => j !== i) }))} />
          ))}
          <div className="nc-chips">
            <input ref={arquivo} type="file" multiple hidden onChange={anexar} aria-hidden="true" tabIndex={-1} />
            {mailReady && <NcButton size="sm" variant="quiet" Icon={Paperclip} onClick={() => arquivo.current?.click()}>Anexar</NcButton>}
            <NcButton size="sm" variant="quiet" Icon={Save} onClick={salvarRascunho}>Salvar rascunho</NcButton>
          </div>
        </NcModal>
      )}

      {vincular && (
        <NcModal
          title="Vincular a qual chamado?"
          description="O e-mail entra na conversa do chamado como mensagem do cliente."
          fecharLabel="Cancelar"
          acaoLabel="Vincular"
          acaoDisabled={!alvoChamado}
          acao={vincularAoChamado}
          onClose={() => setVincular(null)}
        >
          <NcSelect
            label="Chamados abertos"
            value={alvoChamado}
            onChange={setAlvoChamado}
            options={[{ value: '', label: 'Escolha o chamado' }, ...chamados.filter((c) => !fechado(c)).map((c) => ({ value: c.id, label: `${c.codigo} — ${quemNoChamado(c)} · ${c.assunto}` }))]}
          />
        </NcModal>
      )}

      {finalizando && <ModalFinalizar chamado={finalizando} onClose={() => setFinalizando(null)} onAviso={onAviso} />}
      {painel === 'regras' && <ModalRegras onClose={() => setPainel(null)} onAviso={onAviso} />}
      {painel === 'modelos' && <ModalModelos onClose={() => setPainel(null)} onAviso={onAviso} />}
      {painel === 'bloqueados' && <ModalBloqueados onClose={() => setPainel(null)} onAviso={onAviso} />}
      {painel === 'pasta' && <ModalNovaPasta onClose={() => setPainel(null)} onCriada={(n) => { setPasta(`local:${n}`); setAberto(null); onAviso(`Pasta "${n}" criada.`); }} />}
      {email && escolhendoModelo && (
        <ModalRespostaPronta opcoes={modelos.map((m) => ({ id: m.id, nome: m.nome, texto: m.texto }))} onEscolher={modeloNaResposta} onClose={() => setEscolhendoModelo(false)} />
      )}
      {filtrando && (
        <NcModal
          title="Filtrar e ordenar"
          description={`Vale para a pasta ${rotuloPasta(pasta)}.`}
          fecharLabel="Pronto"
          onClose={() => setFiltrando(false)}
        >
          <NcSelect label="Mostrar" value={mostrar} onChange={setMostrar} options={MOSTRAR} />
          <NcSelect label="Ordenar" value={ordem} onChange={setOrdem} options={ORDEM} />
          {opResp.length > 0 && <NcSelect label="Quem cuida" value={fResp} onChange={setFResp} options={[{ value: '', label: 'Todos' }, ...opResp]} />}
          {opCli.length > 0 && <NcSelect label="Cliente" value={fCliente} onChange={setFCliente} options={[{ value: '', label: 'Todos' }, ...opCli]} />}
          <NcSwitch label="Agrupar conversas" descricao="Um item por assunto, com o mais novo na frente." checked={agruparFio} onChange={() => setAgruparFio((v) => !v)} />
          {filtrosAtivos > 0 && (
            <div className="nc-chips"><NcButton size="sm" variant="quiet" Icon={RotateCcw} onClick={() => { setMostrar(''); setOrdem('data'); setFResp(''); setFCliente(''); setAgruparFio(false); }}>Limpar filtros</NcButton></div>
          )}
        </NcModal>
      )}
      {movendo && <ModalMoverPasta pastas={pastasProprias} onEscolher={(n) => moverParaPasta(movendo, n)} onClose={() => setMovendo(null)} />}
    </>
  );
}

/* ============ modais da caixa ============ */

const REGRA_VAZIA = { campo: 'remetente', contem: '', prioridade: '', responsavel_id: '', tag: '' };

/** EmailRulesModal — se o remetente/assunto contém um texto, classifica
    (responsável · urgência · etiqueta). Só classifica, não move. */
function ModalRegras({ onClose, onAviso }) {
  const cfg = useSettings()[0].suporte || {};
  const regras = cfg.regrasEmail || [];
  const [f, setF] = useState(REGRA_VAZIA);
  const [tentou, setTentou] = useState(false);
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  function incluir() {
    setTentou(true);
    if (!f.contem.trim()) return;
    salvarRegrasEmail([{ id: `rg${Date.now().toString(36)}`, ...f, contem: f.contem.trim(), tag: f.tag.trim() }, ...regras]);
    setF(REGRA_VAZIA);
    setTentou(false);
    onAviso('Regra incluída. Vale para o que está e para o que chegar na entrada.');
  }
  return (
    <NcModal title="Regras automáticas" description="Quando um e-mail chega e o remetente ou o assunto contém um texto, ele já entra classificado. Nada é movido." fecharLabel="Fechar" acaoLabel="Incluir regra" acao={incluir} onClose={onClose}>
      <NcSegmentado label="Onde procurar?" value={f.campo} onChange={muda('campo')} options={[{ value: 'remetente', label: 'No remetente' }, { value: 'assunto', label: 'No assunto' }]} />
      <NcTexto label="Contém o quê?" value={f.contem} onChange={muda('contem')} placeholder="Ex.: reclameaqui, nota fiscal, @clientex.com" erro={tentou && !f.contem.trim() ? 'Diga o texto que a regra procura.' : null} />
      <div className="nc-form-row">
        <NcSelect label="Quem cuida?" value={f.responsavel_id} onChange={muda('responsavel_id')} options={opColaboradores('Não mudar')} />
        <NcSelect label="Qual urgência?" value={f.prioridade} onChange={muda('prioridade')} options={[{ value: '', label: 'Não mudar' }, ...Object.entries(PRIO).map(([value, [label]]) => ({ value, label }))]} />
      </div>
      <NcTexto label="Etiqueta" value={f.tag} onChange={muda('tag')} placeholder="Ex.: VIP" opcional />
      {regras.length === 0 ? <NcEmpty Icon={Filter} title="Nenhuma regra ainda">Inclua a primeira acima.</NcEmpty> : (
        <NcList>
          {regras.map((r) => (
            <NcRow key={r.id} statica>
              <span className="nc-row-main">
                <strong>{`${r.campo === 'assunto' ? 'Assunto' : 'Remetente'} contém "${r.contem}"`}</strong>
                <small>{[r.responsavel_id && nomeColaborador(r.responsavel_id), r.prioridade && `urgência ${PRIO[r.prioridade]?.[0].toLowerCase()}`, r.tag && `etiqueta ${r.tag}`].filter(Boolean).join(' · ') || 'sem efeito definido'}</small>
              </span>
              <span className="nc-row-side"><NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => salvarRegrasEmail(regras.filter((x) => x.id !== r.id))}>Tirar</NcButton></span>
            </NcRow>
          ))}
        </NcList>
      )}
    </NcModal>
  );
}

/** EmailTemplatesModal — assinatura de quem responde, a das automáticas e os modelos. */
function ModalModelos({ onClose, onAviso }) {
  const cfg = store.settings().suporte || {};
  const modelos = useCollection('cadastros').filter((c) => c.tipo === 'modelo_email');
  const [sig, setSig] = useState(cfg.assinaturaEmail || '');
  const [sigAuto, setSigAuto] = useState(cfg.assinaturaAuto || '');
  const [nome, setNome] = useState('');
  const [texto, setTexto] = useState('');
  const [tentou, setTentou] = useState(false);
  function salvar() {
    salvarAssinaturas({ assinaturaEmail: sig.trim(), assinaturaAuto: sigAuto.trim() });
    onAviso('Assinaturas salvas — entram nos próximos e-mails.');
    onClose();
  }
  function incluir() {
    setTentou(true);
    if (!nome.trim() || !texto.trim()) return;
    store.insert('cadastros', { tipo: 'modelo_email', nome: nome.trim(), texto: texto.trim() });
    setNome(''); setTexto(''); setTentou(false);
  }
  return (
    <NcModal title="Modelos e assinatura" description="A assinatura entra sozinha no fim de cada e-mail que você manda." fecharLabel="Cancelar" acaoLabel="Salvar assinaturas" acao={salvar} onClose={onClose}>
      <NcTextoLongo label="Sua assinatura" value={sig} onChange={setSig} placeholder={'Ex.: Att., {nome}\nEquipe de Suporte RainByte'} ajuda="{nome} vira o nome de quem responde." />
      <NcTextoLongo label="Assinatura das mensagens automáticas" value={sigAuto} onChange={setSigAuto} placeholder="Ex.: Equipe de Suporte RainByte" ajuda="Usada só no que o sistema manda sozinho (fora do expediente). Use o nome da equipe, não o de uma pessoa." />
      <NcSection title="Modelos de resposta">
        <NcTexto label="Nome do modelo" value={nome} onChange={setNome} placeholder="Ex.: Boas-vindas" erro={tentou && !nome.trim() ? 'Dê um nome ao modelo.' : null} />
        <NcTextoLongo label="Texto do modelo" value={texto} onChange={setTexto} ajuda="Pode usar {cliente} e {nome}." erro={tentou && !texto.trim() ? 'Escreva o texto do modelo.' : null} />
        <div className="nc-chips"><NcButton size="sm" Icon={FileText} onClick={incluir}>Incluir modelo</NcButton></div>
        {modelos.length === 0 ? <NcEmpty Icon={FileText} title="Nenhum modelo ainda" /> : (
          <NcList>
            {modelos.map((m) => (
              <NcRow key={m.id} statica>
                <span className="nc-row-main"><strong>{m.nome}</strong><small>{String(m.texto || '').replace(/\s+/g, ' ')}</small></span>
                <span className="nc-row-side"><NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => store.remove('cadastros', m.id)}>Tirar</NcButton></span>
              </NcRow>
            ))}
          </NcList>
        )}
      </NcSection>
    </NcModal>
  );
}

/** Lista de remetentes bloqueados (o original: BLOQUEADOS). */
function ModalBloqueados({ onClose, onAviso }) {
  const cfg = useSettings()[0].suporte || {};
  const lista = cfg.bloqueadosEmail || [];
  return (
    <NcModal title="Remetentes bloqueados" description="E-mails destes endereços vão para o spam e não abrem conversa." fecharLabel="Fechar" onClose={onClose}>
      {lista.length === 0 ? <NcEmpty Icon={Ban} title="Ninguém bloqueado">Bloqueie pelo menu do e-mail.</NcEmpty> : (
        <NcList>
          {lista.map((b) => (
            <NcRow key={b.email} statica>
              <span className="nc-row-main"><strong>{b.email}</strong><small>{b.quando ? `desde ${new Date(b.quando).toLocaleDateString('pt-BR')}` : ''}</small></span>
              <span className="nc-row-side"><NcButton size="sm" variant="quiet" Icon={RotateCcw} onClick={() => { bloquearRemetente(b.email, false); onAviso(`${b.email} desbloqueado.`); }}>Desbloquear</NcButton></span>
            </NcRow>
          ))}
        </NcList>
      )}
    </NcModal>
  );
}

/** NovaPastaModal — nome obrigatório e sem repetir. */
function ModalNovaPasta({ onClose, onCriada }) {
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState(null);
  function criar() {
    const r = criarPastaEmail(nome);
    if (r.erro) { setErro(r.erro); return; }
    onCriada(r.nome);
    onClose();
  }
  return (
    <NcModal title="Nova pasta de e-mail" description="A pasta fica salva e aparece no seletor de pastas. Mova e-mails para ela pelo menu do e-mail." fecharLabel="Cancelar" acaoLabel="Criar pasta" acao={criar} onClose={onClose}>
      <NcTexto label="Qual o nome da pasta?" value={nome} onChange={(v) => { setNome(v); setErro(null); }} placeholder="Ex.: Financeiro, Contratos, VIP" autoFocus erro={erro} />
    </NcModal>
  );
}

/** MoverPastaModal — escolher uma pasta ou criar e mover de uma vez. */
function ModalMoverPasta({ pastas, onEscolher, onClose }) {
  const [nova, setNova] = useState('');
  const [erro, setErro] = useState(null);
  function criarEMover() {
    const r = criarPastaEmail(nova);
    if (r.erro) { setErro(r.erro); return; }
    onEscolher(r.nome);
  }
  return (
    <NcModal title="Mover para qual pasta?" fecharLabel="Cancelar" acaoLabel="Criar e mover" acaoDisabled={!nova.trim()} acao={criarEMover} onClose={onClose}>
      {pastas.length === 0 ? <NcEmpty Icon={FolderInput} title="Nenhuma pasta ainda">Crie uma abaixo.</NcEmpty> : (
        <NcList>
          {pastas.map((n) => (
            <NcRow key={n} onClick={() => onEscolher(n)}>
              <span className="nc-row-main"><strong>{n}</strong></span>
            </NcRow>
          ))}
        </NcList>
      )}
      <NcTexto label="Ou crie uma pasta nova" value={nova} onChange={(v) => { setNova(v); setErro(null); }} placeholder="Nome da pasta" opcional erro={erro} />
    </NcModal>
  );
}
