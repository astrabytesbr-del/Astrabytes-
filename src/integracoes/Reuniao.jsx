import React, { useEffect, useRef, useState } from 'react';
import { Video, Copy, ExternalLink, PhoneOff, PhoneIncoming, Volume2, VolumeX, X } from 'lucide-react';
import { NcButton, NcAvatar, NcTag } from '../neo';
import { useCollection, store, CURRENT_USER, nomeColaborador, iniciais } from '../dados/store.js';
import { nomeDaSala, linkDaSala, configJitsi, carregarApiJitsi, copiarLink, abrirEmAba } from './jitsi.js';

/* Sala de vídeo embutida — a janela de chamada do RainByte em
   Neo Classic: cabeçalho com a sala e três ações, o Jitsi no
   palco e a pauta ao lado (para ninguém perder o fio). */
export function SalaDeVideo({ reuniao, onFechar, onAviso }) {
  const palco = useRef(null);
  const api = useRef(null);
  const [erro, setErro] = useState(false);
  const publica = configJitsi().jitsiDominio.includes('meet.jit.si');

  useEffect(() => {
    let fim = false;
    carregarApiJitsi().then(() => {
      if (fim || !palco.current) return;
      if (!window.JitsiMeetExternalAPI) { setErro(true); return; }
      api.current = new window.JitsiMeetExternalAPI(configJitsi().jitsiDominio.replace(/^https?:\/\//, '').replace(/\/+$/, ''), {
        roomName: nomeDaSala(reuniao),
        parentNode: palco.current,
        width: '100%',
        height: '100%',
        configOverwrite: { prejoinPageEnabled: true, disableDeepLinking: true, subject: reuniao.assunto },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false, SHOW_BRAND_WATERMARK: false, HIDE_DEEP_LINKING_LOGO: true,
          TOOLBAR_BUTTONS: ['microphone', 'camera', 'desktop', 'chat', 'raisehand', 'tileview', 'participants-pane', 'settings', 'hangup', 'fullscreen'],
        },
        userInfo: { displayName: CURRENT_USER.nome },
      });
      api.current.addEventListener('readyToClose', onFechar);
    }).catch(() => setErro(true));
    return () => { fim = true; try { api.current?.dispose(); } catch { /* já fechada */ } };
  }, [reuniao.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onFechar(); } };
    window.addEventListener('keydown', tecla, true);
    return () => window.removeEventListener('keydown', tecla, true);
  }, [onFechar]);

  return (
    <div className="nc-overlay" role="dialog" aria-modal="true" aria-label={`Chamada — ${reuniao.assunto}`}>
      <div className="nc-sala">
        <header className="nc-sala-topo">
          <span className="nc-sala-icone" aria-hidden="true"><Video strokeWidth={1.8} /></span>
          <span className="nc-row-main">
            <strong>{reuniao.assunto}</strong>
            <small>Sala {nomeDaSala(reuniao)}</small>
          </span>
          {publica && <NcTag tone="orange">Sala pública: embutida cai em 5 min</NcTag>}
          <NcButton size="sm" variant="quiet" Icon={Copy} onClick={() => copiarLink(reuniao).then((ok) => onAviso(ok ? 'Link copiado.' : linkDaSala(reuniao)))}>Copiar link</NcButton>
          <NcButton size="sm" variant="quiet" Icon={ExternalLink} onClick={() => { abrirEmAba(reuniao); onFechar(); }}>Abrir em nova aba</NcButton>
          <NcButton size="sm" Icon={PhoneOff} onClick={onFechar}>Sair da chamada</NcButton>
        </header>
        <div className="nc-sala-corpo">
          <div className="nc-sala-palco" ref={palco}>
            {erro && (
              <div className="nc-sala-erro">
                <p>Não conseguimos carregar a chamada aqui dentro. Verifique a internet ou abra em uma aba nova.</p>
                <NcButton Icon={ExternalLink} onClick={() => { abrirEmAba(reuniao); onFechar(); }}>Abrir em nova aba</NcButton>
              </div>
            )}
          </div>
          <aside className="nc-sala-lado">
            <h4>Pauta</h4>
            {reuniao.pauta?.length ? <ol className="nc-pauta">{reuniao.pauta.map((p) => <li key={p}>{p}</li>)}</ol> : <p>Sem pauta.</p>}
            <h4>Participantes · {reuniao.participantes?.length || 0}</h4>
            {(reuniao.participantes || []).map((id) => (
              <span key={id} className="nc-sala-pessoa"><NcAvatar iniciais={iniciais(id)} size="sm" />{nomeColaborador(id)}</span>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}

/* Chamada recebida (o CallNotification do RainByte): toca até
   45 s, depois vira "perdida". Entrar abre a sala. */
export function AvisoDeLigacao({ onIr }) {
  const ligacoes = useCollection('ligacoes');
  const [mudo, setMudo] = useState(false);
  const ligacao = ligacoes.find((l) => l.para === CURRENT_USER.colaborador_id && l.status === 'tocando');
  const marcar = (status) => store.update('ligacoes', ligacao.id, { status });

  useEffect(() => {
    if (!ligacao) return undefined;
    const t = setTimeout(() => store.update('ligacoes', ligacao.id, { status: 'perdida' }), 45000);
    return () => clearTimeout(t);
  }, [ligacao?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ligacao || mudo) return undefined;
    let ctx;
    let iv;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const toque = () => {
        try {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.frequency.value = 620;
          g.gain.value = 0.05;
          o.connect(g);
          g.connect(ctx.destination);
          o.start();
          setTimeout(() => { try { o.stop(); } catch { /* parado */ } }, 350);
        } catch { /* sem áudio */ }
      };
      toque();
      iv = setInterval(toque, 1500);
    } catch { /* navegador sem áudio */ }
    return () => { clearInterval(iv); try { ctx?.close(); } catch { /* fechado */ } };
  }, [ligacao?.id, mudo]);

  if (!ligacao) return null;
  return (
    <div className="nc-ligacao" role="alertdialog" aria-label="Chamada de vídeo recebida">
      <span className="nc-ligacao-icone" aria-hidden="true"><PhoneIncoming strokeWidth={1.8} /></span>
      <span className="nc-row-main">
        <strong>{nomeColaborador(ligacao.de).split(' ')[0]} está te chamando</strong>
        <small>{ligacao.titulo}</small>
      </span>
      <NcButton size="sm" variant="solid" Icon={Video} onClick={() => { marcar('atendida'); onIr(`agenda/${ligacao.reuniao_id}`); try { window.open(ligacao.link, '_blank', 'noopener'); } catch { /* pop-up */ } }}>Entrar</NcButton>
      <NcButton size="sm" variant="quiet" Icon={X} onClick={() => marcar('recusada')}>Recusar</NcButton>
      <button type="button" className="nc-btn icon sm quiet" aria-label={mudo ? 'Ligar o som' : 'Silenciar'} onClick={() => setMudo((m) => !m)}>
        {mudo ? <VolumeX strokeWidth={1.8} /> : <Volume2 strokeWidth={1.8} />}
      </button>
    </div>
  );
}
