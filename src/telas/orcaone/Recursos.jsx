import React, { useState } from 'react';
import { ToggleRight, ToggleLeft, FlaskConical, RefreshCw, History } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag,
  NcDock, NcEmpty, NcModal, NcKv, NcNote,
} from '../../neo';
import { NcSegmentado, NcTextoLongo } from '../../neo/NcFields.jsx';
import { tabelaOO, rpcOO, erroOO, acaoOO, dataBR, dataHoraBR } from '../../integracoes/orcaoneAdmin.js';
import { EstadoOrcaone } from './Estado.jsx';
import { useLeituraOO } from './SegurancaDados.js';
import { qtd } from '../../dados/texto.js';

/* Recursos ligados, desligados e em beta no OrcaOne (tabela
   feature_flags). O modelo do OrcaOne tem só dois interruptores
   por recurso — "para todos" e "para admins" —, então "beta" aqui
   é "ligado só para admins". Não existe liberação por conta.
   A mudança fica no registro de ações do OrcaOne por gatilho do
   banco (trg_audit_feature_flags) e na Auditoria daqui. */

const ESTADOS = [
  { value: 'off', label: 'Desligado' },
  { value: 'beta', label: 'Só admins (beta)' },
  { value: 'todos', label: 'Todos os assinantes' },
];
const TOM = { off: 'gray', beta: 'orange', todos: 'green' };
const ROTULO = { off: 'Desligado', beta: 'Beta', todos: 'Para todos' };
const VALORES = { off: { enabled_for_all: false, enabled_for_admin: false }, beta: { enabled_for_all: false, enabled_for_admin: true }, todos: { enabled_for_all: true, enabled_for_admin: true } };
const FILTROS = [{ value: '', label: 'Todos' }, { value: 'todos', label: 'Ligados' }, { value: 'beta', label: 'Em beta' }, { value: 'off', label: 'Desligados' }];
/* Regras que o app do OrcaOne aplica por cima da tabela (useFeatureFlags.ts). */
const REGRA_DO_APP = {
  feature_catalog: 'O app libera para todo assinante logado, mesmo desligado aqui.',
  ai_logo_generator: 'Também depende de uma chave no código do app — se ela estiver desligada, nada aqui liga.',
  ai_description: 'Também depende de uma chave no código do app — se ela estiver desligada, nada aqui liga.',
  ai_photo_enhance: 'Também depende de uma chave no código do app — se ela estiver desligada, nada aqui liga.',
  ai_report_narrative: 'Também depende de uma chave no código do app — se ela estiver desligada, nada aqui liga.',
};

const estadoDe = (f) => (f.enabled_for_all ? 'todos' : f.enabled_for_admin ? 'beta' : 'off');

async function carregarRecursos() {
  const { data, error } = await tabelaOO('feature_flags').select('id, key, name, description, enabled_for_all, enabled_for_admin, created_at, updated_at').order('name');
  if (error) throw erroOO(error, 'manutencao');
  return data || [];
}

function mudarRecurso(f, para, motivo) {
  return acaoOO({
    texto: `recurso "${f.name}" (${f.key}): ${ROTULO[estadoDe(f)].toLowerCase()} → ${ROTULO[para].toLowerCase()}${motivo ? ` — motivo: ${motivo}` : ''}`,
    executar: async () => {
      // RLS barra sem erro: sem a capacidade, o UPDATE simplesmente não acha linha.
      const { data, error } = await tabelaOO('feature_flags').update({ ...VALORES[para], updated_at: new Date().toISOString() }).eq('id', f.id).select('id');
      if (error) throw erroOO(error, 'manutencao');
      if (!data?.length) throw new Error('Sua conta do OrcaOne não pode mudar recursos (falta a capacidade "Ligar e desligar recursos").');
      if (motivo) {
        try { await rpcOO('log_admin_action', { p_action_type: 'motivo_registrado', p_entity_type: 'feature_flag', p_entity_id: f.key, p_old_value: null, p_new_value: null, p_metadata: { motivo, via: 'AstraBytes', para } }); } catch { /* não fatal */ }
      }
    },
    invalidar: ['rec:', 'seg:registro'],
  });
}

