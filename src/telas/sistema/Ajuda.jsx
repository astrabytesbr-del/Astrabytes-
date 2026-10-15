import React, { useMemo, useState } from 'react';
import {
  CircleHelp, BookOpen, MessageSquarePlus, Lightbulb, Footprints, Map as MapIcon, ArrowRight,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSearch, NcChip, NcSpacer, NcSection, NcList, NcRow, NcEmpty, NcDock, NcKv,
  NcTabs, NcModal, NcTag,
} from '../../neo';
import { registrar, useCollection } from '../../dados/store.js';
import { CONCEITOS, PASSOS, GUIA_TELAS } from './guia.js';

/* Guia e ajuda (AjudaView do RainByte). Quatro abas, como no
   original:
     Perguntas      → as dúvidas do time (coleção `ajuda`), atalhos
                      e o caminho para falar com gente
     Ágil e Scrum   → AJUDA_CONCEITOS: o que é, como funciona no
                      app e a que outros conceitos se liga
     Passo a passo  → AJUDA_PASSOS: do pedido do cliente à release
     Guia por tela  → AJUDA_TELAS: para que serve cada tela
   Cada item abre o detalhe (AjudaConceitoModal / AjudaDetalheModal)
   com o botão que leva à tela. A aba "Componentes" do original
   mostrava os selos do visual retrô e não vale para o Neo. */

const ATALHOS = [
  ['Tab', 'vai para o próximo botão ou campo'],
  ['Enter', 'abre o que está selecionado'],
  ['Esc', 'fecha a janela ou volta um nível'],
  ['← →', 'troca a página de canais no Início e nas casas'],
];

const ABAS = [
  { id: 'perguntas', label: 'Perguntas', Icon: CircleHelp },
  { id: 'conceitos', label: 'Ágil, Kanban e Scrum', Icon: Lightbulb },
  { id: 'passos', label: 'Passo a passo', Icon: Footprints },
  { id: 'telas', label: 'Guia por tela', Icon: MapIcon },
];

const temTermo = (termo, ...partes) => !termo || partes.flat().filter(Boolean).join(' ').toLowerCase().includes(termo.toLowerCase());

/** Parágrafos e lista numerada de uma seção do detalhe. */
function Bloco({ titulo, paragrafos, passos }) {
  if (!paragrafos?.length && !passos?.length) return null;
  return (
    <NcSection title={titulo}>
      {(paragrafos || []).map((p) => <p key={p} className="nc-leitura">{p}</p>)}
      {passos?.length > 0 && <ol className="nc-pauta">{passos.map((p) => <li key={p}>{p}</li>)}</ol>}
    </NcSection>
  );
}

