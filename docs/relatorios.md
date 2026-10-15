# Relatórios — controle total

---

## Relatórios do AstraBytes — controle total (agente astrabytes)

## Arquivos

| Arquivo | O que mudou |
|---|---|
| `src/telas/conhecimento/relatoriosBase.js` (novo) | Helpers em comum: datas (agora lê `dd/mm/aaaa hh:mm`, ISO, `Date` e ms), períodos, `duracaoLegivel` (com segundos), `dataHora`, `contarPor`, `barras`/`barrasDasLinhas` (gráfico), `diaArquivo`. |
| `src/telas/conhecimento/relatoriosAtendimento.js` (novo) | 9 relatórios de atendimento e mensagens. |
| `src/telas/conhecimento/relatoriosAcessos.js` (novo) | 14 relatórios de acessos e auditoria (inclui os 4 antigos, reescritos com os campos novos da sessão). |
| `src/telas/conhecimento/relatoriosEquipe.js` (novo) | 13 relatórios: chat, comunicados, avisos, reuniões, chamadas, tarefas, metas. |
| `src/telas/conhecimento/relatoriosCentral.js` | Agrega os arquivos novos. Reexporta os helpers (o `relatoriosOrcaone.js` importa `duracaoLegivel` daqui, continua funcionando). Contrato documentado. Resumo/gráfico em 8 relatórios antigos. Nomes de arquivo sem o prefixo `relatorio-` (`atendimentos`, `lancamentos`…). O antigo "Tempo de atendimento" saiu (substituído por "Primeira resposta e tempo até resolver"); "Histórico de conversas" virou "Todas as mensagens dos atendimentos" (mesma chave `conversas`). |
| `src/telas/conhecimento/GerarRelatorio.jsx` | Total de linhas na prévia, gráfico (NcBarras) na prévia, erro de um relatório vira mensagem (não derruba a tela), `pessoaObrigatoria`, `pessoaInicial` (vinda da rota), `pessoa(r)` pode devolver lista de ids, `linhas(ctx)`/`agregar(lista, ctx)` com `ctx = { extra, ini, fim }` (o filtro próprio passou a valer também nos relatórios locais), nome do arquivo com o período. |
| `src/app/pdfNeo.js` | Gráfico de barras em SVG (estilo Neo Classic: trilho porcelana, barra azul em degradê com brilho), cabeçalho com a marca repetido em toda folha (a página é uma tabela cujo `<thead>` é o cabeçalho), `thead` das tabelas repetido, linhas que não quebram no meio, títulos sem órfão, resumo/gráfico sem divisão, "Página X de Y", `<title>` = nome do arquivo (o "Salvar como PDF" já sugere o nome certo). Corrigido: o rodapé ia com `&amp;` (entidade HTML dentro de CSS) e `$&` no título quebrava o `replace`. |
| `src/app/exportar.js` | Continua com BOM + `;` + CRLF. Novo: célula que começa com `= + - @` (e não é número) ganha apóstrofo (proteção contra fórmula no Excel); `montarCsv`/`celulaCsv` exportados. |
| `src/telas/Relatorios.jsx` | Filtro de setor (inclui os "OrcaOne · …"), busca sem acento, rota direta `#/relatorios/<chave>`, `#/relatorios/<chave>+<id da pessoa>` (já escolhe a pessoa) e `#/relatorios/setor:<nome>`; fechar um relatório aberto pela rota volta para `#/relatorios`. Relatório com `pode()` falso some do catálogo. Mais coleções no `useDependencias`. Contagem do catálogo protegida contra relatório com defeito. |
| Atalhos (edição pequena) | Auditoria: botão "Gerar relatório…" (→ setor Acessos e auditoria). Conversas (menu ⋯): "Gerar relatório das mensagens…". Chamados (ações da ficha): "Relatório de prazos…". Chat do time (menu ⋯, só admin): "Gerar relatório do chat…". Equipe (ficha da pessoa, só admin): "Linha do tempo de acessos" (→ `relatorios/linha-do-tempo+<id>`). |

Permissão: os setores **Acessos e auditoria** e os relatórios do **chat** (`pode: possoVerAcessos`) só aparecem para quem tem `usuario:gerenciar` ou `dados:limpar_log` (sem usuário cadastrado = administrador, como no resto do app). Atendimento continua com a regra antiga (`relatorio:atendimento` / quem atende). Baixar continua exigindo `relatorio:exportar` e cada download fica na auditoria (agora com o nome do arquivo em `meta.arquivo`).

