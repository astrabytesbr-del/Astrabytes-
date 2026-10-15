import React from 'react';
import NcFluxoGuiado from '../../neo/NcFluxoGuiado.jsx';
import { DEFINICOES } from './index.js';
import { rascunhoDe } from './rascunhos.js';

/* Liga a rota ao motor: a definição do fluxo + o rascunho desta
   pessoa. Voltar/Sair leva para a tela de onde o fluxo é aberto
   (pai em catalogo.js); o resultado leva ao início. */
export default function TelaFluxo({ canal, param, onVoltar, onAviso, onIr }) {
  const def = DEFINICOES[canal.id];
  return (
    <NcFluxoGuiado
      definicao={def}
      param={param}
      rascunho={rascunhoDe(def.id)}
      onSair={onVoltar}
      onInicio={() => onIr('inicio')}
      onIr={onIr}
      onAviso={onAviso}
    />
  );
}
