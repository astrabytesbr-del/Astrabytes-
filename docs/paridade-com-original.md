# Paridade RainByte original × rainbyte-neo

Análise feita em 09/10/2026, comparando o RainByte original (`src/App.jsx`, `api/services.js`,
`api/seed.js` e `supabase/schema.sql`) com o rainbyte-neo, tela por tela, modal por modal e
campo por campo. Ela está dividida em 7 domínios, um por seção abaixo.

## Pedidos compartilhados já aplicados
- `seed2.js`: cadastros completos como no original:
  - níveis, fornecedores e origens de oportunidade;
  - categoria financeira com receita ou despesa (ftipo);
  - conta com saldo;
  - etiqueta com cor;
  - itens que faltavam em cargos, departamentos e outras listas.
- `seed2.js`: coleções `backlog` e `modelos_projeto`; severidade no roadmap; versão nas sprints.
- `seed2.js`, papéis:
  - Gestor e Suporte com as permissões do original;
  - novo papel Visualizador.
- `store.js`: `situacaoProjeto` conhece Planejado e Em teste; nomes de backlog e modelo no log; método `substituir` para o "Zerar financeiro".
- `opcoes.js`: versão sem nome não mostra mais "undefined".
- `main.jsx`: automações do suporte ligadas no app inteiro: robô de triagem, opt-out, resposta fora do horário e regras de e-mail.
- `sincronia.js`: contato bloqueado não vira chamado nem notifica.
- `Conexoes.jsx`: desconectar o WhatsApp pede a permissão `whatsapp:desconectar` e confirmação.
- `Usuarios.jsx` e `configSchema.js`: permissão `atendimento:enviar` e opções do opt-out.
- `TelaRegistros.jsx`: a ação do dock recebe a lista filtrada, e a Auditoria exporta só o que está filtrado.
- `equipe/regras.js` e `financeiro/regras.js`: `pode()` respeita "Permitir/Bloquear neste usuário", como o `userCan` do original.
- Avisos: clicar num aviso com destino abre a tela do assunto direto, como no original.
- Correção: o Roadmap entrava em recursão infinita ao mostrar a versão.


---

## Paridade — domínio TAREFAS / PROJETOS

Original: `/home/claude/rb-orig/src/App.jsx` + `api/services.js` · Neo: `/home/claude/rainbyte-neo/src`

A maior parte do domínio já estava fiel no Neo. As regras do quadro (WIP, entrega, histórico, aging, ordem manual, arquivamento automático, alertas, chamado ligado, projeto que se conclui sozinho, pergunta de deploy) já seguiam o original. Nesta passada corrigi o que ainda divergia: destinatário dos avisos de projeto, filtros de projeto, mensagem de erro do responsável e pequenos dados que faltavam no detalhe. Build OK; auditor: 0 erros e 0 avisos.

## 1. Tabela de paridade

| Original (tela/modal, linha) | Neo (arquivo) | Situação antes | O que foi feito |
|---|---|---|---|
| DashboardView (3259) | `telas/sistema/Painel.jsx` | Paridade: persona por papel (PERSONA_CATS), recorte por departamento (deptContextCats), "ver como" só para Administrador, aprovações só para Administrador e Gestor, tarefas de hoje e atrasadas, atividade recente, alertas | Faltava o "Contexto do departamento" no subtítulo. Acrescentado ("Recorte do departamento X") |
| KanbanHub (≈4040) | `telas/Tarefas.jsx` (seletor + menu do hub) | Paridade: Desenvolvimento + quadros por departamento, visibilidade por departamento (Administrador e Gestor veem todos), novo, modelos, configurar e apagar | — |
| KanbanView (4196) | `telas/Tarefas.jsx` | Paridade: busca, Só as minhas, Atrasadas, filtros (projeto, cliente, responsável, prioridades), ordenação (manual, prioridade, prazo, responsável, cliente), WIP, nova tarefa por coluna, configurar coluna, arquivar concluídas, histórico | — |
| KanbanCard (≈7280) | card em `Tarefas.jsx` | Paridade: prioridade, atrasada, parada ≥ 7 dias, etiquetas, nº de deploys, responsáveis, prazo | — |
| ColumnConfigModal (7231) | `tarefas/ModaisQuadro.jsx` → `ModalEtapa` | Paridade: nome*, WIP ≥ 0; "é a de entrega" e apagar (só vazia) nos quadros genéricos | — |
| TaskDetailsModal (7374) | `tarefas/DetalheTarefa.jsx` | Paridade: geral, origem (chamado), engenharia, descrição, deploys e PRs, comentários reais, histórico real, editar, apagar | Acrescentada a "Última movimentação" (equivale ao "Atualização" do original) |
| NewTaskModal (7508) | `app/ModalTarefa.jsx` | Paridade campo a campo (ver §2) | — |
| DeployPrompt (moveTask) | `tarefas/ModalDeploy.jsx` | Paridade | — |
| NovoQuadroModal (3556) | `ModaisQuadro.jsx` → `ModalNovoQuadro` | Paridade | — |
| TemplatesQuadroModal (3594) | `ModaisQuadro.jsx` → `ModalModelos` | Paridade (nome*, departamento, colunas ≥ 2) | — |
| NovoCardModal (3655) | `ModaisQuadro.jsx` → `ModalCard` | Paridade | — |
| BoardHistoryModal (3726) | `ModaisQuadro.jsx` → `ModalHistorico` | Paridade: métricas, busca, responsável, prioridade, período, CSV, restaurar | — |
| GenericBoard (3790) | `tarefas/QuadroGenerico.jsx` + `quadros.js` | Paridade (colunas, WIP, uma coluna de entrega, arquivar, histórico, avisos) | — |
| QuadroConfigModal (4011) | `ModaisQuadro.jsx` → `ModalConfigQuadro` | Paridade | — |
| KanbanHistoryModal (4105) / ArquivadaDetailModal (4085) | `ModalHistorico` (comProjeto) + detalhe interno | Paridade: 4 métricas, filtro por projeto, sprint, pontos, release e etiquetas no detalhe | — |
| ProjectsView (4382) | `telas/Projetos.jsx` | Faltavam filtros de prioridade, responsável e cliente (AdvancedFilterModal) | Botão "Filtros" com modal de prioridade, responsável e cliente (inclui "Interno"). Ele substitui o chip "Prioridade alta" |
| ProjectDetails (painel) | ficha em `Projetos.jsx` | As tarefas do projeto não mostravam a coluna (o original mostra o badge da coluna) | Coluna (e "arquivada") na linha de cada tarefa |
| ProjectDetailModal (4607) | ficha + modal de edição em `Projetos.jsx` | Paridade (o original só lê; risco e release eram valores fixos no código) | — |
| NewProjectModal (9294) | modal em `Projetos.jsx` | O erro do responsável aparecia como rótulo solto | Erro via `NcCampo` |
| MeusItensView (14086) | `telas/MeuDia.jsx` | Paridade: abas Meu dia e Meus itens, check-in, tarefas, reuniões, aprovações (Administrador, Gestor, Financeiro), avisos, horas, ausências | — |
| App.createProject (handler) | `projetos/comum.js` → `criarProjeto` | **Divergia:** o aviso saía via `store.notificar` sem destinatário, então aparecia para todos (inclusive para quem criou) | Agora `avisarPessoa({ para: responsavel_id, tipo: 'projeto' })` |
| App.deleteProject | `Projetos.jsx` | Paridade (apaga as tarefas do projeto; o Neo também solta os apps ligados) | — |
| App.moveTask / createTask / openEditTask / archiveDoneCards / restoreCard / updateColumn / deleteTask / syncChamadoFromCard | `tarefas/regras.js` | Paridade | Tipo de aviso `projeto` (gatilho `evtProjeto`, categoria "Projetos") acrescentado em `avisarPessoa`. O aviso "projeto chegou a 100%" passou a usá-lo |
| services.recalcProjectProgress | `regras.js` → `conferirProjeto` | Paridade (+ reabre se uma tarefa voltar) | — |

## 2. Campos por modal

**Nova tarefa (NewTaskModal → ModalTarefa):** Título* ✔ · Projeto ✔ · Descrição ✔ · Cliente ✔ · Responsáveis* (vários) ✔ · Prioridade* (Alta/Média/Baixa, padrão Média) ✔ · Coluna inicial ✔ · Categoria (cadastro `tag`, com reserva FISCAL/BUG/MELHORIA/SUPORTE/RELATÓRIO) ✔ · Prazo ✔ · Tags (vírgula) ✔ · Avançado: Sprint ✔, Story points ✔, Release ✔ · Limpar ✔. Sem etiqueta, grava MELHORIA, como o original. Nada acrescentado.

**Card de quadro (NovoCardModal → ModalCard):** Título* ✔ · Coluna ✔ · Prioridade (padrão Média) ✔ · Responsáveis ✔ · Prazo ✔ · Descrição ✔ · Excluir ✔.

**Configurar coluna:** Nome* ✔ · WIP ✔ · Coluna de concluído (genéricos) ✔ · Excluir (só vazia) ✔.

**Novo quadro:** Modelo ✔ · Nome (padrão = do modelo) ✔ · Departamento (cadastro `departamento`) ✔ · Gerenciar ✔.

**Modelos:** Nome* ✔ · Departamento (cadastro `departamento`) ✔ · Colunas (≥ 2, a última é a de entrega) ✔ · Excluir ✔.

**Configurar quadro:** Nome* ✔ · Departamento (visibilidade) ✔.

**Novo projeto:** Nome* ✔ · Descrição ✔ · Cliente (com "Interno (RainByte)") ✔ · Status ✔ (ver §4) · Prioridade (padrão Alta) ✔ · Responsável* ✔ · Início* ✔ · Prazo* ✔ · Limpar ✔.

**Filtros de projeto (novo):** Prioridade · Responsável · Cliente. Status e busca ficam na barra.

**Check-in (Meu dia):** Fiz · Vou fazer (é preciso preencher este ou "Fiz") · Bloqueio ✔. Humor é um extra do Neo.

## 3. Regras de negócio alinhadas (antes → depois)

- Aviso de projeto novo ou de troca de responsável: antes ia para o sino de todos, sem destinatário. Agora vai só para o responsável, e só quando ele não é quem criou. Respeita o interruptor "Projeto" em Configurações → Notificações (`evtProjeto`).
- Aviso "projeto chegou a 100%": antes contava como aviso de tarefa (`evtTarefa`). Agora é aviso de projeto (`evtProjeto`), categoria "Projetos".
- Filtros de projeto: antes só havia "prioridade alta". Agora prioridade, responsável e cliente, como no AdvancedFilterModal do original (que lá nem aplicava os filtros).

## 4. Diferente de propósito (mantido)

- **Status "Atrasado" do projeto** não se escolhe: é calculado pelo prazo (`situacao()` em `comum.js`). No original ele era digitado.
- **Projeto concluído sozinho reabre** se uma tarefa sair da entrega (`concluido_auto`). O original só concluía.
- **WIP na edição:** trocar de etapa pela edição respeita o limite (o original ignorava). Na criação, só avisa, como no original.
- **Seletor de projeto da tarefa** esconde projetos concluídos e arquivados, salvo o já ligado.
- **Card genérico editado com troca de coluna** passa pelo `moverCard`, com WIP, auditoria e aviso. O original gravava direto.
- **Tema neon/win95, "Atualizar (F5)" e anexos** ficaram fora: são da moldura antiga, e os anexos eram stub (`data-stub`) no original.
- **Painel:** máximo de 4 números por tela. WhatsApp e e-mail em aberto entram no número "Atendimento" e nos alertas. O "desempenho da equipe" aparece no número "Entregas" e no gráfico de tarefas por etapa.
- **Auditoria de cards e colunas dos quadros genéricos:** o `store` registra sozinho ("editou o quadro X"). Movimentos e arquivamento ganham linha específica.

## 5. PEDIDOS COMPARTILHADOS

Nenhum. Tudo coube nos arquivos do domínio. Um aviso: editei `src/telas/projetos/comum.js` (só a função `criarProjeto`: import de `avisarPessoa` e troca de `store.notificar` por `avisarPessoa`).

## 6. Pendências

- Nenhuma bloqueante.
- Opcional: mensagens de auditoria específicas para criar, editar e apagar card ou coluna nos quadros genéricos. Hoje sai a linha genérica do `store`; uma linha extra duplicaria o log.

## Arquivos alterados

- `src/telas/tarefas/regras.js`: tipo de aviso `projeto`.
- `src/telas/projetos/comum.js`: aviso só para o responsável.
- `src/telas/Projetos.jsx`: filtros, aviso na troca de responsável, erro do responsável, coluna da tarefa.
- `src/telas/tarefas/DetalheTarefa.jsx`: "Última movimentação".
- `src/telas/sistema/Painel.jsx`: contexto do departamento.

---

## Domínio "hub-projetos": paridade RainByte original × rainbyte-neo (2ª passada)

Fontes: `rb-orig/src/App.jsx` 11033-11381 e 16757-18079, `rb-orig/src/api/services.js` (sprints, releases, backlog, backlogScore, roadmap, timeEntries, billing).
Neo: `src/telas/projetos/**`.

Esta é a segunda passada. A primeira (relatório `/home/claude/analise/projetos.md`) já tinha reconstruído o Backlog de produto, os Modelos de projeto, os campos dos modais e as regras. Nesta passada eu conferi tudo de novo, campo a campo e regra a regra, contra o original em `rb-orig`. Encontrei e corrigi o que ainda quebrava ou divergia. Quase tudo era **tolerância a registros antigos ou incompletos** e **dados legados no formato do original**.