export default function Ajuda({ nav, onIr, canal }) {
  const ajuda = useCollection('ajuda');
  const [aba, setAba] = useState('perguntas');
  const [termo, setTermo] = useState('');
  const [area, setArea] = useState('');
  const [aberta, setAberta] = useState(null);
  const [detalhe, setDetalhe] = useState(null); // { tipo: 'conceito'|'passo'|'tela', item }
  const areas = [...new Set(ajuda.map((a) => a.area))];

  const perguntas = useMemo(() => ajuda.filter((a) => (!area || a.area === area) && temTermo(termo, a.pergunta, a.resposta)), [ajuda, termo, area]);
  const conceitos = CONCEITOS.filter((c) => temTermo(termo, c.titulo, c.resumo, c.texto, c.passos));
  const passos = PASSOS.filter((p) => temTermo(termo, p.titulo, p.resumo, p.texto, p.dicas));
  const telas = GUIA_TELAS.filter((t) => temTermo(termo, t.titulo, t.resumo, t.texto, t.comoUsar));
  const qtd = { perguntas: perguntas.length, conceitos: conceitos.length, passos: passos.length, telas: telas.length }[aba];

  function ir(rota) {
    setDetalhe(null);
    onIr(rota);
  }
  function abrirDetalhe(tipo, item) {
    setDetalhe({ tipo, item });
    registrar({ categoria: 'leitura', acao: 'ler_ajuda', colecao: 'ajuda', texto: `leu a ajuda "${item.titulo}"` });
  }

  const vazio = (
    <NcEmpty Icon={CircleHelp} title="Não achamos essa dúvida">Tente outras palavras, ou procure na Base de conhecimento.</NcEmpty>
  );

  /* Detalhe aberto: monta título, seções e o botão da tela. */
  let modal = null;
  if (detalhe) {
    const { tipo, item } = detalhe;
    const ligados = tipo === 'conceito' ? item.liga.map((id) => CONCEITOS.find((c) => c.id === id)).filter(Boolean) : [];
    const tela = tipo === 'tela' ? { rotulo: `Abrir ${item.titulo}`, rota: item.rota } : item.tela;
    modal = (
      <NcModal
        title={tipo === 'passo' ? `Passo ${item.n} — ${item.titulo}` : item.titulo}
        description={item.resumo}
        fecharLabel="Fechar"
        acaoLabel={tela ? tela.rotulo : undefined}
        acao={tela ? () => ir(tela.rota) : undefined}
        onClose={() => setDetalhe(null)}
      >
        {tipo === 'conceito' && (
          <>
            <Bloco titulo="O que é" paragrafos={item.texto} />
            <Bloco titulo="Como funciona no app" passos={item.passos} />
            {item.noApp && <NcKv label="Onde aparece">{item.noApp}</NcKv>}
            {ligados.length > 0 && (
              <NcSection title="Ligado a">
                <div className="nc-chips">
                  {ligados.map((c) => <NcChip key={c.id} Icon={ArrowRight} onClick={() => abrirDetalhe('conceito', c)}>{c.titulo}</NcChip>)}
                </div>
              </NcSection>
            )}
          </>
        )}
        {tipo === 'passo' && (
          <>
            <Bloco titulo="O que acontece" paragrafos={item.texto} />
            <Bloco titulo="Dicas práticas" passos={item.dicas} />
            <Bloco titulo="Como a metodologia age aqui" paragrafos={[item.metodo]} />
          </>
        )}
        {tipo === 'tela' && (
          <>
            <Bloco titulo="Para que serve" paragrafos={item.texto} />
            <Bloco titulo="Como usar" passos={item.comoUsar} />
            <Bloco titulo="A metodologia nesta tela" paragrafos={[item.metodo]} />
          </>
        )}
      </NcModal>
    );
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Guia e ajuda" subtitle="Como usar o AstraBytes e o jeito ágil de trabalhar — Kanban e Scrum." />
        <NcPanel
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Partes da ajuda" />
              <NcSearch value={termo} onChange={setTermo} placeholder="Escreva sua dúvida" label="Buscar na ajuda" />
              {aba === 'perguntas' && (
                <div className="nc-chips">
                  {areas.map((a) => <NcChip key={a} active={area === a} onClick={() => setArea(area === a ? '' : a)}>{a}</NcChip>)}
                </div>
              )}
              <NcSpacer />
            </>
          }
        >
          {aba === 'perguntas' && (
            <>
              <NcSection title="Perguntas frequentes">
                {perguntas.length === 0 ? vazio : (
                  <NcList>
                    {perguntas.map((a) => (
                      <NcRow key={a.id} selected={aberta === a.id} onClick={() => setAberta(aberta === a.id ? null : a.id)} aria-expanded={aberta === a.id}>
                        <span className="nc-row-lead"><CircleHelp strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
                        <span className="nc-row-main">
                          <strong>{a.pergunta}</strong>
                          <small>{aberta === a.id ? a.resposta : `${a.area} · toque para ver a resposta`}</small>
                        </span>
                      </NcRow>
                    ))}
                  </NcList>
                )}
              </NcSection>
              <NcSection title="Atalhos de teclado">
                {ATALHOS.map(([k, v]) => <NcKv key={k} label={k}>{v}</NcKv>)}
              </NcSection>
              <NcSection title="Ainda precisa de ajuda?">
                <NcList>
                  <NcRow onClick={() => setAba('passos')}>
                    <span className="nc-row-lead"><Footprints strokeWidth={1.8} aria-hidden="true" className="nc-icon green" /></span>
                    <span className="nc-row-main"><strong>Por onde começar</strong><small>o passo a passo do pedido do cliente até a entrega</small></span>
                  </NcRow>
                  <NcRow onClick={() => onIr('base')}>
                    <span className="nc-row-lead"><BookOpen strokeWidth={1.8} aria-hidden="true" className="nc-icon purple" /></span>
                    <span className="nc-row-main"><strong>Base de conhecimento</strong><small>procedimentos e tutoriais escritos pelo time</small></span>
                  </NcRow>
                  <NcRow onClick={() => onIr('atendimento/novo')}>
                    <span className="nc-row-lead"><MessageSquarePlus strokeWidth={1.8} aria-hidden="true" className="nc-icon teal" /></span>
                    <span className="nc-row-main"><strong>Falar com o suporte</strong><small>abre uma conversa com quem pode resolver</small></span>
                  </NcRow>
                </NcList>
              </NcSection>
            </>
          )}

          {aba === 'conceitos' && (
            <NcSection title="O que é ágil, Kanban e Scrum — e todos os conceitos">
              {conceitos.length === 0 ? vazio : (
                <NcList>
                  {conceitos.map((c) => (
                    <NcRow key={c.id} onClick={() => abrirDetalhe('conceito', c)}>
                      <span className="nc-row-lead"><Lightbulb strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${c.tom}`} /></span>
                      <span className="nc-row-main"><strong>{c.titulo}</strong><small>{c.resumo}</small></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          )}

          {aba === 'passos' && (
            <NcSection title="Do pedido do cliente até a entrega">
              {passos.length === 0 ? vazio : (
                <NcList>
                  {passos.map((p) => (
                    <NcRow key={p.n} onClick={() => abrirDetalhe('passo', p)}>
                      <span className="nc-row-lead"><NcTag tone="green">{p.n}</NcTag></span>
                      <span className="nc-row-main"><strong>{p.titulo}</strong><small>{p.resumo}</small></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          )}

          {aba === 'telas' && (
            <NcSection title="O que cada tela principal faz">
              {telas.length === 0 ? vazio : (
                <NcList>
                  {telas.map((t) => (
                    <NcRow key={t.titulo} onClick={() => abrirDetalhe('tela', t)}>
                      <span className="nc-row-lead"><MapIcon strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
                      <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.resumo}</small></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: CircleHelp, title: `${qtd} ${aba === 'perguntas' ? 'respostas' : 'tópicos'}`, subtitle: aba === 'perguntas' ? (area || 'todas as áreas') : ABAS.find((a) => a.id === aba).label }}
        action={{ Icon: BookOpen, title: 'Base de conhecimento', subtitle: 'Procedimentos do time', onClick: () => onIr('base') }}
      />
      {modal}
    </>
  );
}
