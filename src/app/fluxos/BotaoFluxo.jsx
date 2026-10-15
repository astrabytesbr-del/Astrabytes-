import React from 'react';
import { Route, History } from 'lucide-react';
import { NcButton } from '../../neo';
import { DEFINICOES } from './index.js';
import { useMeusRascunhos } from './rascunhos.js';

/* Porta de entrada de um fluxo guiado numa tela de lista.
   Secundária (quiet): a ação dominante da tela continua sendo a
   do dock. Com rascunho parado, o rótulo vira "Continuar …" —
   a pessoa vê que deixou algo pela metade (Fonte 26 §76). */
export default function BotaoFluxo({ rota, rotulo, param, onIr }) {
  const def = DEFINICOES[rota];
  const rascunhos = useMeusRascunhos();
  const parado = def && rascunhos.some((r) => r.fluxo === def.id);
  return (
    <NcButton size="sm" variant="quiet" Icon={parado ? History : Route} onClick={() => onIr(param ? `${rota}/${param}` : rota)}>
      {parado ? `Continuar ${rotulo.toLowerCase()}` : rotulo}
    </NcButton>
  );
}

/* Dentro do modal RÁPIDO: oferece o caminho guiado para quem
   precisa do cadastro completo. Funciona também no celular, onde
   os botões da barra da lista ficam escondidos. */
export function SugestaoFluxo({ rota, texto, onIr }) {
  return (
    <div className="nc-retomar">
      <Route strokeWidth={1.9} className="nc-icon blue" aria-hidden="true" />
      <span>
        <strong>{texto}</strong>
        <small> · em etapas, com rascunho e revisão</small>
      </span>
      <NcButton size="sm" variant="quiet" onClick={() => onIr(rota)}>Usar o guiado</NcButton>
    </div>
  );
}
