import React, { useState } from 'react';
import { Target, Plus, Pencil, Trash2, TrendingUp, Download } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcButton, NcList, NcRow, NcAvatar,
  NcTag, NcKv, NcEmpty, NcSection, NcProgress, NcDock, NcModal, NcSelect, NcMetrics, NcMetric,
} from '../../neo';
import { NcTexto, NcTextoLongo } from '../../neo/NcFields.jsx';
import { useCollection, store, iniciais, nomeColaborador, CURRENT_USER } from '../../dados/store.js';
import { FONTES_META } from '../../integracoes/orcaoneNegocio.js';
import { opColaboradores, opCadastro } from '../../app/opcoes.js';
import { baixarCsv } from '../../app/exportar.js';

/* Metas e OKRs. Objetivo é a direção; resultados esperados
   (os KRs) são os números. O progresso do objetivo é a MÉDIA
   dos resultados — nunca digitado. Atualizar um resultado é o
   gesto do dia a dia, então ele mora na ficha, sem formulário. */

export const pctKr = (kr) => Math.max(0, Math.min(100, Math.round((Number(kr.atual) / Math.max(1, Number(kr.alvo))) * 100)));
// Sem resultados esperados, vale o "progresso" digitado (registros antigos do RainByte).
const krsDe = (m) => (Array.isArray(m?.krs) ? m.krs : []);
export const pctMeta = (m) => {
  const krs = krsDe(m);
  return krs.length ? Math.round(krs.reduce((s, k) => s + pctKr(k), 0) / krs.length) : Math.max(0, Math.min(100, Number(m?.progresso) || 0));
};
const tom = (p) => (p >= 70 ? 'green' : p >= 40 ? 'orange' : 'coral');
const situacao = (p) => (p >= 70 ? 'No caminho' : p >= 40 ? 'Atenção' : 'Em risco');

/* Ciclos oferecidos (o "Período" do RainByte: trimestres e o ano),
   calculados a partir de hoje — o atual e os próximos. */
function ciclosSugeridos() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const tri = Math.floor(hoje.getMonth() / 3) + 1;
  const lista = [];
  for (let i = 0; i < 5; i += 1) {
    const t = ((tri - 1 + i) % 4) + 1;
    const a = ano + Math.floor((tri - 1 + i) / 4);
    lista.push(`T${t} ${a}`);
  }
  return [...lista, `Ano ${ano}`, `Ano ${ano + 1}`];
}
const cicloAtual = () => ciclosSugeridos()[0];
// Áreas: cadastro "departamento" quando existir.
const AREAS_PADRAO = ['Geral', 'Comercial', 'Produto', 'Suporte', 'Financeiro', 'Pessoas'];
const areas = () => { const d = opCadastro('departamento').map((o) => o.value); return d.length ? ['Geral', ...d] : AREAS_PADRAO; };

const VAZIO = { objetivo: '', ciclo: '', area: 'Geral', responsavel_id: CURRENT_USER.colaborador_id, krsTexto: '' };

