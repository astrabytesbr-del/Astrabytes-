import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Check, Route, Home, CircleCheck, Loader, Pencil, History, Trash2, RotateCcw, Lock,
  TriangleAlert, ChevronRight,
} from 'lucide-react';
import { NcStage, NcScreenTitle, NcPanel, NcButton, NcTag, NcKv, NcList, NcRow, NcModal, NcSection, NcEmpty } from './NcWork.jsx';
import { NcDock } from './MenuScreen.jsx';
import { NcEtapas } from './NcFlow.jsx';
import { NcCheckbox } from './NcFields.jsx';
import './fluxo.css';

/* =========================================================
   NcFluxoGuiado — o motor dos fluxos guiados (Fonte 26)
   =========================================================
   O "NcGuidedFlow" da fonte. Cada fluxo do app (novo cliente,
   cobrança, admissão…) é só uma DEFINIÇÃO: etapas, validação,
   resumo, command final e resultado. Navegação, indicador,
   rascunho, retomada, revisão, confirmação idempotente e tela de
   resultado moram aqui e não são recriados (§49).

   Contrato da definição (docs/regra-fluxo-guiado.md):

   {
     id, versao,                       // identidade + versão do rascunho (§63, §71)
     titulo, subtitulo, Icon, tone,
     inicial(param) → dados,           // dados de partida (param da rota)
     bloqueio?() → texto | null,       // sem permissão: explica e não abre
     etapas(dados) → [{                // caminho ATUAL (ramificação §82)
       id, nome, pergunta, ajuda?,
       render(api) → JSX,              // api: { dados, set, muda, definir, erro }
       validar?(dados) → { campo: msg|null },
       resumo?(dados) → [[rótulo, valor], …],
     }],
     avisos?(dados) → [texto],         // não bloqueiam (§98)
     pendencias?(dados) → [texto],     // validação final entre etapas (§95–96)
     sensivel?(dados) → texto | null,  // pede "estou ciente" na revisão (§109)
     acao: { rotulo, sub?, Icon? },    // rótulo de RESULTADO (§43)
     executar(dados) → resultado,      // o command final, uma vez só (§112–113)
     resultado(res, dados) → { titulo, subtitulo?, comprovante: [[k, v]],
                               links: [{ titulo, sub?, rota }], nota? },
     descrever?(dados) → texto,        // uma linha para o cartão de retomada
   }

   Persistência entra por adaptador (`rascunho`: ler/gravar/apagar),
   para o kit não saber onde o app guarda. Sem adaptador, o fluxo
   funciona sem rascunho.
   ========================================================= */

const REVISAO = '__revisao';
const AUTOSAVE_MS = 500;

const horaCurta = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
const quandoSalvo = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const hoje = new Date();
  const mesmoDia = d.toDateString() === hoje.toDateString();
  return mesmoDia ? `hoje às ${horaCurta(iso)}` : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

/** Erros de uma etapa, só os que existem. */
function errosDe(etapa, dados) {
  if (!etapa?.validar) return {};
  return Object.fromEntries(Object.entries(etapa.validar(dados) || {}).filter(([, v]) => Boolean(v)));
}

