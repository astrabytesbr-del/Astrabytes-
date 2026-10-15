import React, { useState } from 'react';
import { Calculator, Pencil, Wallet, Plus, Trash2 } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcChip, NcSpacer, NcMetrics, NcMetric, NcSection, NcKv, NcBullet,
  NcList, NcRow, NcTag, NcDock, NcModal, NcEmpty, NcSelect, NcButton, brlCurto,
} from '../../neo';
import { NcDinheiro, NcSegmentado } from '../../neo/NcFields.jsx';
import { lerDecimal, formatarDecimal } from '../../neo/mascaras.js';
import { useCollection, useDependencias, store, doMes } from '../../dados/store.js';
import { nomeDoMes } from '../../dados/datas.js';
import { opCadastro } from '../../app/opcoes.js';
import { comNovo } from '../../neo/cadastroRapido.js';
import { ativos, totais, efetivo, opCategorias } from './regras.js';

const opAreas = (atual) => {
  const lista = [{ value: '', label: 'Sem centro de custo' }, ...opCadastro('departamento')];
  return comNovo(atual && !lista.some((o) => o.value === atual) ? [...lista, { value: atual, label: atual }] : lista, 'cadastro:departamento');
};

/* Orçamento e DRE: o previsto por categoria contra o realizado
   no mês (os lançamentos). O RainByte orçava por centro de custo
   com o realizado digitado à mão; aqui o realizado sai sozinho
   dos lançamentos da categoria, e a cor da variação segue a
   regra do original: acima de 100% estourou, acima de 85% é
   atenção. A DRE abre receitas e despesas por categoria, soma
   e chega ao resultado e à margem — do mês ou de todo o período.
   O "Área / centro de custo" do NovoOrcamentoModal continua aqui,
   opcional (cadastro de departamentos), para dizer de quem é a
   conta. O "Período" (Q1…Q4) virou "vale todo mês": o realizado
   é sempre o do mês corrente. */

const ABAS = [
  { id: 'orcamento', label: 'Orçado × realizado', Icon: Calculator },
  { id: 'dre', label: 'Resultado (DRE)', Icon: Wallet },
];

const tomDaVariacao = (pct) => (pct > 100 ? 'coral' : pct > 85 ? 'orange' : 'green');

function porCategoria(lista, tipo) {
  const mapa = {};
  lista.filter((l) => l.tipo === tipo).forEach((l) => { const k = l.categoria || 'Outros'; mapa[k] = (mapa[k] || 0) + efetivo(l); });
  return Object.entries(mapa).sort((a, b) => b[1] - a[1]);
}

