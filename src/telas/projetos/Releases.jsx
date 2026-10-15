import React, { useMemo, useState } from 'react';
import { Rocket, Sparkles, Bug, PartyPopper } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcList, NcRow, NcTag, NcEmpty, NcProgress, NcModal } from '../../neo';
import { criticasAbertas } from './Roadmap.jsx';
import { store, concluida } from '../../dados/store.js';
import { quando, hojeBR, dataRelativa, chaveBR } from '../../dados/datas.js';
import { pegar } from './comum.js';

/* Releases: versões e changelog. O changelog NÃO é digitado:
   são as tarefas ligadas à versão, separadas em novidades e
   correções pela etiqueta "Bug". */

export const ESTADOS_RELEASE = {
  planejada: ['Planejada', 'purple'],
  desenvolvimento: ['Em desenvolvimento', 'blue'],
  teste: ['Em teste', 'orange'],
  lancada: ['Lançada', 'green'],
};

const estadoDe = (r) => pegar(ESTADOS_RELEASE, r.status);

export function changelog(releaseId) {
  const ts = store.list('tarefas').filter((t) => t.release_id === releaseId);
  const ehBug = (t) => (t.tags || []).some((x) => /bug/i.test(x));
  return { ts, feitas: ts.filter(concluida), novidades: ts.filter((t) => !ehBug(t)), correcoes: ts.filter(ehBug) };
}

function Lista({ itens, Icon, vazio }) {
  if (!itens.length) return <NcEmpty Icon={Icon} title={vazio} />;
  return (
    <NcList>
      {itens.map((t) => (
        <NcRow key={t.id} statica>
          <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo}</small></span>
          <span className="nc-row-side"><NcTag tone={concluida(t) ? 'green' : 'gray'}>{concluida(t) ? 'Pronto' : 'Em aberto'}</NcTag></span>
        </NcRow>
      ))}
    </NcList>
  );
}

const AMBIENTES = ['Produção', 'Homologação', 'Local'];

/** Lança a versão: data de hoje, produção, roadmap entregue e aviso ao time. */
function lancar(r, onAviso) {
  store.update('releases', r.id, { status: 'lancada', data: hojeBR(), ambiente: 'Produção' });
  store.list('roadmap').filter((i) => i.release_id === r.id).forEach((i) => store.update('roadmap', i.id, { status: 'entregue' }));
  store.notificar({ titulo: `${r.versao} foi lançada`, detalhe: r.nome, categoria: 'Sua equipe', rota: `releases/${r.id}` });
  onAviso(`${r.versao} lançada. O roadmap foi atualizado.`);
}

/** "Marcar como lançada". Regra do RainByte: a versão só fecha com
    as correções críticas zeradas — com alguma aberta, pede confirmação. */
const acoesDaVersao = (pedirConfirmacao) => (r, { onAviso }) => [
  r.status !== 'lancada' && {
    label: 'Marcar como lançada', Icon: PartyPopper,
    onClick: () => {
      if (criticasAbertas(r.id).length) { pedirConfirmacao(r); return; }
      lancar(r, onAviso);
    },
  },
];