Verificação final: `vite build` sem erros. Auditor Neo Classic com **0 erros e 0 avisos** no projeto inteiro.

---

## 1. Tabela de paridade

| Original (tela/modal, linha) | Neo (arquivo) | Situação antes desta passada | O que foi feito agora |
|---|---|---|---|
| RoadmapView + NewRoadmapItemModal (11033-11380) | `projetos/Roadmap.jsx` | Campos e métricas batiam. **Quebrava** com item sem `tipo`/`status` ou com status fora da lista. A severidade em CAIXA ALTA do original (`ALTA`, `CRITICA`) caía sempre em "Média". O texto livre `ver` era ignorado. | `tipoDe`/`estadoDe` com fallback. `sevDe` aceita `ALTA`/`CRITICA`... e cai em "Média" para `PLANEJADO`/`IDEIA` (que no neo são a *situação*). `versaoDe` mostra `ver` quando não há `release_id`. |
| CronogramaView (16757) | `projetos/Cronograma.jsx` | Batia. Quebrava com sprint/release de status desconhecido. Mostrava "undefined · Nome" em projeto sem código. | `pegar()` nos estados e rótulo sem código vazio. |
| NovaSprintModal (16801) + SprintsView (17944) | `projetos/Sprints.jsx` | Campos ok (nome*, projeto, início, fim, objetivo, situação, release alvo). Quebrava com status desconhecido. Mostrava "undefined" sem objetivo ou datas. | Fallbacks. Comentário no código explicando o padrão "Planejada" (ver seção 4). |
| SaaSMetricsModal / NovoAppModal / ProdutosView (16841-16990) | `projetos/Produtos.jsx` | Batia (todos os campos, as duas caixas "ao conectar", sem duplicar projeto e repositório, 3 métricas). | Nada a mudar. |
| NovoRepoModal / NovoPRModal / DevOpsView / DeployDetailModal / DevOpsAnnotateModal (16991-17341) | `projetos/DevOps.jsx` | Campos ok. **Quebrava** com PR ou execução de status fora da lista. Mostrava "undefined" em repositório sem linguagem ou branch. | `pegar()` em PR e CI. Subtítulos sem "undefined". A busca de repositório agora inclui a URL. |
| DeployPromptModal (17343) | `tarefas/ModalDeploy.jsx` (domínio Tarefas) + seção "Sem deploy" em `DevOps.jsx` | Já existia (o domínio Tarefas fez o modal, e o DevOps lista as pendentes). | Nada. |
| NovaReleaseModal / ReleasesView (17399-17491) | `projetos/Releases.jsx` | Campos ok. Quebrava com status desconhecido. O objetivo dizia "v5 — undefined" em versão sem nome e "—" sem data. | `estadoDe` com fallback. Objetivo sem "undefined" ("ainda sem data"). A busca inclui as notas. |
| NovoBacklogModal / BacklogImportModal / PromoverBacklogModal / BacklogPanel (17494-17669) | `projetos/Backlog.jsx` | Paridade total (já era tolerante com `?.`). | Nada. |
| SprintAtualView / SprintAtualPanel (17743) | `projetos/SprintAtual.jsx` | Batia. Quebraria com sprint sem nome. | Fallback no dock e no seletor. |
| FluxoEntregaView / FlowPanel (17844) | `projetos/FluxoEntrega.jsx` | Batia. O throughput só lia `concluida_em` em dd/mm/aaaa. Data ISO ou vazia caía em 1970. | Lê dd/mm/aaaa e ISO (`lerData`) e ignora tarefa sem data. |
| RastreabilidadeView / ChainPanel (17671) | `projetos/Rastreabilidade.jsx` | Batia. Título "v5 — undefined" sem nome. Quebrava com status desconhecido. Não pegava os itens e sprints antigos que guardam a versão como **texto** (`ver`/`release`, como o original faz). | Título condicional e "sem data". `pegar()`. Itens e sprints legados entram pela versão em texto (igual ao `x.ver===r.versao` e `s.release===ver` do original). "Sem versão" desconta esses itens. |
| HorasFaturaveisView (18043) + NovoApontamentoModal (13475) | `projetos/Horas.jsx` | Batia. As somas assumiam `horas` numérico (`"3.5"` texto concatenava). | Todas as somas com `Number(h.horas) \|\| 0`. |

Helper novo: `pegar(mapa, chave)` em `projetos/comum.js`. Devolve `[rótulo, tom]` ou o valor cru em cinza, para nenhuma tela quebrar com estado legado.

## 2. Campos por modal (original × Neo)

Todos conferidos de novo, sem campo faltando. Resumo (o detalhe completo está em `projetos.md`, seção 2):

| Modal original | Campos do original | Neo | Acrescentado nesta passada |
|---|---|---|---|
| NewRoadmapItemModal | Tipo (Recurso/Bug/Módulo/Ideia), Título*, Versão alvo (texto), Severidade/Status | tipo, titulo*, release_id (select), sev, status (Ideia/Planejado/Em andamento/Entregue) | Leitura do `ver` texto e do `sev` em CAIXA ALTA |
| NovaSprintModal | Nome*, Projeto, Início, Fim, Objetivo, Situação, Total de tarefas, Release alvo | todos, menos "Total" (derivado do quadro, de propósito) | — |
| NovoAppModal | Nome*, Tipo, Descrição, Stack, Status, Billing, Provedor Git, Repositório, CI/CD, Monitor de erros, URL, Criar projeto, Registrar repo | todos | — |
| NovoRepoModal | Nome*, Provedor, Linguagem, Branch padrão, URL | todos | — |
| NovoPRModal | Título*, Repositório, Status (+Rascunho), Autor, Branch, Card | todos (o card é um select de tarefas reais), mais etiquetas e notas | — |
| DevOpsAnnotateModal | Apelido, Responsável, Tags, Descrição | execução e deploy: os 4. PR: etiquetas e notas (o título é editável direto) | — |
| DeployDetailModal | associar, trocar e remover tarefa | campo "Ligado a qual tarefa?" e ação "Desligar da tarefa" | — |
| NovaReleaseModal | Versão*, Status, Nome/tema, Ambiente (Produção/Homologação/Local), Data, Notas | todos | — |
| NovoBacklogModal | Título*, Tipo, Cliente, Descrição, Impacto 1-5, Esforço 1-5, MoSCoW, Score | todos (score ao vivo) | — |
| PromoverBacklogModal | Sprint, Story points | todos | — |
| NovoApontamentoModal | Colaborador*, Projeto (padrão Interno), Tarefa, Horas*, Descrição | todos, mais data e "cobrar do cliente" | — |

Cadastros: nenhum seletor deste domínio usa os tipos de cadastro listados no BRIEF. Colaborador vem de `opColaboradores`, cliente de `opClientes`, projeto de `opProjetos` e release de `opReleases`, iguais ao `ResponsavelSelect`/`ClienteSelect` do original. As listas do original (tipos, MoSCoW, severidades, ambientes, situações) são constantes no próprio App.jsx e continuam constantes no neo.

## 3. Regras de negócio (antes → depois, nesta passada)

| Regra (origem) | Antes | Depois |
|---|---|---|
| Roadmap: severidade `sev` gravada em maiúsculas (`roadmap.create` default `MEDIA`) | dado legado virava "Média" | lido corretamente (`CRITICA`→Crítica…) |
| Rastreabilidade: roadmap por `x.ver === r.versao`, sprints por `s.release === ver` (ChainPanel) | só pelo `release_id` | `release_id` **ou** a versão em texto (legado) |
| Throughput: semana (segunda) da data de conclusão, média de 8 semanas (FlowPanel) | só datas dd/mm/aaaa | dd/mm/aaaa e ISO |
| Horas: `horas: Number(data.horas)\|\|0` (timeEntries.create) | soma podia concatenar texto | soma numérica sempre |
| Demais regras (score impacto÷esforço, ordem MoSCoW, promoção Must→alta, importação de chamados abertos não importados, sprintStats com fallback por tarefas, velocidade média, capacidade sugerida, changelog por etiqueta Bug, ordem das versões, exclusão de release limpando vínculos, conectar app sem duplicar) | já batiam (1ª passada) | conferidas de novo: batem |

## 4. Diferenças de propósito

- **Sprint nova abre em "Planejada"**, e no NovaSprintModal original abria em "Em andamento". No neo só uma sprint fica em andamento por vez, e "Começar sprint" grava o início. O motivo está num comentário em `Sprints.jsx`.
- **"Marcar como lançada" pede confirmação** quando há correção crítica aberta. No original isso é só um texto ("Release só fecha com bugs críticos zerados"). Nada é bloqueado: a pessoa confirma e lança.
- **Lançar a versão** também grava a data de hoje e Produção, marca o roadmap como entregue e notifica. O original só troca o status.
- **Faturar horas** cria a fatura em rascunho e marca as horas como faturadas, sem conta a receber e sem faturar projeto sem cliente. O original fatura todas as horas de novo a cada clique e cria a receita na hora. No neo a receita nasce quando o Faturamento emite. O valor da hora vem de Configurações → Financeiro (`horaRate`, que o original tem no formulário mas não usa: `billing.rate()` é fixo em 120).
- **Roadmap** separa a severidade (Crítica a Baixa) da situação (Ideia, Planejado, Em andamento, Entregue). No original as duas ficavam no mesmo select, com `PLANEJADO` e `IDEIA` como "severidades".
- **Deploys podem ser registrados à mão**, porque o GitHub ainda não sincroniza. No original eles só chegam pela Edge Function.

## 5. PEDIDOS COMPARTILHADOS (ainda não aplicados, conferi agora)

**a) `src/app/opcoes.js`, `opReleases`.** Versão sem nome aparece como "v5.0.0 — undefined" em todos os selects de versão (Roadmap, Sprints, Tarefas):
```js
  ...store.list('releases').map((r) => ({ value: r.id, label: r.nome ? `${r.versao} — ${r.nome}` : r.versao })),
```

**b) `src/dados/seed2.js`, no objeto retornado, ao lado de `sprints`/`releases`.** Sem as coleções `backlog` e `modelos_projeto` na semente, o modo Supabase não as hidrata e o importar/exportar as ignora (no modo local já funcionam):
```js
    backlog: [
      { id: 'bk1', codigo: 'BKL-0001', titulo: 'Exportar relatórios em PDF', tipo: 'feature', descricao: 'Pedido recorrente dos clientes do ERP.', impacto: 4, esforco: 2, moscow: 'must', status: 'novo', cliente_id: 'cl2', origem_tipo: null, origem_id: null, criado_em: d(-6) },
      { id: 'bk2', codigo: 'BKL-0002', titulo: 'Atalhos de teclado no PDV', tipo: 'melhoria', descricao: '', impacto: 3, esforco: 1, moscow: 'should', status: 'priorizado', cliente_id: 'cl8', origem_tipo: null, origem_id: null, criado_em: d(-4) },
      { id: 'bk3', codigo: 'BKL-0003', titulo: 'Trocar biblioteca de PDF antiga', tipo: 'debt', descricao: '', impacto: 2, esforco: 3, moscow: 'could', status: 'novo', cliente_id: null, origem_tipo: null, origem_id: null, criado_em: d(-2) },
    ],
    modelos_projeto: [
      { id: 'mp1', nome: 'Implantação de ERP', tarefas: 'Levantamento de requisitos\nConfiguração inicial\nMigração de dados\nTreinamento\nGo-live' },
      { id: 'mp2', nome: 'Desenvolvimento de app', tarefas: 'Protótipo\nBackend\nFrontend\nTestes\nPublicação' },
      { id: 'mp3', nome: 'Projeto de integração', tarefas: 'Mapear APIs\nImplementar conector\nHomologação\nDeploy' },
      { id: 'mp4', nome: 'Portal / site', tarefas: 'UX/UI\nMaquetação\nImplementação\nConteúdo\nLançamento' },
    ],
```
Também em `seed2.js`, no `roadmap` (linhas ~209-217): `sev` nos itens (`sev: 'alta'` em rm1, rm3, rm8; `sev: 'critica'` em rm6, rm7; `sev: 'media'` nos demais) e, nas sprints, `release_id: 'rl2'` em `sp2` e `release_id: 'rl3'` em `sp3`. Sem isso o código usa o fallback (severidade derivada do `impacto` e sprint sem versão).

**c) `src/dados/store.js`, mapa `ENTIDADE` (linha ~155)**, para o log falar a língua humana:
```js
  backlog: 'o item do backlog', modelos_projeto: 'o modelo de projeto',
```

**d) `src/dados/store.js`, `situacaoProjeto()` (linha ~474).** Ela não conhece "Planejado" nem "Em teste", então Início, Meu dia e Relatórios mostram esses projetos como "No prazo". Substituir pelo corpo de `situacao()` de `src/telas/projetos/comum.js`:
```js
export function situacaoProjeto(p) {
  if (p.status === 'concluido') return { rotulo: 'Concluído', tone: 'green' };
  if (p.status === 'arquivado') return { rotulo: 'Arquivado', tone: 'gray' };
  if (p.status === 'pausado') return { rotulo: 'Pausado', tone: 'gray' };
  const n = diasAte(p.prazo);
  if (n != null && n < 0) return { rotulo: 'Atrasado', tone: 'coral', atrasado: true };
  if (p.status === 'planejado') return { rotulo: 'Planejado', tone: 'purple' };
  if (p.status === 'teste') return { rotulo: 'Em teste', tone: 'orange' };
  if (n != null && n <= 7) return { rotulo: 'Reta final', tone: 'orange' };
  return { rotulo: 'No prazo', tone: 'blue' };
}
```