## Relatórios criados

### Atendimento (`relatoriosAtendimento.js`)
| Nome | Pergunta que responde | Fonte |
|---|---|---|
| Todas as mensagens dos atendimentos | Toda mensagem: quando, atendimento, cliente, canal, de quem (cliente / atendente / nota interna / robô), atendente, situação do envio (enviada, falhou + motivo, só no app, pelo celular) | `falas` + `chamados` |
| Quantas mensagens por dia e canal | Volume diário por canal, do cliente × nossas; dia de pico | `falas` |
| Primeira resposta e tempo até resolver | SLA por atendimento: chegou fora do expediente?, tempo até a 1ª resposta, prazo (Configurações → Suporte, padrão 2/8/24 h), dentro do prazo, tempo até resolver | `chamados`, `falas`, `expediente.js` (escala/horário) |
| Atendimentos reabertos | Quem reabriu, quando, situação atual | `auditoria` (acao `reabriu`) |
| Notas internas dos atendimentos | O que a equipe anotou (inclui transferências) | `falas` de `nota` |
| Respostas automáticas (robô e fora do horário) | O que o sistema respondeu sozinho: fora do expediente, triagem do robô, confirmação de opt-out; falhas | `falas` de `bot` + textos de `automacoes.js`/`expediente.js` |
| Contatos bloqueados | Números/e-mails bloqueados, quando, quem bloqueou, quantos atendimentos tinham | `settings.suporte.bloqueadosWa/bloqueadosEmail` + `auditoria` (seguranca/bloqueou) |
| Chamados enviados ao desenvolvimento | Triagem → tarefa: tipo, tarefa, etapa no quadro, situação do chamado, quando foi, concluída no dev | `chamados.tarefa_id` + `tarefas` + `auditoria` (triagem) |
| Atendimentos por categoria, sistema e urgência | Onde estão os problemas (filtro "Agrupar por?": categoria, sistema, urgência, departamento, canal, situação) | `chamados` |

### Acessos e auditoria (`relatoriosAcessos.js`)
| Nome | Pergunta | Fonte |
|---|---|---|
| O que uma pessoa fez, do entrar ao sair | Linha do tempo de UMA pessoa (obrigatório escolher), agrupada por sessão: entrou (aparelho · navegador · sistema), cada tela aberta com o tempo nela (par abriu/saiu), mudanças de dados com campos, parado/voltou, leituras, como saiu (botão, aba fechada, sem sinal, ainda conectado) | `sessoes` + `auditoria` |
| Entradas e saídas do sistema | Quem entrou, como saiu, pausas | `sessoes` + `auditoria` (auth) |
| Sessões (cada entrada, com duração e aparelho) | **Atualizado**: + telas, navegador, sistema, como terminou (`motivo_fim`) | `sessoes` |
| Acessos por usuário | **Atualizado**: + telas abertas, aparelhos usados; sessão sem sinal não conta como aberta | `sessoes` |
| Telas mais usadas e tempo em cada uma | Aberturas, pessoas, tempo total e médio por visita | `auditoria` nav (`duracao_ms`) |
| Aparelhos e navegadores usados | Computador/celular, navegador, sistema, quem usa | `sessoes` |
| Alterações de dados (criou, editou, apagou) | Cada mudança com campos (filtro "Em qual parte?") | `auditoria` dados |
| Alterações por pessoa e por parte do sistema | Ranking quem × onde | `auditoria` dados |
| Exportações e downloads | Quem baixou o quê, formato e filtros | `auditoria` exportacao |
| Mudanças de configuração, permissões e papéis | Configurações, usuários/papéis, módulos, cadastros, segurança | `auditoria` sistema/seguranca/dados(usuarios, papeis…) |
| Leituras (avisos lidos e atendimentos espiados) | O que foi lido sem mudar nada | `auditoria` leitura |
| Registro de atividade (tudo) | **Atualizado**: + tipo legível, tela, tempo, onde | `auditoria` |
| Quem está on-line agora | **Atualizado**: sessões com sinal nos últimos 3 min (antes usava o campo `online` do cadastro) | `sessoes` |

