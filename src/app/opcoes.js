import { store } from '../dados/store.js';
import { comNovo } from '../neo/cadastroRapido.js';

/* Opções de seletor que apontam para outra coleção — o
   `ResponsavelSelect`/`ManagedSelect` do RainByte. Leem o store
   na hora: cadastrou alguém agora, já aparece.

   Cada lista sai marcada com a entidade de onde vem (comNovo):
   o NcSelect mostra o "+" de cadastro rápido sozinho
   (regra em docs/regra-cadastro-rapido.md). */

export const opColaboradores = (vazio) => comNovo([
  ...(vazio ? [{ value: '', label: vazio }] : []),
  ...store.list('colaboradores').filter((c) => c.ativo).map((c) => ({ value: c.id, label: c.nome })),
], 'colaboradores');

export const opClientes = (vazio) => comNovo([
  ...(vazio ? [{ value: '', label: vazio }] : []),
  ...store.list('clientes').filter((c) => c.status !== 'inativo').map((c) => ({ value: c.id, label: c.nome })),
], 'clientes');

export const opProjetos = (vazio) => comNovo([
  ...(vazio ? [{ value: '', label: vazio }] : []),
  ...store.list('projetos').map((p) => ({ value: p.id, label: p.nome })),
], 'projetos');

export const opReleases = (vazio) => comNovo([
  ...(vazio ? [{ value: '', label: vazio }] : []),
  ...store.list('releases').map((r) => ({ value: r.id, label: r.nome ? `${r.versao} — ${r.nome}` : r.versao })),
], 'releases');

/** Itens de um cadastro (Configurações → Cadastros). */
export const opCadastro = (tipo, vazio) => comNovo([
  ...(vazio ? [{ value: '', label: vazio }] : []),
  ...store.list('cadastros').filter((c) => c.tipo === tipo).map((c) => ({ value: c.nome, label: c.nome })),
], `cadastro:${tipo}`);

export const SIM_NAO = [{ value: true, label: 'Sim' }, { value: false, label: 'Não' }];