(O pedido de `movida_em` no `moverTarefa`, da 1ª passada, já foi aplicado.)

## 6. Pendências

- **Sincronizar com o GitHub** (Edge Function `pull-github`, PRs, pipelines e deploys reais, vínculo automático por `RB-####` no commit). Não existe nada em `src/integracoes`. É trabalho de servidor e de integração, fora destes arquivos. A tela avisa que o conteúdo é "Simulado".
- **Métricas SaaS reais** (Stripe e Supabase do produto): no original também são mock. O neo mostra as métricas da semente e diz isso.
- **"Apelido" de PR**: não foi trazido, porque o título do PR é editável direto. Na execução e no deploy o apelido existe.
- **Filtros de deploy por repositório e por responsável**: o original usa selects. No neo eles ficam na busca (texto), e período e situação viraram chips. O TelaRegistros não tem filtro por select. Se quiserem selects, isso é uma capacidade nova do componente compartilhado.

---

## Paridade — domínio SUPORTE (chamados · atendimento · WhatsApp · e-mail)

Original: `rb-orig/src/App.jsx` (modais 5835–6737, TicketsView 6739–7227, NewSupportModal/SupportView 8228–8640, e-mail 15054–16257, handlers do App 1913–2596) + `api/services.js` (tickets/support).
Neo: `src/telas/Atendimento.jsx`, `src/telas/suporte/**`.

Verificação: `npx vite build` ✓ · `auditar.py` → **0 erros / 0 avisos** (repo inteiro) · render SSR de Atendimento (lista e "novo"), Chamados, Whatsapp, Emails (com e-mail aberto) e dos 6 modais do chamado sem erro · teste de unidade do robô de triagem, opt-out e resposta de fora do expediente (via `vite ssrLoadModule`).

---

## 1. Tabela de paridade

| Original (linha) | Neo (arquivo) | Situação antes | O que foi feito |
|---|---|---|---|
| TicketsView (6739) | `suporte/Chamados.jsx` (TelaRegistros) | Abas, chips, SLA, espiar/iniciar, encaminhar, dev, avisar, finalizar, gerir, 360, bloquear — OK. Faltavam: trava de departamento, exportar, esconder bloqueados, permissão no desbloqueio, seletores do cadastro | Trava de departamento p/ quem não é ADMIN/GESTOR; chip **Bloqueados** e bloqueados fora das abas; **Exportar** (CSV); desbloquear também exige `atendimento:bloquear`; canal/sistema/categoria/departamento agora com `CadastroSelect` (cadastro certo + cadastrar na hora); busca inclui departamento, sistema e situação; liga as automações |
| WhatsAppChat / Modo Atendimento (6364, 7166) | `Atendimento.jsx` (+ `suporte/Whatsapp.jsx` = canal fixo) | Chat completo; faltavam: permissão de responder, assinatura no WhatsApp/e-mail, robô cancelado quando o atendente fala, modelos de e-mail no chat, permissão de conectar | `atendimento:enviar` checado; WhatsApp sai com `*Nome:*` (settings `assinarWa`), e-mail com a assinatura do atendente; atendente falou → robô pendente cancela; "Resposta pronta…" agora lista também os **modelos de e-mail**; conectar/desconectar exige `whatsapp:conectar` / `whatsapp:desconectar`; bloqueados fora das abas |
| NewTicketModal (6603) | modal "Com quem você vai falar?" em `Atendimento.jsx` + form de Chamados | Faltava "Telefone / E-mail"; canal/sistema/categoria fixos ou `NcSelect` | Campo **WhatsApp ou e-mail do contato** (vazio = do cadastro do cliente); canal, sistema e categoria via `CadastroSelect`; escolher o cliente já preenche sistema e contato |
| TriagemModal (5835) | `ModaisChamado.jsx › ModalTriagem` | Paridade (tipo, módulo, ambiente, passos, esperado, obtido; ficha idêntica) | — (Neo tem "projeto" a mais, de propósito) |
| FinalizarChamadoModal (5993) | `ModalFinalizar` | Paridade (só responsável obrigatório; confirmação sem registro) | — (sem IA local, ver §4) |
| TicketManageModal (6319) | `ModalGerir` | Departamento por `NcSelect` | Departamento por `CadastroSelect` (cadastro `departamento`) |
| HorarioModal (6269) | `ModalHorario` | Paridade + validação | — |
| EspiarChamadoModal (6703) | `ModalEspiar` + `abrirEspiada` | Paridade (registro "espiou") | — |
| Contato360Modal (6211) | `ModalContato360` | Paridade | — |
| WhatsAppConnectModal (5922) | `integracoes/Conexoes.jsx › ModalWhatsapp` (não é meu) | Existe; sem checagem de permissão | Abertura agora checa a permissão em `Atendimento.jsx`; dentro do modal → PEDIDO P3 |
| ChatThemeModal (6154) | — | Não existe | De propósito (§4) |
| NewSupportModal / SupportView (8228) | unificado em **Chamados** | O Neo juntou "Suporte técnico" e "Chamados" numa lista só | Faltava EXPORTAR → incluído. Excluir não (§4) |
| EmailboxView (15488) | `suporte/Emails.jsx` | Pastas, regras, modelos, bloqueados, agendar, adiar, rascunho, encaminhar, imprimir, vincular, finalizar — OK. Faltavam: filtros por responsável/cliente/status, agrupar, ação em massa, busca no servidor, resposta com Cc/anexo/modelo | Tudo isso incluído (ver §2.7) |
| ComposeEmailModal (15102) | modal "Escrever e-mail" em `Emails.jsx` | Paridade (Para*, Cc/Cco, assunto, modelo, mensagem*, anexos, agendar, rascunho) | — |
| EmailTemplatesModal (15253) | `ModalModelos` | Assinatura, assinatura automática, modelos — OK. Sem banner | Banner pendente (§6) |
| EmailRulesModal (15404) | `ModalRegras` | Paridade | Aplicação das regras saiu da tela e foi para `automacoes.js` (vale com a tela fechada) |
| NovaPastaModal / MoverPastaModal (15054/15458) | `ModalNovaPasta` / `ModalMoverPasta` | Paridade | Mover agora aceita vários (em massa) |
| Handlers do App: ingestWaGlobal/ingestWaMessage/ingestEmails (bot, opt-out, fora do expediente, bloqueio) | **novo** `suporte/automacoes.js` + `suporte/lider.js` | **Não existia nada**: robô de triagem, opt-out, resposta de fora do expediente e regras de e-mail não rodavam (só havia config e funções puras em `expediente.js`) | Implementado (ver §3) |
| e-mails agendados/adiados (15523/15800) | `suporte/agenda.js` | Rodava em toda aba (risco de envio em dobro) | Só a aba-líder envia |

---

## 2. Campos por modal (original × Neo) — `+` = acrescentado agora

### 2.1 NewTicketModal → "Novo atendimento" (`Atendimento.jsx`) e Editar (`Chamados.jsx`)
| Original | Neo |
|---|---|
| Assunto* (texto) | Qual é o assunto?* |
| Descrição (textarea) | O que o cliente pediu? |
| Cliente* (ClienteSelect byId) | Qual cliente?* (`clientes` ativos) |
| Contato (texto) | Com quem falamos? (+ preenchido com o contato do cliente) |
| Telefone / E-mail (texto) | **+ WhatsApp ou e-mail do contato** (novo); na edição: WhatsApp do contato + E-mail do contato |
| Canal (whatsapp/email/portal) | **+ Por onde? → CadastroSelect `canal`** (padrão WhatsApp/E-mail/Portal/Telefone) |
| Sistema (ManagedSelect `sistema`, padrão "RainByte ERP") | **+ CadastroSelect `sistema`** (padrão = sistema do cliente) |
| Categoria (ManagedSelect `cat_chamado`, padrão Suporte) | **+ CadastroSelect `categoria_chamado`** (padrão Suporte) |
| Prioridade BAIXA/MEDIA/ALTA (padrão MEDIA) | Qual a urgência? (segmentado, padrão média) |
| Responsável (padrão usuário atual) | Quem atende? (padrão usuário atual) |
| — | Primeira mensagem (Neo, opcional); edição também tem departamento (**+ CadastroSelect `departamento`**), situação e etiquetas |

### 2.2 TicketManageModal → ModalGerir
Responsável (transferir) ✓ · Departamento → **+ CadastroSelect `departamento`** · Prioridade ✓ · Tags (lista + "nova tag") ✓ (checks do cadastro `tag` + nova). Nota interna "Chamado transferido para…" ✓, auditoria ✓.

### 2.3 TriagemModal → ModalTriagem
Tipo* (bug/correção/solicitação) ✓ · Módulo/Sistema ✓ · Ambiente (Produção/Homologação/Local) ✓ · Passos ✓ · Resultado esperado ✓ · Resultado obtido ✓ · (Neo: projeto).

### 2.4 FinalizarChamadoModal → ModalFinalizar
Assunto (opcional) ✓ · Descrição (opcional) ✓ · Responsável* ✓ · confirmação "Finalizar sem registro?" ✓ · "Gerar com IA" ✗ (§4).

### 2.5 HorarioModal → ModalHorario
Ativar ✓ · Início ✓ · Fim ✓ · Dias ✓ · Mensagem ✓ (variáveis {cliente} {chamado} {proximoTurno}) · Pedir identificação ✓ · Texto da identificação ✓.

### 2.6 ComposeEmailModal
Para* ✓ (com "Escolher um contato") · Cc/Cco ✓ · Assunto ✓ · Inserir modelo ✓ · Mensagem* ✓ · Anexos (10 MB) ✓ · Agendar ✓ · Rascunho ✓.

### 2.7 Caixa de e-mail (EmailboxView) — barra e resposta
| Original | Neo |
|---|---|
| Filtro status (não lidos, lidos, respondidos, com/sem chamado, favoritos) | Mostrar: **+ Não lidos, Lidos, Respondidos** (já havia favoritos, comigo, alta, com/sem chamado) |
| Filtro responsável | **+ "Quem cuida"** (aparece quando há e-mail atribuído) |
| Filtro cliente | **+ "Cliente"** (clientes reconhecidos pelo e-mail) |
| Ordenar | ✓ |
| 🧵 Agrupar (por assunto) | **+ chip "Agrupar conversas"** (tag "N na conversa") |
| Buscar no servidor (pasta / todas) | **+ no menu "…" da caixa**; resultados só leitura (encaminhar, imprimir, anexos); chip para voltar à pasta |
| Seleção + ação em massa (lido, não lido, mover p/ pasta, arquivar, spam, lixeira) | **+ "Selecionar vários"**: clique marca; menu "os e-mails marcados" com as 6 ações e "Marcar todos" |
| Resposta: Todos (Cc), modelo, assinatura, anexar, chips de atalho, texto | **+ composer novo**: Cc ("Responder a todos"), anexos (10 MB, com o bridge), "Resposta pronta…" (modelos), texto em várias linhas; assinatura entra sozinha |
| → Novo chamado (status ABERTO, dono = responsável do e-mail ou eu, descrição = texto) | Abrir conversa: **agora "Em andamento", com descrição e responsável** (antes ficava "Esperando resposta" sem descrição) |
| + Cadastrar cliente | ✓ (não inventa mais sistema "RainERP") |

---

## 3. Regras de negócio alinhadas (antes → depois)

1. **Robô de triagem no WhatsApp** (botTriagemStep + scheduleBot + botAllowed): antes não existia → `automacoes.js`: espera 6 s para juntar mensagens; setor (número, nome, sinônimo), nome, "já é cliente?", empresa/e-mail; até 3 tentativas; finaliza em "Esperando resposta" com assunto `[setor] nome`, `departamento` = setor e, se a empresa/e-mail bater com um cliente, já vincula `cliente_id`; para quando alguém assume (`assumido`) ou responde; trava contra laço (eco 3×, teto 10/10 min, intervalo 3 s) → pausa e notifica. Textos de Configurações → Suporte (as chaves já existiam no `configSchema`).
2. **Opt-out LGPD** (applyOptOut): antes só havia `pedeOptOut()` sem uso → chamado `opt_out`, tag OPT-OUT, robô pausado, cliente `opt_out_wa` (persiste entre chamados), auditoria, confirmação 1× no WhatsApp, aviso ao responsável; cliente já em opt-out não aciona robô.
3. **Fora do expediente** (msgForaExpediente): antes nada enviava → chamado novo (WhatsApp e e-mail) recebe UMA mensagem (aviso + quando volta + protocolo + identificação); e-mail no mesmo fio com a assinatura das automáticas, nunca para remetente automático.
4. **Aba-líder** (isWaLeader): robô, automáticas e agendados só numa aba (Web Locks — `lider.js`). Antes os agendados podiam sair em dobro com duas abas.
5. **Contato bloqueado** (wa_blocklist/email_blocklist): antes continuava na fila → some das abas (fica em Todos/chip Bloqueados para desbloquear) e nada automático responde. Bloquear **e desbloquear** exigem `atendimento:bloquear` (antes desbloquear não checava).
6. **Responder** (addTicketMsg): agora exige `atendimento:enviar` (ou `chamado:atender`, ver §4); WhatsApp assinado `*Nome:*` (respeita `assinarWa`); e-mail com a assinatura do atendente; quem fala cancela o robô.
7. **Conectar/desconectar WhatsApp**: antes qualquer um → `whatsapp:conectar` / `whatsapp:desconectar`.
8. **Visibilidade por departamento** (deptFilter): antes não havia → quem não é ADMIN/GESTOR vê só chamados do seu departamento (chamado sem departamento é de todos).
9. **Regras de e-mail**: antes só rodavam com a Caixa aberta → rodam sempre que as automações estão ligadas.
10. **E-mail → novo chamado**: status ABERTO→"Em andamento", descrição e responsável como no original.

