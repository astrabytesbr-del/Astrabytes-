import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Mail, Maximize2, Minimize2, MessageSquareText } from 'lucide-react';
import MarcaApp, { NOME_APP } from './MarcaApp.jsx';
import { useTitulo } from './titulo.jsx';
import { CURRENT_USER, ORG } from '../dados/store.js';
import { useAppActive } from '../native/platform.js';
import './chrome.css';

/**
 * CABEÇALHO CANÔNICO — RAINBYTE COMMAND CENTER
 * ============================================
 *
 * Um único cabeçalho para todo o sistema: home, casas de domínio e
 * telas de trabalho. Mesmas medidas, mesmas posições, sempre.
 *
 * A geometria vem de `NEO CLASSIC.png` e não muda: marca à esquerda,
 * paginação ao centro, perfil e botões circulares à direita.
 * Telas internas NÃO alteram o cabeçalho — elas colocam o próprio
 * título no palco, logo abaixo (ver `NcScreenTitle` em NcWork.jsx).
 *
 * Ver CLAUDE.md, seção "Regras do cabeçalho".
 *
 * @param {number} dots       Quantidade de páginas da home.
 * @param {number} activeDot  Página ativa.
 * @param {number} messages   Contador do envelope.
 */
export function NeoTopBar({
  onToggleLayout, expandido = false,
  dots = 4,
  activeDot = 0,
  userName = CURRENT_USER.nome,
  userRole = CURRENT_USER.papel,
  messages = 0,
  notifications = 0,
  onProfile,
  onBell,
  onMessages,
  chat = 0,
  onChat,
}) {
  /* No Modo Expandido o título da tela sobe para cá, ao lado da
     marca, separado por uma divisória (Fonte 18, seção 103.1).
     O cabeçalho continua sendo um só: a tela publica o título,
     ela não desenha nada aqui dentro. */
  const { titulo } = useTitulo();
  const mostrarTitulo = expandido && titulo;

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <MarcaApp />
        </div>
        <div className="brand-text">
          <h1>{NOME_APP}</h1>
          <p>{ORG.produto}</p>
        </div>

        {mostrarTitulo && (
          <div className="topbar-titulo">
            <span className="topbar-divisoria" aria-hidden="true" />
            {titulo.Icon && (
              <span className={`topbar-titulo-icone nc-icon ${titulo.tone || 'blue'}`} aria-hidden="true">
                <titulo.Icon strokeWidth={1.7} />
              </span>
            )}
            <span className="topbar-titulo-texto">
              <strong>{titulo.title}</strong>
              {titulo.subtitle && <small>{titulo.subtitle}</small>}
            </span>
          </div>
        )}
      </div>

      <div className="page-dots" role="presentation">
        {Array.from({ length: dots }).map((_, i) => (
          <span key={i} className={i === activeDot ? 'active' : ''} />
        ))}
      </div>

      <div className="user-tools">
        <button type="button" className="profile-card" onClick={onProfile}>
          <span className="avatar" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </span>
          <span>
            <strong>{userName}</strong>
            <small>{userRole}</small>
          </span>
        </button>

        {/* Chat do time: conversa interna, ao lado do perfil — o
            envelope continua sendo o atendimento de clientes. */}
        {onChat && (
          <button
            type="button"
            className="circle-button"
            onClick={onChat}
            aria-label={chat ? `Chat do time: ${chat} não lidas` : 'Chat do time'}
            title="Chat do time"
          >
            <MessageSquareText />
            {chat > 0 && <span className="badge">{chat}</span>}
          </button>
        )}

        <button
          type="button"
          className="circle-button"
          onClick={onBell}
          aria-label={notifications ? `Notificações: ${notifications} não lidas` : 'Notificações'}
        >
          <Bell />
          {notifications > 0 && <span className="badge">{notifications}</span>}
        </button>

        <button
          type="button"
          className="circle-button"
          onClick={onMessages}
          aria-label={messages ? `Mensagens: ${messages} não lidas` : 'Mensagens'}
        >
          <Mail />
          {messages > 0 && <span className="badge">{messages}</span>}
        </button>

        {/* Modo Expandido (Fonte 18, seção 97).

            O controle mora na região de utilidades do cabeçalho, ao
            lado do perfil e dos avisos — e não no dock, porque é a
            geometria do próprio dock que muda. Ícone canônico de
            quatro cantos, nome acessível, `aria-pressed` e o mesmo
            disco circular dos demais. */}
        {onToggleLayout && (
          <button
            type="button"
            className="circle-button"
            onClick={onToggleLayout}
            aria-pressed={expandido}
            aria-label={expandido ? 'Restaurar modo confortável' : 'Expandir área de trabalho'}
            title={expandido ? 'Restaurar modo confortável' : 'Expandir área de trabalho'}
          >
            {expandido ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      </div>
    </header>
  );
}

/** Relógio canônico do dock — hora e data por extenso. */
export function NeoClock() {
  const [now, setNow] = useState(() => new Date());
  /* Em segundo plano (app nativo minimizado) o relógio não precisa
     martelar setInterval a cada segundo — seção 13 do pedido:
     "não mantenha polling intenso quando o aplicativo estiver em
     segundo plano". Na web `ativo` é sempre true. */
  const ativo = useAppActive();

  useEffect(() => {
    if (!ativo) return undefined;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [ativo]);

  const time = useMemo(
    () => now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    [now],
  );
  const date = useMemo(
    () => now.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }),
    [now],
  );

  return (
    <div className="clock-panel">
      <strong>{time}</strong>
      <small>{date}</small>
    </div>
  );
}

/** Formata número como moeda brasileira, sem o símbolo. */
export function brl(value) {
  return (value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Moeda brasileira com símbolo e sem centavos — usada em resumos. */
export function brlCurto(value) {
  return `R$ ${Math.round(value || 0).toLocaleString('pt-BR')}`;
}
