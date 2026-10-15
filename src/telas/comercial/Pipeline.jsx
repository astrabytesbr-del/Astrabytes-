import React, { useMemo, useState } from 'react';
import { Filter, Plus, Trophy, Pencil, Trash2, ChevronRight } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSearch, NcChip, NcSpacer, NcTag, NcAvatar, NcEmpty, NcDock,
  NcModal, NcSelect, NcKv, NcButton, NcMetrics, NcMetric, brlCurto,
} from '../../neo';
import { NcTexto, NcDinheiro } from '../../neo/NcFields.jsx';
import { lerDecimal, formatarDecimal } from '../../neo/mascaras.js';
import { useCollection, store, iniciais, nomeColaborador, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores, opCadastro } from '../../app/opcoes.js';
import { hojeBR, quando } from '../../dados/datas.js';

/* Pipeline: o funil de vendas como quadro. Arrastar muda a
   etapa. Ganhar cria o cliente sozinho (automação do RainByte);
   perder pede o motivo — é ele que ensina a vender melhor. */

export const ETAPAS = [
  { id: 'novo', nome: 'Novo' },
  { id: 'qualificado', nome: 'Qualificado' },
  { id: 'proposta', nome: 'Proposta' },
  { id: 'negociacao', nome: 'Negociação' },
  { id: 'ganho', nome: 'Ganho' },
  { id: 'perdido', nome: 'Perdido' },
];
const VAZIO = { empresa: '', contato: '', valor: '', responsavel_id: CURRENT_USER.colaborador_id, origem: 'Site', etapa: 'novo' };
const ORIGENS = ['Site', 'Indicação', 'WhatsApp', 'Feira', 'Outro'];