---

## 4. Diferente de propósito
- **ChatThemeModal (temas retrô do chat) e "Tela cheia"**: o Neo Classic proíbe cores/medidas por tela; o tema vem de Aparência. Não portado.
- **IA local (WebLLM)**: resumo, sugerir resposta e "gerar com IA" no Finalizar dependem de WebGPU + modelo de ~1 GB no navegador; fora do escopo do Neo.
- **Seis métricas** do TicketsView → quatro (limite do design system: Abertos, Pendentes, Concluídos no mês, Prazo estourado).
- **Excluir chamado** (só existia no SupportView antigo, com dados de mentira): não, o histórico do atendimento fica. SupportView e TicketsView viraram uma tela só.
- **`atendimento:enviar` ou `chamado:atender`**: o papel Suporte do Neo tem `chamado:atender` e não tem `atendimento:enviar` (no original, o papel SUPORTE local também não tinha — travaria quem atende). Aceito os dois.
- **Departamento travado** usa o campo `departamento` (o original comparava com a *categoria*, um atalho dele). Chamado sem departamento continua visível.
- **Robô**: a 3ª mensagem preenche `{nome}` (o original mandava o texto cru). Fora do expediente o "quem manda é a escala" já era do Neo.
- **Assinatura na bolha**: como a saída é da integração, a bolha mostra o texto assinado (`*Nome:*` / assinatura). Para esconder, PEDIDO P4.
- **HorarioModal** exige pelo menos um dia e a mensagem (o original deixava salvar vazio).
- Banner do e-mail, "carregar mais antigos" e "desfazer mover" → §6.

---

## 5. PEDIDOS COMPARTILHADOS (trechos exatos)

**P1 — `src/main.jsx`** (liga as automações no app inteiro, não só depois de abrir uma tela do suporte):
```js
// junto do import de iniciarSincronia
import { iniciarAutomacoes } from './telas/suporte/automacoes.js';
// trocar a linha 66
useEffect(() => { iniciarSincronia(); iniciarAutomacoes(); }, []);
```

**P2 — `src/integracoes/sincronia.js`** (bloqueio na entrada, como o original — hoje a tela só esconde):
```js
// imports
import { numeroBloqueado, remetenteBloqueado } from '../telas/suporte/expediente.js';
// ingerirWhatsapp, logo depois de: if (!texto && !midia) return;
    if (!key.fromMe && !lid && numeroBloqueado(num)) { vistos.add(key.id); return; } // bloqueado: não vira chamado nem notifica
// ingerirRecebido, primeira linha da função
  if (remetenteBloqueado(e.de)) return null;
```

**P3 — `src/integracoes/Conexoes.jsx › ModalWhatsapp`** (desconectar pede permissão e confirmação, como o original):
```js
import { pode, semPermissao } from '../telas/equipe/regras.js';
// em desconectar(), primeira linha:
if (!pode('whatsapp:desconectar')) { onAviso(semPermissao('whatsapp:desconectar')); return; }
if (!window.confirm('Desconectar o WhatsApp? A empresa para de receber e enviar mensagens até alguém ler o QR de novo.')) return;
```
(ou trocar o confirm por um `NcModal` de confirmação).

**P4 — `src/integracoes/sincronia.js › enviarWhatsapp`** (opcional; bolha limpa e assinatura só na saída):
```js
export function enviarWhatsapp(chamado, texto, { saida } = {}) {
  ...
  return sendText(tel, saida || texto)
```
Depois disso, em `Atendimento.jsx`/`chamado.js` trocar `enviarWhatsapp(ch, assinarWhatsapp(texto))` por `enviarWhatsapp(ch, texto, { saida: assinarWhatsapp(texto) })`. Mesma ideia para `responderChamadoPorEmail` (`textoSaida`).

**P5 — `src/dados/seed2.js` (papeis)** — permissões do original:
```js
{ id: 'pa2', ... permissoes: ['projeto:criar', 'projeto:editar', 'tarefa:mover', 'tarefa:atribuir', 'reuniao:criar', 'relatorio:exportar', 'aprovacao:decidir', 'whatsapp:conectar', 'whatsapp:desconectar', 'atendimento:ver_todos'] },
{ id: 'pa4', ... permissoes: ['chamado:atender', 'chamado:fechar', 'reuniao:criar', 'whatsapp:conectar', 'atendimento:enviar'] },
```

**P6 — `src/telas/sistema/Usuarios.jsx`** (catálogo de permissões, depois da linha de `atendimento:ver_todos`):
```js
  { code: 'atendimento:enviar', label: 'Responder ao cliente', area: 'Suporte' },
```

**P7 — `src/dados/configSchema.js › suporte › 'Triagem no WhatsApp'`** (o original lia `SUPORTE.optOutConfirm`/`optOutMsg`; `automacoes.js` já lê):
```js
{ k: 'optOutConfirm', l: 'Confirmar quando o contato pedir para sair (LGPD)', t: 'switch', def: true },
{ k: 'optOutMsg', l: 'Mensagem de confirmação do opt-out', t: 'longo', def: 'Pronto — você não receberá mais mensagens automáticas nossas. Se precisar de atendimento, é só escrever que um atendente responde.' },
```

---

## 6. Pendências
- **Banner da empresa no e-mail** (EmailTemplatesModal): precisa de upload no Storage e de o `sendEmail` embutir por `cid` → integração (mailbridge/bridge).
- **"Carregar mais antigos"** na caixa: `sincronizarEmails` não aceita `days` (o bridge aceita `fetchEmails(box, days)`) → integração.
- **Desfazer mover** (barra de 7 s com "Desfazer"): `moverEmail` da sincronia não devolve o `newUid` para a tela → integração; o `NcAviso` também não tem ação.
- **Notificação de desktop** (notifyDesktop) e badge "ABA SECUNDÁRIA": não portados.
- Sem P1, as automações começam a rodar quando alguém abre Conversas, WhatsApp, Chamados ou a Caixa (e seguem ligadas até fechar o app).
- Sem P2, mensagem de contato bloqueado ainda cria/atualiza o chamado e gera notificação (a fila esconde e nada automático responde).

### Arquivos alterados/criados
- `src/telas/Atendimento.jsx`
- `src/telas/suporte/Chamados.jsx`, `ModaisChamado.jsx`, `Emails.jsx`, `chamado.js`, `agenda.js`
- **novos**: `src/telas/suporte/automacoes.js`, `src/telas/suporte/lider.js`

---

## Paridade: comercial e conhecimento (RainByte original × rainbyte-neo)

Domínio: Clientes, CRM/Pipeline, Contratos, Reuniões, Decisões, Base de conhecimento, Documentos, Comunicação, Metas/OKRs e Relatórios.
Build: `npx vite build --outDir /tmp/dist-comercial-conhecimento` passou. Auditor Neo Classic: 0 erros e 0 avisos no projeto inteiro.

## 1. Tabela de paridade

| Original (tela/modal, linha) | Neo (arquivo) | Situação antes | O que foi feito |
|---|---|---|---|
| ClientsView (10037) + NewClientModal (9928) | src/telas/Clientes.jsx | Campos e filtros iguais; a exclusão **não** bloqueava cliente com vínculos | Exclusão alinhada ao `deleteClient`: com projetos, contratos ou atendimentos ligados, o cliente não é apagado e a tela oferece "Marcar como inativo". A ordenação aceita nome vazio |
| CrmView (14929) + NovoLeadModal (14900) | src/telas/comercial/Pipeline.jsx | Paridade ok; avisava "ganho" a cada nova passagem; o responsável era obrigatório; quebrava com lead antigo sem etapa/origem | O aviso de ganho sai só quando o cliente é criado (como `api.leads.move`). Responsável passou a ser opcional ("Ninguém por enquanto"), como o ResponsavelSelect. O formulário de edição aceita registros antigos |
| ContratosView (15009) + NovoContratoModal (14975) | src/telas/comercial/Contratos.jsx | Paridade ok; "Suspender" só aparecia com status exatamente `vigente` | "Suspender" usa `ativo(c)`, então status antigo vazio ou `ativo` também conta |
| MeetingsView (7799), modal Nova reunião, cancelamento esta/série, Jitsi, agenda, relatório | src/telas/Reunioes.jsx (+ reunioes/modelos.js) | Paridade completa (modelos, recorrência, sala Jitsi, chamar participantes, copiar link, cancelar esta/série, agenda, relatório por status/organizador) | Situação desconhecida em registro antigo não quebra mais: cai para "Agendada". **Jitsi não foi tocado** |
| DecisoesView (13631) + NovaDecisaoModal (13593) | src/telas/reunioes/Decisoes.jsx | Paridade ok (título obrigatório, descrição, reunião, responsável, situação; exportar; excluir) | Nada |
| KnowledgeView (10259) + modal Novo artigo + ArticleReaderModal (5475) + CategoryManagerModal (5501) | src/telas/Conhecimento.jsx | Exigia texto, link ou anexo além do título; as abas Populares/Recentes cortavam a lista em 5 | Só o título é obrigatório, como no original. Populares (por leituras) e Recentes (por data) mostram a lista inteira. O leitor fica no painel da direita; as categorias vão para Cadastros → categoria_artigo |
| DocsView (11477) + UploadDocModal (11381) + NewFolderModal (11433) | src/telas/conhecimento/Documentos.jsx | Paridade ok (nome*, tipo, tamanho, pasta, descrição; nova pasta com pasta pai; versões; exportar) | Nada |
| ComunicacaoView (13258) + NovoAnuncioModal (13190) | src/telas/conhecimento/Comunicacao.jsx | Paridade ok (título*, corpo, categoria, fixar, permissão de publicar, exportar, excluir) e ganchos do OrcaOne | Nada (ganchos do OrcaOne preservados) |
| MetasView (13311) + NovaMetaModal (13289) | src/telas/sistema/Metas.jsx | Quebrava com meta sem `krs` (registro antigo); ignorava o `progresso` digitado | Leitura segura de `krs`. Sem KRs, vale `progresso`. Área/ciclo vazios mostram um texto padrão. Campo `fonte`/@mrr do OrcaOne preservado |
| ReportsView (8814) + ReportPeriodModal (8659) + ReportBuilderModal (5429) | src/telas/Relatorios.jsx, conhecimento/GerarRelatorio.jsx, conhecimento/relatoriosCentral.js | Catálogo da Central com 1:1 dos 26 relatórios; período, departamento e pessoa; prévia; CSV e PDF; RBAC (exportar e atendimento) | Nada |

## 2. Campos por modal (original × Neo)

**NewClientModal**: nome* ✔ · cnpj → documento ✔ · status (Ativo/Inativo/Prospect) ✔ · contrato_fim ✔ · contato* ✔ · cargo ✔ · email* ✔ · tel → telefone ✔ · obs ✔. A mais no Neo: cidade e sistema (do cadastro `sistema`).

**NovoLeadModal**: empresa* ✔ · contato ✔ · etapa (só na criação) ✔ · valor ✔ · responsavel ✔ (**agora opcional**). A mais: origem (cadastro `origem_lead`).

**NovoContratoModal**: cliente_id* ✔ · inicio ✔ · fim ✔ · valor → valor_mensal/valor_total ✔ · status (Ativo/Encerrado/Suspenso → vigente/encerrado/suspenso) ✔. A mais: tipo (cadastro `tipo_contrato`) e responsável.

**Nova reunião**: template ✔ · título* ✔ · data ✔ · recorrência ✔ · início/fim ✔ · tipo Online/Presencial ✔ · local/sala ✔ · organizador ✔ · participantes ✔ · pauta ✔. A mais: cliente.

**NovaDecisaoModal**: titulo* ✔ · descricao ✔ · reuniao (era texto livre, aqui é um seletor de reunião) ✔ · responsavel ✔ · status ✔.

**Novo artigo**: title* ✔ · cat ✔ · type ✔ · content ✔ (**agora opcional, como no original**) · links ✔ · anexos (até 50 MB) ✔. A mais: publicar ou rascunho.

**UploadDocModal**: name* ✔ · tipo ✔ · tam ✔ · pasta ✔ · desc ✔. A mais: compartilhar. **NewFolderModal**: name* ✔ · parent ✔ ("Outra pasta…" no envio).

**NovoAnuncioModal**: titulo* ✔ · corpo ✔ · categoria ✔ · fixado ✔. A mais: "Mostrar também no OrcaOne".

**NovaMetaModal**: objetivo* ✔ · periodo → ciclo ✔ · responsavel ✔. A mais: área e KRs.

**ReportPeriodModal**: período (8 opções e Personalizado) ✔ · departamento ✔ · pessoa ✔ · prévia ✔ · CSV ✔ · PDF ✔.

## 3. Regras de negócio alinhadas (antes → depois)

- Excluir cliente: apagava sempre, só com aviso → bloqueia quando há projetos, contratos ou atendimentos ligados e oferece inativar (`deleteClient`, App.jsx 2643).
- Lead ganho: notificava toda vez → notifica só na criação do cliente, e a notificação abre a ficha dele (`api.leads.move`).
- Responsável do lead: obrigatório na prática → opcional.
- Artigo: título e mais um corpo (texto, link ou anexo) → só título (`handleCreate`).
- Abas Populares e Recentes da base de conhecimento: as 5 primeiras → a lista inteira ordenada.
- Contrato com status antigo: não podia ser suspenso → pode.
- Meta sem KRs: quebrava a tela → usa `progresso` (padrão do `api.goals.create`: `krs:[]`, `progresso:0`).
- Reunião com status desconhecido: quebrava a tela → é tratada como agendada.

