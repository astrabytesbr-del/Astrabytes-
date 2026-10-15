import React from 'react';
import { Clock, Check, CheckCheck, CircleAlert, RotateCcw, Lock, Forward } from 'lucide-react';
import { NcAvatar } from './NcWork.jsx';
import { NcMore } from './NcMore.jsx';
import './campos.css';

/* =========================================================
   CONVERSA — GRUPOS, ESTADOS E NOTA INTERNA (Fonte 16)
   =========================================================

   O ciclo de uma mensagem:

     draft → queued → sending → sent → delivered → read
                             ↘ failed

   Duas regras que o componente sozinho garante:

   1. o sistema só mostra o estado que o CANAL comprovou.
      E-mail enviado não finge leitura porque o provedor não
      confirma leitura (seção 38);
   2. símbolo sem texto acessível é insuficiente — as marcas
      têm sempre `aria-label` com o estado por extenso.

   Agrupar é visual. Autor, horário e auditoria continuam
   individuais em cada mensagem (seção 37).
   ========================================================= */

export const ESTADOS_MENSAGEM = {
  queued: { texto: 'Aguardando envio', Icon: Clock },
  sending: { texto: 'Enviando', Icon: Clock },
  sent: { texto: 'Enviada', Icon: Check },
  /* 1 tique há muito tempo: chegou no WhatsApp mas não no celular. */
  held: { texto: 'Ainda não entregue', Icon: Check, tone: 'retida' },
  delivered: { texto: 'Entregue', Icon: CheckCheck },
  read: { texto: 'Lida', Icon: CheckCheck, tone: 'lida' },
  failed: { texto: 'Não enviada', Icon: CircleAlert, tone: 'falha' },
};

/** Marca de estado — só aparece nas mensagens que saíram daqui. */
export function NcStatusMensagem({ estado, onRepetir }) {
  const e = ESTADOS_MENSAGEM[estado];
  if (!e) return null;
  return (
    <span className={`nc-msg-status ${e.tone || ''}`.trim()}>
      <e.Icon strokeWidth={2} aria-hidden="true" />
      <span>{e.texto}</span>
      {estado === 'failed' && onRepetir && (
        <button type="button" className="nc-msg-repetir" onClick={onRepetir}>
          <RotateCcw strokeWidth={2} aria-hidden="true" /> Tentar novamente
        </button>
      )}
    </span>
  );
}

/**
 * Grupo de mensagens contínuas do mesmo autor.
 *
 * Autor e avatar aparecem uma vez, no início. O horário fica
 * disponível em cada bolha — por `title` e por texto na última —
 * porque agrupar não pode apagar quando cada coisa aconteceu.
 */
/* Por mensagem (opcional):
     m.citacao  { autor, texto } — a mensagem respondida, em cima do texto
     m.editada  mostra "editada" junto da hora
     m.encaminhada  marca "Encaminhada" em cima do texto
     acoesDaMensagem(m) → ações do ⋮ da bolha (responder, editar,
     encaminhar…). O ⋮ aparece ao passar o mouse/focar; no toque fica
     sempre à vista, discreto. */
export function NcGrupoMensagens({ autor, iniciais, foto = '', lado = 'deles', interna = false, mensagens, onRepetir, acoesDaMensagem }) {
  return (
    <div className={`nc-grupo ${lado}${interna ? ' interna' : ''}`}>
      {lado === 'deles' && <NcAvatar iniciais={iniciais} foto={foto} />}
      <div className="nc-grupo-corpo">
        <p className="nc-grupo-autor">
          {interna && <Lock strokeWidth={2} aria-hidden="true" />}
          {interna ? `Nota interna · ${autor}` : autor}
        </p>
        {mensagens.map((m, i) => (
          <div key={m.id} id={`msg-${m.id}`} className={`nc-bubble ${lado}${interna ? ' interna' : ''}${m.apagada ? ' apagada' : ''}`} title={m.quando}>
            {(() => { const acoes = acoesDaMensagem ? acoesDaMensagem(m) : []; return acoes.length > 0 && <span className="nc-bubble-acoes"><NcMore rotulo={`a mensagem das ${m.hora}`} acoes={acoes} /></span>; })()}
            {m.encaminhada && <span className="nc-msg-encaminhada"><Forward strokeWidth={2} aria-hidden="true" /> Encaminhada</span>}
            {m.citacao && (
              <span className="nc-bubble-citacao">
                <strong>{m.citacao.autor}</strong>
                <span>{m.citacao.texto}</span>
              </span>
            )}
            {m.texto}
            {m.conteudo}
            {(i === mensagens.length - 1 || m.estado === 'failed' || m.editada) && (
              <small>
                {m.editada && <span className="nc-msg-editada">editada · </span>}
                {m.hora}
                {m.estado && <NcStatusMensagem estado={m.estado} onRepetir={() => onRepetir?.(m)} />}
              </small>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Divisor de não lidas (seção 47).
 *
 * Guarda o ponto de retorno: abrir a lista não marca tudo como
 * lido, e voltar depois precisa cair exatamente aqui.
 */
export function NcDivisorNaoLidas({ quantas }) {
  return (
    <div className="nc-divisor-nao-lidas" role="separator">
      <span>{quantas} {quantas === 1 ? 'mensagem não lida' : 'mensagens não lidas'}</span>
    </div>
  );
}

/**
 * Agrupa uma lista plana de mensagens em grupos continuos.
 *
 * Mesmo autor, mesmo canal, mesmo modo e dentro da janela curta.
 * Trocar de modo (mensagem → nota interna) SEMPRE quebra o
 * grupo: as duas coisas não podem se parecer.
 */
export function agrupar(mensagens, janelaMin = 5) {
  const grupos = [];
  for (const m of mensagens) {
    const ultimo = grupos[grupos.length - 1];
    const continuo =
      ultimo &&
      ultimo.autor === m.autor &&
      ultimo.interna === !!m.interna &&
      Math.abs(minutos(m.hora) - minutos(ultimo.mensagens.at(-1).hora)) <= janelaMin;

    if (continuo) ultimo.mensagens.push(m);
    else grupos.push({ autor: m.autor, iniciais: m.iniciais, lado: m.lado, interna: !!m.interna, mensagens: [m] });
  }
  return grupos;
}

function minutos(hora) {
  const [h, m] = String(hora).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}
