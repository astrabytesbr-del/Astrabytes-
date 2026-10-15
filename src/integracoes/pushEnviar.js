import { chamarPonte, modoPonte } from './evolution.js';
import { CURRENT_USER } from '../dados/store.js';

/* =========================================================
   AVISO NO CELULAR DE OUTRA PESSOA (push)
   =========================================================
   Quem faz a ação (no PC ou no celular) pede à ponte para avisar
   o celular de quem precisa saber: mensagem direta no chat do
   time, @menção, conversa passada para alguém, tarefa recebida.
   A ponte só entrega para quem tem o app instalado, quer aquela
   categoria e NÃO está com o app aberto (lá já aparece no sino).

   Módulo leve de propósito (só a ponte e o usuário atual): é
   importado por regras de tarefas, chat e suporte sem criar ciclo.
   ========================================================= */

const CHAVE_APARELHO = 'rbneo_aparelho';
/** Id deste aparelho/navegador (para não avisar a si mesmo). */
export function aparelhoId() {
  try {
    let id = localStorage.getItem(CHAVE_APARELHO);
    if (!id) { id = `ap-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`; localStorage.setItem(CHAVE_APARELHO, id); }
    return id;
  } catch { return 'ap-sem-armazenamento'; }
}

/**
 * Avisa o celular de outras pessoas.
 * @param {{ para: string|string[], categoria: 'chat'|'conversas'|'tarefas'|'sistema'|'whatsapp'|'email',
 *           titulo: string, corpo?: string, rota?: string, tag?: string }} aviso
 */
export function avisarNoCelular({ para, categoria = 'sistema', titulo, corpo = '', rota = '', tag = '' }) {
  if (!modoPonte || !titulo) return Promise.resolve(null);
  const lista = [].concat(para || []).filter((id) => id && id !== CURRENT_USER.colaborador_id);
  if (!lista.length) return Promise.resolve(null);
  return chamarPonte('POST', '/push/enviar', { para: lista, categoria, titulo, corpo: String(corpo || '').slice(0, 240), rota, tag, exceto: aparelhoId() })
    .catch(() => null);   // push é bônus: falhar não atrapalha a ação
}
