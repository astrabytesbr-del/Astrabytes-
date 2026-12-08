import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutGrid, Sunrise, Mail } from 'lucide-react';

import {
  NeoTopBar, MenuStage, NcDock, MenuCard, NcMobileHeader,
  NcAppearanceProvider, NcTituloProvider, useTitulo, useAparencia, DOCK_MENU, DOCK_VOLTAR,
} from './neo';
import { PAGINAS_HOME, DOMINIOS, canal, paiDe, nomeDaRota } from './app/catalogo.js';
import { TELAS } from './app/telas.js';
import Casa from './app/Casa.jsx';
import { useResumo, useSettings, CURRENT_USER, registrar } from './dados/store.js';
import { saudacao } from './dados/datas.js';
import Entrada, { useSessao } from './app/Entrada.jsx';
import { iniciarSincronia } from './integracoes/sincronia.js';
import { iniciarCelular, noApp } from './integracoes/celular.js';
import { iniciarAutomacoes } from './telas/suporte/automacoes.js';
import { iniciarSessao, contarTela, sessaoAtual } from './dados/sessao.js';
import { AvisoDeLigacao } from './integracoes/Reuniao.jsx';
import CadastroRapidoHost from './app/CadastroRapido.jsx';
import { NcComposicaoProvider, useComposicao, useMedidaDoShell } from './neo/composicao.jsx';
import { NavInferior, BotaoFlutuante, InicioCompacto, MenuFolha } from './app/ShellMovel.jsx';
import { UserRound, MessageSquareText } from 'lucide-react';
import { useNaoLidasDoTime, useAvisosDoChat } from './dados/chat.js';

/* =========================================================
   RAINBYTE COMMAND CENTER — MOLDURA
   =========================================================

     INÍCIO  →  CASA DO DOMÍNIO  →  TELA DE TRABALHO
     #/inicio    #/casa/projetos     #/sprints
     INÍCIO  →  TELA DE TRABALHO     #/tarefas/t4

   O pedaço depois da tela é o registro aberto (ou "novo", que
   abre o formulário). É assim que uma tela leva a outra já com
   o item certo selecionado — o `EntityLink` do RainByte.

   Três faixas, sempre: CABEÇALHO · PALCO · DOCK.
   O disco do dock é Menu numa tela de primeiro nível e Voltar
   dentro de uma casa — decidido aqui, uma vez, para todas.
   ========================================================= */

function lerRota() {
  const partes = window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (!partes.length || partes[0] === 'inicio') return { tipo: 'inicio' };
  if (partes[0] === 'casa' && DOMINIOS[partes[1]]) return { tipo: 'casa', dominio: partes[1] };
  return { tipo: 'tela', id: partes[0], param: partes[1] || null };
}

function irPara(destino) {
  window.location.hash = `#/${destino}`;
}

/* Notebook com pouca altura (≤ 960 px, ex.: 1440 × 900 e 1366 × 768):
   nas telas de trabalho a moldura confortável deixava duas linhas de
   lista (cabeçalho 120 + título 64 + dock 156). Capacidade é altura
   útil (Fonte 18), então ali a moldura passa ao Modo Expandido — o
   título sobe para o cabeçalho e o dock encolhe. A home e as casas
   continuam confortáveis: são elas que reproduzem a referência.
   Regra em docs/regra-celular.md. */
const ALTURA_CURTA = '(max-height: 960px)';
function useAlturaCurta() {
  const [curta, setCurta] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(ALTURA_CURTA).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(ALTURA_CURTA);
    if (!mq) return undefined;
    const ouvir = () => setCurta(mq.matches);
    mq.addEventListener('change', ouvir);
    return () => mq.removeEventListener('change', ouvir);
  }, []);
  return curta;
}

