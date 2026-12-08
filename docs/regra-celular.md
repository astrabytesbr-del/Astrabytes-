# Regra do celular: teto de altura na área de cima

Vale para o **app interno** e para o **comercial** quando ele existir. Aplica-se quando o shell está em `.estreita` (celular, até 700 px).

## Por quê

No celular, a lista é o conteúdo da tela. Cada pixel acima dela empurra o primeiro item para baixo.

Em dezembro/2026, duas telas chegaram assim:

- **Chamados**: abas, busca, chips e quatro métricas de 90 px, com a lista começando a 385 px de 830.
- **Lançamentos**: abas, chips, seletor, ⋮ sozinho numa linha e busca, com a lista começando a 540 px.

Cada tela tinha empilhado "só mais um filtro". Por isso a regra é um **teto**, não uma recomendação, e quem garante o teto é o componente, não cada tela.

## O teto

| Faixa | Altura máxima | O que cabe |
|---|---|---|
| Cabeçalho (`.nc-mh`) | **52 px** | Voltar · título + subtítulo · 2 botões de 40 px |
| Barra da tela (`.nc-panel-toolbar`) | **152 px**, 3 linhas | **1ª linha**, 38 px: abas. **2ª linha**, 44 px: busca + ⋮. **3ª linha**, 36 px: todo o resto, numa faixa que rola de lado |
| **Total fixo acima da lista** | **204 px** | Cerca de 24% de um celular de 844 px |
| Métricas (`.nc-metrics`) | 2 linhas de **40 px** | Cada métrica numa linha só: rótulo · número. A dica (`hint`) some no celular. Elas rolam junto com a lista |
| Barra inferior (`.nc-mnav`) | **58 px** | |
| Botão flutuante (`.nc-fab`) | **48 px** de altura, **260 px** de largura | |

Teto dos controles no celular:

| Controle | Altura máxima |
|---|---|
| Botão, busca | 44 px |
| Campo de formulário | 46 px |
| Aba, botão pequeno | 38 px |
| Chip e itens da 3ª linha | 36 px |

## Como é garantido

1. **`NcPanel` separa a barra sozinho** (`src/neo/NcWork.jsx`).
   - `NcTabs`, `NcSearch`, `NcMore` e `NcSpacer` ficam como filhos diretos.
   - Todo o resto vai para `.nc-toolbar-linha`: etiquetas de estado ("Desconectado"), chips, seletores e botões.
   - No desktop essa linha é `display: contents`, então nada muda.
   - No celular ela vira a 3ª linha, que rola de lado. Uma tela pode pôr quantos filtros quiser e a barra continua com três linhas.
2. **O desenho está em `src/neo/mobile.css`**, nos blocos "Padrão compacto do celular" e "Teto da área de cima". As medidas estão em variáveis `--nc-m-*` no `.app-shell.compacta`.
3. **Em desenvolvimento, o `NcPanel` avisa no console** (`[regra-celular] barra da tela com N px`) quando uma barra passa de 152 px no celular. Aviso no console é defeito: corrija antes de publicar.

## O que uma tela NÃO pode fazer

- **Montar a própria barra** com `<div className="nc-panel-toolbar">`. Use sempre `NcPanel toolbar={…}`, porque é o componente que aplica o teto.
- **Embrulhar abas ou busca** numa `<div>` dentro do `toolbar`. Embrulhadas, elas deixam de ser reconhecidas e caem na 3ª linha.
- **Pôr mais de 4 métricas.** Esta regra já existe no Neo Classic. No celular, 4 métricas ocupam 2 linhas, e 5 ou 6 furam o teto.
- **Pôr bloco fixo entre a barra e a lista**, como aviso, banner ou resumo. Isso vai **dentro** da lista (primeiro item) ou no detalhe.
- **Declarar `height`, `min-height` ou `padding` vertical** em peça da área de cima dentro de um arquivo de tela. Medida da área de cima é do `mobile.css`.

## Quando precisar de mais

Se uma tela realmente precisa de mais filtros que a 3ª linha comporta, o caminho é um botão **Filtros** na 3ª linha, abrindo uma folha (`NcModal`). A barra não ganha uma 4ª linha.

## Como conferir

```
npm run build && npm run preview
```

Abra no navegador com 390 × 844 (DevTools → modo celular) e percorra as telas que mudou:

- a lista tem que começar a **204 px ou menos** do topo, sem contar as métricas;
- nenhum texto de aba, botão ou etiqueta pode aparecer cortado pela borda.
