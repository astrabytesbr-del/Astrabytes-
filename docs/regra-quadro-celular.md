# Regra do projeto — Quadro (kanban) no celular

Base: Neo Classic, Fonte 18 §53 (kanban: cabeçalhos legíveis, WIP,
alternativa por lista), Fonte 29 (listas e filtros), Fonte 31 (nenhuma
função só por gesto), Fonte 38 (composição compacta).

## O que acontece

Em tela **estreita** (celular, `useComposicao().estreita`) o quadro de
Tarefas e os quadros de departamento trocam as colunas lado a lado por
**uma etapa por vez**. Computador e tablet deitado continuam com colunas e
arrastar — nada muda lá.

```
[ ▾ Desenvolvimento ] [ Filtros (2) ] ······ [🔍] [⋮]   ← uma linha só
( A fazer 5 ) ( Em andamento 4 • ) ( Em teste 2/3 ) …    ← abas com contador
┌─────────────────────────────────────────┐
│ Título da tarefa (até 2 linhas)      ⇄  │             ← card na largura toda
│ [Alta] [• Atrasada]                     │
│ RB-1060 · 17/10/2026              (MS)  │
└─────────────────────────────────────────┘
```

- **Abas de etapa** (cápsulas, como os chips): nome + contador; com limite
  aparece `4/5` e fica laranja quando cheia; ponto coral = tem atrasada.
- **Trocar de etapa:** tocar na aba ou deslizar a lista para o lado
  (rolagem nativa com encaixe). Setas do teclado também.
- **Mover sem arrastar** (arrastar não existe no toque): botão **⇄ Mover**
  em cada card, ou **segurar o card**. Abre a folha "Mover para…", com
  "Avançar para a próxima etapa" no topo; etapa cheia aparece desabilitada
  dizendo "Cheia". Depois de mover, o aviso traz **Desfazer**.
- **Barra enxuta:** o quadro vira um chip que abre a folha "Qual quadro?";
  "Só as minhas"/"Atrasadas" vão para a folha "Filtrar o quadro" (com o
  botão para os filtros completos); a busca abre ao tocar na lupa.
- **Onde abre:** na última etapa usada neste aparelho; na primeira vez, na
  etapa (não final) com mais tarefas suas.
- **Nova tarefa / Novo card** (dock) entra na etapa que está na tela.

## Regras de negócio

O celular **não tem regra própria**. Mover e desfazer passam por
`moverNoQuadro` / `moverCard` — limite de WIP, histórico, pergunta de
deploy, aviso ao responsável, progresso do projeto, tudo igual ao
computador. Desfazer é um movimento de volta (fica no histórico).

## Peças do kit (reaproveitáveis)

| Peça | Arquivo | Uso |
|---|---|---|
| `NcQuadroMovel` | `src/neo/NcQuadroMovel.jsx` | abas + páginas por etapa (`etapas`, `atual`, `onTrocar`, `renderEtapa`) |
| `NcCartaoMovel` | idem | card baixo com "Mover" e segurar (`titulo`, `meta`, `rodape`, `lado`, `onAbrir`, `onMover`) |
| `NcMoverPara` | idem | folha "Mover para…" (`etapas`, `atual`, `onEscolher`) |
| `etapaLembrada` / `lembrarEtapa` | `src/neo/quadroMovelEtapa.js` | etapa preferida por aparelho |
| aviso com ação | `onAviso({ texto, acao: { rotulo, onClick } })` | o "Desfazer" (fica 6 s) |

Qualquer quadro novo no app (pipeline, recrutamento…) usa as mesmas peças.

## Correção junto

Com folha/modal aberto, a barra de baixo **não some mais** quando um campo
ganha foco. Antes, ao tocar num botão da folha logo depois de mexer num
campo, a barra voltava no meio do toque, a folha subia e o toque caía na
barra (valia para todas as folhas com campo, não só no quadro).

## Arrastar

- **Toque (celular):** deslizar a lista para o lado troca de etapa
  (rolagem nativa). Mover card: botão ⇄ ou segurar o card.
- **Mouse em janela estreita** (computador com janela pequena, ou o modo
  celular do navegador): arrastar o card e **soltar na aba** da etapa
  move a tarefa (com Desfazer); puxar o fundo da lista para o lado troca
  de etapa. Só liga com ponteiro fino (`pointer: fine`), para não
  disputar com o "segurar" do toque.

## Correção: modal que piscava e fechava (celular)

No celular cada modal/folha empurra uma entrada no histórico (para o
Voltar do Android fechar só o modal). Ao fechar por dentro, a entrada era
tirada com `history.back()` na hora. Em desenvolvimento (`npm run dev`,
React StrictMode monta → desmonta → monta) isso virava "voltar e empilhar
no mesmo instante": o voltar atrasado fechava o modal recém-aberto — ele
**piscava e sumia** — e o Voltar seguinte saía da tela.

Agora (`src/neo/composicao.jsx`): a entrada só sai no fim do tique; se
outra camada abrir nesse meio-tempo, ela reaproveita a entrada; e o
popstate que o próprio app pediu não fecha camada nenhuma. Vale para
modais, folhas, o detalhe da lista no celular e o menu.
