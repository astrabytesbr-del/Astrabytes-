# Regra: tamanho e arranjo dos modais

O `NcModal` decide o tamanho sozinho, pelo conteúdo. Nenhuma tela define largura.

| Situação | Como fica |
|---|---|
| Pergunta ou confirmação (sem campo) | Estreito, 560 px |
| Formulário no computador | Até 1080 px de largura e quase a altura toda da janela |
| Celular e tablet em pé (`.compacta`) | Sem mudança: folha que sobe de baixo, em uma coluna |

## Arranjo do formulário no computador
- **Grade de 4 trilhas.** Se o modal ficar com menos de 760 px de largura, cai para 2 trilhas.
- **Campo solto** ocupa meia linha.
- **Par dentro de `.nc-form-row`** ocupa um quarto cada.
- **Seletor segmentado** ocupa meia linha no mínimo.
- **Texto longo (textarea)** ocupa meia largura e duas faixas de altura. Os campos curtos seguintes encaixam ao lado dele.
- **Ocupam a linha inteira:** seções (com o mesmo arranjo dentro), listas de opções, tabelas e avisos.
- **A ordem de leitura e de Tab é a do código.** A grade só distribui; nunca reordena.
- **Cancelar e Salvar ficam presos ao pé.** Se o formulário for longo e rolar, as ações nunca somem.

Implementação: `src/neo/NcWork.jsx` (envolve o conteúdo em `.nc-dialog-corpo`) e `src/neo/work.css` (seção 10b).

## Amplo — modal de leitura de conteúdo grande

Quando o modal serve para **ler** algo grande (prévia de relatório, tabela,
documento), use `<NcModal amplo …>`:

- computador: até 1720 px de largura e a altura da tela menos 48 px;
- celular/tablet em pé: folha de baixo com 96% da altura;
- título, descrição e botões ficam fixos; só o corpo rola;
- métricas, gráfico e tabela ocupam a largura inteira.

Formulário continua no tamanho padrão (regra 10b) — `amplo` é só para
leitura. Em uso: prévia da Central de relatórios (`GerarRelatorio.jsx`).