### Chat e comunicados (`relatoriosEquipe.js`)
| Nome | Pergunta | Fonte |
|---|---|---|
| Mensagens do chat por canal | Volume por canal; diretas somadas numa linha só | `chat_msgs` |
| Quem mais escreve no chat | Em canais, em diretas (só número), menções feitas/recebidas | `chat_msgs` + `mencionaA` (chat.js) |
| Menções no chat (@nome) | Quem chamou quem — só canais, diretas ficam de fora | `chat_msgs` |
| Conversas diretas (só a contagem) | Pares, quantas mensagens de cada lado, primeira/última — **sem texto** | `chat_msgs` dm:* |
| Comunicados e quem leu | Quem leu e quem ainda não leu cada comunicado | `comunicados.lido_por` |
| Avisos do sino: enviados e lidos | Avisos, categoria, prioridade, lido | `notificacoes` |

### Reuniões e chamadas
| Reuniões realizadas e canceladas | Organizador, participantes, duração, situação, decisões | `reunioes`, `decisoes` |
|---|---|---|
| Tempo de cada pessoa em reunião | Horas, canceladas, organizou, chamadas atendidas/perdidas | `reunioes`, `ligacoes` |
| Chamadas de vídeo: atendidas e perdidas | Quem chamou quem e no que deu ("tocando" há mais de 1 min = perdida) | `ligacoes` |

### Tarefas e metas
| Tarefas atrasadas | O que passou do prazo, com quem, quantos dias | `tarefas` |
|---|---|---|
| Tarefas concluídas por pessoa | Concluídas no período, no prazo × depois, pontos, tempo médio | `tarefas.concluida_em` |
| Tempo de entrega das tarefas (lead time) | Criada → concluída (lead) e iniciada → concluída (execução), no prazo | `tarefas` (`criada_em`, `iniciada_em`, `concluida_em`) |
| Metas e progresso | Cada resultado-chave: atual, alvo, %, progresso da meta (filtro de ciclo) | `metas` |

Todos os novos têm `resumo` (2–4 números) e quase todos `grafico` (barras no PDF e na prévia).

## Testes (Playwright, preview na 4192, build normal sem OrcaOne)
Script: `scratchpad/teste-rel-astra.mjs` (log `scratchpad/rel-astra.log`, resultado `scratchpad/rel-astra/rel-astra-resultado.json`).
1. Gera dados navegando por tarefas, conversas, chat, equipe, auditoria e reuniões (> 3 s em cada, para gravar o tempo na tela) e semeia o que a semente não tem (fala do robô com falha, nota, bloqueio, reabertura, triagem, ligações, sessões antigas "sem sinal"/"saiu", menção no chat, tarefas concluídas).
2. Atalhos: Auditoria → "Gerar relatório…"; Equipe → "Linha do tempo de acessos" (abre o relatório com a pessoa escolhida; fechar volta a `#/relatorios`); rota `#/relatorios/sla`; chave inexistente não quebra.
3. Central: setores novos no filtro (e os "OrcaOne · …" do outro agente), busca sem acento.
4. **Os 60 relatórios do AstraBytes**, um a um, abertos pela Central: período "Tudo" (pessoa escolhida quando obrigatória) → prévia sem erro de console → CSV baixado (download interceptado: BOM, `;`, nome `<arquivo>-ate-AAAA-MM-DD.csv`) → PDF (window.open interceptado: tabela-página com cabeçalho repetido, `counter(pages)`, logo, tabela de dados, SVG do gráfico quando há).
5. Nome com período: "Este mês" → `atendimentos-2026-10-01-a-2026-10-31.csv`.
Resultado: **TUDO OK · 60 relatórios** (nenhum sem linhas). PDFs de amostra impressos pelo Chromium (`scratchpad/rel-astra/*.pdf`): cabeçalho com a marca em cada folha, "Página 2 de 2" no rodapé, gráfico sem cortar.
Auditor Neo Classic: 0 erros, 0 avisos. Build: ok.