## 4. Diferenças mantidas de propósito

- **Artigo vai para a lixeira em vez de ser apagado.** O original tem a aba LIXEIRA, mas o `deleteKBArticle` apagava direto. O Neo usa a lixeira, que pode ser restaurada ou apagada de vez.
- **Categoria de artigo usa o cadastro `categoria_artigo`** (extra do Neo, declarado em Cadastros.jsx). O original reaproveitava `cat_chamado`, misturando categorias de chamado com assuntos de artigo.
- **Assuntos de comunicado** (`categoria_comunicado`) têm um padrão com "Pessoas" no lugar de "RH".
- **Lead perdido pede o motivo.** Ganho também cria cliente quando o lead é criado já em "Ganho", e reaproveita o cliente que já tem o mesmo nome.
- **Reunião:** fim obrigatório (a duração sai da conta, sem o "1h00" fixo). Pauta vazia fica vazia, em vez de "A definir". Os convites viram um único aviso no sino.
- **Relatórios:** a aba CLIENTES foi juntada a Comercial e ENGENHARIA virou "Entregas". PERSONALIZADOS e ReportBuilderModal (que era um protótipo sem efeito) ficam cobertos pela Central.
- **Documentos e Comunicação** seguem a TelaRegistros. O painel de armazenamento usa o mesmo limite de 20 GB do original.

## 5. PEDIDOS COMPARTILHADOS

Nenhum. Todas as correções couberam nos arquivos do domínio.

## 6. Pendências

- Envio real de anexos e documentos para o Supabase Storage: depende da integração de armazenamento, fora deste domínio.
- Convite de reunião por pessoa (uma notificação para cada participante, como no `api.notifications.push`): o sino do Neo é local, de um usuário só. Hoje sai um aviso agregado.

---

## Domínio EQUIPE — paridade RainByte original × rainbyte-neo

Build: `npx vite build` OK. Auditor Neo Classic: 0 erros, 0 avisos.

Resumo: o domínio já estava quase todo portado (e em vários pontos melhor que o original). As lacunas reais eram três: **foto** e **perfil de acesso** no cadastro de colaborador, e a **conta a pagar do reembolso**, que gravava a conta bancária fixa no código e não levava o colaborador como fornecedor. As três foram corrigidas. Fica um pedido compartilhado: os tipos de cadastro dos passos de entrada e saída.

## 1. Tabela de paridade

| Original (linha) | Neo (arquivo) | Situação antes | O que foi feito |
|---|---|---|---|
| TeamView (10742) | `telas/Equipe.jsx` | Completo: busca, área, nível, "de férias agora", "mostrar desligados", métricas, painel da equipe (próximas férias, aniversariantes, carga e banco de horas, por área, atividades), organograma, exportar, mensagem, 360, desligar/reativar | Foto no avatar da lista, da ficha e do organograma; perfil de acesso na ficha |
| NewCollaboratorModal (10514) | modal em `Equipe.jsx` | Faltavam a FOTO (e o avatar) e o "Perfil de acesso" | **Acrescentados** (ver §2) |
| DesligarColaboradorModal (10707) | modal em `Equipe.jsx` | Completo + extras (devolve tarefas, lista de saída, bloqueio do login) | — |
| TeamProfileModal (5607) | ficha no painel direito de `Equipe.jsx` | Completo (inclui o bloco DESLIGAMENTO). Os "mini-cards" do original eram números fixos (12/34/3/82%); no Neo são reais (carga, atrasadas, banco de horas) | — |
| OrgChartModal (5643) | modal "Organograma" em `Equipe.jsx` | Completo (agrupa pelas áreas reais, e não por 6 nomes fixos) | Foto no avatar |
| Colaborador360Modal | `equipe/Pessoa360.jsx` | Completo | — |
| EscalaModal (13405) | modal em `equipe/Presenca.jsx` | Completo: dias, início e fim por dia, "aplicar o horário de segunda", plantão, permissão `escala:gerenciar` | — |
| PresencaView (13506) | `equipe/Presenca.jsx` | Abas Escala e Presença juntas numa lista com a situação de agora. A aba Time Tracking virou link para Horas | — (diferença de propósito, §4) |
| NovoApontamentoModal (13475) | `telas/projetos/Horas.jsx` (domínio Projetos) | Tem colaborador*, projeto, tarefa, horas*, descrição, + data e faturável | — (fora do meu domínio, já confere) |
| SolicitacoesView › Ausências (13690) | `equipe/Ausencias.jsx` | Completo: aprovar e recusar com `ausencia:aprovar`, notificação, exportar | — |
| NovaAusenciaModal (13656) | campos em `Ausencias.jsx` | Completo (dias calculado, ver §2) | — |
| SolicitacoesView › Reembolsos | `equipe/Reembolsos.jsx` | Completo, mas a conta a pagar saía com conta bancária fixa ("Banco do Brasil") e sem fornecedor | **Alinhado** (§3) |
| NovoReembolsoModal (13803) | campos em `Reembolsos.jsx` | Completo + data | — |
| CulturaView › Check-ins (13754) | `equipe/Checkins.jsx` | Completo + humor | — |
| NovoCheckinModal (16259) | campos em `Checkins.jsx` | Completo | — |
| CulturaView › Kudos | `equipe/Reconhecimento.jsx` | Completo + ranking do mês e notificação | — |
| NovoKudoModal (14402) | campos em `Reconhecimento.jsx` | Completo | — |
| OnboardingView (14268) | `equipe/Onboarding.jsx` | Completo: checklist, progresso, fecha sozinho com 100%, exportar | — (pedido compartilhado §5) |
| NovoOnboardingModal (14238) | campos em `Onboarding.jsx` | Completo + responsável + pessoa ainda não cadastrada | — |
| DesenvolvimentoView (14362) | `equipe/Desenvolvimento.jsx` | Completo (1:1 e Feedback como seções) | — |
| Novo1a1Modal (14299) / NovoFeedbackModal (14329) | campos em `Desenvolvimento.jsx` | Completos | — |
| 13838–14086 (helpers de e-mail, atendimento, MeusItens) | — | Não é do domínio Equipe (pertence a Atendimento e Meu Dia) | — |

## 2. Campos por modal (original × Neo)

**NewCollaboratorModal**

| Original | Neo |
|---|---|
| Nome completo * | Nome * |
| Avatar retrô (AvatarPickerModal) | **Foto: enviar, trocar, tirar (ACRESCENTADO)**, campo `foto`, reduzida a 192 px |
| E-mail (+ sufixo @rainbyte.com.br) | E-mail completo, validado |
| Telefone | Telefone (máscara) |
| Nascimento | Nascimento |
| Usuário do sistema (login) | Usuário do sistema (vincula `usuarios.colaborador_id`) |
| Departamento * (cadastro departamento) | Área * (cadastro `departamento`) |
| Função/Cargo * (cadastro cargo) | Cargo * (cadastro `cargo`) |
| — (gravava `nivel` = perfil ou "PLENO") | Nível (cadastro `nivel`) |
| Tipo de contratação (CLT, PJ, Estágio, Freelancer, Temporário) | igual |
| Data de admissão | igual |
| Carga horária (20/30/40/44h) | igual |
| FOTO (input sem efeito) | coberto pela foto acima |
| Perfil de acesso (cadastro perfil) | **Perfil de acesso (ACRESCENTADO)**: aparece quando há login vinculado. Opções = papéis (o tipo `perfil` do Neo); grava `usuarios.papel_id`; exige `usuario:gerenciar` |
| Projetos (7 nomes fixos) | Projetos (do store) |
| Enviar e-mail de boas-vindas | "Começar as boas-vindas" (abre a lista de entrada) |

**DesligarColaboradorModal**: tipo* (8 opções), data* (validada, e não pode ser antes da admissão), aviso prévio (4), motivo. Igual ao original, mais três interruptores: devolver as tarefas, abrir a saída, bloquear o login.

**EscalaModal**: dias, início e fim, aplicar o horário de segunda, plantão. Igual.

**NovaAusenciaModal**: colaborador*, tipo (Férias/Atestado/Folga/Licença), início*, fim, motivo. Igual. O campo "Dias" agora é calculado pelo período em vez de digitado.

**NovoReembolsoModal**: colaborador*, categoria (cadastro `categoria_reembolso`, padrão Internet/Equipamento/Viagem/Software/Outros), valor*, descrição. Igual, + data.

**NovoCheckinModal**: colaborador*, fiz, vou fazer, bloqueio. Igual, + humor.

**NovoKudoModal**: de, para*, mensagem*. Igual.

**NovoOnboardingModal**: colaborador*, tipo (Onboarding/Offboarding), início. A checklist do modelo entra sozinha. Igual, + responsável.

**Novo1a1Modal**: gestor, colaborador*, data, notas. Igual.

**NovoFeedbackModal**: de, para*, ciclo, nota 1–5, mensagem*. Igual. Os ciclos são T1–T4 de três anos, e não "Q1–Q4 2025" fixos.

## 3. Regras de negócio alinhadas

- **Reembolso aprovado vira conta a pagar.** Antes: conta bancária fixa `'Banco do Brasil'` e nenhum fornecedor. Depois: `conta: contaPadrao()` (a de Configurações → Financeiro, importada de `financeiro/regras.js`), `fornecedor` = nome do colaborador (como no `payables.create` do original), e a categoria do reembolso vai na descrição. A categoria financeira continua "Pessoal", porque Internet, Viagem etc. não são categorias financeiras. A conta só é criada uma vez, como no original (que checava `payable_id`).
- **Perfil de acesso.** Antes: não existia. Depois: grava o papel do login vinculado, com checagem de `usuario:gerenciar`. Sem a permissão, o restante da ficha é salvo e um aviso explica que o perfil não mudou.
- Conferidas e já iguais ao original:
  - permissões `colaborador:desligar`, `escala:gerenciar`, `ausencia:aprovar` e `reembolso:aprovar`;
  - ausência e reembolso nascem pendentes;
  - notificação quando a ausência é decidida;
  - o processo de onboarding fecha quando todos os itens estão marcados;
  - ausência aprovada tira a pessoa do turno e do plantão;
  - auditoria: o `store.insert/update` audita sozinho, e desligar e reativar têm linha própria.

## 4. Diferente de propósito (mantido)

- **Presença.** A aba "Presença agora" do original lia a coleção `presence`, que tinha status digitado. O Neo calcula a situação a partir da escala, das ausências aprovadas e das reuniões de agora, e mostra quem está conectado. A aba Time Tracking é a tela Horas (domínio Projetos).
- **Ausência.** "Dias" é calculado. Excluir virou "Cancelar pedido" (fica o histórico). Há também saldo de férias, antecedência mínima e conflito de período, vindos de Configurações → Pessoas.
- **Reembolso.** Existe o status "Pago", e o limite por pedido vem de Configurações.
- **Banco de horas.** É derivado (horas apontadas contra horas esperadas pela escala). No original era "—".
- **Avatar retrô.** Foi trocado pela foto real, porque o Neo não tem o pacote de avatares.
- **E-mail.** É completo, sem o sufixo fixo @rainbyte.com.br.

## 5. PEDIDOS COMPARTILHADOS

**`src/telas/sistema/Cadastros.jsx` (domínio Sistema), array `TIPOS_CADASTRO`.** O `Onboarding.jsx` lê `opCadastro('passo_entrada')` e `opCadastro('passo_saida')`, mas esses tipos não existem, então hoje vale sempre a lista padrão. Inserir logo após a linha de `categoria_reembolso`:

```js
  { id: 'passo_entrada', label: 'Passos de entrada (onboarding)', um: 'passo', Icon: LogIn,
    padrao: ['Enviar notebook', 'Criar acessos (e-mail, git)', 'Apresentar o time', 'Definir padrinho', 'Treinamento de produto', 'Primeira tarefa'] },
  { id: 'passo_saida', label: 'Passos de saída (offboarding)', um: 'passo', Icon: LogOut,
    padrao: ['Revogar acessos', 'Recolher equipamento', 'Conversa de desligamento', 'Transferir responsabilidades'] },
```

Também é preciso acrescentar `LogIn, LogOut` ao import de `lucide-react` desse arquivo.

Não há pedidos para seed, store, rotas ou CSS.

## 6. Pendências

- A exclusão definitiva de colaborador (`onDeleteCollaborator`, que soltava as tarefas da pessoa) não tinha botão na TeamView do original. O Neo também não tem: usa desligar e reativar. Não criei.
- Alguns comentários em `Ausencias/Reembolsos/Checkins/...` ainda dizem "exige o patch `exportar` na TelaRegistros", mas a TelaRegistros já suporta `exportar`. É só texto, não afeta o funcionamento.

---

## Paridade — domínio FINANCEIRO (RainByte original × rainbyte-neo)

Verificação: `npx vite build --outDir /tmp/dist-financeiro` — **ok**. `auditar.py` — **0 erros · 0 avisos**.

Ponto de partida: o Neo já tinha feito boa parte da paridade (regras.js concentra baixa, estorno, parcelas, OFX, transferência, permissões). Este passe conferiu tudo campo a campo e fechou as lacunas que restavam.

## 1. Tabela de paridade

