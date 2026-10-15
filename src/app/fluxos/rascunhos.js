import { store, useCollection, CURRENT_USER } from '../../dados/store.js';

/* =========================================================
   RASCUNHOS DOS FLUXOS GUIADOS (Fonte 26 §62–78)
   =========================================================
   Adaptador de persistência do NcFluxoGuiado. Um rascunho por
   fluxo por pessoa (identidade §63), na coleção
   `rascunhos_fluxo` do store — vai junto na sincronia, então dá
   para retomar em outro aparelho (§78). Fica fora da Auditoria
   (é trabalho em andamento, não fato do sistema).

   • Nunca guarda segredo (senha, token, chave) — §69. Os fluxos
     do app não pedem nenhum.
   • Vence em 30 dias sem mexer (§72): some na próxima leitura.
   ========================================================= */

const COL = 'rascunhos_fluxo';
const VALIDADE_MS = 30 * 86400000;
const dono = () => CURRENT_USER.colaborador_id || CURRENT_USER.nome;

const achar = (fluxo) => store.list(COL).find((r) => r.fluxo === fluxo && r.dono === dono()) || null;
const vencido = (r) => Date.now() - new Date(r.em).getTime() > VALIDADE_MS;

/** Adaptador { ler, gravar, apagar } para um fluxo. */
export function rascunhoDe(fluxo) {
  return {
    ler() {
      const r = achar(fluxo);
      if (!r) return null;
      if (vencido(r)) { store.remove(COL, r.id); return null; }
      return r.estado;
    },
    gravar(estado) {
      const r = achar(fluxo);
      if (r) store.update(COL, r.id, { estado, em: estado.em });
      else store.insert(COL, { fluxo, dono: dono(), estado, em: estado.em });
    },
    apagar() {
      const r = achar(fluxo);
      if (r) store.remove(COL, r.id);
    },
  };
}

/** Rascunhos desta pessoa, mais recente primeiro (lista do §74). */
export function useMeusRascunhos() {
  const todos = useCollection(COL);
  return todos
    .filter((r) => r.dono === dono() && !vencido(r))
    .sort((a, b) => String(b.em).localeCompare(String(a.em)));
}

export const temRascunho = (fluxo) => Boolean(achar(fluxo));
