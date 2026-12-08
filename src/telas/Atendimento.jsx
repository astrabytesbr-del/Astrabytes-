import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessagesSquare, Plus, Send, CircleCheck, KanbanSquare, RotateCcw, Paperclip, UserPlus, UserCheck, Lock,
  Inbox, Hourglass, Archive, MessageSquare, Crown, QrCode, RefreshCw, ListChecks, Building2, Download,
  Clock4, History, Ban, FileSpreadsheet, Reply, Pencil, Forward, Copy, X, Zap,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcTabs,
  NcList, NcRow, NcTag, NcEmpty, NcButton, NcDock, NcModal, NcSelect,
  NcGrupoMensagens, NcDivisorNaoLidas, agrupar,
} from '../neo';
import { NcTexto, NcTextoLongo, NcSegmentado } from '../neo/NcFields.jsx';
import { NcAnexo } from '../neo/NcFiles.jsx';
import { NcMore } from '../neo/NcMore.jsx';
import { useComposicao } from '../neo/composicao.jsx';
import Atalhos from './suporte/Atalhos.jsx';
import { useCollection, store, iniciaisDe, nomeColaborador, CURRENT_USER } from '../dados/store.js';
import { hojeBR, horaAgora, dataRelativa } from '../dados/datas.js';
import { PRIORIDADES } from '../app/ModalTarefa.jsx';
import {
  quemNoChamado, telefoneDoChamado, enviarWhatsapp, reenviarWhatsapp, enviarArquivoWhatsapp,
  responderChamadoPorEmail, reenviarEmail, sincronizarEmails, evolutionReady, mailReady, useConexoes, falaRetida, marcarConversaLida,
  editarWhatsapp, encaminharWhatsapp, podeEditarWhatsapp, separarAssinatura, semAssinatura,
} from '../integracoes/sincronia.js';
import { ModalWhatsapp, MidiaDaFala, SinalWhatsapp, SinalEmail, AvatarDaConversa, useFotoDoChamado } from '../integracoes/Conexoes.jsx';
import { downloadAttachment } from '../integracoes/mailbridge.js';
import { orcaoneReady, CANAL_OO, responderNoOrcaone, reenviarNoOrcaone } from '../integracoes/orcaone.js';
import { useContaOrcaone, FaixaContaOrcaone, ContaOrcaone } from '../integracoes/ContaOrcaone.jsx';
import {
  ESTADO as ESTADOS_CHAMADO, avisarCliente, esperarCliente, reabrir, sincronizarComTarefas, assumir,
  padraoChamado, podeResponder, assinarWhatsapp, contatoBloqueado, fechado, etapaDoAtendimento, souDono, esperaDe,
  podeVerAtendimento, soOsMeus,
} from './suporte/chamado.js';
import { iniciarAutomacoes, cancelarRobo } from './suporte/automacoes.js';
import CadastroSelect from './sistema/CadastroSelect.jsx';
import {
  ModalTriagem, ModalFinalizar, ModalGerir, ModalHorario, ModalContato360, ModalBloquear,
} from './suporte/ModaisChamado.jsx';
import { avisarMencoes, numeroBloqueado, comAssinatura } from './suporte/expediente.js';
import { bloquear } from './suporte/Chamados.jsx';
import { pode, semPermissao } from './equipe/regras.js';
import { opColaboradores, opClientes } from '../app/opcoes.js';

/* =========================================================
   CONVERSAS — WhatsApp e e-mail no mesmo chat
   =========================================================
   A caixa de atendimento do RainByte: uma lista de conversas
   e o transcript ao lado. E-mail não abre como "carta": cada
   mensagem do fio vira uma bolha, a citação ("Em … escreveu")
   é cortada e fica em "ver mensagem original", e a resposta
   sai no mesmo fio (In-Reply-To / References).

   Canal não é aparência (Fonte 16 §5.6): WhatsApp e e-mail
   usam as mesmas bolhas; o canal aparece só no selo.

   Compositor na ordem canônica: modo · anexos · texto ·
   ações secundárias · Enviar mensagem. Nota interna nunca sai
   para o cliente e nunca leva anexo.
   ========================================================= */

/* Situações vêm das regras do chamado (inclui as do fluxo com o dev);
   status desconhecido cai em "Em andamento" em vez de quebrar a tela. */
const ESTADO = new Proxy(ESTADOS_CHAMADO, { get: (m, k) => m[k] || m.andamento });
const TOM_CANAL = { WhatsApp: 'green', 'E-mail': 'blue', OrcaOne: 'purple' };
/* Contato bloqueado sai das filas (original: a ingestão ignorava o número);
   segue em "Todas", para dar para desbloquear. */
/* Ciclo do atendimento (chamado.js): Aguardando = ninguém assumiu (só ver);
   Abertos = tem dono (só o dono responde); Encerrados = resolvidos. */
const ABAS = [
  { id: 'aguardando', label: 'Aguardando', Icon: Hourglass, filtro: (c) => etapaDoAtendimento(c) === 'aguardando' && !contatoBloqueado(c) },
  { id: 'abertas', label: 'Abertos', Icon: Inbox, filtro: (c) => etapaDoAtendimento(c) === 'aberto' && !contatoBloqueado(c) },
  { id: 'resolvidas', label: 'Encerrados', Icon: Archive, filtro: (c) => fechado(c) && !contatoBloqueado(c) },
  { id: 'todas', label: 'Todas', Icon: MessagesSquare, filtro: () => true },
];
const naFilaDeEspera = (c) => etapaDoAtendimento(c) === 'aguardando' && !contatoBloqueado(c);
/* Estado de envio → estado da Fonte 16. "local" = sem integração: não finge envio. */
const ESTADO_ENVIO = { enviando: 'sending', enviada: 'sent', celular: 'sent', webmail: 'sent', painel: 'sent', falhou: 'failed' };
/* Tiques do WhatsApp (só com a ponte: a Evolution avisa entregue/lida). */
const ESTADO_TIQUE = { servidor: 'sent', entregue: 'delivered', lida: 'read', tocada: 'read', erro: 'failed' };
function estadoDaFala(f) {
  if (!['nossa', 'bot'].includes(f.de)) return undefined;
  if (f.envio === 'falhou') return 'failed';
  if (f.envio === 'enviando') return 'sending';
  if (falaRetida(f)) return 'held';
  return ESTADO_TIQUE[f.wa_status] || ESTADO_ENVIO[f.envio];
}
const LIMITE_MB = { WhatsApp: 15, 'E-mail': 15 };
/* NewTicketModal: assunto*, descrição, cliente*, contato, telefone/e-mail, canal, sistema, categoria, urgência, responsável. */
const VAZIO = { cliente_id: '', assunto: '', prioridade: 'media', canal: 'WhatsApp', mensagem: '', sistema: '', categoria: 'Suporte', responsavel_id: CURRENT_USER.colaborador_id, contato: '', fone: '', descricao: '' };
const ehEmail = (t) => /\S+@\S+\.\S+/.test(String(t || ''));

