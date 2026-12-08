import React from 'react';
import { Link2, Map as MapIcon, Rocket } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSection, NcList, NcRow, NcTag, NcEmpty, NcProgress, NcDock, NcKv,
} from '../../neo';
import { useCollection, concluida } from '../../dados/store.js';
import { quando } from '../../dados/datas.js';
import { ESTADOS_RELEASE } from './Releases.jsx';
import { ESTADOS_ROADMAP } from './Roadmap.jsx';
import { pegar } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* Rastreabilidade: a cadeia Roadmap → Sprint → Release, por
   versão. Responde "o que prometemos, onde está sendo feito e
   quanto falta" sem abrir três telas. */

const ehBug = (t) => (t.tags || []).some((x) => /bug/i.test(x));
const lista = (itens) => (itens.length ? itens.map((i) => `${i.titulo} (${pegar(ESTADOS_ROADMAP, i.status)[0].toLowerCase()})`).join(' · ') : 'nenhum');

export default function Rastreabilidade({ nav, onIr, canal }) {
  const releases = useCollection('releases');
  const roadmap = useCollection('roadmap');
  const tarefas = useCollection('tarefas');
  const sprints = useCollection('sprints');
  const colunas = useCollection('colunas');

  const cadeias = releases.map((r) => {
    // Item antigo sem release_id, mas com a versão digitada (campo
    // "ver" do RainByte), também entra pela versão.
    const itens = roadmap.filter((i) => i.release_id === r.id || (!i.release_id && i.ver && i.ver === r.versao));
    const ts = tarefas.filter((t) => t.release_id === r.id);
    // Sprints da versão: as das tarefas ligadas + as que miram a versão.
    const ids = new Set([...ts.map((t) => t.sprint_id), ...sprints.filter((s) => s.release_id === r.id || (!s.release_id && s.release && s.release === r.versao)).map((s) => s.id)].filter(Boolean));
    const sps = [...ids].map((id) => sprints.find((s) => s.id === id)).filter(Boolean);
    const feitas = ts.filter(concluida).length;
    return { r, itens, ts, sps, pct: ts.length ? Math.round((feitas / ts.length) * 100) : 0, feitas };
  });
  const soltos = roadmap.filter((i) => !i.release_id && !(i.ver && releases.some((r) => r.versao === i.ver)) && i.status !== 'entregue');

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Rastreabilidade" subtitle="De cada versão: o que foi prometido, em que sprint está e quanto falta." />
        <NcPanel>
          {cadeias.length === 0 && (
            <NcEmpty Icon={Rocket} title="Nenhuma versão cadastrada">Crie versões em Releases para montar a cadeia.</NcEmpty>
          )}
          {cadeias.map(({ r, itens, ts, sps, pct, feitas }) => (
            <NcSection key={r.id} title={r.nome ? `${r.versao} — ${r.nome}` : r.versao}>
              <NcKv label="Versão">{pegar(ESTADOS_RELEASE, r.status)[0]} · {r.data ? quando(r.data) : 'sem data'}</NcKv>
              <NcKv label="Recursos no roadmap">{lista(itens.filter((i) => i.tipo === 'recurso'))}</NcKv>
              <NcKv label="Módulos no roadmap">{lista(itens.filter((i) => i.tipo === 'modulo'))}</NcKv>
              <NcKv label="Correções no roadmap">{lista(itens.filter((i) => i.tipo === 'bug'))}</NcKv>
              <NcKv label="Sprints">{sps.length ? sps.map((s) => s.nome).join(' · ') : 'nenhuma sprint ainda'}</NcKv>
              <NcKv label="Entregue">{feitas} de {ts.length} tarefas concluídas · {pct}% · {ts.filter((t) => !ehBug(t)).length} {qtd(ts.filter((t) => !ehBug(t)).length, 'novidade', 'novidades')} e {ts.filter(ehBug).length} {qtd(ts.filter(ehBug).length, 'correção', 'correções')}</NcKv>
              <NcProgress value={pct} tone={pct === 100 ? 'green' : 'blue'} />
              {ts.length > 0 && (
                <NcList>
                  {ts.map((t) => (
                    <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)}>
                      <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo} · {ehBug(t) ? 'Correção' : 'Novidade'} · {sprints.find((s) => s.id === t.sprint_id)?.nome || 'sem sprint'}</small></span>
                      <span className="nc-row-side"><NcTag tone={concluida(t) ? 'green' : ehBug(t) ? 'coral' : 'blue'}>{colunas.find((c) => c.id === t.coluna_id)?.nome}</NcTag></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          ))}
          <NcSection title="No roadmap, ainda sem versão">
            {soltos.length === 0 ? <NcEmpty Icon={MapIcon} title="Tudo tem versão" /> : (
              <NcList>
                {soltos.map((i) => (
                  <NcRow key={i.id} onClick={() => onIr(`roadmap/${i.id}`)}>
                    <span className="nc-row-main"><strong>{i.titulo}</strong><small>{pegar(ESTADOS_ROADMAP, i.status)[0]}</small></span>
                  </NcRow>
                ))}
              </NcList>
            )}
          </NcSection>
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Link2, title: `${releases.length} versões rastreadas`, subtitle: `${soltos.length} item(ns) do roadmap sem versão` }}
        action={{ Icon: Rocket, title: 'Ver versões', subtitle: 'Changelog e lançamento', onClick: () => onIr('releases') }}
      />
    </>
  );
}