const cfg = {
  colecao: 'releases',
  depende: ['tarefas', 'roadmap', 'sprints'],
  nomePlural: 'versões',
  objetivo: (todos) => {
    const prox = todos.filter((r) => r.status !== 'lancada').sort((a, b) => chaveBR(a.data).localeCompare(chaveBR(b.data)))[0];
    return prox ? `Próxima: ${prox.versao}${prox.nome ? ` — ${prox.nome}` : ''}${prox.data ? `, ${quando(prox.data)}` : ', ainda sem data'}` : 'Nenhuma versão pela frente';
  },
  busca: (r) => `${r.versao} ${r.nome || ''} ${r.notas || ''}`,
  chips: [{ id: 'abertas', label: 'Ainda não lançadas', filtro: (r) => r.status !== 'lancada' }],
  // Mais nova primeiro, como no RainByte (ordem pela versão).
  ordenar: (a, b) => String(b.versao).localeCompare(String(a.versao), 'pt-BR', { numeric: true }),
  metricas: (todos) => [
    { label: 'Versões', value: todos.length, hint: 'no total', tone: 'blue' },
    { label: 'Lançadas', value: todos.filter((r) => r.status === 'lancada').length, hint: 'em produção', tone: 'green' },
    { label: 'Em desenvolvimento', value: todos.filter((r) => ['desenvolvimento', 'teste'].includes(r.status)).length, hint: 'incluindo as em teste', tone: 'orange' },
    { label: 'Planejadas', value: todos.filter((r) => r.status === 'planejada').length, hint: 'ainda não começaram', tone: 'purple' },
  ],
  linha: (r) => {
    const c = changelog(r.id);
    return {
      lead: { Icon: Rocket, tone: estadoDe(r)[1] },
      titulo: r.nome ? `${r.versao} — ${r.nome}` : r.versao,
      sub: `${r.ambiente || '—'} · ${r.data ? `${r.status === 'lancada' ? 'lançada' : 'prevista'} ${quando(r.data)}` : 'sem data'} · ${c.feitas.length} de ${c.ts.length} tarefas concluídas`,
      tags: [{ texto: estadoDe(r)[0], tone: estadoDe(r)[1] }],
    };
  },
  detalhe: (r) => [
    ['Situação', estadoDe(r)[0]],
    r.status !== 'lancada' && ['Correções críticas', criticasAbertas(r.id).length ? `${criticasAbertas(r.id).length} em aberto — zere antes de lançar` : 'nenhuma em aberto'],
    ['Data', r.data ? `${r.data} · ${quando(r.data)}` : 'sem data'],
    ['Ambiente', r.ambiente],
    r.notas && ['Notas', r.notas],
  ],
  extra: (r) => {
    const c = changelog(r.id);
    const pct = c.ts.length ? Math.round((c.feitas.length / c.ts.length) * 100) : 0;
    return (
      <>
        <NcSection title={`Pronto para lançar · ${pct}%`}><NcProgress value={pct} tone={pct === 100 ? 'green' : 'blue'} /></NcSection>
        <NcSection title={`Novidades · ${c.novidades.length}`}><Lista itens={c.novidades} Icon={Sparkles} vazio="Nenhuma novidade ligada" /></NcSection>
        <NcSection title={`Correções · ${c.correcoes.length}`}><Lista itens={c.correcoes} Icon={Bug} vazio="Nenhuma correção ligada" /></NcSection>
      </>
    );
  },
  campos: [
    { k: 'versao', l: 'Número da versão', t: 'texto', obrigatorio: true, foco: true, placeholder: 'v5.2.0', meia: true },
    { k: 'status', l: 'Em que pé está?', t: 'select', opcoes: Object.entries(ESTADOS_RELEASE).map(([value, [label]]) => ({ value, label })), meia: true },
    { k: 'nome', l: 'Nome ou tema', t: 'texto', placeholder: 'Ex.: Módulo fiscal avançado' },
    { k: 'ambiente', l: 'Em qual ambiente?', t: 'select', opcoes: (f) => [...new Set([...AMBIENTES, f.ambiente].filter(Boolean))], meia: true },
    { k: 'data', l: 'Data prevista ou de lançamento', t: 'data', meia: true },
    { k: 'notas', l: 'Notas da versão', t: 'longo', ajuda: 'Resumo, observações de deploy, mudanças que quebram. O changelog sai sozinho das tarefas.' },
  ],
  form: {
    titulo: 'Qual é a nova versão?',
    acao: 'Criar versão',
    dock: 'Nova versão', dockSub: 'Número, nome e data',
    padrao: () => ({ status: 'planejada', data: dataRelativa(30), ambiente: 'Produção', nome: '', notas: '' }),
    avisoCriado: (r) => `${r.versao} criada. Ligue tarefas a ela pelo quadro.`,
  },
  apagar: {
    descricao: () => 'As tarefas, sprints e itens do roadmap ligados não são apagados — só perdem o vínculo com a versão.',
    executar: (r) => {
      store.list('tarefas').filter((t) => t.release_id === r.id).forEach((t) => store.update('tarefas', t.id, { release_id: null }));
      store.list('roadmap').filter((i) => i.release_id === r.id).forEach((i) => store.update('roadmap', i.id, { release_id: null }));
      store.list('sprints').filter((s) => s.release_id === r.id).forEach((s) => store.update('sprints', s.id, { release_id: null }));
      store.remove('releases', r.id);
    },
  },
  dock: {
    contexto: (vis, sel) => {
      if (!sel) return { title: `${vis.length} versões`, subtitle: 'changelog automático pelo quadro' };
      const c = changelog(sel.id);
      return { title: `${sel.versao} — ${estadoDe(sel)[0]}`, subtitle: `${c.feitas.length} de ${c.ts.length} itens prontos` };
    },
  },
};

export default function Releases(props) {
  const [confirmar, setConfirmar] = useState(null);
  const cfgTela = useMemo(() => ({ ...cfg, acoes: acoesDaVersao(setConfirmar) }), []);
  const n = confirmar ? criticasAbertas(confirmar.id).length : 0;
  return (
    <>
      <TelaRegistros cfg={cfgTela} {...props} />
      {confirmar && (
        <NcModal
          title={`Lançar ${confirmar.versao} com correção crítica aberta?`}
          description={`Ainda ${n === 1 ? 'há 1 correção crítica' : `há ${n} correções críticas`} desta versão no roadmap. O combinado é lançar só com elas zeradas.`}
          fecharLabel="Não, esperar as correções"
          acaoLabel="Sim, lançar assim mesmo"
          acao={() => { lancar(confirmar, props.onAviso); setConfirmar(null); }}
          onClose={() => setConfirmar(null)}
        />
      )}
    </>
  );
}