| Original (tela/modal, linha) | Neo (arquivo) | Situação antes | O que foi feito |
|---|---|---|---|
| NewLancamentoModal (11680) | Lancamentos.jsx (modal "O que você quer lançar?") | Completo, com campos extras | Comentário de status padrão corrigido (era impreciso) |
| FinLancamentosPanel (11852) | Lancamentos.jsx `#/lancamentos` | Faltava a conta na linha | Conta adicionada na linha da lista |
| FinContasPanel (11890) | VisaoFinanceira.jsx (Contas bancárias) + Cadastros `conta` | Ok (saldo derivado, edição pelo cadastro) | — |
| FinTitulosPanel receber/pagar (11925) | Lancamentos.jsx `#/receber`, `#/pagar` | Faltava o filtro "Pagos/Recebidos" | Botão "Já pagos" / "Já recebidos" (exclui "Só em aberto") |
| parseOFX + OfxImportModal (11991/12006) | regras.js `lerOfx/analisarOfx/aplicarOfx` + modal "Conferir o extrato" | Ok (e melhor: evita importar duas vezes, escolhe a conta) | — |
| FinConciliacaoPanel (12073) | Lancamentos.jsx aba "Conciliação" | Ok (4 métricas iguais) | — |
| FinanceView (12512) — KPIs, gráficos, resumo, últimos, contas, top 5 | VisaoFinanceira.jsx + Analise.jsx | Ok (6 KPIs viraram 4 métricas + resumo do mês) | — |
| FinanceView — EXPORTAR | Lancamentos.jsx "Exportar a lista (CSV)" | Ok | — |
| FinanceView — TRANSFERENCIA (TransferModal 5410) | Lancamentos.jsx "Transferir entre contas" | Ok (original não gravava nada) | — |
| FinanceView — FILTROS (AdvancedFilterModal) | Lancamentos.jsx: conta, entrou/saiu, só em aberto, período | Ok | — |
| **FinanceView — ZERAR** | — | **Faltava** | **Criado**: "Zerar o financeiro" no "mais ações" de Lançamentos + confirmação + `zerarFinanceiro()` em regras.js |
| FinanceSubView (12731) | coberto por Lancamentos/VisaoFinanceira | Ok | — |
| BaixaModal (16306) | Lancamentos.jsx modal de baixa + `baixar()` | Ok | — |
| ContaModal (16350) | Lancamentos.jsx (mesmo modal, recortes receber/pagar) | Descrição era obrigatória | Descrição **opcional** em A receber/A pagar, com texto padrão |
| ContasView (16407) | Lancamentos.jsx `#/receber` / `#/pagar` | Ok | — |
| FluxoCaixaView (16451) | financeiro/FluxoCaixa.jsx ("Título a título") | Ok | — |
| NovaDespesaModal / DespesasView (16483) | financeiro/Despesas.jsx | Ok | — |
| NovaFaturaModal / FaturamentoView (16541) | financeiro/Faturamento.jsx | Ok; comentário dizia que exportar não funcionava | Comentário corrigido (o CSV aparece) |
| NovaAssinaturaModal / AssinaturasView (16603) | financeiro/Assinaturas.jsx | Ok | — |
| NovoOrcamentoModal / OrcamentoView + DRE (16662) | financeiro/Orcamento.jsx | Faltava "Área / centro de custo" | **Campo acrescentado** (opcional, cadastro `departamento`), aparece na linha |
| reimbursements.setStatus → payables (services 480) | telas/equipe/Reembolsos.jsx (outro domínio) | Já cria lançamento a pagar | Só conferido |

## 2. Campos por modal (original × Neo)

**NewLancamentoModal** → modal de lançamento
| Original | Neo |
|---|---|
| Tipo (Receita/Despesa) | "Entrou ou saiu?" (segmentado) |
| Descrição * | "Do que se trata?" * (opcional só em A receber/A pagar — **alterado**) |
| Categoria (cadastro cat_fin, filtrada por tipo) | "Qual categoria?" — `categoria_financeira` filtrada por `ftipo` |
| Conta (cadastro conta) | "Em qual conta?" — `conta` |
| Valor * | "Quanto?" * |
| Observação | "Alguma observação?" |
| — | extras do Neo: data/vencimento, cliente ou fornecedor, forma de pagamento, já pago?, repete todo mês |

**ContaModal (pagar/receber)** → mesmo modal nos recortes
| Original | Neo |
|---|---|
| Fornecedor (cadastro fornecedor) / Cliente | "Para qual fornecedor?" (`fornecedor`) / "De qual cliente?" |
| Descrição (opcional) | "Do que se trata?" — opcional nos recortes (**acrescentado**: vazia vira "Conta a pagar — <fornecedor>" / "Cobrança — <cliente>") |
| Valor * | "Quanto?" * |
| Vencimento | "Quando vence?" |
| Categoria (só pagar) | "Qual categoria?" (os dois) |
| Conta, Forma de pagamento (forma_pag) | "Em qual conta?", "Como vai ser pago?" (`forma_pagamento`) |
| Recorrência Não/Mensal + Repetições (12) | "Repete?" + "Por quantos meses?" (12) |

**BaixaModal** → data, juros/multa, desconto, conta, forma, total = valor + juros − desconto — todos presentes.

**TransferModal** → origem, destino, valor, observação — todos presentes, mais data e validação.

**NovaDespesaModal** → solicitante * (colaboradores), categoria, valor * — presentes; extras: descrição (opcional) e data.

**NovaFaturaModal** → cliente *, número, tipo (NFS-e/Boleto/Recibo), valor *, vencimento — presentes; extras: NF-e, "o que está sendo cobrado".

**NovaAssinaturaModal** → cliente *, plano, valor mensal * — presentes; extra: primeira cobrança.

**NovoOrcamentoModal**
| Original | Neo |
|---|---|
| Área / centro de custo * (departamento) | "De qual área (centro de custo)?" — **acrescentado**, opcional |
| Período (Q1…Q4 2025) | "vale todo mês" (de propósito, ver §4) |
| Previsto | "Quanto você prevê por mês?" |
| Realizado (digitado) | calculado dos lançamentos (de propósito) |
| — | tipo (receita/despesa) + categoria |

## 3. Regras de negócio alinhadas (antes → depois)

- **Zerar financeiro**: não existia → apaga lançamentos, faturas, assinaturas, despesas, orçamentos e cadastros `conta`/`fornecedor`, registra auditoria; pede permissão `financeiro:aprovar` e confirmação.
- **Descrição do título**: obrigatória → opcional em A receber/A pagar (como o ContaModal); no lançamento avulso continua obrigatória (como o NewLancamentoModal).
- **Filtro de situação dos títulos**: só "em aberto" → "em aberto" ou "pagos/recebidos" (como o select "Todas / Em aberto / Pagos").
- **Lista de lançamentos**: sem a conta → mostra a conta (coluna CONTA do original).
- **Orçamento**: sem centro de custo → com centro de custo opcional.

Conferidas e já iguais: baixa com juros/desconto e conta/forma; estorno que não apaga e sai das somas; parcelas mensais segurando fim de mês; OFX com mesmo sentido, ±1 centavo e até 5 dias; limite de despesa 1000 (Configurações → Financeiro); despesa aprovada vira conta a pagar e avisa quem pediu; assinatura gera fatura + título a receber; MRR/ARR; DRE por categoria com margem; cores da variação do orçamento (>100% vermelho, >85% atenção).

## 4. Diferenças de propósito (mantidas)

- **Lançamento = título**: o Neo não tem payables/receivables separados; `pago:false` é a conta em aberto. Evita lançar duas vezes.
- **Status padrão do lançamento avulso**: no original o App criava "A Receber/A Pagar", mas esse status não mexia em saldo. No Neo a pergunta "Já recebeu/pagou?" é explícita (começa em "sim" em Lançamentos e em "não" nos recortes). Comentário corrigido no arquivo.
- **Saldo das contas derivado** (saldo inicial do cadastro + movimentos pagos) em vez de ajustado a cada baixa.
- **Título em aberto se apaga; pago se estorna** (o original deixava estornar qualquer um).
- **Permissões**: `financeiro:estornar`, `despesa:aprovar`, `fatura:cancelar` → `financeiro:aprovar`; `fatura:emitir` → `financeiro:lancar` (só esses dois códigos existem no Neo, em Usuarios.jsx/seed).
- **Despesa aprovada automaticamente (até o limite) também vira conta a pagar** (no original só a aprovação manual criava payable).
- **Fatura nasce rascunho** e é emitida depois; emitir já cria o título a receber; pagar quita o título e a fatura juntos (no original "Baixar" só trocava o status).
- **Gerar faturas** só das assinaturas que cobram em 7 dias, empurrando a próxima cobrança (o original gerava de todas as ativas a cada clique — duplicava).
- **Orçamento por categoria com realizado automático**; período trimestral virou "todo mês".
- **Zerar preserva os lançamentos do OrcaOne (`oo_mes`)** — são espelho do Stripe e a sincronia os traria de volta.
- 6 KPIs do FinanceView viraram 4 métricas (regra do Neo) + "Resumo do mês" com saldo anterior, mês, disponível, a receber/a pagar e previsão de 30 dias.

## 5. PEDIDOS COMPARTILHADOS

1. `src/dados/store.js` — o zerar usa `store.importar(copia)`, que também grava "restaurou uma cópia de segurança (6 coleções)" na auditoria, além do registro próprio "zerou o financeiro". Sugestão: um método sem esse registro. Inserir no objeto `store`, logo depois de `importar(copia) { … },`:
   ```js
   /** Esvazia/substitui coleções sem registrar "restaurou" (quem chama audita). */
   substituir(copia) {
     const conhecidas = Object.keys(base());
     conhecidas.forEach((c) => { if (copia && c in copia) { estado = { ...estado, [c]: copia[c] }; persistir(c); avisar(c); } });
   },
   ```
   Depois, em `src/telas/financeiro/regras.js` (`zerarFinanceiro`), trocar `store.importar(copia)` por `store.substituir(copia)`.

Nenhum outro pedido: rotas, cadastros (`categoria_financeira` com `ftipo`, `conta` com `saldo`, `forma_pagamento`, `fornecedor`, `departamento`) e campos da semente já existem.

## 6. Pendências

- Auditoria duplicada no zerar (ver pedido 1) até o método existir.
- A fatura cancelada não pede permissão (o original nem tinha cancelar fatura); se quiser travar, usar `pode(PERM.aprovar)` em Faturamento.jsx → ação "Cancelar".
- Não houve captura de tela (só mudanças de texto, um filtro, um campo e uma confirmação).

Arquivos alterados: `src/telas/Lancamentos.jsx`, `src/telas/financeiro/regras.js`, `src/telas/financeiro/Orcamento.jsx`, `src/telas/financeiro/Faturamento.jsx` (só comentário).

---

## Domínio SISTEMA — paridade RainByte original × rainbyte-neo

Escopo: SettingsView/SettingsSection/CFG_SCHEMA, CAD_TIPOS/CadastroModal/CadastroManagerModal/EntityManagerModal/ManagedSelect, CadastrosView, NotificacoesView, NovoUsuarioModal/UserPermsModal/UserPermsPanel/PerfisPermissoesPanel/UsuariosView, AvatarPickerModal/EditarPerfilModal/MeuPerfilView, AuditEventModal/AuditoriaView, AjudaConceitoModal/AjudaDetalheModal/AjudaView, IntegrationsModal/LogoManagerModal, HelpModal/ShortcutsModal/ActivityFeedModal, api/rbac.js e os trechos de services.js (cadastros, notifications, users).

Verificação: `npx vite build` passou. `auditar.py` dá **0 erros nos meus arquivos**. Os 2 erros que aparecem são de `src/telas/suporte/lider.js` (localStorage), do domínio suporte.

Arquivos alterados: `src/telas/sistema/Cadastros.jsx`, `src/telas/sistema/Usuarios.jsx`, `src/telas/sistema/Ajuda.jsx`, `src/telas/sistema/Auditoria.jsx`, `src/telas/Configuracoes.jsx` e `src/telas/Avisos.jsx`.
Arquivo novo: `src/telas/sistema/guia.js`, com o conteúdo do AjudaView já com os nomes e as rotas do Neo.

---

## 1. Tabela de paridade