## O que ficou de fora / observações
- **SLA em horas corridas**, igual ao `sla()` de `chamado.js` (não desconta noite/fim de semana). O relatório mostra à parte se o atendimento chegou fora do expediente.
- Falas antigas da semente têm `em` 1..11 (não é data): uso a hora da fala no dia da abertura do chamado. Conversas de vários dias nessa condição podem sair com tempo errado; falas novas usam `em` real.
- `notificacoes` não guardam data (só "há 2 horas"): o relatório de avisos não filtra por período e não diz quem leu (o sino é um só no store).
- `comunicados.lido_por` não guarda quando cada um leu — o relatório diz quem leu, não quando.
- A auditoria guarda o **nome** de quem fez (`quem`), não o id: o filtro por pessoa casa pelo nome do cadastro (`idPorNome`). Renomear alguém separa o histórico. Sugestão para `store.js` (não é meu): gravar também `colaborador_id` em `registrar()`.
- Tela "reunioes" aparece com o id cru quando a rota não existe no catálogo (`nomeDaRota` devolve o id).
- Robô pausado (eco/teto) está na auditoria (`seguranca/pausou`), mas não entrou como linha do relatório de respostas automáticas.
- Os relatórios do OrcaOne não foram testados aqui (build sem OrcaOne); só conferi que os setores "OrcaOne · …" aparecem no filtro e que o `relatoriosOrcaone.js` continua importando `duracaoLegivel` de `relatoriosCentral.js`.

---

## Relatórios ao vivo do OrcaOne na Central — relatório do agente "orcaone"

## Arquivos
- `src/telas/conhecimento/relatoriosOrcaone.js` — `relatoriosOrcaone()` com **36 relatórios** (o catálogo).
- `src/telas/conhecimento/relatoriosOrcaoneLeitura.js` (novo) — costuras comuns: recorte de período (servidor + cliente),
  `listaDeContas` (paginada), nomes de contas por código (via `fichasDe`), opções de assinante, máscara de IP, navegador,
  `comContexto/ctxDe` (números do lote inteiro para o `resumo`).
- Teste: `scratchpad/teste-rel-orcaone.mjs`; mock novo `scratchpad/mockoo.d/relatorios.mjs` (só rotas novas + `/__rel`).
- Não editei relatoriosCentral.js, GerarRelatorio.jsx, Relatorios.jsx nem pdfNeo.js. Auditor Neo Classic: 0 erros. Build ok.

## Leituras reaproveitadas (importadas, não reescritas)
assinantesDados (`fichasDe`, `situacaoDaLinha`, `ehPro`, `suspensa`, `testeAtivo`, `diasAte`, `CONFERIR_TESTE`, `DIAS_SEM_USO`,
`rotuloAcao/rotuloEntidade`), CrescimentoDados (`carregarCrescimentoBase/Periodo`, `carregarEmailsLog`), SegurancaDados
(`carregarRegistro`, `carregarSaudeAuditoria`, `carregarAcessos`, `resumoRegistro`, `refCurto`, `nomeCampo`, `ACAO_*`, `QUEM_FEZ`),
orcaoneNegocio (`carregarReceita`, `carregarLgpd`, `carregarAvisos`, `calcularNps`, `prazoLgpd`). Onde a leitura da casa tinha
janela fixa (NPS 90 dias, incidentes 30, monitoramento 24 h) usei a tabela direto com o período no servidor.

## Catálogo (setor · nome — pergunta — fonte)
**OrcaOne · Assinantes e contas**
- Contas criadas no período — quem se cadastrou e já usou? — `get_admin_users_list` (p_date_from/to no servidor, até 3000).
- Assinantes por plano e situação (extra: situação) — quantos pagam / em teste / grátis / suspensos? — lista + fichas.
- Testes grátis que acabam no período — quem sai do teste? — fichas (`trial_ends_at`) das 60 grátis mais novas.
- Contas sem uso há 30 dias ou mais — quem parou? — lista (`last_activity_at`).
- Alertas de risco de cancelamento — `churn_alerts` (detected_at no servidor).

**OrcaOne · Dinheiro**
- Assinaturas: situação e renovação (extra: situação Stripe) — `get_admin_subscriptions` (super admin).
- Cancelamentos no período — `subscription_events` (canceled / to_status canceled / cancel_at_period_end).
- Cobranças que falharam — `saas_invoices` status payment_failed. · Faturas pagas — `saas_invoices` paid (paid_at).
- Receita do OrcaOne mês a mês — `carregarReceita` (série 12 meses, MRR medido/estimado no resumo).
- Quanto os assinantes movimentam (GMV) — `user_ltv_base` (top 500) + `get_admin_gmv_resumo` (sem período: é acumulado).

**OrcaOne · Suporte**
- Chamados abertos no período / resolvidos no período — `get_admin_support_tickets` (até 1000) + `support_messages`
  (1ª resposta = 1ª mensagem `admin`; resolver = created_at→resolved_at), duração com `duracaoLegivel`.