export default function Orcamento({ nav, onAviso, onIr, canal }) {
  const orcamentos = useCollection('orcamentos');
  const todos = useCollection('lancamentos');
  useDependencias(['cadastros']);
  const lancamentos = ativos(todos);
  const [aba, setAba] = useState('orcamento');
  const [tudo, setTudo] = useState(false);
  const [editando, setEditando] = useState(null);
  const [apagar, setApagar] = useState(null);

  const mes = doMes(lancamentos);
  const real = (o) => mes.filter((l) => l.tipo === o.tipo && l.categoria === o.categoria).reduce((s, l) => s + efetivo(l), 0);
  const pct = (o) => (o.previsto ? Math.round((real(o) / o.previsto) * 100) : 0);
  const despesas = orcamentos.filter((o) => o.tipo === 'despesa');
  const receitas = orcamentos.filter((o) => o.tipo === 'receita');
  const estourados = despesas.filter((o) => real(o) > o.previsto);
  const prevDesp = despesas.reduce((s, o) => s + o.previsto, 0);
  const realDesp = totais(mes).despesa;
  const { saldo } = totais(mes);

  const base = tudo ? lancamentos : mes;
  const dre = totais(base);
  const recCats = porCategoria(base, 'receita');
  const despCats = porCategoria(base, 'despesa');

  function novo() {
    setEditando({ id: 'novo', tipo: 'despesa', categoria: opCategorias('despesa')[0]?.value || '', area: '', valor: '' });
  }

  function salvar() {
    const previsto = lerDecimal(editando.valor) || 0;
    if (editando.id === 'novo') {
      if (!editando.categoria) { onAviso('Escolha a categoria.'); return; }
      if (orcamentos.some((o) => o.tipo === editando.tipo && o.categoria === editando.categoria)) { onAviso('Essa categoria já tem previsto. Ajuste o que existe.'); return; }
      store.insert('orcamentos', { categoria: editando.categoria, tipo: editando.tipo, area: editando.area || '', previsto });
      onAviso(`Previsto de ${editando.categoria} incluído.`);
    } else {
      store.update('orcamentos', editando.id, { previsto, area: editando.area || '' });
      onAviso('Previsto atualizado.');
    }
    setEditando(null);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone="gold" title="Orçamento e DRE" subtitle={`${nomeDoMes()} — o que foi previsto e o que aconteceu.`} />
        <NcPanel
          toolbar={(
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Visão" />
              {aba === 'dre' && <NcChip active={tudo} onClick={() => setTudo((v) => !v)}>Todo o período</NcChip>}
              <NcSpacer />
            </>
          )}
        >
          <NcMetrics>
            <NcMetric label="Despesa prevista" value={brlCurto(prevDesp)} hint="no mês" tone="blue" />
            <NcMetric label="Despesa realizada" value={brlCurto(realDesp)} hint={`${prevDesp ? Math.round((realDesp / prevDesp) * 100) : 0}% do previsto`} tone={tomDaVariacao(prevDesp ? (realDesp / prevDesp) * 100 : 0)} />
            <NcMetric label="Acima do previsto" value={estourados.length} hint="categorias estouradas" tone={estourados.length ? 'coral' : 'green'} />
            <NcMetric label="Resultado" value={brlCurto(saldo)} hint="receita menos despesa" tone={saldo >= 0 ? 'gold' : 'coral'} />
          </NcMetrics>

          {aba === 'orcamento' ? (
            <>
              <NcSection title="Despesas por categoria">
                {despesas.length === 0 ? <NcEmpty title="Nenhuma despesa prevista" /> : despesas.map((o) => (
                  <NcBullet key={o.id} rotulo={`${o.categoria}${real(o) > o.previsto ? ' · acima do previsto' : ''}`} valor={Math.round(real(o))} meta={o.previsto} formatar={brlCurto} />
                ))}
              </NcSection>
              <NcSection title="Receitas por categoria">
                {receitas.length === 0 ? <NcEmpty title="Nenhuma receita prevista" /> : receitas.map((o) => (
                  <NcBullet key={o.id} rotulo={o.categoria} valor={Math.round(real(o))} meta={o.previsto} formatar={brlCurto} />
                ))}
              </NcSection>
              <NcSection title="Ajustar o previsto">
                <NcList>
                  {orcamentos.map((o) => (
                    <NcRow key={o.id} onClick={() => setEditando({ ...o, valor: formatarDecimal(o.previsto) })} aria-label={`Ajustar previsto de ${o.categoria}`}>
                      <span className="nc-row-lead"><Pencil strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" /></span>
                      <span className="nc-row-main"><strong>{o.categoria}</strong><small>{o.tipo === 'receita' ? 'Receita' : 'Despesa'}{o.area ? ` · ${o.area}` : ''} · previsto {brlCurto(o.previsto)} · realizado {brlCurto(real(o))}</small></span>
                      <span className="nc-row-side"><NcTag tone={o.tipo === 'receita' ? (pct(o) >= 100 ? 'green' : 'orange') : tomDaVariacao(pct(o))}>{pct(o)}%</NcTag></span>
                    </NcRow>
                  ))}
                </NcList>
              </NcSection>
            </>
          ) : (
            <NcSection title={`Demonstração do resultado — ${tudo ? 'todo o período' : nomeDoMes()}`}>
              <NcKv label="(+) Receitas">{brlCurto(dre.receita)}</NcKv>
              {recCats.length === 0 ? <NcKv label="sem receitas">{brlCurto(0)}</NcKv> : recCats.map(([cat, v]) => (
                <NcKv key={`r${cat}`} label={cat}>{brlCurto(v)}</NcKv>
              ))}
              <NcKv label="(−) Despesas">{brlCurto(dre.despesa)}</NcKv>
              {despCats.length === 0 ? <NcKv label="sem despesas">{brlCurto(0)}</NcKv> : despCats.map(([cat, v]) => (
                <NcKv key={`d${cat}`} label={cat}>{brlCurto(v)}</NcKv>
              ))}
              <NcKv label="(=) Resultado">{brlCurto(dre.saldo)}</NcKv>
              <NcKv label="Margem líquida">{dre.receita ? Math.round((dre.saldo / dre.receita) * 100) : 0}%</NcKv>
            </NcSection>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Calculator, title: `Despesa — ${prevDesp ? Math.round((realDesp / prevDesp) * 100) : 0}% do previsto`, subtitle: estourados.length ? `acima em: ${estourados.map((o) => o.categoria).join(', ')}` : 'tudo dentro do previsto' }}
        action={aba === 'orcamento'
          ? { Icon: Plus, title: 'Novo previsto', subtitle: 'Categoria e valor por mês', onClick: novo }
          : { Icon: Wallet, title: 'Ver lançamentos', subtitle: 'O detalhe do realizado', onClick: () => onIr('lancamentos') }}
      />
      {editando && !apagar && (
        <NcModal
          title={editando.id === 'novo' ? 'Prever uma categoria' : `Previsto para ${editando.categoria}`}
          description="Vale para todo mês, até você mudar de novo."
          fecharLabel="Cancelar"
          acaoLabel={editando.id === 'novo' ? 'Incluir' : 'Salvar'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {editando.id === 'novo' && (
            <>
              <NcSegmentado
                label="É receita ou despesa?"
                value={editando.tipo}
                onChange={(v) => setEditando({ ...editando, tipo: v, categoria: opCategorias(v)[0]?.value || '' })}
                options={[{ value: 'despesa', label: 'Despesa' }, { value: 'receita', label: 'Receita' }]}
              />
              <NcSelect label="Qual categoria?" value={editando.categoria} onChange={(v) => setEditando({ ...editando, categoria: v })} options={opCategorias(editando.tipo, editando.categoria)} />
            </>
          )}
          <NcSelect label="De qual área (centro de custo)?" value={editando.area || ''} onChange={(v) => setEditando({ ...editando, area: v })} options={opAreas(editando.area)} />
          <NcDinheiro label="Quanto você prevê por mês?" value={editando.valor} onChange={(v) => setEditando({ ...editando, valor: v })} />
          {editando.id !== 'novo' && (
            <div className="nc-chips">
              <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(editando)}>Tirar do orçamento</NcButton>
            </div>
          )}
        </NcModal>
      )}
      {apagar && (
        <NcModal
          title={`Tirar ${apagar.categoria} do orçamento?`}
          description="Os lançamentos continuam. Só o previsto desta categoria some."
          fecharLabel="Não, manter"
          acaoLabel="Sim, tirar"
          acao={() => { store.remove('orcamentos', apagar.id); setApagar(null); setEditando(null); onAviso('Categoria tirada do orçamento.'); }}
          onClose={() => setApagar(null)}
        />
      )}
    </>
  );
}
