# Regra do projeto — Fluxos guiados (cadastros em etapas)

Base: Neo Classic, **Fonte 26** (fluxos guiados, etapas, rascunhos, revisão e
retomada). Esta regra diz **quando** o AstraBytes usa fluxo guiado, **o que
existe hoje** e **como criar um novo** reaproveitando o motor.

## 1. Quando usar (e quando não)

Fluxo guiado não é enfeite. Só entra quando a tarefa tem pelo menos uma
condição forte (Fonte 26 §11):

- decisões que dependem umas das outras (a resposta muda as próximas etapas);
- muitos grupos relacionados (empresa + contato + contrato + cobrança…);
- consequência financeira, de acesso/segurança ou difícil de desfazer;
- uso pouco frequente (a pessoa não lembra o caminho);
- revisão indispensável antes de gravar.

**Não** vira fluxo (§13–15): edição simples, um ou dois campos, ação
repetida o dia todo por quem já sabe, filtro, troca de preferência.
Espalhar um formulário curto em várias telas é "falsa simplicidade".

Por isso o **modal rápido continua** em todas as telas — o fluxo é o caminho
*completo*, oferecido ao lado (botão na barra da lista e um aviso dentro do
modal rápido, que também funciona no celular).

## 2. Análise dos setores (o que entrou e por quê)

| Setor | Fluxo | Condições fortes | Etapas |
|---|---|---|---|
| Comercial → Clientes | **Novo cliente guiado** (`#/fluxo-cliente`) | caminhos diferentes (em negociação × ativo; mensalidade × valor fechado), consequência financeira, vários registros ligados | Empresa · Contato · Contrato¹ · Valores² · Implantação¹ · Revisão |
| Financeiro → A receber / Lançamentos | **Nova cobrança guiada** (`#/fluxo-cobranca[/cliente]`) | consequência financeira, caminhos diferentes (avulsa, parcelada, assinatura) | Tipo · Cliente · Valor/Parcelas · Recebimento³ · Revisão |
| Equipe → Pessoas | **Admissão guiada** (`#/fluxo-admissao`) | uso pouco frequente, consequência de acesso (papel no sistema) | Quem é · Função · Acesso · Chegada · Revisão (com "Estou ciente" se der acesso) |
| Equipe → Pessoas (ficha) | **Desligamento guiado** (`#/fluxo-desligamento/<pessoa>`) — substitui o modal | consequência séria (login, trabalho muda de dono), correção orientada | Quem sai · Como e quando · O que fica com quem⁴ · Acesso e saída · Revisão (sempre "Estou ciente") |
| Projetos | **Novo projeto guiado** (`#/fluxo-projeto[/cliente]`) | decisões dependentes (modelo preenche nome e tarefas), vários registros | Ponto de partida · Projeto · Dono e prazo · Tarefas · Revisão |

¹ só para cliente ativo · ² só se houver contrato · ³ não existe na assinatura ·
⁴ só se a pessoa tem tarefas, projetos, contratos ou atendimentos abertos.

Ficaram **de fora**, de propósito: tarefa, chamado, reunião, ausência,
reembolso, despesa, cadastros auxiliares, usuário avulso — são curtos,
frequentes e já têm o modal com validação (e o "+" de cadastro rápido).
Ações do OrcaOne já confirmam no próprio modal e o dono do dado é o OrcaOne.

## 3. O motor — `src/neo/NcFluxoGuiado.jsx`

É o `NcGuidedFlow` da Fonte 26 §47. Ninguém recria navegação, indicador,
rascunho, revisão, confirmação ou resultado: a tela de domínio só escreve a
**definição**.

O que o motor garante, em todo fluxo:

1. **Indicador de etapas** (`NcEtapas`) com o caminho ATUAL — muda quando a
   resposta acrescenta ou tira etapa. Etapa já alcançada é clicável; futura
   nunca (§53–54).
2. **Uma pergunta por etapa**, com foco nela ao trocar (§24, §50).
3. **Validação ao continuar**: o "Continuar" não avança com pendência; mostra
   o resumo do que falta e o dock diz o requisito ("Falta: …") (§45, §94, §99).
4. **Enter = Continuar** em campo de texto (no celular, o "Ir" do teclado —
   o botão flutuante some enquanto se digita).
5. **Rascunho automático** (0,5 s depois de mexer), com "Rascunho salvo hh:mm"
   no título e no dock; **Descartar** pede confirmação (§64–66, §73).
6. **Retomada**: abrir o fluxo com rascunho mostra o cartão "Parou em … ·
   salvo …" com o resumo do que já foi preenchido — *Continuar rascunho* ou
   *Começar do zero* (§75–76). Rascunho de versão antiga do fluxo é descartado
   (§71); vence em 30 dias (§72).
