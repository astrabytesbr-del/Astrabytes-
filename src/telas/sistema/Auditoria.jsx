import React, { useState } from 'react';
import {
  ScrollText, Database, Navigation, Settings, LogIn, Download, Eye, CheckCheck, FileDown, MessageSquare,
  ShieldAlert, Plug, Trash2, MonitorSmartphone, Clock3, CalendarClock, FileSpreadsheet,
} from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcKv, NcButton, NcModal } from '../../neo';
import { NcTexto, NcSwitch } from '../../neo/NcFields.jsx';
import { baixarCsv } from '../../app/exportar.js';
import { iniciaisDe, store, registrar } from '../../dados/store.js';
import { euPosso } from './Usuarios.jsx';
import { qtd } from '../../dados/texto.js';

/* Auditoria (AuditoriaView do RainByte): quem fez o quê e quando,
   em linguagem humana. O store registra sozinho toda criação,
   edição e remoção, e a moldura registra a navegação. Ninguém
   edita nem apaga um evento — o log só é lido, exportado e, pela
   retenção, podado (navegação/leitura cedo; o resto mais tarde). */

const CAT = {
  auth: ['Acesso', LogIn, 'purple'],
  nav: ['Navegação', Navigation, 'blue'],
  leitura: ['Leitura', Eye, 'teal'],
  dados: ['Mudança de dados', Database, 'green'],
  aprovacao: ['Aprovação', CheckCheck, 'gold'],
  exportacao: ['Exportação', FileDown, 'blue'],
  comunicacao: ['Comunicação', MessageSquare, 'teal'],
  seguranca: ['Segurança', ShieldAlert, 'coral'],
  integracao: ['Integração', Plug, 'orange'],
  sistema: ['Sistema', Settings, 'gray'],
};
const catDe = (e) => CAT[e.categoria] || CAT.sistema;
/** Navegação e leitura são ruído: envelhecem rápido. */
const RUIDO = new Set(['nav', 'leitura']);

const quandoFoi = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dataDe = (iso) => new Date(iso).toLocaleDateString('pt-BR');
const horaDe = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const hoje = (iso) => new Date(iso).toDateString() === new Date().toDateString();
const ehLogin = (e) => e.categoria === 'auth' && /entrou|login/.test(e.acao || '');
const duracao = (ms) => { if (!ms) return '—'; const m = Math.floor(ms / 60000); const s = Math.floor((ms % 60000) / 1000); return m > 0 ? `${m} min ${s} s` : `${s} s`; };

/** Prazos de retenção: Configurações → Auditoria (padrões do original). */
export function retencaoDoLog() {
  const c = store.settings().auditoria || {};
  return {
    nav: Number(c.audRetNav) > 0 ? Number(c.audRetNav) : 15,
    geral: Number(c.audRet) > 0 ? Number(c.audRet) : 180,
    auto: c.audAutoLimpar !== false,
  };
}

/** Poda o log pela retenção. Devolve quantos saíram (null se a
    limpeza automática estiver desligada). A moldura pode chamar
    isto uma vez por dia; a tela chama no botão. */
export function limparLogAntigo({ manual = false } = {}) {
  const r = retencaoDoLog();
  if (!manual && !r.auto) return null;
  const agora = Date.now();
  const limNav = agora - r.nav * 864e5;
  const limGer = agora - r.geral * 864e5;
  const velhos = store.list('auditoria').filter((e) => {
    const t = new Date(e.em).getTime();
    if (!t) return false;
    return t < (RUIDO.has(e.categoria) ? limNav : limGer);
  });
  const sessoes = store.list('sessoes').filter((s) => { const t = new Date(s.inicio).getTime(); return t && t < limGer; });
  velhos.forEach((e) => store.remove('auditoria', e.id));
  sessoes.forEach((s) => store.remove('sessoes', s.id));
  const n = velhos.length + sessoes.length;
  if (n) registrar({ categoria: 'sistema', acao: 'limpou_log', texto: `apagou ${n} ${qtd(n, 'evento antigo', 'eventos antigos')} do log`, meta: { removidos: n, diasNav: r.nav, diasGer: r.geral, manual } });
  return n;
}