export default function RecursosOO({ nav, onIr, onAviso, canal }) {
  const d = useLeituraOO('rec:lista', carregarRecursos);
  const [termo, setTermo] = useState('');
  const [filtro, setFiltro] = useState('');
  const [selId, setSelId] = useState(null);
  const [conf, setConf] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [erroMotivo, setErroMotivo] = useState('');

  const flags = d.valor || [];
  const conta = (e) => flags.filter((f) => estadoDe(f) === e).length;
  const t = termo.trim().toLowerCase();
  const vistos = flags.filter((f) => (!filtro || estadoDe(f) === filtro) && (!t || `${f.name} ${f.key} ${f.description || ''}`.toLowerCase().includes(t)));
  const sel = flags.find((f) => f.id === selId) || null;

  function escolher(f, para) {
    const de = estadoDe(f);
    if (para === de) return;
    if (de === 'todos' || para === 'todos') {
      setMotivo(''); setErroMotivo(''); setConf({ f, para });
      return;
    }
    mudarRecurso(f, para).then(() => onAviso(`${f.name}: ${ROTULO[para].toLowerCase()}.`)).catch((e) => onAviso(e.message));
  }
  async function confirmar() {
    if (motivo.trim().length < 5) { setErroMotivo('Escreva o motivo — muda o app de todos os assinantes.'); return; }
    try { await mudarRecurso(conf.f, conf.para, motivo.trim()); onAviso(`${conf.f.name}: ${ROTULO[conf.para].toLowerCase()}.`); setConf(null); } catch (e) { onAviso(e.message); }
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Recursos e beta" subtitle={d.valor ? `${conta('todos')} ${qtd(conta('todos'), 'ligado', 'ligados')} para todos · ${conta('beta')} em beta` : 'Liga e desliga partes do OrcaOne'} />
        <NcPanel
          flush
          toolbar={(
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar recurso pelo nome ou código" label="Buscar recursos" />
              <div className="nc-chips">{FILTROS.map((x) => <NcChip key={x.value} active={filtro === x.value} onClick={() => setFiltro(x.value)}>{x.label}</NcChip>)}</div>
              <NcSpacer />
            </>
          )}
        >
          {EstadoOrcaone({ d, area: 'manutencao', onIr }) ? <div className="nc-pane">{EstadoOrcaone({ d, area: 'manutencao', onIr })}</div> : (
            <>
              <div className="nc-pane nc-pane-topo">
                <NcMetrics>
                  <NcMetric label="Recursos" value={flags.length} hint="cadastrados no OrcaOne" tone="blue" />
                  <NcMetric label="Para todos" value={conta('todos')} hint="todo assinante vê" tone="green" />
                  <NcMetric label="Em beta" value={conta('beta')} hint="só admins veem" tone="orange" />
                  <NcMetric label="Desligados" value={conta('off')} hint="ninguém vê" tone="gray" />
                </NcMetrics>
              </div>
              <NcSplit wide>
                <div className="nc-pane">
                  {vistos.length === 0 ? <NcEmpty Icon={ToggleLeft} title="Nenhum recurso aqui">Troque o filtro ou a busca.</NcEmpty> : (
                    <NcList>
                      {vistos.map((f) => {
                        const e = estadoDe(f);
                        return (
                          <NcRow key={f.id} selected={selId === f.id} onClick={() => setSelId(f.id)}>
                            <span className="nc-row-lead">{e === 'beta' ? <FlaskConical strokeWidth={1.8} aria-hidden="true" className="nc-icon orange" /> : e === 'todos' ? <ToggleRight strokeWidth={1.8} aria-hidden="true" className="nc-icon green" /> : <ToggleLeft strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" />}</span>
                            <span className="nc-row-main"><strong>{f.name}</strong><small>{f.description || f.key}</small></span>
                            <span className="nc-row-side"><NcTag tone={TOM[e]}>{ROTULO[e]}</NcTag></span>
                          </NcRow>
                        );
                      })}
                    </NcList>
                  )}
                </div>
                <div className="nc-pane">
                  {!sel ? (
                    <NcEmpty Icon={ToggleRight} title="Escolha um recurso">Aqui você liga para todos, deixa em beta (só admins) ou desliga.</NcEmpty>
                  ) : <FichaRecurso f={sel} onEscolher={(p) => escolher(sel, p)} />}
                </div>
              </NcSplit>
            </>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: ToggleRight, title: d.valor ? `${flags.length} ${qtd(flags.length, 'recurso', 'recursos')} no OrcaOne` : 'Recursos e beta', subtitle: d.valor ? `${conta('beta')} em beta · ${conta('off')} ${qtd(conta('off'), 'desligado', 'desligados')}` : 'lendo…' }}
        action={{ Icon: RefreshCw, title: 'Atualizar', subtitle: 'Lê os recursos agora', onClick: () => (d.conexao === 'open' ? d.recarregar().then(() => onAviso('Recursos atualizados.')) : onAviso('Entre no OrcaOne em Integrações.')) }}
      />
      {conf && (
        <NcModal
          title={conf.para === 'todos' ? `Ligar "${conf.f.name}" para todos?` : `Tirar "${conf.f.name}" de todos?`}
          description={conf.para === 'todos' ? 'Todo assinante do OrcaOne passa a ver isso no app, na hora.' : `Some do app de todos os assinantes na hora${conf.para === 'beta' ? ' — continua ligado para os admins' : ''}.`}
          fecharLabel="Cancelar" acaoLabel={conf.para === 'todos' ? 'Ligar para todos' : 'Tirar de todos'} acao={confirmar} onClose={() => setConf(null)}
        >
          <NcTextoLongo label="Por quê?" value={motivo} onChange={(v) => { setMotivo(v); setErroMotivo(''); }} erro={erroMotivo} placeholder="Ex.: beta aprovado, sem erros em 2 semanas" />
        </NcModal>
      )}
    </>
  );
}

function FichaRecurso({ f, onEscolher }) {
  const h = useLeituraOO('seg:registro:feature_flag', () => rpcOO('get_admin_audit_logs', { p_limit: 200, p_offset: 0, p_entity_type: 'feature_flag' }, 'manutencao'));
  const historico = (h.valor || []).filter((l) => l.entity_id === f.key || l.entity_id === f.id).slice(0, 8);
  return (
    <>
      <NcSection title={f.name}>
        <NcSegmentado label="Para quem está ligado?" value={estadoDe(f)} options={ESTADOS} onChange={onEscolher} />
        {f.description && <NcKv label="O que é">{f.description}</NcKv>}
        <NcKv label="Código">{f.key}</NcKv>
        <NcKv label="Última mudança">{dataBR(f.updated_at || f.created_at)}</NcKv>
        {REGRA_DO_APP[f.key] && <NcKv label="Atenção">{REGRA_DO_APP[f.key]}</NcKv>}
      </NcSection>
      <NcSection title="Histórico">
        {h.erro ? <NcNote>{h.erro}</NcNote> : historico.length === 0 ? <NcEmpty Icon={History} title="Sem mudanças registradas" /> : (
          <NcList>
            {historico.map((l) => {
              const n = l.new_value || {}; const m = l.metadata || {};
              const txt = m.motivo ? `motivo: ${m.motivo}` : 'enabled_for_all' in n ? `${n.enabled_for_all ? 'ligado' : 'desligado'} para todos · ${n.enabled_for_admin ? 'ligado' : 'desligado'} para admins` : l.action_type;
              return (
                <NcRow key={l.id} statica>
                  <span className="nc-row-lead"><History strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" /></span>
                  <span className="nc-row-main"><strong>{txt}</strong><small>{l.admin_email || 'sistema'} · {dataHoraBR(l.created_at)}</small></span>
                </NcRow>
              );
            })}
          </NcList>
        )}
      </NcSection>
      <NcNote>
        Liberar para uma conta só não existe no OrcaOne: cada recurso tem só "todos" e "admins". Alguns recursos também vêm pelo plano do assinante (Pro, Premium…), independente daqui.
      </NcNote>
    </>
  );
}