function App({ sessao }) {
  const alturaCurta = useAlturaCurta();
  const { titulo: tituloPublicado } = useTitulo();
  const [rota, setRota] = useState(lerRota);
  const [pagina, setPagina] = useState(0);
  const [paginaCasa, setPaginaCasa] = useState({});
  const [selecionado, setSelecionado] = useState('meu-dia');
  const [aviso, setAviso] = useState('');
  const resumo = useResumo();
  const ap = useAparencia();
  const { compacta, estreita, baixa, dock, voltarCamada } = useComposicao();
  const [menuAberto, setMenuAberto] = useState(false);

  // Chat do time: contador no cabeçalho e aviso de direta/menção.
  const chatNaoLidas = useNaoLidasDoTime();
  useAvisosDoChat(setAviso, irPara);

  // WhatsApp (Evolution) e e-mail (email-bridge): só rodam com o .env.local.
  useEffect(() => { iniciarSessao(); iniciarSincronia(); iniciarAutomacoes(); iniciarCelular({ onIr: irPara, onAviso: setAviso }); }, []);

  useEffect(() => {
    const aoMudar = () => setRota(lerRota());
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);

  // Navegação também é auditada (ver_tela do RainByte).
  const ultima = useRef(null);
  const entrouEm = useRef(null);
  useEffect(() => {
    const chave = rota.tipo === 'tela' ? rota.id : rota.tipo === 'casa' ? `casa/${rota.dominio}` : null;
    if (!chave || chave === ultima.current) return;
    // Saiu da tela anterior: quanto tempo ficou nela (sair_tela do RainByte).
    if (ultima.current && entrouEm.current) {
      const ms = Date.now() - entrouEm.current;
      if (ms >= 3000) registrar({ categoria: 'nav', acao: 'saiu', tela: ultima.current, duracao_ms: ms, sessao: sessaoAtual(), texto: `saiu de ${nomeDaRota(ultima.current)} (${ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`})` });
    }
    ultima.current = chave;
    entrouEm.current = Date.now();
    contarTela();
    registrar({ categoria: 'nav', acao: 'abriu', tela: chave, sessao: sessaoAtual(), texto: `abriu ${nomeDaRota(chave)}` });
  }, [rota]);

  useEffect(() => {
    if (!aviso) return undefined;
    // Aviso com ação ("Desfazer") fica mais tempo: dá para alcançar.
    const id = setTimeout(() => setAviso(''), typeof aviso === 'object' ? 6000 : 2800);
    return () => clearTimeout(id);
  }, [aviso]);

  const voltarAoInicio = useCallback(() => irPara('inicio'), []);
  const trocarPagina = useCallback((passo) => {
    setPagina((p) => (p + passo + PAGINAS_HOME.length) % PAGINAS_HOME.length);
  }, []);

  const telaAtual = rota.tipo === 'tela' ? canal(rota.id) : null;
  const paiAtual = rota.tipo === 'tela' ? paiDe(rota.id) : null;
  const voltarUmNivel = useCallback(
    () => (paiAtual ? irPara(paiAtual) : voltarAoInicio()),
    [paiAtual, voltarAoInicio],
  );
  const nav = rota.tipo === 'casa' || paiAtual
    ? { ...DOCK_VOLTAR, onClick: voltarUmNivel }
    : { ...DOCK_MENU, onClick: voltarAoInicio };

  // Esc volta um nível; as setas mudam a página de canais.
  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('.nc-overlay')) return;
      const alvo = e.target;
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT')) return;
      if (e.key === 'Escape' && rota.tipo !== 'inicio') { voltarUmNivel(); return; }
      if (rota.tipo === 'inicio') {
        if (e.key === 'ArrowRight') trocarPagina(1);
        if (e.key === 'ArrowLeft') trocarPagina(-1);
      }
      if (rota.tipo === 'casa') {
        const n = DOMINIOS[rota.dominio].paginas.length;
        const p = paginaCasa[rota.dominio] || 0;
        if (e.key === 'ArrowRight') setPaginaCasa((x) => ({ ...x, [rota.dominio]: (p + 1) % n }));
        if (e.key === 'ArrowLeft') setPaginaCasa((x) => ({ ...x, [rota.dominio]: (p - 1 + n) % n }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rota, voltarUmNivel, trocarPagina, paginaCasa]);

  let conteudo;
  let pontos = PAGINAS_HOME.length;
  let pontoAtivo = -1;

  if (rota.tipo === 'casa') {
    const d = rota.dominio;
    pontos = DOMINIOS[d].paginas.length;
    pontoAtivo = paginaCasa[d] || 0;
    conteudo = (
      <Casa
        key={d}
        dominio={d}
        nav={nav}
        pagina={pontoAtivo}
        onPagina={(p) => setPaginaCasa((x) => ({ ...x, [d]: p }))}
        onAviso={setAviso}
        onIr={irPara}
      />
    );
  } else if (rota.tipo === 'tela' && TELAS[rota.id] && telaAtual) {
    const Tela = TELAS[rota.id];
    conteudo = (
      <Tela
        key={`${rota.id}/${rota.param || ''}`}
        canal={telaAtual}
        param={rota.param}
        nav={nav}
        onVoltar={voltarUmNivel}
        onAviso={setAviso}
        onIr={irPara}
        sessao={sessao}
      />
    );
  } else if (compacta) {
    conteudo = <InicioCompacto resumo={resumo} onIr={irPara} />;
  } else {
    pontoAtivo = pagina;
    const canais = PAGINAS_HOME[pagina] || [];
    conteudo = (
      <>
        <MenuStage onPrev={() => trocarPagina(-1)} onNext={() => trocarPagina(1)}>
          {canais.map((item, i) => (
            <MenuCard
              key={item.id}
              label={item.label}
              Icon={item.Icon}
              tone={item.tone}
              selected={selecionado === item.id}
              delay={i * 30}
              onClick={() => { setSelecionado(item.id); irPara(item.id); }}
              onFocus={() => setSelecionado(item.id)}
            />
          ))}
        </MenuStage>

        <NcDock
          nav={{ Icon: LayoutGrid, label: 'Menu', onClick: () => setAviso('Você já está no início') }}
          context={{
            Icon: Sunrise,
            title: `${saudacao()}, ${CURRENT_USER.nome.split(' ')[0]}`,
            subtitle: `${resumo.abertas} tarefas abertas · ${resumo.chamadosAbertos} atendimentos`,
          }}
          clock
          action={{
            Icon: Mail,
            title: 'Mensagens',
            subtitle: resumo.mensagens ? `${resumo.mensagens} não lidas no atendimento` : 'Nenhuma nova',
            badge: resumo.mensagens || undefined,
            onClick: () => irPara('atendimento'),
          }}
        />
      </>
    );
  }

  const expandidoEfetivo = ap.expandido || (alturaCurta && !compacta && rota.tipo !== 'inicio' && rota.tipo !== 'casa');
  const tituloCompacto = rota.tipo === 'casa' ? DOMINIOS[rota.dominio].label : telaAtual?.label;
  /* Subtítulo do cabeçalho do celular: a linha de objetivo que a tela
     publica (ex.: "4 abertos · 1 fora do prazo"). O contexto do dock
     falava do item selecionado e aparecia na LISTA, antes de abrir
     qualquer coisa. Repetir o título ("Geral / Geral") não informa. */
  const subtituloCompacto = (() => {
    if (rota.tipo === 'inicio') return undefined;
    const s = tituloPublicado?.subtitle || dock?.title;
    if (!s || typeof s !== 'string') return s || undefined;
    const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
    return igual(s, tituloCompacto) || igual(s, tituloPublicado?.title) ? undefined : s;
  })();

  return (
    <main className={`app-shell${compacta ? ' compacta' : ''}${estreita ? ' estreita' : ''}${baixa ? ' baixa' : ''}`} data-layout-mode={expandidoEfetivo ? 'expanded' : ap.layout}>
      <div className="scanlines" aria-hidden="true" />
      {compacta ? (
        <NcMobileHeader
          marca={rota.tipo === 'inicio'}
          titulo={tituloCompacto}
          subtitulo={subtituloCompacto}
          onVoltar={rota.tipo !== 'inicio' ? () => { if (!voltarCamada()) voltarUmNivel(); } : undefined}
          utilidades={[
            { rotulo: chatNaoLidas ? `Chat do time: ${chatNaoLidas} não lidas` : 'Chat do time', Icon: MessageSquareText, badge: chatNaoLidas, onClick: () => irPara('chat') },
            { rotulo: 'Meu perfil', Icon: UserRound, onClick: () => irPara('perfil') },
          ]}
        />
      ) : (
        <NeoTopBar
          expandido={expandidoEfetivo}
          onToggleLayout={ap.alternarLayout}
          dots={pontos}
          activeDot={pontoAtivo}
          userName={CURRENT_USER.nome}
          userRole={CURRENT_USER.papel}
          messages={resumo.mensagens}
          notifications={resumo.avisosNaoLidos}
          onProfile={() => irPara('perfil')}
          onBell={() => irPara('avisos')}
          onMessages={() => irPara('atendimento')}
          chat={chatNaoLidas}
          onChat={() => irPara('chat')}
        />
      )}
      {conteudo}
      {compacta && rota.tipo !== 'inicio' && <BotaoFlutuante acao={dock?.acao} />}
      {compacta && <NavInferior rota={rota} resumo={resumo} onIr={irPara} onMenu={() => setMenuAberto(true)} />}
      {compacta && menuAberto && <MenuFolha onFechar={() => setMenuAberto(false)} />}
      <AvisoDeLigacao onIr={irPara} />
      <CadastroRapidoHost onAviso={setAviso} />
      {aviso && (
        <div className={typeof aviso === 'object' ? 'toast com-acao' : 'toast'} role="status">
          {typeof aviso === 'object' ? aviso.texto : aviso}
          {typeof aviso === 'object' && aviso.acao && (
            <button type="button" className="toast-acao" onClick={() => { aviso.acao.onClick(); setAviso(''); }}>{aviso.acao.rotulo}</button>
          )}
        </div>
      )}
    </main>
  );
}

function Raiz() {
  const [cfg, salvarCfg] = useSettings();
  const sessao = useSessao();
  const medida = useMedidaDoShell();

  return (
    <NcAppearanceProvider aparencia={cfg.aparencia || {}} aoMudar={(m) => salvarCfg('aparencia', m)}>
      <NcTituloProvider>
        <NcComposicaoProvider medida={medida}>
          {sessao.pronta ? <App sessao={sessao} /> : <Entrada sessao={sessao} />}
        </NcComposicaoProvider>
      </NcTituloProvider>
    </NcAppearanceProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Raiz />
  </React.StrictMode>,
);

/* App instalável (PWA): só no build — no `npm run dev` o cache
   atrapalharia o recarregar. Precisa de https ou localhost. */
/* No app do celular (Capacitor) os arquivos já estão no aparelho: sem service worker. */
if (import.meta.env.PROD && !noApp && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