/** Pares chave → valor de um objeto do evento (antes, depois, dados, meta). */
function Pares({ titulo, obj }) {
  if (!obj || typeof obj !== 'object' || !Object.keys(obj).length) return null;
  return (
    <NcSection title={titulo}>
      {Object.entries(obj).map(([k, v]) => <NcKv key={k} label={k}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</NcKv>)}
    </NcSection>
  );
}

/* Prazos de guarda (seção AUDITORIA do CFG_SCHEMA do original):
   ficam aqui, perto de quem limpa o log. */
function PrazosDeGuarda({ onAviso, onFechar }) {
  const c = store.settings().auditoria || {};
  const [f, setF] = useState({
    audOn: c.audOn !== false,
    audAutoLimpar: c.audAutoLimpar !== false,
    audRetNav: String(c.audRetNav ?? 15),
    audRet: String(c.audRet ?? 180),
  });
  const dias = (v) => Math.round(Number(String(v).replace(',', '.')));
  const erro = (v) => (!(dias(v) > 0) ? 'Use um número de dias maior que zero.' : null);
  return (
    <NcModal
      title="Por quanto tempo guardar o log?"
      description="Navegação e leitura envelhecem rápido; mudanças, aprovações e segurança valem guardar mais."
      fecharLabel="Cancelar"
      acaoLabel="Salvar prazos"
      acao={() => {
        if (!euPosso('dados:limpar_log')) { onAviso('Seu papel não pode mudar a guarda do log.'); return; }
        if (erro(f.audRetNav) || erro(f.audRet)) { onAviso('Confira os prazos.'); return; }
        store.saveSettings('auditoria', { audOn: f.audOn, audAutoLimpar: f.audAutoLimpar, audRetNav: dias(f.audRetNav), audRet: dias(f.audRet) });
        onAviso('Prazos de guarda salvos.');
        onFechar();
      }}
      onClose={onFechar}
    >
      <NcSwitch label="Registrar todas as ações" descricao="Desligado, ficam só entradas, segurança e exportações." checked={f.audOn} onChange={(v) => setF({ ...f, audOn: v })} />
      <NcSwitch label="Apagar sozinho o que passou do prazo" descricao="Uma vez por dia." checked={f.audAutoLimpar} onChange={(v) => setF({ ...f, audAutoLimpar: v })} />
      <div className="nc-form-row">
        <NcTexto label="Navegação e leitura (dias)" value={f.audRetNav} onChange={(v) => setF({ ...f, audRetNav: v })} inputMode="numeric" erro={erro(f.audRetNav)} />
        <NcTexto label="O resto (dias)" value={f.audRet} onChange={(v) => setF({ ...f, audRet: v })} inputMode="numeric" erro={erro(f.audRet)} />
      </div>
    </NcModal>
  );
}

function LimparAntigos({ onAviso, onIr }) {
  const [aberto, setAberto] = useState(false);
  const [prazos, setPrazos] = useState(false);
  const r = retencaoDoLog();
  return (
    <div className="nc-chips">
      <NcButton size="sm" variant="quiet" Icon={FileSpreadsheet} onClick={() => onIr('relatorios/setor:Acessos e auditoria')}>Gerar relatório…</NcButton>
      <NcButton size="sm" variant="quiet" Icon={CalendarClock} onClick={() => setPrazos(true)}>
        Guardar por {r.nav} e {r.geral} dias
      </NcButton>
      {prazos && <PrazosDeGuarda onAviso={onAviso} onFechar={() => setPrazos(false)} />}
      <NcButton
        size="sm"
        variant="quiet"
        Icon={Trash2}
        onClick={() => (euPosso('dados:limpar_log') ? setAberto(true) : onAviso('Seu papel não pode apagar eventos do log.'))}
      >
        Apagar eventos antigos
      </NcButton>
      {aberto && (
        <NcModal
          title="Apagar os eventos antigos?"
          description={`Saem a navegação e as leituras com mais de ${r.nav} dias e o resto com mais de ${r.geral} dias. Isso não volta atrás — exporte antes se precisar guardar.`}
          fecharLabel="Não, manter"
          acaoLabel="Sim, apagar"
          acao={() => {
            setAberto(false);
            const n = limparLogAntigo({ manual: true });
            onAviso(n ? `${n} ${qtd(n, 'evento antigo apagado', 'eventos antigos apagados')}.` : 'Nada a apagar — nenhum evento passou do prazo.');
          }}
          onClose={() => setAberto(false)}
        />
      )}
    </div>
  );
}