7. **Revisão** gerada sozinha: um bloco por etapa, com **Corrigir**; revalida
   tudo; pendências entre etapas; avisos que não travam; "Estou ciente" quando
   a definição é sensível (§101–109).
8. **Confirmação idempotente**: dois cliques = um resultado; estado
   "Gravando…" próprio; falha mostra o motivo e permite tentar de novo sem
   duplicar (§112–119).
9. **Tela de resultado** com comprovante, "Onde está agora" (links para os
   registros criados) e **Voltar ao início** no dock — obrigatório (§120+).
10. **Sem permissão**: explica o que falta e não abre as etapas.

Peças auxiliares: `NcEscolhaCard` (agora com `desabilitado` + `motivo`, para
alternativa travada que diz por quê) e `src/neo/fluxo.css` (só tokens).

## 4. Rascunhos — `src/app/fluxos/rascunhos.js`

Adaptador `{ ler, gravar, apagar }` sobre a coleção `rascunhos_fluxo` do
store: **um rascunho por fluxo por pessoa**, vai junto na sincronia (dá para
retomar em outro aparelho), fica **fora da Auditoria**. Nunca guarda segredo.

Onde a pessoa vê o que deixou pela metade:

- **Meu Dia → "Continuar de onde parou"**;
- o botão do fluxo na lista vira **"Continuar …"**;
- abrir o fluxo mostra o cartão de retomada.

## 5. Como criar um fluxo novo

1. Crie `src/app/fluxos/<nome>.jsx` exportando a definição:

```js
export const fluxoX = {
  id: 'x', versao: 1,                  // suba a versão se mudar etapas/campos
  titulo, subtitulo, Icon, tone,
  bloqueio: () => (euPosso('x:criar') ? null : 'Explique a permissão que falta.'),
  inicial: (param) => ({ ...dados de partida }),
  descrever: (d) => 'uma linha para o cartão de retomada',
  etapas: (d) => [                     // devolva o CAMINHO conforme as respostas
    {
      id, nome, pergunta, ajuda,
      validar: (d) => ({ campo: d.campo ? null : 'Mensagem que diz o que fazer.' }),
      resumo: (d) => [['Rótulo', valor], …],     // vira o bloco da revisão
      render: ({ dados, set, muda, definir, erro }) => <>…campos do kit…</>,
    },
  ],
  avisos: (d) => [...],                // não travam
  pendencias: (d) => [...],            // travam (validação entre etapas)
  sensivel: (d) => 'texto do Estou ciente' | null,
  acao: { rotulo: 'Verbo de resultado', sub, Icon },   // nunca "Continuar"
  executar: (d) => resultado,          // grava TUDO aqui, e só aqui
  resultado: (r, d) => ({ titulo, subtitulo, comprovante: [[k, v]], links: [{ titulo, sub, rota }], nota }),
};
```

2. Registre em `src/app/fluxos/index.js` (`'fluxo-x': fluxoX`), em
   `src/app/telas.js` (`'fluxo-x': TelaFluxo`) e em `src/app/catalogo.js`
   (`FLUXOS_GUIADOS['fluxo-x'] = { label, Icon, tone, pai }` — o `pai` é a
   tela para onde o Voltar leva).
3. Porta de entrada na tela de origem: `<BotaoFluxo rota="fluxo-x" rotulo="…" onIr={onIr} />`
   na barra da lista e `<SugestaoFluxo … />` dentro do modal rápido (é o que
   aparece no celular).
4. Regras de negócio: **reaproveite as funções da tela de origem**
   (`criarProjeto`, `criarTarefa`, `lancarComParcelas`, `abrirProcesso`…) —
   o fluxo não reimplementa regra; e deixe uma linha na Auditoria
   (`registrar({ acao: 'fluxo', … })`).
5. Teste: um caminho completo, um ramo, rascunho/retomada, duplo clique e
   sem permissão (modelo em `teste-fluxos.mjs` / `teste-fluxos-movel.mjs`).

## 6. Proibições

- "Continuar" nunca grava, cobra, desliga ou envia (§44). Só a ação da
  revisão faz isso.
- Etapa não grava nada no store — só o rascunho. Tudo é criado no `executar`.
  Exceção: o "+" de cadastro rápido dentro de uma etapa (tarefa auxiliar,
  §87) cria o item auxiliar na hora e volta com ele escolhido.
- Não apagar silenciosamente o que a pessoa preencheu num ramo que deixou de
  valer (§84): os dados ficam no rascunho e voltam se ela voltar ao ramo.
- Nada de medida ou cor em `telas/` ou nas definições: o visual é do kit.