export default function NcFluxoGuiado({
  definicao: def, param = null, rascunho = null,
  onSair, onInicio, onIr, onAviso = () => {},
}) {
  const bloqueio = def.bloqueio?.() || null;

  /* ---------- estado da jornada ---------- */
  const salvoNoInicio = useMemo(() => {
    if (!rascunho || bloqueio) return null;
    const r = rascunho.ler();
    if (!r) return null;
    if (r.versao !== def.versao) { rascunho.apagar(); return null; }   // fluxo mudou: rascunho velho não serve (§71)
    return r;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [fase, setFase] = useState(salvoNoInicio ? 'retomar' : 'preenchendo'); // retomar | preenchendo | processando | feito | falha
  const [dados, setDados] = useState(() => def.inicial(param));
  const [etapaId, setEtapaId] = useState(null);
  const [alcancadaId, setAlcancadaId] = useState(null);
  const [tentou, setTentou] = useState({});
  const [ciente, setCiente] = useState(false);
  const [salvoEm, setSalvoEm] = useState(salvoNoInicio?.em || null);
  const [descartar, setDescartar] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [falha, setFalha] = useState('');
  const executando = useRef(false);
  const mexeu = useRef(false);
  const tituloRef = useRef(null);

  /* ---------- caminho atual (muda com as respostas) ---------- */
  const caminho = useMemo(() => [
    ...def.etapas(dados),
    { id: REVISAO, nome: 'Revisão', pergunta: 'Está tudo certo?' },
  ], [def, dados]);
  const idxPor = (id) => caminho.findIndex((e) => e.id === id);
  let idx = etapaId ? idxPor(etapaId) : 0;
  if (idx < 0) idx = Math.min(caminho.length - 1, 0);  // a etapa sumiu do caminho: volta ao começo dela
  const atual = caminho[idx];
  const alcancada = Math.max(idx, alcancadaId ? idxPor(alcancadaId) : 0);
  const naRevisao = atual.id === REVISAO;
  const errosAtual = naRevisao ? {} : errosDe(atual, dados);
  const temErro = Object.keys(errosAtual).length > 0;

  // Revisão: revalida TUDO (§106) — dado pode ter mudado depois.
  const etapasComErro = caminho.filter((e) => e.id !== REVISAO && Object.keys(errosDe(e, dados)).length);
  const pendencias = naRevisao ? [...etapasComErro.map((e) => `“${e.nome}”: ${Object.values(errosDe(e, dados))[0]}`), ...(def.pendencias?.(dados) || [])] : [];
  const avisos = naRevisao ? (def.avisos?.(dados) || []) : [];
  const textoSensivel = naRevisao ? def.sensivel?.(dados) : null;
  const pronto = naRevisao && !pendencias.length && (!textoSensivel || ciente);

  /* ---------- autosave do rascunho (§64–66) ---------- */
  useEffect(() => {
    if (!rascunho || fase !== 'preenchendo' || !mexeu.current) return undefined;
    const t = setTimeout(() => {
      const em = new Date().toISOString();
      rascunho.gravar({ versao: def.versao, etapa: atual.id, alcancada: caminho[alcancada]?.id, dados, param, em });
      setSalvoEm(em);
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [dados, etapaId, fase]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Foco na pergunta ao trocar de etapa (§50.6). */
  useEffect(() => {
    if (fase === 'preenchendo') tituloRef.current?.focus({ preventScroll: true });
  }, [etapaId, fase]);

  const editavel = fase === 'preenchendo' || fase === 'falha';

  /* ---------- ações ---------- */
  const set = (campo, valor) => { mexeu.current = true; setDados((d) => ({ ...d, [campo]: valor })); };
  const definir = (patch) => { mexeu.current = true; setDados((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) })); };
  const api = {
    dados, set, definir,
    muda: (campo) => (v) => set(campo, v),
    erro: (campo) => (tentou[atual.id] ? errosAtual[campo] || null : null),
  };

  function irPara(i) {
    if (i < 0 || i > alcancada || !editavel) return;
    if (fase === 'falha') { setFase('preenchendo'); setFalha(''); }
    mexeu.current = true;
    setEtapaId(caminho[i].id);
  }

  function avancar() {
    if (!editavel) return;
    if (naRevisao) { confirmar(); return; }
    if (temErro) {
      setTentou((t) => ({ ...t, [atual.id]: true }));
      onAviso(Object.values(errosAtual)[0]);
      return;
    }
    const prox = caminho[idx + 1];
    mexeu.current = true;
    setEtapaId(prox.id);
    if (idx + 1 > alcancada) setAlcancadaId(prox.id);
  }

  function enterContinua(e) {
    const alvo = e.target;
    if (e.key !== 'Enter' || e.isComposing || alvo.tagName !== 'INPUT') return;
    if (!['text', 'email', 'tel', 'search', 'number'].includes(alvo.type)) return;
    if (alvo.getAttribute('aria-expanded') === 'true' || alvo.closest('[role="combobox"], .nc-popover')) return;
    e.preventDefault();
    alvo.blur();
    avancar();
  }

  function voltar() {
    if (fase === 'processando') return;
    if (idx === 0) { onSair(); return; }
    setEtapaId(caminho[idx - 1].id);
  }

  function retomar() {
    const r = salvoNoInicio;
    setDados({ ...def.inicial(r.param ?? param), ...r.dados });
    setEtapaId(r.etapa);
    setAlcancadaId(r.alcancada || r.etapa);
    setFase('preenchendo');
  }

  function recomecar() {
    rascunho?.apagar();
    mexeu.current = false;
    setDados(def.inicial(param));
    setEtapaId(null); setAlcancadaId(null); setTentou({}); setCiente(false); setSalvoEm(null);
    setDescartar(false); setResultado(null); setFalha('');
    setFase('preenchendo');
  }

  function confirmar() {
    if (executando.current || !editavel) return;   // idempotente: dois cliques, um resultado (§113)
    if (!pronto) {
      onAviso(pendencias[0] || (textoSensivel && !ciente ? 'Marque que você está ciente para concluir.' : 'Resolva as pendências.'));
      return;
    }
    executando.current = true;
    setFase('processando');
    // Um tique para a tela mostrar "processando" antes do trabalho.
    setTimeout(async () => {
      try {
        const res = await def.executar(dados);
        rascunho?.apagar();                    // concluído não volta a rascunho (§61)
        setResultado(res);
        setFase('feito');
      } catch (e) {
        executando.current = false;
        setFalha(e?.message || String(e));
        setFase('falha');
      }
    }, 30);
  }

  /* ---------- sem permissão ---------- */
  if (bloqueio) {
    return (
      <>
        <NcStage>
          <NcScreenTitle Icon={def.Icon} tone={def.tone} title={def.titulo} subtitle={def.subtitulo} />
          <NcPanel>
            <NcEmpty Icon={Lock} title="Você não tem acesso a este cadastro">{bloqueio}</NcEmpty>
          </NcPanel>
        </NcStage>
        <NcDock
          nav={{ Icon: ArrowLeft, label: 'Voltar', onClick: onSair }}
          context={{ Icon: Lock, title: def.titulo, subtitle: 'Sem permissão' }}
          action={{ Icon: Home, title: 'Voltar ao início', subtitle: 'Nada foi gravado', onClick: onInicio }}
        />
      </>
    );
  }

  /* ---------- resultado (§120+: obrigatório "Voltar ao início") ---------- */
  if (fase === 'feito' && resultado) {
    const r = def.resultado(resultado, dados);
    return (
      <>
        <NcStage>
          <NcScreenTitle Icon={CircleCheck} tone="green" title={r.titulo} subtitle={r.subtitulo} />
          <NcPanel>
            <NcSection title="Comprovante">
              {r.comprovante.filter(Boolean).map(([k, v]) => <NcKv key={k} label={k}>{v}</NcKv>)}
            </NcSection>
            {r.links?.length > 0 && (
              <NcSection title="Onde está agora">
                <NcList>
                  {r.links.filter(Boolean).map((l) => (
                    <NcRow key={l.rota + l.titulo} onClick={() => onIr(l.rota)}>
                      <span className="nc-row-main">
                        <strong>{l.titulo}</strong>
                        {l.sub && <small>{l.sub}</small>}
                      </span>
                      <span className="nc-row-side"><ChevronRight strokeWidth={1.8} className="nc-icon" aria-hidden="true" /></span>
                    </NcRow>
                  ))}
                </NcList>
              </NcSection>
            )}
            <NcSection>
              {r.nota && <p className="nc-note">{r.nota}</p>}
              <NcButton size="sm" variant="quiet" Icon={RotateCcw} onClick={recomecar}>Fazer outro</NcButton>
            </NcSection>
          </NcPanel>
        </NcStage>
        <NcDock
          nav={{ Icon: ArrowLeft, label: 'Voltar', onClick: onSair }}
          context={{ Icon: CircleCheck, title: r.titulo, subtitle: 'Concluído' }}
          action={{ Icon: Home, title: 'Voltar ao início', subtitle: 'Obrigatório em toda tela de resultado', onClick: onInicio }}
        />
      </>
    );
  }

  /* ---------- cartão de continuidade (§75–76) ---------- */
  if (fase === 'retomar' && salvoNoInicio) {
    const r = salvoNoInicio;
    const dadosSalvos = { ...def.inicial(r.param ?? param), ...r.dados };
    const etapasSalvas = def.etapas(dadosSalvos);
    const parou = etapasSalvas.find((e) => e.id === r.etapa)?.nome || (r.etapa === REVISAO ? 'Revisão' : 'o começo');
    const ate = Math.max(0, etapasSalvas.findIndex((e) => e.id === (r.alcancada || r.etapa)));
    const feitas = r.etapa === REVISAO ? etapasSalvas : etapasSalvas.slice(0, ate);
    return (
      <>
        <NcStage>
          <NcScreenTitle Icon={def.Icon} tone={def.tone} title={def.titulo} subtitle="Você tem um rascunho deste cadastro" />
          <NcPanel>
            <div className="nc-retomar">
              <History strokeWidth={1.9} className="nc-icon blue" aria-hidden="true" />
              <span>
                <strong>Parou em “{parou}”</strong>
                <small> · salvo {quandoSalvo(r.em)}{def.descrever ? ` · ${def.descrever(dadosSalvos)}` : ''}</small>
              </span>
            </div>
            {feitas.some((e) => e.resumo) && (
              <div className="nc-fluxo-revisao">
                {feitas.filter((e) => e.resumo).map((e) => (
                  <div key={e.id} className="nc-fluxo-bloco">
                    <div className="nc-fluxo-bloco-topo"><h4>{e.nome}</h4></div>
                    {e.resumo(dadosSalvos).filter(Boolean).map(([k, v]) => <NcKv key={k} label={k}>{v || '—'}</NcKv>)}
                  </div>
                ))}
              </div>
            )}
            <NcSection>
              <p className="nc-note">O rascunho fica guardado até você concluir ou descartar. Nada foi gravado no sistema ainda.</p>
              <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setDescartar(true)}>Começar do zero</NcButton>
            </NcSection>
          </NcPanel>
        </NcStage>
        <NcDock
          nav={{ Icon: ArrowLeft, label: 'Voltar', onClick: onSair }}
          context={{ Icon: History, title: def.titulo, subtitle: `Rascunho salvo ${quandoSalvo(r.em)}` }}
          action={{ Icon: ArrowRight, title: 'Continuar rascunho', subtitle: `De “${parou}”`, onClick: retomar }}
        />
        {descartar && (
          <NcModal
            title="Descartar o rascunho?"
            description="O que você já preencheu será apagado. Nada no sistema muda — o cadastro ainda não tinha sido gravado."
            fecharLabel="Não, manter"
            acaoLabel="Sim, começar do zero"
            acao={() => { recomecar(); onAviso('Rascunho descartado.'); }}
            onClose={() => setDescartar(false)}
          />
        )}
      </>
    );
  }

  /* ---------- etapas e revisão ---------- */
  const processando = fase === 'processando';
  const ultima = naRevisao;
  const AcaoIcon = def.acao.Icon || Check;
  const subtituloAcao = ultima
    ? (processando ? 'Gravando, aguarde' : pronto ? (def.acao.sub || 'Grava tudo de uma vez') : (pendencias[0] || 'Marque que está ciente'))
    : (temErro ? `Falta: ${Object.values(errosAtual)[0]}` : `Próxima: ${caminho[idx + 1]?.nome}`);

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={def.Icon} tone={def.tone} title={def.titulo} subtitle={def.subtitulo}>
          {salvoEm && !processando && <NcTag tone="gray">Rascunho salvo {horaCurta(salvoEm)}</NcTag>}
          {salvoEm && !processando && (
            <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setDescartar(true)}>Descartar</NcButton>
          )}
        </NcScreenTitle>

        <NcPanel toolbar={<NcEtapas etapas={caminho} atual={idx} alcancada={alcancada} onEscolher={processando ? undefined : irPara} />}>
          <section className="nc-section">
            <h3 ref={tituloRef} tabIndex={-1} className="nc-fluxo-pergunta">{atual.pergunta}</h3>
            {atual.ajuda && <p className="nc-note">{atual.ajuda}</p>}
          </section>

          {!naRevisao && tentou[atual.id] && temErro && (
            <div className="nc-fluxo-pendencias" role="alert">
              <strong>Falta resolver nesta etapa</strong>
              <ul>{Object.entries(errosAtual).map(([k, m]) => <li key={k}>{m}</li>)}</ul>
            </div>
          )}

          {/* Enter num campo de texto = Continuar (no celular, o "Ir" do
              teclado — o botão flutuante some enquanto se digita). */}
          {!naRevisao && (
            <section className="nc-section" onKeyDown={enterContinua}>{atual.render(api)}</section>
          )}

          {naRevisao && (
            <>
              {fase === 'falha' && (
                <div className="nc-fluxo-pendencias" role="alert">
                  <strong>Não deu para concluir — nada foi gravado pela metade que precise desfazer</strong>
                  <ul><li>{falha}</li></ul>
                </div>
              )}
              {pendencias.length > 0 && (
                <div className="nc-fluxo-pendencias" role="alert">
                  <strong>Antes de concluir</strong>
                  <ul>{pendencias.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}
              {avisos.length > 0 && (
                <div className="nc-fluxo-avisos">
                  <strong><TriangleAlert strokeWidth={1.9} className="nc-icon" aria-hidden="true" /> Bom saber</strong>
                  <ul>{avisos.map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
              )}
              <div className="nc-fluxo-revisao">
                {caminho.filter((e) => e.id !== REVISAO && e.resumo).map((e) => {
                  const pend = Object.keys(errosDe(e, dados)).length > 0;
                  return (
                    <div key={e.id} className={`nc-fluxo-bloco${pend ? ' pendente' : ''}`}>
                      <div className="nc-fluxo-bloco-topo">
                        <h4>{e.nome}</h4>
                        {pend && <NcTag tone="coral" dot>Falta resolver</NcTag>}
                        <NcButton size="sm" variant="quiet" Icon={Pencil} disabled={processando} onClick={() => irPara(idxPor(e.id))}>
                          Corrigir
                        </NcButton>
                      </div>
                      {e.resumo(dados).filter(Boolean).map(([k, v]) => <NcKv key={k} label={k}>{v || '—'}</NcKv>)}
                    </div>
                  );
                })}
              </div>
              {textoSensivel && (
                <NcSection>
                  <NcCheckbox label="Estou ciente" descricao={textoSensivel} checked={ciente} disabled={processando} onChange={setCiente} />
                </NcSection>
              )}
              {processando && (
                <NcSection>
                  <div className="nc-retomar nc-fluxo-processando" role="status">
                    <Loader strokeWidth={1.9} className="nc-icon blue" aria-hidden="true" />
                    <span><strong>Gravando…</strong><small> · clicar de novo não grava duas vezes</small></span>
                  </div>
                </NcSection>
              )}
            </>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={{ Icon: ArrowLeft, label: idx === 0 ? 'Sair' : 'Voltar', onClick: voltar }}
        context={{
          Icon: Route,
          title: `Etapa ${idx + 1} de ${caminho.length} — ${atual.nome}`,
          subtitle: processando ? 'Processando, aguarde' : salvoEm ? `Rascunho salvo ${horaCurta(salvoEm)}` : 'O rascunho é salvo sozinho',
        }}
        action={{
          Icon: ultima ? AcaoIcon : ArrowRight,
          title: ultima ? (processando ? 'Gravando…' : fase === 'falha' ? 'Tentar de novo' : def.acao.rotulo) : 'Continuar',
          subtitle: subtituloAcao,
          onClick: () => {
            avancar();
          },
        }}
      />

      {descartar && (
        <NcModal
          title="Descartar o rascunho?"
          description="O que você preencheu será apagado e o fluxo volta para a primeira etapa. Nada no sistema muda."
          fecharLabel="Não, continuar preenchendo"
          acaoLabel="Sim, descartar"
          acao={() => { recomecar(); onAviso('Rascunho descartado.'); }}
          onClose={() => setDescartar(false)}
        />
      )}
    </>
  );
}