const eventos = {
  colecao: 'auditoria',
  depende: ['sessoes', 'settings'],
  nomePlural: 'eventos',
  layout: 'lista',
  objetivo: (t) => `${t.filter((e) => hoje(e.em)).length} eventos hoje · ${t.length} guardados (até 600) · só leitura`,
  placeholder: 'Buscar por pessoa, ação ou onde',
  busca: (e) => `${e.quem} ${e.texto} ${e.acao || ''} ${e.colecao || ''} ${catDe(e)[0]}`,
  abas: [
    { id: 'tudo', label: 'Tudo', Icon: ScrollText, filtro: () => true },
    { id: 'dados', label: 'Mudanças', Icon: Database, filtro: (e) => e.categoria === 'dados' || e.categoria === 'aprovacao' },
    { id: 'acesso', label: 'Acesso e navegação', Icon: LogIn, filtro: (e) => e.categoria === 'auth' || RUIDO.has(e.categoria) },
    { id: 'sistema', label: 'Sistema', Icon: Settings, filtro: (e) => ['sistema', 'seguranca', 'exportacao', 'integracao', 'comunicacao'].includes(e.categoria) },
  ],
  chips: [{ id: 'hoje', label: 'Só hoje', filtro: (e) => hoje(e.em) }],
  ordenar: (a, b) => b.em.localeCompare(a.em),
  metricas: (t) => {
    const sess = store.list('sessoes');
    return [
      { label: 'Eventos hoje', value: t.filter((e) => hoje(e.em)).length, hint: 'ações registradas', tone: 'blue' },
      { label: 'Acessos hoje', value: t.filter((e) => hoje(e.em) && ehLogin(e)).length, hint: 'entradas no sistema', tone: 'green' },
      { label: 'Sessões abertas', value: sess.filter((s) => s.status === 'ativa').length, hint: 'online agora', tone: 'purple' },
      { label: 'No histórico', value: t.length, hint: 'eventos guardados', tone: 'gray' },
    ];
  },
  topo: (_t, _v, { onAviso, onIr }) => <LimparAntigos onAviso={onAviso} onIr={onIr} />,
  linha: (e) => {
    const [rotulo, I, tone] = catDe(e);
    return {
      lead: e.quem ? { iniciais: iniciaisDe(e.quem) } : { Icon: I, tone },
      titulo: `${e.quem || 'Sistema'} ${e.texto}`,
      sub: `${quandoFoi(e.em)} · ${rotulo}${e.colecao ? ` · ${e.colecao}` : ''}`,
      tags: [{ texto: rotulo, tone }],
    };
  },
  detalhe: (e) => [
    ['Quando', new Date(e.em).toLocaleString('pt-BR')], ['Quem', e.quem || 'Sistema'], ['O quê', e.texto],
    ['Tipo', catDe(e)[0]], e.acao && ['Ação (técnico)', e.acao],
    e.colecao && ['Onde', `${e.colecao}${e.entidade_id ? ` · ${e.entidade_id}` : ''}`],
    e.sessao && ['Sessão', e.sessao],
    e.campos?.length && ['Campos alterados', e.campos.join(', ')],
  ],
  extra: (e) => (
    <>
      <Pares titulo="Antes" obj={e.antes} />
      <Pares titulo="Depois" obj={e.depois} />
      {!e.depois && <Pares titulo="Dados" obj={e.dados} />}
      <Pares titulo="Detalhes técnicos" obj={e.meta} />
    </>
  ),
  apagar: false,
  dock: {
    contexto: (v) => ({ title: `${v.length} eventos na lista`, subtitle: 'só leitura — o log não se edita' }),
    acao: {
      Icon: Download, title: 'Exportar o log', subtitle: 'Planilha CSV da lista filtrada',
      onClick: ({ visiveis: todos, onAviso }) => {
        baixarCsv(`auditoria-${new Date().toISOString().slice(0, 10)}.csv`, [
          { rotulo: 'Data', valor: (e) => dataDe(e.em) },
          { rotulo: 'Horário', valor: (e) => horaDe(e.em) },
          { rotulo: 'Responsável', valor: (e) => e.quem || 'Sistema' },
          { rotulo: 'Atividade', valor: 'texto' },
          { rotulo: 'Categoria', valor: (e) => catDe(e)[0] },
          { rotulo: 'Ação (técnico)', valor: (e) => e.acao || '' },
          { rotulo: 'Onde (técnico)', valor: (e) => [e.colecao, e.entidade_id].filter(Boolean).join(' ') },
        ], [...todos].sort((a, b) => b.em.localeCompare(a.em)));
        registrar({ categoria: 'exportacao', acao: 'exportou', colecao: 'auditoria', texto: `exportou o log de auditoria (${todos.length} eventos)` });
        onAviso('Log exportado.');
      },
    },
  },
};

