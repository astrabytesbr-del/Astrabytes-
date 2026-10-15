import { fluxoNovoCliente } from './novoCliente.jsx';
import { fluxoNovaCobranca } from './novaCobranca.jsx';
import { fluxoAdmissao } from './admissao.jsx';
import { fluxoDesligamento } from './desligamento.jsx';
import { fluxoNovoProjeto } from './novoProjeto.jsx';

/* =========================================================
   FLUXOS GUIADOS DO APP — registro
   =========================================================
   rota (#/<rota>[/<param>]) → definição do NcFluxoGuiado.
   A hierarquia (de onde o fluxo é aberto, o "Voltar") mora em
   catalogo.js (FLUXOS_GUIADOS). Para criar um fluxo novo:
   docs/regra-fluxo-guiado.md, seção "Como criar".
   ========================================================= */

export const DEFINICOES = {
  'fluxo-cliente': fluxoNovoCliente,
  'fluxo-cobranca': fluxoNovaCobranca,
  'fluxo-admissao': fluxoAdmissao,
  'fluxo-desligamento': fluxoDesligamento,
  'fluxo-projeto': fluxoNovoProjeto,
};

/** Rota de um fluxo pelo id da definição (para a lista de rascunhos). */
export const rotaDoFluxo = (id) => Object.keys(DEFINICOES).find((k) => DEFINICOES[k].id === id) || null;