export default function Pipeline({ nav, onAviso, onIr, canal, param }) {
  const leads = useCollection('leads');
  const [termo, setTermo] = useState('');
  const [meus, setMeus] = useState(false);
  const [aberto, setAberto] = useState(param && param !== 'novo' ? param : null);
  const [editando, setEditando] = useState(param === 'novo' ? 'novo' : null);
  const [form, setForm] = useState(VAZIO);
  const [perder, setPerder] = useState(null);
  const [apagar, setApagar] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [arrastando, setArrastando] = useState(null);
  const [alvo, setAlvo] = useState(null);

  const vis = useMemo(() => leads.filter((l) => (!meus || l.responsavel_id === CURRENT_USER.colaborador_id)
    && (!termo || `${l.empresa} ${l.contato}`.toLowerCase().includes(termo.toLowerCase()))), [leads, termo, meus]);
  const abertos = leads.filter((l) => !['ganho', 'perdido'].includes(l.etapa));
  const fechados = leads.filter((l) => ['ganho', 'perdido'].includes(l.etapa));
  const conversao = fechados.length ? Math.round((leads.filter((l) => l.etapa === 'ganho').length / fechados.length) * 100) : 0;
  const lead = leads.find((l) => l.id === aberto) || null;

  function mover(l, etapa) {
    if (!l || l.etapa === etapa) return;
    if (etapa === 'perdido') { setPerder(l); setMotivo(''); return; }
    store.update('leads', l.id, { etapa, atualizado: hojeBR() });
    if (etapa === 'ganho') {
      // Automação do RainByte (api.leads.move): ganho cria o cliente — uma vez só.
      // O contrato não nasce sozinho: ele é registrado em Contratos.
      const existente = store.list('clientes').find((c) => c.nome.toLowerCase() === l.empresa.toLowerCase());
      // Como no original, o aviso só sai quando o lead ganha o cliente pela primeira vez.
      if (!l.cliente_id) {
        const c = existente || store.insert('clientes', { nome: l.empresa, contato: l.contato || '', cargo: '', documento: '', email: '', telefone: '', cidade: '', sistema: 'RainERP', status: 'ativo', contrato_fim: null, obs: '' });
        store.update('leads', l.id, { cliente_id: c.id });
        store.notificar({ titulo: `Lead ${l.empresa} ganho → cliente criado`, detalhe: `${brlCurto(l.valor)} · com ${nomeColaborador(l.responsavel_id)}`, categoria: 'Clientes', rota: `clientes/${c.id}` });
      }
      onAviso(`${l.empresa} ganho! Já está no cadastro de clientes.`);
    } else {
      onAviso(`${l.empresa} foi para ${ETAPAS.find((e) => e.id === etapa).nome}.`);
    }
  }

  // Só a empresa é obrigatória (NovoLeadModal); o valor entra como zero se vier vazio.
  function salvar() {
    if (!form.empresa.trim()) { onAviso('Diga qual é a empresa.'); return; }
    const valor = lerDecimal(form.valor) || 0;
    const { etapa, ...resto } = form;
    const dados = { ...resto, empresa: form.empresa.trim(), valor, atualizado: hojeBR() };
    if (editando === 'novo') {
      const criado = store.insert('leads', { ...dados, etapa: etapa === 'ganho' || etapa === 'perdido' ? 'novo' : etapa });
      if (etapa === 'ganho' || etapa === 'perdido') mover(criado, etapa);
      onAviso(`${dados.empresa} entrou no funil.`);
    } else { store.update('leads', editando, dados); onAviso('Alterações salvas.'); }
    setEditando(null);
  }

  // "Avançar ▸" do CrmView: próxima etapa do funil (até Ganho).
  const proxima = (l) => {
    const i = ETAPAS.findIndex((e) => e.id === l.etapa);
    return ['ganho', 'perdido'].includes(l.etapa) ? null : ETAPAS[i + 1];
  };

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Pipeline" subtitle={`${brlCurto(abertos.reduce((s, l) => s + (l.valor || 0), 0))} em negociação · ${conversao}% das fechadas viraram venda`} />
        <NcPanel
          flush
          toolbar={
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por empresa ou contato" label="Buscar oportunidades" />
              <NcChip active={meus} onClick={() => setMeus((v) => !v)}>Só as minhas</NcChip>
              <NcSpacer />
            </>
          }
        >
          <div className="nc-pane nc-pane-topo">
            <NcMetrics>
              <NcMetric label="Leads ativos" value={abertos.length} hint="no funil" tone="blue" />
              <NcMetric label="Em negociação" value={brlCurto(abertos.reduce((s, l) => s + (l.valor || 0), 0))} hint="valor do funil" tone="gold" />
              <NcMetric label="Ganhos" value={leads.filter((l) => l.etapa === 'ganho').length} hint="fechados" tone="green" />
              <NcMetric label="Conversão" value={`${conversao}%`} hint="das fechadas viraram venda" tone="purple" />
            </NcMetrics>
          </div>
          <div className="nc-board nc-pane">
            {ETAPAS.map((e) => {
              const daEtapa = vis.filter((l) => l.etapa === e.id);
              return (
                <div
                  key={e.id}
                  className={`nc-col${alvo === e.id ? ' alvo' : ''}`}
                  onDragOver={(ev) => { ev.preventDefault(); if (alvo !== e.id) setAlvo(e.id); }}
                  onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setAlvo(null); }}
                  onDrop={(ev) => { ev.preventDefault(); mover(leads.find((l) => l.id === arrastando), e.id); setArrastando(null); setAlvo(null); }}
                >
                  <div className="nc-col-head">
                    <strong>{e.nome}</strong>
                    <span className="nc-count">{daEtapa.length}</span>
                  </div>
                  <div className="nc-col-body">
                    {daEtapa.length === 0 ? <NcEmpty title="Vazio">Arraste uma oportunidade para cá.</NcEmpty> : daEtapa.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        draggable="true"
                        className={`nc-card${arrastando === l.id ? ' arrastando' : ''}`}
                        aria-selected={aberto === l.id}
                        aria-label={`${l.empresa}, ${brlCurto(l.valor)}, em ${e.nome}. Abrir.`}
                        onDragStart={(ev) => { setArrastando(l.id); ev.dataTransfer.effectAllowed = 'move'; }}
                        onDragEnd={() => { setArrastando(null); setAlvo(null); }}
                        onClick={() => setAberto(l.id)}
                      >
                        <span className="nc-card-title">{l.empresa}</span>
                        <span className="nc-card-meta">
                          <NcTag tone={e.id === 'ganho' ? 'green' : e.id === 'perdido' ? 'gray' : 'gold'}>{brlCurto(l.valor)}</NcTag>
                        </span>
                        <span className="nc-card-foot">
                          <NcAvatar iniciais={iniciais(l.responsavel_id)} size="sm" />
                          <span>{l.contato}</span>
                          <NcSpacer />
                          <span>{quando(l.atualizado)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: Filter, title: `Funil — ${brlCurto(abertos.reduce((s, l) => s + (l.valor || 0), 0))}`, subtitle: `${abertos.length} abertas · ${leads.filter((l) => l.etapa === 'ganho').length} ganhas` }}
        action={{ Icon: Plus, title: 'Nova oportunidade', subtitle: 'Empresa, contato e valor', onClick: () => { setForm(VAZIO); setEditando('novo'); } }}
      />

      {lead && !editando && !perder && !apagar && (
        <NcModal
          title={lead.empresa}
          description={`${ETAPAS.find((e) => e.id === lead.etapa)?.nome || 'Novo'} · ${brlCurto(lead.valor)}`}
          fecharLabel="Fechar"
          acaoLabel={!['ganho', 'perdido'].includes(lead.etapa) ? 'Marcar como ganho' : undefined}
          acao={!['ganho', 'perdido'].includes(lead.etapa) ? () => { mover(lead, 'ganho'); setAberto(null); } : undefined}
          onClose={() => setAberto(null)}
        >
          <NcKv label="Contato">{lead.contato}</NcKv>
          <NcKv label="Responsável">{nomeColaborador(lead.responsavel_id)}</NcKv>
          <NcKv label="Origem">{lead.origem}</NcKv>
          <NcKv label="Última conversa">{quando(lead.atualizado)}</NcKv>
          {lead.motivo && <NcKv label="Por que perdemos">{lead.motivo}</NcKv>}
          <NcSelect label="Levar para outra etapa" value={lead.etapa} onChange={(v) => { mover(lead, v); }} options={ETAPAS.map((e) => ({ value: e.id, label: e.nome }))} />
          <div className="nc-chips">
            {proxima(lead) && <NcButton size="sm" Icon={ChevronRight} onClick={() => mover(lead, proxima(lead).id)}>{`Avançar para ${proxima(lead).nome}`}</NcButton>}
            {lead.cliente_id && <NcButton size="sm" Icon={Trophy} onClick={() => onIr(`clientes/${lead.cliente_id}`)}>Ver cliente</NcButton>}
            <NcButton size="sm" Icon={Pencil} onClick={() => { setForm({ ...VAZIO, ...lead, empresa: lead.empresa || '', contato: lead.contato || '', origem: lead.origem || VAZIO.origem, responsavel_id: lead.responsavel_id || '', valor: formatarDecimal(lead.valor || 0) }); setEditando(lead.id); setAberto(null); }}>Editar</NcButton>
            <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(lead)}>Apagar</NcButton>
          </div>
        </NcModal>
      )}

      {editando && (
        <NcModal
          title={editando === 'novo' ? 'Qual é a oportunidade?' : `Editar ${form.empresa}`}
          description="Valor é a estimativa do contrato. Ela soma no funil."
          fecharLabel="Cancelar"
          acaoLabel={editando === 'novo' ? 'Incluir no funil' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          <div className="nc-form-row">
            <NcTexto label="Empresa" value={form.empresa} onChange={(v) => setForm({ ...form, empresa: v })} autoFocus />
            <NcTexto label="Com quem falamos?" value={form.contato} onChange={(v) => setForm({ ...form, contato: v })} opcional />
          </div>
          <div className="nc-form-row">
            <NcDinheiro label="Valor estimado" value={form.valor} onChange={(v) => setForm({ ...form, valor: v })} opcional />
            <NcSelect label="De onde veio?" value={form.origem} onChange={(v) => setForm({ ...form, origem: v })} options={opCadastro('origem_lead').length ? opCadastro('origem_lead') : ORIGENS} novo="cadastro:origem_lead" />
          </div>
          <div className="nc-form-row">
            <NcSelect label="Quem cuida?" value={form.responsavel_id || ''} onChange={(v) => setForm({ ...form, responsavel_id: v || null })} options={opColaboradores('Ninguém por enquanto')} />
            {editando === 'novo' && <NcSelect label="Em que etapa?" value={form.etapa} onChange={(v) => setForm({ ...form, etapa: v })} options={ETAPAS.map((e) => ({ value: e.id, label: e.nome }))} />}
          </div>
        </NcModal>
      )}

      {apagar && (
        <NcModal
          title={`Apagar a oportunidade ${apagar.empresa}?`}
          description="Ela sai do funil e das contas de conversão. Isso não volta atrás."
          fecharLabel="Não, manter"
          acaoLabel="Sim, apagar"
          acao={() => { store.remove('leads', apagar.id); setApagar(null); setAberto(null); onAviso('Oportunidade removida.'); }}
          onClose={() => setApagar(null)}
        />
      )}

      {perder && (
        <NcModal
          title={`Por que perdemos ${perder.empresa}?`}
          description="Uma frase basta. É o que mais ensina a vender melhor."
          fecharLabel="Não, manter aberta"
          acaoLabel="Marcar como perdida"
          acaoDisabled={!motivo.trim()}
          acao={() => { store.update('leads', perder.id, { etapa: 'perdido', motivo: motivo.trim(), atualizado: hojeBR() }); onAviso('Registrado como perdida.'); setPerder(null); setAberto(null); }}
          onClose={() => setPerder(null)}
        >
          <NcTexto label="O que aconteceu?" value={motivo} onChange={setMotivo} placeholder="Ex.: preço acima do orçamento" autoFocus />
        </NcModal>
      )}
    </>
  );
}