/* Sessões: uma linha por entrada no sistema (início, fim, duração,
   dispositivo). Quem grava é a moldura no login/logout. */
const sessoes = {
  colecao: 'sessoes',
  depende: [],
  nomePlural: 'sessões',
  layout: 'lista',
  objetivo: (t) => `${t.filter((s) => s.status === 'ativa').length} ${qtd(t.filter((s) => s.status === 'ativa').length, 'sessão aberta', 'sessões abertas')} · ${t.length} no histórico`,
  placeholder: 'Buscar por pessoa ou dispositivo',
  busca: (s) => `${s.quem} ${s.dispositivo || ''}`,
  chips: [{ id: 'ativas', label: 'Abertas agora', filtro: (s) => s.status === 'ativa' }],
  ordenar: (a, b) => String(b.inicio).localeCompare(String(a.inicio)),
  vazio: { Icon: MonitorSmartphone, titulo: 'Nenhuma sessão registrada ainda', texto: 'Cada entrada no sistema aparece aqui, com início, fim e duração.' },
  linha: (s) => ({
    lead: { iniciais: iniciaisDe(s.quem) },
    titulo: s.quem,
    sub: `${s.inicio ? quandoFoi(s.inicio) : '—'}${s.fim ? ` até ${horaDe(s.fim)}` : ''} · ${s.dispositivo || 'dispositivo desconhecido'}`,
    tags: [{ texto: s.status === 'ativa' ? 'Aberta' : 'Encerrada', tone: s.status === 'ativa' ? 'green' : 'gray', dot: s.status === 'ativa' }],
  }),
  detalhe: (s) => [
    ['Quem', s.quem], ['Início', s.inicio ? new Date(s.inicio).toLocaleString('pt-BR') : '—'],
    ['Fim', s.fim ? new Date(s.fim).toLocaleString('pt-BR') : 'ainda aberta'], ['Duração', duracao(s.duracao_ms)],
    ['Situação', s.status === 'ativa' ? 'Aberta' : 'Encerrada'], ['Dispositivo', s.dispositivo || '—'],
  ],
  apagar: false,
  dock: {
    contexto: (v) => ({ Icon: Clock3, title: `${v.length} sessões`, subtitle: 'entradas e saídas do sistema' }),
    acao: {
      Icon: Download, title: 'Exportar sessões', subtitle: 'Planilha CSV',
      onClick: ({ todos, onAviso }) => {
        baixarCsv(`sessoes-${new Date().toISOString().slice(0, 10)}.csv`, [
          { rotulo: 'Usuário', valor: 'quem' },
          { rotulo: 'Início', valor: (s) => (s.inicio ? new Date(s.inicio).toLocaleString('pt-BR') : '') },
          { rotulo: 'Fim', valor: (s) => (s.fim ? new Date(s.fim).toLocaleString('pt-BR') : '') },
          { rotulo: 'Duração', valor: (s) => duracao(s.duracao_ms) },
          { rotulo: 'Situação', valor: (s) => (s.status === 'ativa' ? 'Aberta' : 'Encerrada') },
          { rotulo: 'Dispositivo', valor: (s) => s.dispositivo || '' },
        ], todos);
        onAviso('Sessões exportadas.');
      },
    },
  },
};

const cfg = {
  secoes: [
    { id: 'eventos', label: 'Eventos', Icon: ScrollText, cfg: eventos },
    { id: 'sessoes', label: 'Sessões', Icon: MonitorSmartphone, cfg: sessoes },
  ],
};

export default function Auditoria(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
