/* =========================================================
   CADASTRO RÁPIDO — o "+" ao lado de todo seletor de cadastro
   =========================================================
   Regra (docs/regra-cadastro-rapido.md): todo campo de escolher
   que lista dados cadastrados (pessoas, clientes, projetos,
   versões e as listas de Cadastros) tem um botão "+" ao lado.
   Ele abre o cadastro por cima do formulário atual; ao salvar,
   o item novo já volta escolhido e o formulário de baixo segue
   como estava — nada se perde, nada de ir à tela de Cadastros.

   O kit não sabe cadastrar nada: o app registra aqui quem sabe
   (definirCadastroRapido) e o seletor só pergunta:
     infoCadastroRapido(entidade) → { rotulo, pode, motivo } | null
     abrirCadastroRapido(entidade, aoCriar(valor), { termo })
   Entidades: 'colaboradores' · 'clientes' · 'projetos' ·
   'releases' · 'cadastro:<tipo>' (ex.: 'cadastro:departamento').

   Listas de opções podem carregar a entidade junto
   (comNovo(opcoes, 'clientes')) — aí o NcSelect mostra o "+"
   sem a tela precisar passar nada.
   ========================================================= */

let impl = null;

export function definirCadastroRapido(i) { impl = i; }

export function infoCadastroRapido(entidade) {
  if (!impl || !entidade) return null;
  try { return impl.info(entidade); } catch { return null; }
}

export function abrirCadastroRapido(entidade, aoCriar, opcoes = {}) {
  if (!impl) return;
  impl.abrir(entidade, aoCriar, opcoes);
}

/** Marca a lista de opções com a entidade de onde ela vem. */
export function comNovo(opcoes, entidade) {
  Object.defineProperty(opcoes, 'novo', { value: entidade, enumerable: false, configurable: true, writable: true });
  return opcoes;
}