export default function Metas({ nav, onAviso, canal, param }) {
  const metas = useCollection('metas');
  const [termo, setTermo] = useState('');
  const [minhas, setMinhas] = useState(false);
  const [ciclo, setCiclo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [sel, setSel] = useState(param || metas[0]?.id || null);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(VAZIO);
  const [kr, setKr] = useState(null);
  const [apagar, setApagar] = useState(null);

  const ciclos = [...new Set(metas.map((m) => m.ciclo).filter(Boolean))];
  const lista = metas.filter((m) => (!minhas || m.responsavel_id === CURRENT_USER.colaborador_id)
    && (!ciclo || m.ciclo === ciclo)
    && (!termo || `${m.objetivo} ${m.area} ${nomeColaborador(m.responsavel_id)}`.toLowerCase().includes(termo.toLowerCase())));
  const meta = metas.find((m) => m.id === sel) || lista[0] || null;
  const media = metas.length ? Math.round(metas.reduce((s, m) => s + pctMeta(m), 0) / metas.length) : 0;

  function exportar() {
    baixarCsv(`metas-${new Date().toISOString().slice(0, 10)}.csv`, [
      { rotulo: 'Objetivo', valor: 'objetivo' }, { rotulo: 'Ciclo', valor: 'ciclo' }, { rotulo: 'Área', valor: 'area' },
      { rotulo: 'Avanço', valor: (m) => `${pctMeta(m)}%` }, { rotulo: 'Situação', valor: (m) => situacao(pctMeta(m)) },
      { rotulo: 'Responsável', valor: (m) => (m.responsavel_id ? nomeColaborador(m.responsavel_id) : '') },
      { rotulo: 'Resultados esperados', valor: (m) => krsDe(m).map((k) => `${k.texto}: ${k.atual} de ${k.alvo} (${pctKr(k)}%)`).join(' | ') },
    ], lista);
    onAviso('Metas baixadas. Abre direto no Excel.');
  }

  function salvar() {
    setTentou(true);
    const linhas = form.krsTexto.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!form.objetivo.trim()) { onAviso('Escreva o objetivo.'); return; }
    // "Texto do resultado = alvo" — o número depois do igual vira o alvo.
    const krs = linhas.map((l) => {
      // "@mrr", "@pagantes", "@nps" ou "@ativos" no fim: o valor vem do OrcaOne.
      const fonte = (l.match(/@(mrr|pagantes|nps|ativos)\s*$/i) || [])[1]?.toLowerCase() || null;
      const [texto, alvo] = l.replace(/@\w+\s*$/, '').split('=').map((x) => x.trim());
      const anterior = editando !== 'nova' ? metas.find((m) => m.id === editando)?.krs?.find((k) => k.texto === texto) : null;
      return { texto, alvo: Number(String(alvo || '100').replace(/\./g, '').replace(',', '.')) || 100, atual: anterior?.atual ?? 0, ...(fonte ? { fonte } : {}) };
    });
    const dados = { objetivo: form.objetivo.trim(), ciclo: form.ciclo, area: form.area, responsavel_id: form.responsavel_id, krs };
    if (editando === 'nova') { const m = store.insert('metas', dados); setSel(m.id); onAviso('Meta criada.'); }
    else { store.update('metas', editando, dados); onAviso('Meta atualizada.'); }
    setEditando(null);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Metas e OKRs" subtitle={`${metas.length} objetivos no ciclo · ${media}% de avanço médio`} />
        <NcPanel
          flush
          toolbar={
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar objetivos" label="Buscar metas" />
              {ciclos.length > 1 && <NcSelect compacto label="Qual ciclo?" value={ciclo} onChange={setCiclo} options={[{ value: '', label: 'Todos os ciclos' }, ...ciclos.map((c) => ({ value: c, label: c }))]} />}
              <NcChip active={minhas} onClick={() => setMinhas((v) => !v)}>Só as minhas</NcChip>
              <NcSpacer />
              <NcButton size="sm" variant="quiet" Icon={Download} onClick={exportar}>Exportar</NcButton>
              {meta && (
                <>
                  <NcButton size="sm" Icon={Pencil} onClick={() => { setTentou(false); setForm({ ...meta, krsTexto: krsDe(meta).map((k) => `${k.texto} = ${k.alvo}${k.fonte ? ` @${k.fonte}` : ''}`).join('\n') }); setEditando(meta.id); }}>Editar</NcButton>
                  <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(meta)}>Apagar</NcButton>
                </>
              )}
            </>
          }
        >
          <NcSplit wide>
            <div className="nc-pane">
              <NcMetrics>
                <NcMetric label="No caminho" value={metas.filter((m) => pctMeta(m) >= 70).length} hint="70% ou mais" tone="green" />
                <NcMetric label="Atenção" value={metas.filter((m) => pctMeta(m) >= 40 && pctMeta(m) < 70).length} hint="entre 40% e 70%" tone="orange" />
                <NcMetric label="Em risco" value={metas.filter((m) => pctMeta(m) < 40).length} hint="abaixo de 40%" tone="coral" />
                <NcMetric label="Avanço médio" value={`${media}%`} hint={`${metas.length} objetivos`} tone="purple" />
              </NcMetrics>
              {lista.length === 0 ? <NcEmpty Icon={Target} title="Nenhuma meta aqui" /> : (
                <NcList>
                  {lista.map((m) => (
                    <NcRow key={m.id} selected={meta?.id === m.id} onClick={() => setSel(m.id)}>
                      <span className="nc-row-lead"><NcAvatar iniciais={iniciais(m.responsavel_id)} size="sm" /></span>
                      <span className="nc-row-main"><strong>{m.objetivo}</strong><small>{m.area || 'Geral'} · {m.ciclo || 'sem ciclo'} · {krsDe(m).length} resultados · {m.responsavel_id ? nomeColaborador(m.responsavel_id) : 'sem responsável'}</small></span>
                      <span className="nc-row-side"><NcTag tone={tom(pctMeta(m))}>{pctMeta(m)}% · {situacao(pctMeta(m))}</NcTag></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </div>
            <div className="nc-pane">
              {!meta ? <NcEmpty Icon={Target} title="Escolha um objetivo" /> : (
                <>
                  <NcSection title={meta.objetivo}>
                    <NcProgress value={pctMeta(meta)} tone={tom(pctMeta(meta))} />
                    <NcKv label="Avanço">{pctMeta(meta)}% — média dos resultados</NcKv>
                    <NcKv label="Responsável">{meta.responsavel_id ? nomeColaborador(meta.responsavel_id) : 'Ninguém ainda'}</NcKv>
                    <NcKv label="Ciclo">{meta.ciclo} · {meta.area}</NcKv>
                  </NcSection>
                  {krsDe(meta).length === 0 && <NcEmpty Icon={TrendingUp} title="Sem resultados esperados">Edite a meta e escreva um por linha, com o alvo depois do sinal de igual.</NcEmpty>}
                  {krsDe(meta).length > 0 && <NcSection title="Resultados esperados — clique para atualizar">
                    <NcList>
                      {krsDe(meta).map((k, i) => (
                        <NcRow key={k.texto} onClick={() => (k.fonte ? onAviso(`Este resultado vem do OrcaOne (${FONTES_META[k.fonte]}) e se atualiza sozinho.`) : setKr({ meta, i, valor: String(k.atual) }))}>
                          <span className="nc-row-lead"><TrendingUp strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tom(pctKr(k))}`} /></span>
                          <span className="nc-row-main"><strong>{k.texto}</strong><small>{Number(k.atual).toLocaleString('pt-BR')} de {Number(k.alvo).toLocaleString('pt-BR')}{k.fonte ? ` · vem do OrcaOne (${FONTES_META[k.fonte]})` : ''}</small></span>
                          <span className="nc-row-side"><NcTag tone={tom(pctKr(k))}>{pctKr(k)}%</NcTag></span>
                        </NcRow>
                      ))}
                    </NcList>
                  </NcSection>}
                </>
              )}
            </div>
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: Target, title: meta ? `${meta.objetivo.slice(0, 40)} — ${pctMeta(meta)}%` : `${metas.length} objetivos`, subtitle: meta ? situacao(pctMeta(meta)) : `${media}% de avanço médio` }}
        action={{ Icon: Plus, title: 'Nova meta', subtitle: 'Objetivo e resultados', onClick: () => { setForm({ ...VAZIO, ciclo: cicloAtual() }); setTentou(false); setEditando('nova'); } }}
      />

      {editando && (
        <NcModal
          title={editando === 'nova' ? 'Qual é o objetivo?' : 'Editar meta'}
          description="Um resultado por linha, com o alvo depois do sinal de igual. Ex.: Clientes novos = 5"
          fecharLabel="Cancelar"
          acaoLabel={editando === 'nova' ? 'Criar meta' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          <NcTexto label="Aonde queremos chegar?" value={form.objetivo} onChange={(v) => setForm({ ...form, objetivo: v })} erro={tentou && !form.objetivo.trim() ? 'Escreva o objetivo.' : null} placeholder="Reduzir o tempo médio de atendimento" autoFocus />
          <div className="nc-form-row">
            <NcSelect label="Quem responde?" value={form.responsavel_id || ''} onChange={(v) => setForm({ ...form, responsavel_id: v || null })} options={opColaboradores('Ninguém por enquanto')} />
            <NcSelect label="De qual área?" value={form.area} onChange={(v) => setForm({ ...form, area: v })} options={[...new Set([...areas(), form.area].filter(Boolean))]} novo="cadastro:departamento" />
          </div>
          <NcSelect label="Em qual ciclo?" value={form.ciclo} onChange={(v) => setForm({ ...form, ciclo: v })} options={[...new Set([...ciclosSugeridos(), form.ciclo].filter(Boolean))]} />
          <NcTextoLongo label="Resultados esperados" value={form.krsTexto} onChange={(v) => setForm({ ...form, krsTexto: v })} placeholder={'Primeira resposta em até 15 min = 100\nClientes novos = 5\nMRR do OrcaOne = 5000 @mrr'} ajuda="Um por linha: texto = alvo. Termine com @mrr, @pagantes, @nps ou @ativos para o valor vir do OrcaOne sozinho. Pode deixar para depois." />
        </NcModal>
      )}

      {kr && (
        <NcModal
          title={kr.meta.krs[kr.i].texto}
          description={`Alvo: ${Number(kr.meta.krs[kr.i].alvo).toLocaleString('pt-BR')}. O avanço do objetivo se recalcula sozinho.`}
          fecharLabel="Cancelar"
          acaoLabel="Atualizar"
          acao={() => {
            const krs = kr.meta.krs.map((k, j) => (j === kr.i ? { ...k, atual: Number(String(kr.valor).replace(/\./g, '').replace(',', '.')) || 0 } : k));
            store.update('metas', kr.meta.id, { krs });
            setKr(null);
            onAviso('Resultado atualizado.');
          }}
          onClose={() => setKr(null)}
        >
          <NcTexto label="Onde estamos agora?" value={kr.valor} onChange={(v) => setKr({ ...kr, valor: v })} inputMode="decimal" autoFocus />
        </NcModal>
      )}

      {apagar && (
        <NcModal title={`Apagar “${apagar.objetivo}”?`} description="Os resultados somem junto. Isso não volta atrás." fecharLabel="Não, manter" acaoLabel="Sim, apagar" acao={() => { store.remove('metas', apagar.id); setApagar(null); setSel(null); onAviso('Meta apagada.'); }} onClose={() => setApagar(null)} />
      )}
    </>
  );
}
