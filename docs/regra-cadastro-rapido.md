# Regra: cadastro rápido ("+") e controle de acesso dos cadastros

## 1. Todo seletor de dado cadastrado tem o "+"
Todo campo de escolher que lista dados cadastrados tem um botão **+** ao lado. Vale para pessoas, clientes, projetos, versões e todas as listas de Configurações → Cadastros (departamentos, cargos, contas, categorias, formas de pagamento, fornecedores, sistemas, canais, etiquetas, pastas…).

- **Abre por cima do formulário atual,** sem sair da tela e sem perder o que já foi digitado. É um modal sobre outro: o Esc fecha só o de cima.
- **Pede só o essencial** para o item existir. O resto se completa depois, na tela do próprio item.
- **"Cadastrar e escolher":** o item é criado, volta **já escolhido** no seletor de baixo e o modal fecha. A pessoa continua de onde parou.
- **Lista vazia:** não aparece "vá em Cadastros" sem o "+" ao lado.
- **Seletores com busca** (`CadastroSelect`) também permitem digitar o nome e escolher "Cadastrar 'X'" na própria lista.

Ficam de fora seletores de **valores fixos do sistema** (situação, prioridade, tipo, período, sim/não). Eles não são cadastros.

### Como o código faz
| Peça | Onde | O que faz |
|---|---|---|
| Registro | `src/neo/cadastroRapido.js` | O kit não sabe cadastrar; o app registra quem sabe (`definirCadastroRapido`) |
| Entidades | — | `colaboradores`, `clientes`, `projetos`, `releases`, `cadastro:<tipo>` |
| `comNovo(opcoes, entidade)` | `src/neo/cadastroRapido.js` | Marca a lista de opções com a entidade. O `NcSelect` mostra o "+" sozinho |
| Listas já marcadas | `src/app/opcoes.js` | `opColaboradores`, `opClientes`, `opProjetos`, `opReleases`, `opCadastro(tipo)` |
| Desligar o "+" | `NcSelect` | `novo={false}` |
| Lista montada na própria tela | `NcSelect` | `novo="clientes"` (ou outra entidade) |
| `NcBotaoNovo` / `NcRelacionado` | kit | O botão em si; o `NcRelacionado` aceita `novo` e `onNovo` |
| Modal e formulário de cada entidade | `src/app/CadastroRapido.jsx` | Montado uma vez em `main.jsx`, por cima das telas |
| Pilha de camadas | `src/neo/camadas.js` | Com modal sobre modal, só a camada de cima responde ao Esc e ao Tab. Vale para modal, menu "mais", calendário e listas de busca |

**Atenção:** uma lista derivada com `filter`/`map`/spread perde a marca. Marque de novo com `comNovo(lista, 'entidade')` ou passe `novo` no `NcSelect`.

## 2. Controle de acesso
| Permissão | Libera |
|---|---|
| `cadastro:criar` | Cadastrar e editar itens das listas (Cadastros e o "+") |
| `cadastro:remover` | Remover itens das listas |
| `cliente:criar` | Cadastrar e editar clientes (tela e "+") |
| `cliente:remover` | Remover clientes |
| `colaborador:criar` | Cadastrar pessoas na equipe (tela e "+") |
| `projeto:criar` | Criar projetos (tela e "+") |
| `projeto:editar` | Criar versões pelo "+" |

**Sem a permissão, nada é cadastrado:**
- o "+" aparece apagado;
- ao tocar, o modal diz qual permissão falta;
- o botão do rodapé da tela explica em vez de abrir o formulário;
- editar e remover somem da ficha.

Administrador tem tudo. Na semente:
- **Gestor:** listas, clientes e pessoas.
- **Suporte:** clientes.
- **Financeiro:** listas e clientes.
- **Colaborador:** só usa o que existe.

Papéis já salvos antes desta regra não ganham as permissões novas sozinhos: o administrador libera em Usuários e permissões.