| Original (tela/modal, linha) | Neo (arquivo) | Situação antes | O que foi feito |
|---|---|---|---|
| SettingsView (9648) aba GERAL: empresa, preferências, SMTP, logo, senha padrão, barra lateral | `telas/Configuracoes.jsx` (`cfg-geral`, `aparencia`, `perfil`, `cfg-dados`) | Paridade boa. Empresa tem os 11 campos. Preferências: dicas, confirmar exclusão, som, atualização automática e compactar. Modo escuro foi para Aparência; limite de sessão, para Segurança. SMTP foi para Integrações como "futuro". Senha: "Trocar minha senha". Info do sistema: "Sobre o sistema" | Nada (ver §4) |
| SettingsSection + CFG_SCHEMA (9411–9646) | `dados/configSchema.js` + `telas/sistema/ConfigSecao.jsx` | Todas as seções e chaves estão presentes: SEGURANÇA, NOTIFICAÇÕES (12), OPERAÇÃO, FINANCEIRO, RH, COMERCIAL, SUPORTE com o robô, COMUNICAÇÃO, INTEGRAÇÕES, AUDITORIA. DADOS ficou em `cfg-dados` e APPS em `modulos`. `t:"managed"` virou `t:'cadastro'` | Nada (diferenças de propósito em §4) |
| zerarAppProducao + ZONA DE PERIGO (9580) | `Configuracoes.jsx` → zerarParaProducao | Igual: exige `sistema:resetar`, registra a auditoria `sistema/zerar_app` e mantém settings, cadastros, papéis e colunas | Nada |
| LogoManagerModal (5661) | — | Era só um protótipo no original ("preparada para persistência futura") | Não portado de propósito. Cor e tema estão em Aparência |
| IntegrationsModal (5672) | `cfg-integracoes` (PainelConexoes + interruptores) | O original tinha uma lista falsa de status; o Neo mostra as conexões reais | Nada |
| CAD_TIPOS (12774) | `telas/sistema/Cadastros.jsx` TIPOS_CADASTRO | Os 12 tipos existem. Faltavam `passo_entrada` e `passo_saida`, que Onboarding.jsx usa. `modelo_email` estava errado: o campo único "texto" gravava em `nome`, mas a tela de E-mails grava `nome` e `texto` | **Acrescentados** passo_entrada e passo_saida. **Corrigido** o modelo_email (nome + texto obrigatório). **Padrões do original** em departamento, cargo, categoria_chamado, conta, forma_pagamento, sistema, canal e origem_lead |
| CadastroModal (12789) | Formulário de TelaRegistros (camposDo/cfgDoTipo) | Campos iguais: nome obrigatório, ftipo, saldo e cor. Faltava aceitar registros antigos: ftipo "Receita" com maiúscula e cor `var(--red)` | **Normalização**: `ftipoDe()` e `corDaEtiqueta()` (exportada). preparar() grava ftipo em minúsculas, saldo como número (aceita vírgula) e cor no tom do Neo |
| CadastroManagerModal (12859) / ManagedSelect (12965) | `CadastroSelect.jsx` (NcRelacionado: escolher, criar na hora, gerenciar) | Equivalente. O "+ → gestão → NOVO" virou "digitar → Cadastrar 'X'", e o item já volta escolhido | Nada (ver §4) |
| EntityManagerModal (12917) | ClienteSelect/ResponsavelSelect → `opClientes`/`opColaboradores` + NcRelacionado nas telas donas | Fora deste domínio (listas de entidade, não de cadastro) | Nada |
| CadastrosView (18196) | `Cadastros.jsx` (uma seção por tipo, com contador e rota `cadastros/<tipo>`) | Paridade (abas com contador, colunas tipo/saldo/cor, editar/excluir) + duplicidade bloqueada | Acrescentado: subtítulo do modelo de e-mail e o texto no detalhe |
| NotificacoesView (14436) | `telas/Avisos.jsx` | Abas todas/não lidas/lidas, filtro por categoria, marcar todas, limpar lidas, descartar e 2 métricas: tudo igual. Abrir um aviso marcava como lido **sem auditoria**; o original grava `leitura/ler` | **Acrescentado** registrar `leitura/ler` ao abrir um aviso não lido |
| NovoUsuarioModal (14483) | `Usuarios.jsx` → formulário de `usuarios` | Nome, e-mail, papel, situação e pessoa vinculada iguais. Falta "Senha inicial" | De propósito (ver §4) |
| UserPermsModal / UserPermsPanel (14517/14585) | `Usuarios.jsx` → AjustePorUsuario + filtro "Com ajuste próprio" | Herdar/Permitir/Bloquear por área; o administrador não pode ser restringido | Nada |
| PerfisPermissoesPanel (14627) | `Usuarios.jsx` → cfgPapeis (matriz na ficha do papel) | Igual. Mas o **catálogo** não tinha códigos que o próprio Neo checa: `atendimento:bloquear`, `ausencia:aprovar`, `reembolso:aprovar`, `colaborador:desligar` e `escala:gerenciar`. Não havia como dar essas permissões a um papel. E `aprovacao:decidir` não era checado em lugar nenhum | **Acrescentados** os 5 códigos ao PERMISSOES. **Trocado** `aprovacao:decidir` por `ausencia:aprovar` + `reembolso:aprovar` |
| UsuariosView (14686) | `Usuarios.jsx` | Usuários/Papéis, inativar/reativar, o admin não se edita, vínculo com colaborador (user_id) | Nada |
| MeuPerfilView (14821) + EditarPerfilModal (14794) | `Configuracoes.jsx` aba `voce` | Foto, papel, situação, permissões e edição de nome/e-mail. O salvarDados do original gravava a auditoria `dados/editar perfil`; o Neo não | **Acrescentado** registrar `dados/editar` (colecao `perfil`, com `depois`) |
| AvatarPickerModal (14755) | — | Avatar retrô em sprites | Não portado de propósito (só foto real) |
| AuditoriaView (18107) + AuditEventModal (18079) | `telas/sistema/Auditoria.jsx` | Eventos e sessões, 4 métricas, busca, abas por categoria, detalhe com antes/depois/dados/meta, limpar antigos (`dados:limpar_log`), exportar CSV com as mesmas colunas | O subtítulo do botão dizia "CSV da lista", mas exporta **todo** o log. Texto corrigido; o filtro na exportação está nas Pendências |
| ActivityFeedModal (1015) | Coberto por Auditoria → Eventos | — | Nada |
| AjudaView (12357) + AjudaConceitoModal (12280) + AjudaDetalheModal (12326) | `telas/sistema/Ajuda.jsx` + `guia.js` | O Neo só tinha o FAQ (coleção `ajuda`) e os atalhos. **Faltavam** as abas ÁGIL·KANBAN·SCRUM (16 conceitos), PASSO A PASSO (8 passos) e GUIA POR TELA (9 telas), com os modais de detalhe | **Criadas** as 3 abas e os modais. Conceito: O que é / Como funciona no app / Onde aparece / Ligado a, com chips que navegam entre conceitos. Passo: O que acontece / Dicas / Metodologia. Tela: Para que serve / Como usar / Metodologia. Em todos, a ação abre a tela certa do Neo. A leitura vira evento `leitura/ler_ajuda` |
| HelpModal (3044) / ShortcutsModal (991) | Ajuda → "Atalhos de teclado" | O original listava F1–F5, Ctrl+K e Alt+letra, que não existem no Neo. O Neo lista só os atalhos reais (Tab, Enter, Esc, setas) | Nada (de propósito) |
| api/rbac.js (roleHasPerm, override extra/bloq) | `Usuarios.jsx` usuarioPode/euPosso | Igual: o bloqueio vence, `*` dá tudo | Nada; ver a pendência sobre os `pode()` de outros domínios |
| services.cadastros (create/update/remove + audit) | store.insert/update/remove (auditoria automática do store) | Igual | Nada |

---

## 2. Campos por modal (original × Neo)

**CadastroModal → formulário de cadastro (Cadastros.jsx)**

| Campo original | Tipo e regra no original | Neo |
|---|---|---|
| nome * | texto, obrigatório | `nome` texto obrigatório; resposta_pronta usa texto longo; **bloqueia duplicado** (melhoria do Neo) |
| ftipo (só cat_fin) | select Receita/Despesa, padrão Receita | `ftipo` segmentado receita/despesa/"as duas", padrão despesa. Agora **normaliza para minúsculas** ao salvar e na exibição |
| saldo (só conta) | texto → parseFloat (vírgula) | `saldo` dinheiro. Agora **força número** no preparar (aceita vírgula) |
| cor (só tag) | select Verde/Azul/Roxo/Vermelho/Amarelo/Ciano | select com os mesmos 6 + Laranja/Cinza, nos tons do Neo. **Converte** `var(--x)`/`cyan` antigos |
| — | — | `descricao` (Observação, do Neo); `pai` (pasta_documento); **`texto` obrigatório (modelo_email) — ACRESCENTADO** |

**NovoUsuarioModal → formulário de usuários (Usuarios.jsx)**

| Original | Neo |
|---|---|
| Nome * | `nome` obrigatório |
| E-mail * | `email` obrigatório; bloqueia duplicado e grava em minúsculas |
| Senha inicial (opcional, mínimo 6, só ao criar) | **não há** (§4) |
| Papel (RBAC), padrão COLABORADOR | `papel_id`, padrão o papel de código COLABORADOR |
| Status Ativo/Férias/Inativo, padrão Ativo | `status` ativo/ferias/inativo, padrão ativo; `ativo` derivado |
| Colaborador vinculado (opcional, por id) | `colaborador_id` (opcional; aoCriar/aoEditar gravam `user_id` no colaborador) |

**UserPermsModal** → Herdar / Permitir / Bloquear por permissão, agrupado por área, mostrando o que o papel dá. É igual no Neo (AjustePorUsuario).

**EditarPerfilModal** → nome * e e-mail (de exibição): igual. **Acrescentado** o evento de auditoria.

**AuditEventModal** → Quando, Usuário, Sessão, Categoria, Ação, Entidade e id, mais Antes/Depois/Dados/Meta. No Neo: detalhe (Quando, Quem, O quê, Tipo, Ação, Onde e id, Sessão, Campos alterados) e os blocos Antes/Depois/Dados/Detalhes técnicos. Igual.

**AjudaConceitoModal / AjudaDetalheModal** → **criados** (NcModal dentro de Ajuda.jsx), com as mesmas seções do original e o botão que abre a tela.

---

## 3. Regras de negócio alinhadas (antes → depois)

1. **Catálogo de permissões**: a matriz não oferecia `ausencia:aprovar`, `reembolso:aprovar`, `colaborador:desligar`, `escala:gerenciar` e `atendimento:bloquear`. Esses códigos são checados em Equipe, Ausências, Reembolsos, Presença, Atendimento e Chamados, como no iCan() do original. Nenhum papel além do admin podia receber essas permissões. → Agora estão no catálogo. `aprovacao:decidir` (que nada checava) saiu.
2. **Aviso lido** → grava `leitura/ler` na Auditoria, como `notifications.markRead`.
3. **Editar o próprio perfil** → grava `dados/editar` (perfil), como o salvarDados do MeuPerfilView.
4. **Cadastro financeiro**: ftipo gravado e lido sem depender de maiúsculas ("Receita" do original ou 'receita' do Neo); saldo sempre numérico.
5. **Etiquetas** com cor antiga (`var(--red)`…) aparecem no tom certo. `corDaEtiqueta(c)` está exportada para o ModalTarefa e outros usarem.
6. **Listas vazias** usam os itens da semente do original (padrao), e não uma lista vazia, em departamento, cargo, categoria de chamado, conta, forma de pagamento, sistema e canal. Também em origem_lead, passo_entrada e passo_saida, com as listas que as próprias telas já usavam.
7. **Modelo de e-mail** criado em Cadastros passa a ter `nome` e `texto`, no mesmo formato da tela de E-mails. Antes o corpo ia para `nome` e o seletor de modelos mostrava o texto inteiro como título.

---

## 4. Diferente de propósito (e por quê)

- **Senha inicial no Novo usuário**: o Neo só registra o convite. Guardar senha no store (local ou documento no Supabase) vazaria a credencial. A criação real é na Edge Function `invite-user` e no Supabase Auth.
- **Avatar retrô e Logo**: são do tema retrô. O Neo usa foto real (reduzida a 192 px) e Aparência para tema e cor.
- **Perfil (`perfil`) = papéis**: no original era uma lista de nomes solta. No Neo é a lista de papéis de Usuários, para o perfil escolhido valer de verdade. O comentário está em Cadastros.jsx e em pessoas.js.
- **Categorias de reembolso**: o original usava `cat_fin`; o Neo tem `categoria_reembolso`, decisão do domínio Equipe.
- **WIP** em Operação: no original era "limite por coluna" (padrão 5). No Neo o limite por coluna mora na própria etapa do quadro, e a configuração passou a ser "por pessoa" (padrão 6), usada em Equipe.
- **Google Workspace e Slack** começam desligados (no original vinham ligados), porque não há conexão real.
- **SMTP**: aparece como "futuro"; servidor e senha ficam no email-bridge/.env.
- **Atalhos**: o Neo lista só os que existem (sem F1–F5, Ctrl+K e Alt+letra).
- **Aba "Componentes" da Ajuda**: mostrava selos do visual retrô e não foi portada. Os textos dos conceitos que citavam "● CHEIA", "⏳", "⚙", "F2" e "Nova Tarefa (Avançado)" foram trocados pelo jeito do Neo.
- **Zerar app**: mantém também usuários, módulos e ajuda, que são estrutura (comentado em Configuracoes.jsx).
- **Clicar num aviso**: no original já navegava. No Neo abre o detalhe com "Abrir onde aconteceu", e o aviso é marcado como lido do mesmo jeito.

---

## 5. Inventário completo de cadastros

### 5.1 Tipos (CAD_TIPOS do original → TIPOS_CADASTRO do Neo)

