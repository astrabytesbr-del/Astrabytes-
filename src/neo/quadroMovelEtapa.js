/* Etapa aberta no quadro do celular: a última que a pessoa usou
   neste aparelho; na primeira vez, a etapa (não final) onde ela
   tem mais tarefas; sem nenhuma, a primeira. Preferência do
   aparelho — fica no navegador, como a escala. */

const chave = (quadroId) => `rbneo_etapa_${quadroId}`;

export function lembrarEtapa(quadroId, etapaId) {
  try { localStorage.setItem(chave(quadroId), etapaId); } catch { /* sem armazenamento: vale só agora */ }
}

/** colunas: [{id, final?}] · minhas: itens da pessoa com coluna_id */
export function etapaLembrada(quadroId, colunas, minhas = []) {
  let salva = null;
  try { salva = localStorage.getItem(chave(quadroId)); } catch { /* segue */ }
  if (salva && colunas.some((c) => c.id === salva)) return salva;
  const naoFinais = colunas.filter((c, i) => !c.final && i < colunas.length - 1);
  const melhor = naoFinais
    .map((c) => ({ id: c.id, n: minhas.filter((t) => t.coluna_id === c.id).length }))
    .sort((a, b) => b.n - a.n)[0];
  return (melhor && melhor.n > 0 ? melhor.id : colunas[0]?.id) || null;
}