const real = (canalDoChamado) => (canalDoChamado === 'WhatsApp' && evolutionReady) || (canalDoChamado === 'E-mail' && mailReady) || (canalDoChamado === CANAL_OO && orcaoneReady);
const ehTimestamp = (em) => Number(em) > 1e11;
const diaDe = (f, c) => (ehTimestamp(f.em) ? new Date(f.em).toLocaleDateString('pt-BR') : String(c.aberto).split(' ')[0]);
function diaHumano(dia) {
  if (dia === hojeBR()) return 'Hoje';
  if (dia === dataRelativa(-1)) return 'Ontem';
  return dia;
}
function saudacao() {
  const h = new Date().getHours();
  return h >= 5 && h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
const preencher = (txt, c) => String(txt)
  .replace(/\{\s*sauda[cç][aã]o\s*\}/gi, saudacao())
  .replace(/\{\s*cliente\s*\}/gi, quemNoChamado(c).split(' ')[0])
  .replace(/\{\s*nome\s*\}/gi, CURRENT_USER.nome.split(' ')[0]);

/* Quem escreveu, discreto acima da bolha: o nome do atendente (o mesmo
   que o cliente vê na assinatura do WhatsApp). */
function autorDaFala(f, c) {
  if (f.de === 'deles') return quemNoChamado(c);
  if (f.de === 'bot') return 'Resposta automática';
  const assinado = separarAssinatura(f.texto).quem;
  const quem = f.autor ? nomeColaborador(f.autor) : (assinado || 'Equipe');
  if (f.envio === 'celular') return `${quem} · pelo celular`;
  if (f.envio === 'webmail') return `${quem} · pelo webmail`;
  if (f.envio === 'painel') return 'Equipe · pelo painel do OrcaOne';
  return quem;
}

/** Trecho da última fala, para a lista. */
function trechoDe(f) {
  if (!f) return 'Sem mensagens ainda';
  const corpo = semAssinatura(f.texto) || (f.anexos?.length ? `[arquivo] ${f.anexos[0].nome}` : f.midia ? `[${f.midia.tipo}]` : '');
  const quem = f.de === 'nota' ? 'Nota: ' : f.de === 'deles' ? '' : 'Você: ';
  return `${quem}${corpo.replace(/\s+/g, ' ')}`;
}

export default function Atendimento({ nav, onAviso, onIr, canal, param, canalFixo = null }) {
  const chamados = useCollection('chamados');
  const falas = useCollection('falas');
  useCollection('clientes'); // redesenha quando o "+" cadastra um cliente
  const respostas = useCollection('cadastros').filter((c) => c.tipo === 'resposta_pronta');
  const tarefas = useCollection('tarefas');
  const [modalChamado, setModalChamado] = useState(null);   // 'triagem' | 'finalizar' | 'gerir' | '360' | 'bloquear'
  const [horario, setHorario] = useState(false);
  const [atalhos, setAtalhos] = useState(false);   // painel de atalhos no lugar da lista
  const [editando, setEditando] = useState(null);         // fala sendo editada
  const [encaminhando, setEncaminhando] = useState(null); // fala sendo encaminhada
  const { compacta, estreita } = useComposicao();
  // Quadro → chamado: a tarefa andou, o chamado acompanha.
  useEffect(() => { sincronizarComTarefas(); }, [tarefas]);
  // Robô de triagem, respostas automáticas e agendados (idempotente).
  useEffect(() => { iniciarAutomacoes(); }, []);
  const modelos = useCollection('cadastros').filter((c) => c.tipo === 'modelo_email');
  const { wa } = useConexoes();

  const [termo, setTermo] = useState('');
  // Abre na fila quando tem gente esperando; senão, nos meus abertos.
  const [aba, setAba] = useState(() => (chamados.some((c) => (!canalFixo || c.canal === canalFixo) && naFilaDeEspera(c)) ? 'aguardando' : 'abertas'));
  const [filtroCanal, setFiltroCanal] = useState(canalFixo);
  // Carteira: com "só os próprios" ligado, o atendente vê a fila + o que é dele.
  const verTodos = pode('atendimento:ver_todos');
  const soMeus = soOsMeus() && !verTodos;
  const visiveis = chamados.filter((c) => podeVerAtendimento(c, verTodos));
  const doCanal = visiveis.filter((c) => !filtroCanal || c.canal === filtroCanal);
  const [aberto, setAberto] = useState(() => (param !== 'novo' && param)
    || doCanal.find(naFilaDeEspera)?.id || doCanal.find((c) => !fechado(c))?.id || null);
  const [rascunhos, setRascunhos] = useState({});   // por conversa: { texto, nota, arquivos }
  const [criando, setCriando] = useState(param === 'novo');
  const [form, setForm] = useState(() => ({ ...VAZIO, canal: canalFixo || VAZIO.canal }));
  const [tentou, setTentou] = useState(false);
  const [qr, setQr] = useState(false);
  const [divisor, setDivisor] = useState({ id: null, quantas: 0 });
  const corpo = useRef(null);
  const marcaDivisor = useRef(null);
  const arquivo = useRef(null);

  useEffect(() => { if (param && param !== 'novo') setAberto(param); }, [param]);

  /* Última fala e índice de busca de cada conversa — uma passada só. */
  const resumo = useMemo(() => {
    const r = {};
    falas.forEach((f) => {
      const x = r[f.chamado_id] || (r[f.chamado_id] = { ultima: null, primeira: null, total: 0, texto: '' });
      x.total += 1;
      if (f.de === 'deles' && (!x.primeira || (f.em || 0) < x.primeira)) x.primeira = f.em || 0;
      x.texto += ` ${f.texto || ''}`;
      if (!x.ultima || (f.em || 0) >= (x.ultima.em || 0)) x.ultima = f;
    });
    return r;
  }, [falas]);

  const filtroAba = ABAS.find((a) => a.id === aba).filtro;
  const fila = doCanal
    .filter((c) => filtroAba(c) || c.id === aberto)
    .filter((c) => !termo || `${c.codigo} ${c.assunto} ${quemNoChamado(c)} ${c.telefone || ''} ${c.email || ''} ${resumo[c.id]?.texto || ''}`.toLowerCase().includes(termo.toLowerCase()))
    .sort((a, b) => (resumo[b.id]?.ultima?.em || 0) - (resumo[a.id]?.ultima?.em || 0));

  const chamado = visiveis.find((c) => c.id === aberto) || null;
  // Link/aviso para um atendimento de outra pessoa (carteira fechada).
  const deOutro = !chamado && aberto && chamados.some((c) => c.id === aberto) ? chamados.find((c) => c.id === aberto) : null;
  const fotoAberta = useFotoDoChamado(chamado, { prioridade: true });
  // Conta do assinante no OrcaOne: pelo chamado (canal OrcaOne) ou pelo e-mail do cliente.
  const emailDoChamado = chamado ? (chamado.email || (chamado.cliente_id && store.get('clientes', chamado.cliente_id)?.email) || '') : '';
  const conta = useContaOrcaone({ userId: chamado?.oo_user, email: emailDoChamado });
  const [contaAberta, setContaAberta] = useState(false);
  useEffect(() => { setContaAberta(false); }, [aberto]);
  const notaDaAcao = (texto) => store.insert('falas', { chamado_id: chamado.id, de: 'nota', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now() });
  const conversa = useMemo(
    () => falas.filter((f) => f.chamado_id === aberto).sort((a, b) => (a.em || 0) - (b.em || 0)),
    [falas, aberto],
  );
  const aguardando = doCanal.filter(naFilaDeEspera).length;
  const abertas = doCanal.filter((c) => etapaDoAtendimento(c) === 'aberto' && !contatoBloqueado(c)).length;
  const etapa = chamado ? etapaDoAtendimento(chamado) : null;
  const dono = chamado ? souDono(chamado) : false;

  const rascunho = rascunhos[aberto] || { texto: '', nota: false, arquivos: [] };
  const mudarRascunho = (campos) => setRascunhos((r) => ({ ...r, [aberto]: { ...rascunho, ...campos } }));

  /* Abrir: guarda onde começam as não lidas (ponto de retorno) e zera. */
  useEffect(() => {
    if (!chamado) return;
    setDivisor({ id: chamado.id, quantas: chamado.nao_lidas || 0 });
    if (chamado.nao_lidas) store.update('chamados', chamado.id, { nao_lidas: 0 });
  }, [chamado?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Conversa aberta e à vista: o cliente vê o tique azul no que mandou
     (também no que chega enquanto ela está aberta). */
  useEffect(() => {
    // Só o dono dá o tique azul: espiar a fila não diz ao cliente que alguém leu.
    if (chamado && dono && !document.hidden) marcarConversaLida(chamado);
  }, [chamado?.id, conversa.length, dono]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Ao abrir, desce até o divisor (ou o fim). Mensagem nova só puxa
     para baixo se a pessoa já estava no fim — não arranca de uma leitura. */
  const naFim = useRef(true);
  useEffect(() => {
    const el = corpo.current;
    if (!el) return;
    if (marcaDivisor.current) marcaDivisor.current.scrollIntoView({ block: 'center' });
    else el.scrollTop = el.scrollHeight;
    naFim.current = true;
  }, [aberto, divisor.id]);
  useEffect(() => {
    const el = corpo.current;
    if (el && naFim.current) el.scrollTop = el.scrollHeight;
  }, [conversa.length]);
  const aoRolar = () => {
    const el = corpo.current;
    if (el) naFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  /* ---------- transcript: dias, divisor e grupos ---------- */
  const blocos = useMemo(() => {
    if (!chamado) return [];
    const recebidas = conversa.filter((f) => f.de === 'deles');
    const primeiraNaoLida = divisor.id === chamado.id && divisor.quantas > 0 ? recebidas[Math.max(0, recebidas.length - divisor.quantas)]?.id : null;
    const out = [];
    let dia = null;
    let corrida = [];
    const fechar = () => { if (corrida.length) { agrupar(corrida).forEach((g) => out.push({ tipo: 'grupo', g })); corrida = []; } };
    conversa.forEach((f) => {
      const d = diaDe(f, chamado);
      if (d !== dia) { fechar(); out.push({ tipo: 'dia', d }); dia = d; }
      if (f.id === primeiraNaoLida) { fechar(); out.push({ tipo: 'divisor', quantas: divisor.quantas }); }
      corrida.push({
        id: f.id,
        autor: autorDaFala(f, chamado),
        iniciais: iniciaisDe(quemNoChamado(chamado)),
        lado: f.de === 'deles' ? 'deles' : 'nossa',
        interna: f.de === 'nota',
        texto: f.de === 'deles' ? f.texto : semAssinatura(f.texto),
        hora: f.hora,
        quando: ehTimestamp(f.em) ? new Date(f.em).toLocaleString('pt-BR') : `${d} ${f.hora}`,
        estado: estadoDaFala(f),
        citacao: citacaoDe(f, chamado, conversa),
        editada: !!f.editada,
        encaminhada: !!f.encaminhada,
        apagada: !!f.apagada,
        conteudo: <ConteudoDaFala f={f} onAviso={onAviso} />,
        fala: f,
      });
    });
    fechar();
    return out;
  }, [conversa, chamado, divisor, onAviso]);

  /* ---------- ações ---------- */
  /* Assinado como no original (addTicketMsg/montarEmail): WhatsApp com
     "*Nome:*", e-mail com a assinatura do atendente. Quem fala cala o robô. */
  function falarNoCanal(ch, texto, arquivos, citar = null) {
    cancelarRobo(ch.id);
    if (ch.canal === 'WhatsApp') {
      const envios = arquivos.map((a) => enviarArquivoWhatsapp(ch, a));
      if (texto) envios.push(enviarWhatsapp(ch, assinarWhatsapp(texto), citar));
      return Promise.all(envios);
    }
    if (ch.canal === 'E-mail') return responderChamadoPorEmail(ch, texto ? comAssinatura(texto) : texto, arquivos);
    if (ch.canal === CANAL_OO) return responderNoOrcaone(ch, texto);
    return Promise.resolve(store.insert('falas', { chamado_id: ch.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now() }));
  }

  function enviar() {
    const texto = rascunho.texto.trim();
    if (!chamado || (!texto && !rascunho.arquivos.length)) return;
    if (!rascunho.nota && !podeResponder()) { onAviso(semPermissao('atendimento:enviar')); return; }
    if (!souDono(chamado)) { onAviso('Assuma o atendimento para responder.'); return; }
    if (rascunho.nota) {
      store.insert('falas', { chamado_id: chamado.id, de: 'nota', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now() });
      avisarMencoes(chamado, texto);
      mudarRascunho({ texto: '' });
      return;
    }
    const citar = rascunho.citar ? store.get('falas', rascunho.citar) : null;
    falarNoCanal(chamado, texto, rascunho.arquivos, citar).catch((err) => onAviso(`Não saiu: ${err.message}`));
    store.update('chamados', chamado.id, { status: chamado.status === 'resolvido' ? 'resolvido' : 'andamento', nao_lidas: 0 });
    if (texto) avisarMencoes(chamado, texto);
    mudarRascunho({ texto: '', arquivos: [], citar: null });
  }

  function repetir(m) {
    const f = m.fala;
    const tentativa = chamado.canal === 'WhatsApp' ? reenviarWhatsapp(f) : chamado.canal === 'E-mail' ? reenviarEmail(f) : chamado.canal === CANAL_OO ? reenviarNoOrcaone(f) : null;
    tentativa?.then(() => onAviso('Enviada.')).catch((err) => onAviso(`Ainda não saiu: ${err.message}`));
  }

  /* Os atalhos devolvem o arquivo/texto depois de buscar (assíncrono):
     por isso escrevem pelo estado mais recente da conversa, não pelo da hora do clique. */
  function noRascunho(id, fn) {
    setRascunhos((r) => ({ ...r, [id]: fn(r[id] || { texto: '', nota: false, arquivos: [] }) }));
  }
  function adicionarArquivos(novos) {
    if (!chamado) return;
    const limite = (LIMITE_MB[chamado.canal] || 10) * 1024 * 1024;
    const grandes = novos.filter((f) => f.size > limite);
    if (grandes.length) onAviso(`${grandes.map((f) => f.name).join(', ')}: passa de ${LIMITE_MB[chamado.canal] || 10} MB e ficou de fora.`);
    noRascunho(chamado.id, (r) => ({ ...r, nota: false, arquivos: [...r.arquivos, ...novos.filter((f) => f.size <= limite)] }));
  }
  function inserirTexto(texto) {
    if (!chamado) return;
    noRascunho(chamado.id, (r) => ({ ...r, nota: false, texto: r.texto ? `${r.texto}\n${texto}` : texto }));
  }
  function anexar(ev) {
    const novos = [...(ev.target.files || [])];
    ev.target.value = '';
    adicionarArquivos(novos);
  }

  /* Conectar/desconectar o WhatsApp derruba ou liga a recepção da empresa
     (original: whatsapp:conectar / whatsapp:desconectar). */
  function abrirConexao() {
    const perm = wa === 'open' ? 'whatsapp:desconectar' : 'whatsapp:conectar';
    if (!pode(perm)) { onAviso(semPermissao(perm)); return; }
    setQr(true);
  }

  /* Virar tarefa passa pela triagem (ficha técnica para o dev). */
  const converterEmTarefa = () => setModalChamado('triagem');

  function abrirChamado() {
    setTentou(true);
    if (!form.cliente_id || !form.assunto.trim()) return;
    const cli = store.get('clientes', form.cliente_id);
    // "Telefone / E-mail" do original: o que foi digitado vale; vazio, usa o do cliente.
    const fone = form.fone.trim();
    const telefone = fone && !ehEmail(fone) ? fone : (cli?.telefone || '');
    const email = fone && ehEmail(fone) ? fone : (cli?.email || '');
    if (form.mensagem.trim() && form.canal === 'WhatsApp' && evolutionReady && !telefone) { onAviso('Diga o WhatsApp do contato (o cliente não tem telefone no cadastro).'); return; }
    if (form.mensagem.trim() && form.canal === 'E-mail' && mailReady && !email) { onAviso('Diga o e-mail do contato (o cliente não tem e-mail no cadastro).'); return; }
    const n = chamados.filter((c) => String(c.aberto).startsWith(hojeBR())).length + 1;
    const [dia, mes] = hojeBR().split('/');
    const criado = store.insert('chamados', {
      codigo: `#${dia}${mes}-${String(n).padStart(2, '0')}`,
      cliente_id: form.cliente_id,
      assunto: form.assunto.trim(),
      prioridade: form.prioridade,
      canal: form.canal,
      status: 'andamento',
      aberto: `${hojeBR()} ${horaAgora()}`,
      nao_lidas: 0,
      responsavel_id: form.responsavel_id || CURRENT_USER.colaborador_id,
      assumido: true,   // aberto por alguém da equipe: já nasce com dono
      sistema: form.sistema,
      categoria: form.categoria,
      contato: form.contato.trim(),
      descricao: form.descricao.trim(),
      tags: ['Suporte', form.categoria || 'Geral'].filter((t, i, a) => a.indexOf(t) === i),
      atualizado: `${hojeBR()} ${horaAgora()}`,
      tarefa_id: null,
      ...(telefone ? { telefone } : {}),
      ...(email ? { email } : {}),
    });
    if (form.mensagem.trim()) falarNoCanal(criado, form.mensagem.trim(), []).catch((err) => onAviso(`Não saiu: ${err.message}`));
    setAberto(criado.id);
    setCriando(false);
    setForm({ ...VAZIO, canal: canalFixo || VAZIO.canal });
    setTentou(false);
    onAviso(`Atendimento ${criado.codigo} aberto.`);
  }

  /* Menu "mais" do cabeçalho: o que é raro fica aqui dentro (§32). */
  const maisAcoes = chamado ? [
    chamado.tarefa_id
      ? { id: 'ver-tarefa', nome: 'Ver a tarefa', Icon: KanbanSquare, onClick: () => onIr(`tarefas/${chamado.tarefa_id}`) }
      : { id: 'tarefa', nome: 'Virar tarefa', Icon: KanbanSquare, onClick: converterEmTarefa, indisponivel: chamado.status === 'resolvido' ? 'Conversa resolvida' : null },
    chamado.cliente_id
      ? { id: 'cliente', nome: 'Ver o cliente', Icon: Building2, onClick: () => onIr(`clientes/${chamado.cliente_id}`) }
      : { id: 'vincular', nome: 'Vincular a um cliente', Icon: UserPlus, onClick: () => onIr(`chamados/${chamado.id}`) },
    chamado.responsavel_id !== CURRENT_USER.colaborador_id && chamado.status !== 'resolvido'
      && { id: 'assumir', nome: 'Assumir a conversa', Icon: UserCheck, onClick: () => { assumir(chamado); onAviso('Agora é sua.'); } },
    chamado.status === 'pronto' && { id: 'avisar', nome: 'Avisar o cliente que ficou pronto', Icon: CircleCheck, onClick: () => { avisarCliente(chamado).catch((err) => onAviso(`Não saiu: ${err.message}`)); onAviso('Cliente avisado. Agora é esperar a confirmação dele.'); } },
    chamado.status !== 'resolvido' && chamado.status !== 'cliente' && { id: 'encaminhar', nome: 'Esperar o retorno do cliente', Icon: Hourglass, onClick: () => { esperarCliente(chamado); onAviso('Esperando o retorno do cliente.'); } },
    chamado.status !== 'resolvido' && { id: 'gerir', nome: 'Transferir ou gerenciar', Icon: UserPlus, onClick: () => setModalChamado('gerir') },
    chamado.canal === 'WhatsApp' && evolutionReady && { id: 'qr', nome: wa === 'open' ? 'Conexão do WhatsApp' : 'Conectar o WhatsApp', Icon: QrCode, onClick: abrirConexao },
    chamado.canal === 'E-mail' && mailReady && { id: 'sync', nome: 'Ressincronizar e-mails', Icon: RefreshCw, onClick: () => sincronizarEmails({ todas: true }).then(() => onAviso('Conversa atualizada com o servidor.')) },
    conta.estado === 'ok' && { id: 'conta', nome: 'Conta no OrcaOne', Icon: Crown, onClick: () => setContaAberta(true) },
    { id: 'historico', nome: 'Histórico do cliente', Icon: History, onClick: () => setModalChamado('360') },
    chamado.canal === 'WhatsApp' && chamado.telefone && (numeroBloqueado(chamado.telefone)
      ? { id: 'desbloquear', nome: 'Desbloquear o contato', Icon: Ban, onClick: () => bloquear(chamado, false, onAviso) }
      : { id: 'bloquear', nome: 'Bloquear o contato', Icon: Ban, onClick: () => (pode('atendimento:bloquear') ? setModalChamado('bloquear') : onAviso(semPermissao('atendimento:bloquear'))) }),
    { id: 'painel', nome: 'Abrir no painel de chamados', Icon: ListChecks, onClick: () => onIr(`chamados/${chamado.id}`) },
    { id: 'relatorio', nome: 'Gerar relatório das mensagens…', Icon: FileSpreadsheet, onClick: () => onIr('relatorios/conversas') },
  ].filter(Boolean) : [];

  const contato = chamado
    ? (chamado.canal === 'WhatsApp' ? telefoneDoChamado(chamado) : ['E-mail', CANAL_OO].includes(chamado.canal) ? (chamado.email || store.get('clientes', chamado.cliente_id)?.email || '') : '')
    : '';
  // O suporte do OrcaOne não recebe anexo do admin (só texto).
  const podeAnexar = chamado && !rascunho.nota && real(chamado.canal) && chamado.canal !== CANAL_OO;
  const linhas = Math.min(6, Math.max(1, rascunho.texto.split('\n').length));
  const opcoesResposta = chamado ? [
    ...respostas.map((r) => ({ id: r.id, nome: preencher(r.nome, chamado), texto: preencher(r.texto || r.nome, chamado), junta: ' ' })),
    ...modelos.map((m) => ({ id: m.id, nome: `Modelo: ${m.nome}`, texto: preencher(m.texto || m.nome, chamado), junta: '\n' })),
  ] : [];
  /* O mesmo campo nos dois compositores (linha do celular e o de mesa). */
  const campoTexto = chamado && (
    <label className="nc-compositor-texto">
      <textarea
        rows={linhas}
        value={rascunho.texto}
        placeholder={rascunho.nota ? 'Escreva para a equipe' : `${compacta ? 'Mensagem para' : 'Escreva para'} ${quemNoChamado(chamado).split(' ')[0]}${real(chamado.canal) && !compacta ? ` — sai por ${chamado.canal}` : ''}`}
        aria-label={rascunho.nota ? 'Texto da nota interna' : 'Mensagem para o cliente'}
        onChange={(e) => mudarRascunho({ texto: e.target.value })}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
      />
    </label>
  );
  /* ⋮ de cada bolha: responder (cita a mensagem no WhatsApp), editar
     (só as nossas, nos 15 min que o WhatsApp permite), encaminhar para
     outra conversa e copiar o texto. */
  function acoesDaMensagem(m) {
    const f = m.fala;
    if (!f || f.de === 'nota' || f.apagada) return [];
    // Responder/editar é coisa do dono do atendimento (na fila, só ver).
    const wa = chamado.canal === 'WhatsApp' && evolutionReady;
    const podeFalar = wa && souDono(chamado);
    const editavel = podeFalar && podeEditarWhatsapp(f);
    return [
      podeFalar && f.wa_id && { id: 'responder', nome: 'Responder', Icon: Reply, onClick: () => { mudarRascunho({ citar: f.id, nota: false }); setTimeout(() => document.querySelector('.nc-compositor-texto textarea')?.focus(), 0); } },
      podeFalar && ['nossa', 'bot'].includes(f.de) && f.texto && !f.anexos?.length && { id: 'editar', nome: 'Editar', Icon: Pencil, indisponivel: editavel ? null : 'O WhatsApp só deixa editar nos primeiros 15 minutos.', onClick: () => setEditando(f) },
      wa && (f.texto || f.midia?.key) && { id: 'encaminhar', nome: 'Encaminhar', Icon: Forward, onClick: () => setEncaminhando(f) },
      f.texto && typeof navigator !== 'undefined' && navigator.clipboard && { id: 'copiar', nome: 'Copiar texto', Icon: Copy, onClick: () => navigator.clipboard.writeText(f.de === 'deles' ? f.texto : semAssinatura(f.texto)).then(() => onAviso('Texto copiado.')).catch(() => onAviso('Não deu para copiar.')) },
    ].filter(Boolean);
  }
  const citando = rascunho.citar ? store.get('falas', rascunho.citar) : null;

  function inserirResposta(id) {
    const o = opcoesResposta.find((x) => x.id === id);
    if (o) mudarRascunho({ texto: `${rascunho.texto ? `${rascunho.texto}${o.junta}` : ''}${o.texto}` });
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={canal.label}
          subtitle={`${aguardando ? `${aguardando} conversa${aguardando === 1 ? '' : 's'} aguardando atendimento` : 'Ninguém na fila agora'}${soMeus ? ' · você vê a fila e os seus atendimentos' : ''}`}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcTabs tabs={ABAS.map((t) => (t.id === 'aguardando' ? { ...t, contagem: aguardando } : t))} active={aba} onChange={setAba} label="Situação das conversas" />
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar nome, assunto ou mensagem" label="Buscar conversas" />
              {!canalFixo && (
                <>
                  <NcChip active={filtroCanal === 'WhatsApp'} onClick={() => setFiltroCanal((v) => (v === 'WhatsApp' ? null : 'WhatsApp'))}>WhatsApp</NcChip>
                  <NcChip active={filtroCanal === 'E-mail'} onClick={() => setFiltroCanal((v) => (v === 'E-mail' ? null : 'E-mail'))}>E-mail</NcChip>
                  {orcaoneReady && <NcChip active={filtroCanal === CANAL_OO} onClick={() => setFiltroCanal((v) => (v === CANAL_OO ? null : CANAL_OO))}>OrcaOne</NcChip>}
                </>
              )}
              <NcSpacer />
              {evolutionReady && (!canalFixo || canalFixo === 'WhatsApp') && <SinalWhatsapp />}
              {/* Tela do WhatsApp: conectar fica à mão quando a sessão caiu (TicketsView "CONECTAR WHATSAPP"). */}
              {evolutionReady && canalFixo === 'WhatsApp' && wa !== 'open' && !['offline', 'badkey', 'off', 'verificando'].includes(wa) && (
                <NcButton size="sm" Icon={QrCode} onClick={abrirConexao}>Conectar o WhatsApp</NcButton>
              )}
              {mailReady && !canalFixo && <SinalEmail />}
              <NcMore
                rotulo="as conversas"
                acoes={[
                  { id: 'horario', nome: 'Horário de atendimento', Icon: Clock4, onClick: () => setHorario(true) },
                  evolutionReady && (!canalFixo || canalFixo === 'WhatsApp') && { id: 'qr', nome: wa === 'open' ? 'Conexão do WhatsApp' : 'Conectar o WhatsApp', Icon: QrCode, onClick: abrirConexao },
                  mailReady && (!canalFixo || canalFixo === 'E-mail') && { id: 'sync', nome: 'Ressincronizar e-mails', Icon: RefreshCw, onClick: () => sincronizarEmails({ todas: true }).then(() => onAviso('Conversas atualizadas com o servidor.')) },
                ].filter(Boolean)}
              />
            </>
          }
        >
          <NcSplit wide>
            <div className="nc-pane">
              {atalhos && chamado && !estreita ? (
                <Atalhos
                  chamado={chamado}
                  emailDoCliente={emailDoChamado}
                  opcoesResposta={opcoesResposta}
                  podeAnexar={Boolean(real(chamado.canal) && chamado.canal !== CANAL_OO)}
                  onInserirResposta={inserirResposta}
                  onInserirTexto={inserirTexto}
                  onAnexar={adicionarArquivos}
                  onIr={onIr}
                  onAviso={onAviso}
                  onFechar={() => setAtalhos(false)}
                />
              ) : fila.length === 0 ? (
                <NcEmpty Icon={MessagesSquare} title={termo ? 'Nada encontrado' : 'Nenhuma conversa aqui'}>
                  {termo ? `Nenhuma conversa com "${termo}". Tente outra palavra ou a aba Todas.` : 'Quando um cliente escrever pelo WhatsApp ou por e-mail, a conversa aparece aqui.'}
                </NcEmpty>
              ) : (
                <NcList>
                  {fila.map((c) => {
                    const ult = resumo[c.id]?.ultima;
                    const hora = ult ? (ehTimestamp(ult.em) && diaDe(ult, c) !== hojeBR() ? diaDe(ult, c).slice(0, 5) : ult.hora) : '';
                    return (
                      <NcRow key={c.id} selected={aberto === c.id} onClick={() => setAberto(c.id)}>
                        <span className="nc-row-lead">
                          <AvatarDaConversa chamado={c} size="sm" />
                        </span>
                        <span className="nc-row-main">
                          <strong>{quemNoChamado(c)}</strong>
                          <small className="nc-conversa-trecho">{trechoDe(ult)}</small>
                        </span>
                        <span className="nc-row-side coluna">
                          <span className="nc-conversa-hora">{hora}</span>
                          <span>
                            {/* No celular a contagem vira só o número (o nome
                                precisa da largura); na tela de um canal só, o
                                selo do canal seria repetição. */}
                            {c.nao_lidas > 0 && c.id !== aberto && <NcTag tone="blue" dot>{estreita ? c.nao_lidas : `${c.nao_lidas} ${c.nao_lidas === 1 ? 'nova' : 'novas'}`}</NcTag>}{' '}
                            {/* Na fila: há quanto tempo o cliente espera alguém assumir. */}
                            {naFilaDeEspera(c) && <NcTag tone="coral" dot>{estreita ? esperaDe(c, resumo[c.id]?.primeira) : `esperando ${esperaDe(c, resumo[c.id]?.primeira)}`}</NcTag>}{' '}
                            {etapaDoAtendimento(c) === 'aberto' && c.status === 'aguardando' && !(c.nao_lidas > 0 && c.id !== aberto) && <NcTag tone="orange">Responder</NcTag>}{' '}
                            {!canalFixo && <NcTag tone={TOM_CANAL[c.canal] || 'gray'}>{c.canal}</NcTag>}
                          </span>
                        </span>
                      </NcRow>
                    );
                  })}
                </NcList>
              )}
            </div>

            {chamado ? (
              <div className="nc-chat">
                <div className="nc-chat-head">
                  <AvatarDaConversa chamado={chamado} online={chamado.status !== 'resolvido'} />
                  <span className="nc-row-main">
                    <strong>{quemNoChamado(chamado)}</strong>
                    <small>
                      {[contato, ['E-mail', CANAL_OO].includes(chamado.canal) ? chamado.assunto : null, chamado.codigo,
                        chamado.responsavel_id ? `com ${nomeColaborador(chamado.responsavel_id).split(' ')[0]}` : 'sem responsável'].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <span className="nc-chat-acoes">
                    <NcTag tone={TOM_CANAL[chamado.canal] || 'gray'}>{chamado.canal}</NcTag>
                    {chamado.canal === 'WhatsApp' && evolutionReady && wa !== 'open' ? <SinalWhatsapp /> : etapa === 'aguardando' ? <NcTag tone="coral" dot>Aguardando atendimento</NcTag> : <NcTag tone={ESTADO[chamado.status][1]} dot={chamado.status === 'aguardando'}>{ESTADO[chamado.status][0]}</NcTag>}
                    {etapa === 'aguardando' ? null : chamado.status !== 'resolvido' ? (
                      <NcButton size="sm" Icon={CircleCheck} aria-label="Resolver" onClick={() => setModalChamado('finalizar')}><span className="nc-rotulo-longo">Resolver</span></NcButton>
                    ) : (
                      <NcButton size="sm" variant="quiet" Icon={RotateCcw} aria-label="Reabrir" onClick={() => { reabrir(chamado); onAviso('Conversa reaberta.'); }}><span className="nc-rotulo-longo">Reabrir</span></NcButton>
                    )}
                    <NcMore rotulo="a conversa" acoes={maisAcoes} />
                  </span>
                </div>

                <FaixaContaOrcaone conta={conta} onAbrir={() => setContaAberta(true)} />
                {contaAberta && conta.estado === 'ok' && (
                  <aside className="nc-gaveta" aria-label="Conta no OrcaOne">
                    <ContaOrcaone conta={conta} onAviso={onAviso} onNota={notaDaAcao} onFechar={() => setContaAberta(false)} />
                  </aside>
                )}

                <div className="nc-chat-body" ref={corpo} onScroll={aoRolar}>
                  {blocos.length === 0 ? (
                    <NcEmpty Icon={MessagesSquare} title="Ninguém escreveu ainda">Comece a conversa pelo campo abaixo.</NcEmpty>
                  ) : blocos.map((b, i) => {
                    if (b.tipo === 'dia') return <span key={`d${b.d}`} className="nc-dia" role="separator">{diaHumano(b.d)}</span>;
                    if (b.tipo === 'divisor') return <div key="divisor" ref={marcaDivisor}><NcDivisorNaoLidas quantas={b.quantas} /></div>;
                    return (
                      <NcGrupoMensagens
                        key={b.g.mensagens[0].id || i}
                        autor={b.g.autor}
                        iniciais={b.g.iniciais}
                        foto={b.g.lado === 'deles' ? fotoAberta : ''}
                        lado={b.g.lado}
                        interna={b.g.interna}
                        mensagens={b.g.mensagens}
                        onRepetir={repetir}
                        acoesDaMensagem={acoesDaMensagem}
                      />
                    );
                  })}
                </div>

                {/* Só o dono do atendimento escreve. Na fila: ver e assumir. */}
                {etapa === 'aberto' && dono ? (
                  <div className={`nc-composer coluna${rascunho.nota ? ' interna' : ''}`}>
                    {rascunho.nota && (
                      <p className="nc-composer-aviso">
                        <Lock strokeWidth={1.8} aria-hidden="true" />
                        Nota interna · <strong>não será enviada ao cliente</strong>
                      </p>
                    )}
                    {!rascunho.nota && citando && (
                      <div className="nc-composer-citacao">
                        <Reply strokeWidth={1.8} aria-hidden="true" />
                        <span>
                          <strong>Respondendo a {autorDaFala(citando, chamado)}</strong>
                          <small>{semAssinatura(citando.texto) || (citando.midia ? `[${citando.midia.tipo}]` : '')}</small>
                        </span>
                        <NcButton size="sm" variant="quiet" Icon={X} aria-label="Cancelar a resposta" onClick={() => mudarRascunho({ citar: null })} />
                      </div>
                    )}
                    {!rascunho.nota && rascunho.arquivos.map((a, i) => (
                      <NcAnexo
                        key={`${a.name}${i}`}
                        nome={a.name}
                        tamanho={a.size}
                        estado="selecionado"
                        onRemover={() => mudarRascunho({ arquivos: rascunho.arquivos.filter((_, j) => j !== i) })}
                      />
                    ))}
                    {podeAnexar && <input ref={arquivo} type="file" multiple={chamado.canal === 'E-mail'} hidden onChange={anexar} aria-hidden="true" tabIndex={-1} />}
                    {compacta ? (
                      /* Celular e tablet: uma linha só — "+" (nota interna, anexo,
                         resposta pronta), o campo e o enviar. A conversa fica
                         com a altura; o resto está a um toque. */
                      <div className="nc-composer-linha">
                        <NcMore
                          acima
                          grande
                          Icone={Plus}
                          rotulo="a mensagem"
                          nomeBotao="Mais opções da mensagem"
                          acoes={[
                            rascunho.nota
                              ? { id: 'mensagem', nome: 'Voltar a escrever para o cliente', Icon: MessageSquare, onClick: () => mudarRascunho({ nota: false }) }
                              : { id: 'nota', nome: 'Escrever nota interna', Icon: Lock, onClick: () => mudarRascunho({ nota: true }) },
                            podeAnexar && { id: 'anexar', nome: 'Anexar arquivo', Icon: Paperclip, onClick: () => arquivo.current?.click() },
                            !rascunho.nota && { id: 'atalhos', nome: 'Atalhos: respostas, manuais, OrcaOne', Icon: Zap, onClick: () => setAtalhos(true) },
                          ].filter(Boolean)}
                        />
                        {campoTexto}
                        <NcButton
                          variant="solid"
                          Icon={Send}
                          aria-label={rascunho.nota ? 'Adicionar nota interna' : 'Enviar mensagem'}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={enviar}
                          disabled={!rascunho.texto.trim() && !(rascunho.arquivos.length && !rascunho.nota)}
                        />
                      </div>
                    ) : (
                      /* Mesa: a mesma linha, com o modo (mensagem/nota) à
                         esquerda e anexo/resposta pronta como ícones. */
                      <div className="nc-composer-linha">
                        <div className="nc-segmentado" role="radiogroup" aria-label="Modo do compositor">
                          <button type="button" role="radio" className="nc-segmento" aria-checked={!rascunho.nota} onClick={() => mudarRascunho({ nota: false })} aria-label="Mensagem" title="Mensagem para o cliente"><MessageSquare strokeWidth={1.8} /><span className="nc-rotulo-longo">Mensagem</span></button>
                          <button type="button" role="radio" className="nc-segmento" aria-checked={rascunho.nota} onClick={() => mudarRascunho({ nota: true })} aria-label="Nota interna" title="Nota interna (só a equipe vê)"><Lock strokeWidth={1.8} /><span className="nc-rotulo-longo">Nota</span></button>
                        </div>
                        {campoTexto}
                        {podeAnexar && <NcButton variant="quiet" Icon={Paperclip} aria-label="Anexar" title="Anexar arquivo" onClick={() => arquivo.current?.click()} />}
                        {/* Atalhos do chat (chat_atalhos) e modelos de e-mail (email_templates) do original. */}
                        {!rascunho.nota && (
                          <NcButton variant={atalhos ? 'solid' : 'quiet'} Icon={Zap} aria-label="Atalhos" aria-pressed={atalhos} title="Atalhos: respostas prontas, manuais da base de conhecimento e ações do OrcaOne" onClick={() => setAtalhos((v) => !v)} />
                        )}
                        <NcButton
                          variant="solid"
                          Icon={Send}
                          aria-label={rascunho.nota ? 'Adicionar nota interna' : 'Enviar mensagem'}
                          /* Não tira o foco do campo: o teclado fica aberto
                             entre uma mensagem e outra, sem pular a tela. */
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={enviar}
                          disabled={!rascunho.texto.trim() && !(rascunho.arquivos.length && !rascunho.nota)}
                        >
                          <span className="nc-rotulo-longo">{rascunho.nota ? 'Adicionar nota' : 'Enviar'}</span>
                        </NcButton>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="nc-composer coluna">
                    <div className="nc-composer-bloqueio">
                      {etapa === 'aguardando' ? <Hourglass strokeWidth={1.8} aria-hidden="true" /> : etapa === 'encerrado' ? <Archive strokeWidth={1.8} aria-hidden="true" /> : <UserCheck strokeWidth={1.8} aria-hidden="true" />}
                      <span>
                        <strong>
                          {etapa === 'aguardando' && 'Aguardando atendimento'}
                          {etapa === 'aberto' && `Este atendimento está com ${nomeColaborador(chamado.responsavel_id).split(' ')[0] || 'outra pessoa'}`}
                          {etapa === 'encerrado' && 'Atendimento encerrado'}
                        </strong>
                        <small>
                          {etapa === 'aguardando' && `${(() => { const e = esperaDe(chamado, resumo[chamado.id]?.primeira); return !e || e === 'agora' ? 'O cliente acabou de escrever' : `O cliente espera há ${e}`; })()}. Assuma para responder — até lá, ninguém responde por aqui.`}
                          {etapa === 'aberto' && 'Só quem assumiu responde. Para falar com o cliente, assuma o atendimento.'}
                          {etapa === 'encerrado' && `${chamado.fechado_em ? `Encerrado em ${chamado.fechado_em}. ` : ''}Se o cliente escrever de novo, a conversa volta para a fila.`}
                        </small>
                      </span>
                      {etapa === 'encerrado' ? (
                        <NcButton Icon={RotateCcw} onClick={() => { reabrir(chamado); setAba('abertas'); onAviso('Conversa reaberta — agora é sua.'); }}>Reabrir e responder</NcButton>
                      ) : (
                        <NcButton
                          Icon={UserCheck}
                          onClick={() => {
                            if (!podeResponder()) { onAviso(semPermissao('atendimento:enviar')); return; }
                            assumir(chamado);
                            setAba('abertas');
                            onAviso(etapa === 'aguardando' ? 'Atendimento assumido. Pode responder.' : 'Agora o atendimento é seu.');
                            setTimeout(() => document.querySelector('.nc-compositor-texto textarea')?.focus(), 50);
                          }}
                        >
                          {etapa === 'aguardando' ? 'Assumir atendimento' : 'Assumir para mim'}
                        </NcButton>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="nc-pane">
                {deOutro ? (
                  <NcEmpty Icon={Lock} title="Este atendimento é de outra pessoa">
                    {`Está com ${nomeColaborador(deOutro.responsavel_id).split(' ')[0] || 'outro atendente'}. Cada atendente vê a fila e os próprios atendimentos — peça para quem cuida dele (ou um gestor) transferir.`}
                  </NcEmpty>
                ) : (
                  <NcEmpty Icon={MessagesSquare} title="Escolha uma conversa">
                    WhatsApp e e-mail abrem aqui do mesmo jeito: o histórico em bolhas e o campo de resposta embaixo.
                  </NcEmpty>
                )}
              </div>
            )}
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={chamado ? {
          Icon: MessagesSquare,
          title: `${quemNoChamado(chamado)} — ${chamado.canal}`,
          subtitle: `${conversa.length} mensage${conversa.length === 1 ? 'm' : 'ns'} · ${etapa === 'aguardando' ? 'aguardando atendimento' : ESTADO[chamado.status][0].toLowerCase()}`,
        } : {
          Icon: MessagesSquare,
          title: `Conversas — ${abertas} aberta${abertas === 1 ? '' : 's'}`,
          subtitle: aguardando ? `${aguardando} aguardando atendimento` : 'ninguém na fila',
        }}
        action={{ Icon: Plus, title: 'Novo atendimento', subtitle: 'Abre a conversa com um cliente', onClick: () => setCriando(true) }}
      />

      {qr && <ModalWhatsapp onClose={() => setQr(false)} onAviso={onAviso} />}
      {chamado && modalChamado === 'triagem' && <ModalTriagem chamado={chamado} onClose={() => setModalChamado(null)} onAviso={onAviso} />}
      {chamado && modalChamado === 'finalizar' && <ModalFinalizar chamado={chamado} onClose={() => setModalChamado(null)} onAviso={onAviso} />}
      {chamado && modalChamado === 'gerir' && <ModalGerir chamado={chamado} onClose={() => setModalChamado(null)} onAviso={onAviso} />}
      {chamado && modalChamado === '360' && <ModalContato360 chamado={chamado} onClose={() => setModalChamado(null)} onIr={onIr} />}
      {chamado && modalChamado === 'bloquear' && <ModalBloquear chamado={chamado} onClose={() => setModalChamado(null)} onConfirmar={() => bloquear(chamado, true, onAviso)} />}
      {horario && <ModalHorario onClose={() => setHorario(false)} onAviso={onAviso} />}
      {editando && <ModalEditarFala fala={editando} onClose={() => setEditando(null)} onAviso={onAviso} />}
      {encaminhando && <ModalEncaminhar fala={encaminhando} deChamado={chamado} onClose={() => setEncaminhando(null)} onAviso={onAviso} onIr={onIr} />}
      {/* No celular a lista e o chat não ficam lado a lado: os atalhos abrem numa folha de baixo. */}
      {chamado && atalhos && estreita && (
        <NcModal title="Atalhos" fecharLabel="Fechar" onClose={() => setAtalhos(false)}>
          <Atalhos
            semTopo
            chamado={chamado}
            emailDoCliente={emailDoChamado}
            opcoesResposta={opcoesResposta}
            podeAnexar={Boolean(real(chamado.canal) && chamado.canal !== CANAL_OO)}
            onInserirResposta={(id) => { inserirResposta(id); setAtalhos(false); }}
            onInserirTexto={(t) => { inserirTexto(t); setAtalhos(false); }}
            onAnexar={(arqs) => { adicionarArquivos(arqs); setAtalhos(false); }}
            onIr={onIr}
            onAviso={onAviso}
            onFechar={() => setAtalhos(false)}
          />
        </NcModal>
      )}

      {criando && (
        <NcModal
          title="Com quem você vai falar?"
          description="Escolha o cliente e diga o assunto. A primeira mensagem é opcional."
          fecharLabel="Cancelar"
          acaoLabel="Abrir atendimento"
          acao={abrirChamado}
          onClose={() => setCriando(false)}
        >
          <NcSelect
            label="Qual cliente?"
            value={form.cliente_id}
            onChange={(v) => {
              // Escolheu o cliente: o sistema e o contato dele já vêm preenchidos (dá para trocar).
              const cli = store.get('clientes', v);
              setForm({ ...form, cliente_id: v, sistema: form.sistema || cli?.sistema || '', contato: form.contato || cli?.contato || '' });
            }}
            options={opClientes('Escolha o cliente')}
          />
          <NcTexto
            label="Qual é o assunto?"
            value={form.assunto}
            onChange={(v) => setForm({ ...form, assunto: v })}
            erro={tentou && (!form.cliente_id || !form.assunto.trim()) ? 'Escolha o cliente e escreva o assunto.' : null}
            placeholder="Ex.: dúvida sobre a nota fiscal de serviço"
          />
          <div className="nc-form-row">
            <NcSegmentado label="Qual a urgência?" value={form.prioridade} onChange={(v) => setForm({ ...form, prioridade: v })} options={PRIORIDADES} />
            <CadastroSelect tipo="canal" label="Por onde?" value={form.canal} onChange={(v) => setForm({ ...form, canal: v })} padrao={padraoChamado('canal')} opcional={false} onAviso={onAviso} />
          </div>
          <div className="nc-form-row">
            <NcTexto label="Com quem falamos?" value={form.contato} onChange={(v) => setForm({ ...form, contato: v })} placeholder="Nome do contato" opcional />
            <NcTexto
              label="WhatsApp ou e-mail do contato"
              value={form.fone}
              onChange={(v) => setForm({ ...form, fone: v })}
              placeholder={(() => { const cli = store.get('clientes', form.cliente_id); return (form.canal === 'E-mail' ? cli?.email : cli?.telefone) || '(11) 9 9999-0000'; })()}
              ajuda="Vazio, usa o do cadastro do cliente."
              opcional
            />
          </div>
          <div className="nc-form-row">
            <CadastroSelect tipo="sistema" label="Qual sistema?" value={form.sistema} onChange={(v) => setForm({ ...form, sistema: v })} padrao={padraoChamado('sistema')} onAviso={onAviso} />
            <CadastroSelect tipo="categoria_chamado" label="Qual categoria?" value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })} padrao={padraoChamado('categoria_chamado')} onAviso={onAviso} />
          </div>
          <NcSelect label="Quem atende?" value={form.responsavel_id} onChange={(v) => setForm({ ...form, responsavel_id: v })} options={opColaboradores()} />
          <NcTextoLongo label="O que o cliente pediu?" opcional value={form.descricao} onChange={(v) => setForm({ ...form, descricao: v })} placeholder="Descreva a solicitação do cliente" />
          <NcTextoLongo label="Primeira mensagem" opcional value={form.mensagem} onChange={(v) => setForm({ ...form, mensagem: v })} />
        </NcModal>
      )}
    </>
  );
}

/* O que vai dentro da bolha além do texto: mídia do WhatsApp,
   anexos do e-mail, a mensagem original citada e o motivo da falha. */
/** A mensagem que esta fala responde: autor + trecho (para a bolha). */
function citacaoDe(f, chamado, conversa) {
  const c = f.citacao;
  if (!c) return null;
  const orig = conversa.find((x) => (c.fala_id && x.id === c.fala_id) || (c.wa_id && x.wa_id === c.wa_id));
  return { autor: orig ? autorDaFala(orig, chamado) : 'Mensagem', texto: semAssinatura(orig?.texto || c.texto || (orig?.midia ? `[${orig.midia.tipo}]` : '')).slice(0, 240) };
}

/** Editar uma mensagem nossa (WhatsApp, até 15 min depois). */
function ModalEditarFala({ fala, onClose, onAviso }) {
  const [texto, setTexto] = useState(semAssinatura(fala.texto));
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    const t = texto.trim();
    if (!t || t === semAssinatura(fala.texto)) { onClose(); return; }
    setSalvando(true);
    try { await editarWhatsapp(fala, t); onAviso('Mensagem editada — o cliente vê "editada".'); onClose(); } catch (e) { onAviso(`Não deu para editar: ${e.message}`); setSalvando(false); }
  }
  return (
    <NcModal title="Editar mensagem" description="O cliente vê o texto novo com a marca &quot;editada&quot;. O WhatsApp só permite nos primeiros 15 minutos." fecharLabel="Cancelar" acaoLabel={salvando ? 'Salvando…' : 'Salvar'} acaoDisabled={salvando || !texto.trim()} acao={salvar} onClose={onClose}>
      <NcTextoLongo label="Texto da mensagem" value={texto} onChange={setTexto} />
    </NcModal>
  );
}

/** Encaminhar para outra conversa de WhatsApp. */
function ModalEncaminhar({ fala, deChamado, onClose, onAviso, onIr }) {
  const chamados = useCollection('chamados');
  const [termo, setTermo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const t = termo.trim().toLowerCase();
  const opcoes = chamados
    .filter((c) => c.canal === 'WhatsApp' && c.id !== deChamado?.id && !contatoBloqueado(c) && (telefoneDoChamado(c) || c.wa_lid))
    .filter((c) => !t || `${quemNoChamado(c)} ${telefoneDoChamado(c)}`.toLowerCase().includes(t))
    .sort((a, b) => Number(a.status === 'resolvido') - Number(b.status === 'resolvido'))
    .slice(0, 40);
  async function para(c) {
    setEnviando(true);
    try {
      await encaminharWhatsapp(fala, c);
      onAviso({ texto: `Encaminhada para ${quemNoChamado(c)}.`, acao: { rotulo: 'Ver conversa', onClick: () => onIr(`whatsapp/${c.id}`) } });
      onClose();
    } catch (e) { onAviso(`Não deu para encaminhar: ${e.message}`); setEnviando(false); }
  }
  return (
    <NcModal title="Encaminhar para quem?" description={fala.texto ? `"${semAssinatura(fala.texto).slice(0, 120)}${semAssinatura(fala.texto).length > 120 ? '…' : ''}"` : `[${fala.midia?.tipo || 'arquivo'}]`} fecharLabel="Cancelar" onClose={onClose}>
      <NcSearch value={termo} onChange={setTermo} placeholder="Buscar contato" label="Buscar contato" />
      {opcoes.length === 0 ? <NcEmpty Icon={MessagesSquare} title="Nenhuma conversa de WhatsApp com esse nome" /> : (
        <NcList>
          {opcoes.map((c) => (
            <NcRow key={c.id} onClick={() => !enviando && para(c)}>
              <span className="nc-row-lead"><AvatarDaConversa chamado={c} size="sm" /></span>
              <span className="nc-row-main"><strong>{quemNoChamado(c)}</strong><small>{[telefoneDoChamado(c), c.codigo, c.status === 'resolvido' ? 'resolvida' : ''].filter(Boolean).join(' · ')}</small></span>
              <span className="nc-row-side"><Forward strokeWidth={1.8} aria-hidden="true" className="nc-icon" /></span>
            </NcRow>
          ))}
        </NcList>
      )}
    </NcModal>
  );
}

function ConteudoDaFala({ f, onAviso }) {
  const temAlgo = f.midia || f.anexos?.length || f.texto_completo || (f.envio === 'falhou' && f.erro);
  if (!temAlgo) return null;
  return (
    <>
      {f.midia && <span className="nc-bubble-anexos"><MidiaDaFala midia={f.midia} onAviso={onAviso} /></span>}
      {f.anexos?.length > 0 && (
        <span className="nc-bubble-anexos">
          {f.anexos.map((a) => (a.uid ? (
            <NcButton
              key={`${a.uid}-${a.index}`}
              size="sm"
              variant="quiet"
              Icon={Download}
              onClick={() => downloadAttachment({ uid: a.uid, box: a.box, index: a.index, filename: a.nome }).catch((e) => onAviso(`Não deu para baixar: ${e.message}`))}
            >
              {a.nome}
            </NcButton>
          ) : <NcTag key={`${a.nome}-${a.index}`} tone="gray">{a.nome}</NcTag>))}
        </span>
      )}
      {f.texto_completo && (
        <details className="nc-citacao">
          <summary>Ver mensagem original</summary>
          <pre>{f.texto_completo}</pre>
        </details>
      )}
      {f.envio === 'falhou' && f.erro && <small>{f.erro}</small>}
    </>
  );
}