| Original | Neo | Campos extras orig. → Neo | Semente original (api/seed.js) | Semente Neo (seed2.js) antes | Falta na semente Neo |
|---|---|---|---|---|---|
| departamento | departamento | — | Desenvolvimento, Suporte, Comercial, Financeiro, Design, Projetos, Administrativo, Infraestrutura, Diretoria | Diretoria, Desenvolvimento, Design, Qualidade, Suporte, Comercial, Financeiro | Projetos, Administrativo, Infraestrutura |
| cargo | cargo | — | Tech Lead, Full Stack Dev, Backend Dev, Frontend Dev, QA Engineer, UX Designer, Suporte N2, CS Specialist, Analista de Sistemas, DevOps, Product Owner, Analista Financeiro | Diretor, Tech Lead, Desenvolvedor, UX Designer, Qualidade, Suporte N2, Sucesso do cliente | os 9 do original + 4 usados pelos colaboradores da semente: Suporte N1, Desenvolvedora Full Stack, Desenvolvedor Júnior, Desenvolvedor Backend |
| nivel | nivel | — | JUNIOR, PLENO, SENIOR | **nenhum** (só o padrão da tela) | Júnior, Pleno, Sênior |
| perfil | perfil → coleção `papeis` | — | Administrador, Gerente, Colaborador, Suporte, Financeiro, Visualizador | papéis pa1–pa5 (Administrador, Gestor, Colaborador, Suporte, Financeiro) | Visualizador (papel pa6) |
| cat_chamado | categoria_chamado | — | Suporte, Fiscal, Estoque, PDV, TEF, Financeiro, Relatorio, Infraestrutura, Cadastro, Contabil | Fiscal, PDV, TEF, Estoque, Financeiro, Relatório, Infraestrutura, Cadastro | Suporte, Contábil |
| cat_fin | categoria_financeira | hasFtipo → `ftipo` ✓ | 7, todos **com ftipo** | 8, todos **sem ftipo** | ftipo em todos + Receitas de serviços, Vendas de produtos, Despesas operacionais, Despesas fixas |
| conta | conta | hasSaldo → `saldo` ✓ | Banco do Brasil, Itau Empresarial, Bradesco, Caixa (saldo 0) | Banco do Brasil, Itaú, Bradesco, Caixa (**sem saldo**) | `saldo: 0` em todas (o nome Itaú fica, porque os lançamentos usam "Itaú") |
| forma_pag | forma_pagamento | — | Pix, Boleto, Cartão de crédito, Cartão de débito, Transferência, Dinheiro, Débito automático | Pix, Boleto, Cartão de crédito, Transferência | Cartão de débito, Dinheiro, Débito automático |
| fornecedor | fornecedor | — | Imobiliária Centro, CloudProvider, Telecom, Contabilidade Silva, Equipe (folha), Energia elétrica, Software e licenças | **nenhum** | os 7 |
| sistema | sistema | — | RainByte ERP, RainByte PDV, RainByte Fiscal, RainByte Bridge | RainERP, RainPDV, RainByte Bridge, OrcaOne | RainByte Fiscal |
| canal | canal | — | WhatsApp, E-mail, Portal | WhatsApp, E-mail, Portal, Telefone | — |
| tag | tag | hasCor → `cor` ✓ | BUG, MELHORIA, TESTE, ESTOQUE, FISCAL, RELATORIO, INTEGRACAO, FINANCEIRO (**com cor**) | Bug, Melhoria, Fiscal, Teste, Integração, Relatório (**sem cor**) | cor em todas + Estoque, Financeiro + PDV, Migração, Aprovação (usadas nas tarefas da semente) |

Tipos do Neo que o original não tinha: resposta_pronta (semente ok), origem_lead, categoria_artigo, categoria_comunicado, pasta_documento, tipo_contrato, categoria_reembolso, modelo_email e os **novos** passo_entrada e passo_saida. Todos, menos resposta_pronta e modelo_email, agora têm `padrao`.

### 5.2 Listas mestras dos seletores do original (ManagedSelect, CFG managed, EntityManagerModal)

| Uso no original (linha) | tipo | Onde está no Neo | Fonte da lista no Neo |
|---|---|---|---|
| Quadro/template/compartilhar (3587, 3641, 4019, 6345), NewCollaborator (10608), Orçamento área (16676) | departamento | ModaisQuadro (opCadastro + reserva), pessoas.js opcoesDe, Metas (opCadastro) | cadastro ✓ |
| NewCollaborator funcao (10614) | cargo | pessoas.js | cadastro ✓ |
| NewCollaborator perfil (10656) | perfil | pessoas.js → papéis | papeis ✓ |
| Chamado system (6677) | sistema | chamado.js opLista + Clientes.jsx | cadastro ✓ |
| Chamado category (6679, 10436) | cat_chamado | chamado.js opLista | cadastro ✓ |
| Tarefa category (7606) | tag | ModalTarefa opCadastro('tag') | cadastro ✓ |
| Lançamento cat/conta (11745, 11752) | cat_fin, conta | financeiro/regras.js opCategorias/opContas | cadastro ✓ (filtra por ftipo) |
| Pagar/Receber conta, forma, fornecedor, categoria (16338–16501) | conta, forma_pag, fornecedor, cat_fin | regras.js opContas/opFormas/opFornecedores/opCategorias | cadastro ✓ |
| CFG FINANCEIRO catFin/contaPadrao, RH remCat/cargos, SUPORTE catChamado/canais (9469–9510) | cat_fin, conta, cat_fin, cargo, cat_chamado, canal | configSchema.js (t:'cadastro') | cadastro ✓ (remCat → categoria_reembolso, §4) |
| Departamentos do robô e da distribuição (2040, 6779) | departamento | chat.js montarCanais, suporte | cadastro ✓ |
| EntityManagerModal CLIENTES / COLABORADORES (13127, 13175) | coleções `clients` / `collaborators` | opClientes / opColaboradores (app/opcoes.js) | coleção ✓ |

### 5.3 Tipos usados no Neo × TIPOS_CADASTRO

Busquei no Neo: `nomesDoCadastro(`, `opCadastro(`, `<CadastroSelect tipo=`, `t: 'cadastro', tipo:` e `c.tipo === '...'` em cadastros. Tipos encontrados: departamento, cargo, nivel, categoria_chamado, categoria_financeira, conta, forma_pagamento, fornecedor, sistema, canal, tag, resposta_pronta, modelo_email, origem_lead, categoria_artigo, categoria_comunicado, pasta_documento, tipo_contrato, categoria_reembolso, **passo_entrada**, **passo_saida**.
- **Não estavam em TIPOS_CADASTRO: `passo_entrada` e `passo_saida`** (telas/equipe/Onboarding.jsx:23). → **acrescentados** (os padrões são os PASSOS_PADRAO da própria tela).
- Nenhum outro tipo órfão.

---

## 6. PEDIDOS COMPARTILHADOS

### 6.1 `src/dados/seed2.js` — trocar o bloco `cadastros: [ ... ],` (linhas 287–298) por:

Os ids que já existem foram mantidos; os itens novos entram no fim de cada lista.

```js
    cadastros: [
      ...['Diretoria', 'Desenvolvimento', 'Design', 'Qualidade', 'Suporte', 'Comercial', 'Financeiro', 'Projetos', 'Administrativo', 'Infraestrutura'].map((nome, i) => ({ id: `cd-dep${i}`, tipo: 'departamento', nome })),
      ...['Diretor', 'Tech Lead', 'Desenvolvedor', 'UX Designer', 'Qualidade', 'Suporte N2', 'Sucesso do cliente',
        'Suporte N1', 'Desenvolvedora Full Stack', 'Desenvolvedor Júnior', 'Desenvolvedor Backend',
        'Full Stack Dev', 'Backend Dev', 'Frontend Dev', 'QA Engineer', 'CS Specialist', 'Analista de Sistemas', 'DevOps', 'Product Owner', 'Analista Financeiro',
      ].map((nome, i) => ({ id: `cd-car${i}`, tipo: 'cargo', nome })),
      ...['Júnior', 'Pleno', 'Sênior'].map((nome, i) => ({ id: `cd-niv${i}`, tipo: 'nivel', nome })),
      ...['{saudacao}, {cliente}! Como posso ajudar?', 'Um momento, já verifico para você.', 'Poderia me mandar mais detalhes, por favor?', 'Posso ajudar em algo mais?', 'Obrigado pelo contato! Vou encerrar este atendimento.'].map((nome, i) => ({ id: `cd-rp${i}`, tipo: 'resposta_pronta', nome })),
      ...['Fiscal', 'PDV', 'TEF', 'Estoque', 'Financeiro', 'Relatório', 'Infraestrutura', 'Cadastro', 'Suporte', 'Contábil'].map((nome, i) => ({ id: `cd-cat${i}`, tipo: 'categoria_chamado', nome })),
      ...[
        ['Mensalidade', 'receita'], ['Serviço', ''], ['Licença', 'receita'], ['Pessoal', 'despesa'], ['Escritório', 'despesa'],
        ['Infraestrutura', 'despesa'], ['Marketing', 'despesa'], ['Impostos', 'despesa'],
        ['Receitas de serviços', 'receita'], ['Vendas de produtos', 'receita'], ['Despesas operacionais', 'despesa'], ['Despesas fixas', 'despesa'],
      ].map(([nome, ftipo], i) => ({ id: `cd-fin${i}`, tipo: 'categoria_financeira', nome, ftipo })),
      ...['Banco do Brasil', 'Itaú', 'Bradesco', 'Caixa'].map((nome, i) => ({ id: `cd-cta${i}`, tipo: 'conta', nome, saldo: 0 })),
      ...['Pix', 'Boleto', 'Cartão de crédito', 'Transferência', 'Cartão de débito', 'Dinheiro', 'Débito automático'].map((nome, i) => ({ id: `cd-pag${i}`, tipo: 'forma_pagamento', nome })),
      ...['Imobiliária Centro', 'CloudProvider', 'Telecom', 'Contabilidade Silva', 'Equipe (folha)', 'Energia elétrica', 'Software e licenças'].map((nome, i) => ({ id: `cd-for${i}`, tipo: 'fornecedor', nome })),
      ...['RainERP', 'RainPDV', 'RainByte Bridge', 'OrcaOne', 'RainByte Fiscal'].map((nome, i) => ({ id: `cd-sis${i}`, tipo: 'sistema', nome })),
      ...['WhatsApp', 'E-mail', 'Portal', 'Telefone'].map((nome, i) => ({ id: `cd-can${i}`, tipo: 'canal', nome })),
      ...[
        ['Bug', 'coral'], ['Melhoria', 'green'], ['Fiscal', 'purple'], ['Teste', 'blue'], ['Integração', 'blue'], ['Relatório', 'teal'],
        ['Estoque', 'gold'], ['Financeiro', 'green'], ['PDV', 'orange'], ['Migração', 'gray'], ['Aprovação', 'gold'],
      ].map(([nome, cor], i) => ({ id: `cd-tag${i}`, tipo: 'tag', nome, cor })),
      ...['Site', 'Indicação', 'WhatsApp', 'Feira', 'Outro'].map((nome, i) => ({ id: `cd-ori${i}`, tipo: 'origem_lead', nome })),
    ],
```

Observação sobre o store: `store.js` (linhas 48–52) só traz da semente os **tipos** que o navegador ainda não tem salvos. Por isso nivel, fornecedor e origem_lead chegam sozinhos para quem já usa o app. Os itens novos de tipos que já existem (cargo, tag etc.) só aparecem para quem começar do zero ou usar "Voltar aos dados de exemplo". Com isso, Lançamentos/Despesas passam a separar receita e despesa pelo `ftipo`, como o cat_fin do original.

### 6.2 `src/dados/seed2.js` — bloco `papeis` (linhas 300–306)

- **pa2 Gestor**: trocar `'aprovacao:decidir'` por `'ausencia:aprovar', 'reembolso:aprovar'`. Acrescentar `'whatsapp:conectar', 'whatsapp:desconectar', 'atendimento:ver_todos'` (ROLE_PERMS.GESTOR do original, App.jsx:265).
- **pa4 Suporte**: acrescentar `'whatsapp:conectar'` (ROLE_PERMS.SUPORTE do original).
- **Novo papel** (equivale ao perfil "Visualizador" do original), na linha depois de pa5:
  ```js
      { id: 'pa6', nome: 'Visualizador', codigo: 'VISUALIZADOR', descricao: 'Só consulta, não altera nada', permissoes: [] },
  ```

### 6.3 `src/dados/seed2.js` — `modulos` (opcional, para bater com APPS do CFG_SCHEMA)
O original vinha com `appBridge: true` e `appBackup: false`; o Neo, com mo4 Bridge `ativo: false` e mo5 Backup `ativo: true`. Para igualar: `mo4 ativo: true` e `mo5 ativo: false`.

### 6.4 `src/app/TelaRegistros.jsx` (não é meu) — exportar só o que está filtrado
O original exportava a Auditoria **filtrada** (`rows={eventos}`). No `ctx` das ações do dock (linha 157) só existe `todos`. Pedido: incluir `visiveis` no objeto passado em `cfg.dock.acao.onClick`. Por exemplo, na linha 299: `onClick: () => cfg.dock.acao.onClick({ ...ctx, visiveis })`. Depois disso, em Auditoria.jsx eu troco `todos` por `visiveis` e o subtítulo volta a ser "CSV da lista".

---

## 7. Pendências (não feitas por estarem fora do meu domínio)

1. Os `pode()` de `telas/equipe/regras.js` e `telas/financeiro/regras.js` olham só o **papel**. Eles ignoram `permissoes_extra` e `permissoes_bloq` do usuário, e o original (userCan) respeitava os dois. Sugestão para os donos: usar `usuarioPode(usuarioAtual(), code)` de `telas/sistema/Usuarios.jsx`. Hoje o "Permitir/Bloquear neste usuário" só vale nas telas que usam `euPosso`: Configurações, Auditoria, Usuários e Módulos.
2. Despesas usam `financeiro:aprovar`; o original usava `despesa:aprovar`. O mesmo vale para `fatura:emitir`, `fatura:cancelar`, `financeiro:estornar` e `atendimento:enviar`, que não são checados no Neo, por decisão do domínio financeiro/suporte. Se passarem a ser checados, é preciso acrescentá-los ao PERMISSOES em Usuarios.jsx.
3. Exportar a Auditoria filtrada depende do pedido 6.4.
4. O ModalTarefa (de outro domínio) pode usar `corDaEtiqueta` (exportada de Cadastros.jsx) para pintar as etiquetas com a cor do cadastro.
5. O auditor acusa 2 erros em `src/telas/suporte/lider.js` (localStorage), do domínio suporte.