- Chamados por categoria, prioridade e situação — agregado com médias de tempo.
- Mensagens de suporte no período — `support_messages` (created_at no servidor).

**OrcaOne · Uso e atividade**
- O que um assinante fez (linha do tempo) (extra obrigatório: assinante) — `admin_user_audit_filtered` (p_from/p_to no
  servidor); sem a área conformidade cai para `get_user_activities` (suporte). Colunas: quando, quem fez (ator), área, ação,
  registro, campos mudados, origem, resultado, IP mascarado. **LGPD**: `summary` de entidade com cliente final (quote, client,
  payment, receipt, order, appointment) nunca aparece — vale o código curto (O-9F8E); abrir chama `log_admin_audit_access`
  ("quem consultou"), como o painel do OrcaOne.
- Quem usou o app no período — lista (`last_activity_at`). · Funil de ativação — `admin_activation_funnel(p_days)`.
- Volume de negócio — `admin_business_volume(p_days)`. (Essas duas RPCs contam "últimos N dias até hoje": N = início do período.)
- Retenção por mês de entrada — coortes + `admin_retention_stats`. · Uso por ramo — `admin_industry_breakdown`.
- Movimento diário no app — `get_system_api_stats.daily_activity`.

**OrcaOne · Auditoria e segurança**
- O que os admins fizeram — `get_admin_audit_logs` (sem data na RPC: recorte no cliente, até 2000).
- Quem consultou a auditoria de quem — `admin_access_history`. · Saúde da auditoria e rotinas de retenção —
  `get_admin_audit_health` + `admin_retention_jobs_status`.
- Tentativas de login — tabela `login_attempts` (RLS de admin; IP mascarado). · Entradas da equipe na conta de assinantes —
  `impersonation_sessions` (só leitura; duração, motivo, ações registradas).

**OrcaOne · Comunicação** — E-mails enviados (extra: situação; `get_admin_email_log`, máx. 200 da RPC) · Endereços bloqueados
(`get_admin_email_suppressed`) · Avisos publicados no app (`announcements`) · Respostas do NPS (`nps_responses`, NPS por
`calcularNps`).

**OrcaOne · Sistema** — Pedidos LGPD (prazo de 15 dias, vencidos) · Incidentes (`system_incidents`) · Testes automáticos
(`synthetic_monitoring`) · Alertas do monitoramento (`synthetic_monitoring_alerts`) · Recursos ligados e desligados (`feature_flags`).

Todos têm colunas legíveis (dd/mm/aaaa hh:mm, R$, durações) e `resumo` com 2–4 números. Erros de permissão/função
inexistente passam por `erroOO` e aparecem na prévia.

## Teste (Playwright, mock 18071, preview 4191) — TUDO OK
- Login em #/cfg-integracoes → #/relatorios: a Central lista os 36 relatórios OrcaOne; cada um aberto pela Central, período
  "Tudo", prévia com linhas e números, "Baixar PDF" abre a janela (window.open interceptado). Sem erro de console.
- Linha do tempo: não mostra "Maria Souza"/"José Lima" (summary com cliente), mostra O-9F8E, ator "Suporte (dentro da conta)"
  e "Cliente (link público)", e registra `log_admin_audit_access`.
- Sem permissão (`/__rel negar`): impersonação mostra 'Sua conta do OrcaOne não tem acesso à área "super admin".'; linha do
  tempo sem conformidade cai para as atividades.
- Período "Hoje" exclui cancelamentos de dias atrás; chamado resolvido mostra 1ª resposta 30 min e resolver 5 h 00 min.

## Ficou de fora / observações
- Não há RPC/tabela de "cobrança" por assinante além de `saas_invoices`; dunning detalhado (tentativas do Stripe) não existe no banco.
- "Em teste" depende da ficha de cada conta (a lista não traz `trial_ends_at`): conferido nas 60 grátis mais novas (aviso no filtro).
- `get_admin_email_log` devolve no máximo 200 envios e não filtra data — períodos longos ficam incompletos (aviso no filtro).
- Funil/volume do OrcaOne não aceitam data final: contam até hoje.
- Para o outro agente: na prévia (GerarRelatorio) os cartões de número ficam empilhados em coluna dentro do modal; e
  `notaPdf` substitui a linha "Gerado em … por …" do pdfNeo (usei `notaPdf` em 7 relatórios para dizer fonte/LGPD) — talvez
  valha o pdfNeo mostrar as duas.
