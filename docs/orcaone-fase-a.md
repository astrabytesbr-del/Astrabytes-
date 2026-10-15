# OrcaOne no AstraBytes — fase A


---

## OrcaOne › Assinantes — relatório (fase A)

## Arquivos
- `src/telas/orcaone/Assinantes.jsx`: a tela (lista + filtros + métricas + lote + dock "Nova conta"). Substituiu o stub.
- `src/telas/orcaone/AssinantesFicha.jsx`: a ficha da conta (NcSplit, lado direito) com as ações e as abas Resumo, Notas internas e Atividades.
- `src/telas/orcaone/assinantesDados.js`: leituras e escritas (RPC/edge), regras de filtro e rótulos.
- Teste: `scratchpad/mockoo.d/assinantes.mjs`, `scratchpad/assinantes-proxy.mjs`, `scratchpad/teste-assinantes.mjs` (+ `as-movel.mjs`, que tira as capturas do celular).

## O que a tela faz
- **Lista** (NcSplit/NcList/NcRow), 20 por página com NcPaginacao. Busca por empresa ou e-mail (espera 450 ms depois da última tecla), filtro de **plano** (Todos / Grátis / Pro) e de **situação** (Em teste / Pagante / Grátis / Suspenso / Sem uso há 30 dias). Cada linha mostra empresa, e-mail, "desde", número de orçamentos e a etiqueta de situação. Enquanto a lista nova carrega, a anterior continua na tela.
- **4 métricas** (todas vêm de `get_admin_users_count`): Assinantes, Pagantes (Pro), Grátis (inclui quem está em teste), Novos em 30 dias.
- **Ficha ao lado:**
  - **Resumo:** dados (e-mail, telefone, ramo, vitrine, cliente desde, cadastro inicial); plano e assinatura (plano, situação, vencimento ou "acaba em", id da assinatura no Stripe); teste grátis (+7, +14, encerrar); uso (consumo do mês com barra no plano grátis, orçamentos, aprovados, recusados, conversão, valor orçado e aprovado, clientes, recibos, itens da biblioteca, último orçamento, último uso). Etiquetas: Pro/Grátis, Em teste, Suspensa, Cancelamento agendado, Admin.
  - **Notas internas:** lista com as fixadas no topo, autor e data. Dá para escrever uma nota nova (com a opção de fixar) e para fixar ou desafixar uma nota.
  - **Atividades:** as últimas 15, com "Mostrar mais" de 15 em 15 e o total ("15 de 20"). Atividade com erro ganha a etiqueta "Deu erro".
- **Ações da ficha:** um botão "Mandar e-mail" e o menu de três pontos (NcMore). Todas passam por `acaoOO`.
  - Mudar o plano: **motivo** + confirmação.
  - +7, +14 e +30 dias de teste: direto, como faz o painel do OrcaOne.
  - Encerrar o teste: confirmação.
  - Link para trocar a senha: confirmação.
  - Trocar o e-mail de acesso: **motivo** + confirmação.
  - Cancelar a assinatura: **motivo** + escolher "ao fim do período" ou "agora". Só aparece quando há assinatura no Stripe ativa e sem cancelamento já agendado, igual ao painel.
  - Suspender: **motivo**, que também vai como `reason` para a edge. Reativar: confirmação.
  - Atualizar a ficha.
- **Em lote:** o menu da lista tem "Selecionar várias contas" (mesmo padrão da Caixa de e-mail). Com contas marcadas aparece a barra NcAcoesEmMassa com "Mandar e-mail", que envia um por conta, em sequência, como o painel faz. No fim avisa quantos foram e quantos o OrcaOne recusou.
- **Dock:** contexto "N assinantes · N pagantes · N no grátis" e a ação **Nova conta**. Os campos são os do painel do OrcaOne (AdminAreaManager): nome, e-mail, super admin, nível por área (sem acesso / ver / gerir), capacidades. Somei um **motivo**. A senha temporária aparece uma vez, com o botão "Copiar senha", e não é guardada.
- **Auditoria do AstraBytes:** cada ação deixa uma linha "OrcaOne: …" com o **nome da empresa** e o motivo, sem e-mail, telefone ou senha. O teste confere isso.
- Estados: desconectado, erro de permissão e carregando passam por `EstadoOrcaone`. Na ficha, as notas e as atividades mostram o próprio erro sem derrubar a tela.

## RPCs e funções usadas (assinatura da última migração)
| Uso | Chamada | Área/checagem no OrcaOne |
|---|---|---|
| Lista | `get_admin_users_list(p_limit int, p_offset int, p_search text, p_plan_filter text, p_date_from timestamptz, p_date_to timestamptz)` → user_id, email, business_name, phone, industry, plan_type, subscription_status, onboarding_completed, created_at, quotes_count, clients_count, last_activity_at (`20260721000013`) | `assert_admin_area('suporte')` |
| Contagem e métricas | `get_admin_users_count(p_search, p_plan_filter, p_date_from, p_date_to)` → bigint (`20260721000013`) | suporte |
| Ficha | `get_admin_user_details(p_user_id)` através de `fichaDaConta` (`20260922000003`) | — |
| Notas: ler | `get_user_notes(p_user_id uuid)` → id, user_id, admin_id, admin_email, note, is_pinned, created_at (`20260102010202`) | `has_role admin` |
| Notas: gravar e fixar | `insert` / `update` em `user_notes {user_id, admin_id, note, is_pinned}`, igual ao `useUserNotes`. Vale pela RLS "Admins can manage user notes" | `has_role admin` |
| Atividades | `get_user_activities(p_limit, p_offset, p_user_id, p_email_search, p_entity, p_action, p_status, p_date_from, p_date_to)` e `count_user_activities(mesmos filtros sem limit/offset)` (`20260721000014`) | suporte |
| Troca de senha | `admin_get_password_reset_info(p_user_id)` → `{email}` (grava em admin_audit_logs) + `auth.resetPasswordForEmail(email)`, igual ao painel | `has_role admin` |
| Plano | `admin_update_user_plan(p_user_id, p_plan_type 'free'\|'pro')` via `mudarPlano` | `has_role admin` |
| Teste | `admin_set_trial_ends_at(p_user_id, p_nova_data)` via `ajustarTrial` (no máximo 90 dias) | suporte |
| Suspender e reativar | edge `admin-suspend-user {user_id, suspend, reason}` via `suspenderConta` | edge |
| E-mail | edge `admin-send-user-email {user_id, subject, message}` via `enviarEmailConta` | edge |
| Trocar e-mail | edge `admin-update-user-email {user_id, new_email}` | edge (has_role admin) |
| Cancelar assinatura | edge `admin-cancel-subscription {user_id, mode: 'at_period_end'\|'immediate'}` | edge (has_role admin) |
| Nova conta | edge `admin-create-user {email, name, super, grants:[{area,level}], capabilities:[]}` → `{user_id, reused_existing, temp_password}` | edge (só super admin) |

As funções de `orcaone.js` reaproveitadas: `fichaDaConta`, `ajustarTrial`, `mudarPlano`, `suspenderConta`, `enviarEmailConta`, `exigirSessao`, `clienteOrcaone`.

`get_admin_users()` e `admin_search_users(p_termo)` **não** entraram:
- `get_admin_users()` lista só os **admins** (user_roles).
- `admin_search_users(p_termo)` exige a área **conformidade**, devolve no máximo 20 contas e não traz plano.

## Decisões e o que ficou de fora
1. **"Nova conta" cria conta da EQUIPE (admin), não assinante.** A edge `admin-create-user` recusa um pedido sem super admin, sem área e sem capacidade. No painel do OrcaOne ela só aparece em "Controle de acesso" (AdminAreaManager). Não existe no OrcaOne um jeito de criar assinante: ele se cadastra sozinho no app. Fiz a ação como foi pedida, com título e descrição que dizem isso claramente. **Recomendo** levar essa ação para a tela "Admins e auditoria" (orcaone-seguranca), que é onde o painel a coloca, e deixar no dock de Assinantes uma ação do dia a dia ("Mandar e-mail" ou "Atualizar"). Hoje as duas telas podem acabar com o mesmo formulário.
2. **Em lote:** o painel faz em lote o envio de e-mail, a troca de senha e suspender/reativar. Entrou **só o e-mail**, que foi o pedido.
   - **"Estender teste em lote" ficou de fora** porque o painel do OrcaOne não tem essa ação.
   - Suspender em lote também ficou de fora: é ação sensível e em massa, e precisaria de motivo por conta.
3. **Filtro de situação.** A RPC da lista só filtra por plano.
   - "Pagante" é feito no servidor (plano pro).
   - "Suspenso", "Sem uso", "Em teste" e "Grátis" são filtrados aqui, sobre as 500 contas mais novas (uma chamada só).
   - Para "Em teste" e "Grátis" é preciso a **ficha** de cada conta, porque a lista não traz `trial_ends_at`. Por isso a tela confere só as 60 contas grátis mais novas e diz isso numa NcNote quando corta.
   - A etiqueta "Em teste" de cada linha vem da ficha das contas grátis visíveis: até 20 chamadas, 6 de cada vez, com o cache de 60 s do `fichaDaConta`.
   - "Sem uso" quer dizer que o último orçamento (`last_activity_at` da lista, que é o MAX(quotes.created_at)) tem mais de 30 dias ou não existe.
4. **Ficaram de fora:**
   - Impersonação: regra do brief.
   - Exportar dados LGPD (`export-user-data`): é da tela LGPD/conformidade.
   - Promover ou remover admin: é da tela Segurança.
   - Apagar nota: o painel apaga, mas não foi pedido e é destrutivo.
   - Linha do tempo de auditoria do titular (`admin_user_audit_timeline`, área conformidade, registra quem consultou): é da tela de auditoria.
   - Filtro por data de cadastro: não foi pedido. A RPC aceita, então dá para somar depois.
5. **Troca de senha:** sem `redirectTo`, o link usa a Site URL configurada no Supabase do OrcaOne. Se existir `VITE_ORCAONE_APP_URL`, a tela manda `redirectTo=<url>/update-password`. O caminho é suposto: a página `getPublicUpdatePasswordUrl` do OrcaOne não está no `oo-src`.

## Mock e teste
- O `mockoo.mjs` base responde **antes** das extensões por `get_admin_users_list`, e só com `{user_id,email}` (é a rota do `contaPorEmail`; com `p_search` nulo ela devolve uma lista vazia). Não editei o mockoo.mjs e o código da tela continua chamando a RPC **real** (`get_admin_users_list`). Para testar, subi um **proxy** (`assinantes-proxy.mjs`, porta 18061 → mock em 18062) que troca só essa rota por `__assinantes_lista`, servida pelo meu `mockoo.d/assinantes.mjs` no formato real da RPC. O retorno rico também traz user_id/email, então o `contaPorEmail` funciona pelos dois caminhos. O teste confere que a rota base continua intacta.
- `mockoo.d/assinantes.mjs` responde:
  - `get_admin_users_count`, `get_user_notes`, `user_notes` (POST/PATCH), `get_user_activities` e `count_user_activities`;
  - `admin_get_password_reset_info` e `/auth/v1/recover`;
  - as edges `admin-update-user-email` e `admin-create-user`;
  - a edge `admin-cancel-subscription` **só para `u9`**, porque o `dinheiro.mjs` responde pelas outras contas e o meu arquivo carrega antes do dele;
  - o interruptor `/__assinantes_negar`, que simula falta de permissão.
- A conta paga de teste `u9` (Casa Forte) entra em `contas` só quando a rota de teste `__assinantes_lista` é chamada, para não mexer no estado dos outros domínios. Todas as ações vão para `log.acoes`.
- **Resultado:** `teste-assinantes.mjs` deu **44/44 OK**, com o console limpo. O teste cobre:
  - lista e métricas;
  - os filtros e a busca;
  - ficha, notas, atividades e "Mostrar mais";
  - +7 dias de teste, mudar plano com motivo obrigatório, suspender e reativar;
  - link de senha, e-mail individual, troca de e-mail com motivo, cancelar assinatura;
  - e-mail em lote, nova conta com senha temporária;
  - a linha na Auditoria sem PII, `contaPorEmail` intacto, e a frase de erro sem permissão.
- Capturas em `scratchpad/shots-assinantes/`: tela larga e celular, lista e ficha.
- Build normal (`dist-assinantes-ok`) passou e o auditor terminou com **0 erros e 0 avisos**.

## Pedidos para arquivos compartilhados
1. **`orcaoneAdmin.js` / `useConsultaOO`: o `invalidarOO` não relê.** O efeito depende só de `[chave, conexao, ativo]`. Depois de `invalidarOO(prefixo)` (inclusive o `invalidar` do `acaoOO`) o cache é apagado, `valor` vira `null` e ninguém volta a ler: a tela fica presa em "Lendo…" até mudar de chave. Por isso não usei `invalidar`: chamo `recarregar()` das consultas visíveis depois de cada ação. Sugestão: incluir `versao` (ou um "existe no cache") nas dependências do efeito, ou fazer o `invalidarOO` reler as chaves que estão montadas.
2. **`ContaOrcaone.jsx` / `registrarAcao`:** grava `— ${ficha.email}` na Auditoria do AstraBytes, o que contraria a regra 2 do brief (sem PII de assinante no store). Trocar por `business_name`.
3. **OrcaOne (pedido para o banco):** incluir `trial_ends_at` (e `is_suspended`) no retorno de `get_admin_users_list`, e um `p_situacao` na RPC e no count. Com isso os filtros "Em teste" e "Grátis" deixam de depender da ficha de cada conta e do recorte de 60.
4. **Opcional:** `VITE_ORCAONE_APP_URL` no `.env.example`, para o link de troca de senha cair direto na página de nova senha do OrcaOne.
5. **Mover o "Nova conta" (admin) para a tela Segurança** (ver decisão 1).

---

## OrcaOne — domínio "dinheiro" (Receita e pagamentos)

Arquivo: `src/telas/orcaone/Receita.jsx` (rota `orcaone-receita`, título "Receita e pagamentos").

## O que a tela faz
Três abas (NcTabs na barra do painel), uma ação no dock (Atualizar, que relê a aba aberta).

1. **Visão geral** — o que já existia, preservado: `useDadoOrcaone('receita', carregarReceita)`, 4 métricas
   (Receita mensal (MRR), Pagantes, Cancelaram no mês, Cobranças com falha), gráfico "Recebido mês a mês",
   seção caixa/metas (lançamento no caixa continua no `orcaoneNegocio.js`, não mexido). Novo: quando há
   cobrança com falha, uma nota com atalho "Ver atrasadas" (abre Assinaturas já filtrada).
2. **Assinaturas** — lista ao vivo (`useConsultaOO`, cache `dinheiro-assinaturas-<filtro>`), chips
   Ativas / Em teste / Atrasadas ou falharam / Canceladas / Todas. NcSplit: lista à esquerda, ficha à direita
   (situação, plano, e-mail, período pago até, desde, se cobra pelo Stripe). Ações: **Ver assinante**
   → `#/orcaone-assinantes/<user_id>`; **Cancelar assinatura** (só se houver `stripe_subscription_id` e não
   estiver cancelada) → NcModal com "Quando acaba?" (fim do período pago | agora), **motivo obrigatório**
   (≥5 caracteres, botão travado até lá) e confirmação "Sim, cancelar assinatura". Passa por `acaoOO`
   (linha na Auditoria do AstraBytes com nome, modo e motivo). Sem Stripe: mostra "plano dado à mão — mude em Assinantes".
3. **Pagamentos** — duas leituras independentes (`Promise.allSettled`: sem acesso a uma não apaga a outra):
   - Conferência dos recebimentos (`admin_payment_financial_health_check`): Tudo certo / N problema(s),
     data, parcelas órfãs, clientes duplicados e a lista só das verificações que falharam.
   - Volume que os assinantes movimentam (`get_admin_gmv_resumo`): total, contas que já receberam (x de y, %),
     média por conta que recebe, contas valiosas em risco — com o aviso "não é receita do OrcaOne".
   - Nota explicando por que não há lançar/estornar pagamento manual (ver abaixo).

Métricas: 4 só na Visão geral; as outras abas usam NcKv/NcTag. Nada de PII vai ao store (só a linha de
auditoria com o nome do negócio, como as outras telas fazem).

## RPCs / funções (última migração que define)
- `get_admin_subscriptions(p_limit int=50, p_offset int=0, p_plan_filter text=null, p_status_filter text=null)`
  → table(user_id, email, business_name, plan_type, status, stripe_subscription_id, current_period_end, created_at);
  exige `has_role admin` (20260527193000). Aceita UM status: o filtro "Atrasadas ou falharam" faz 4 leituras em
  paralelo (past_due, unpaid, incomplete, incomplete_expired) e junta. Limite 200 por leitura, com aviso se encher.
- Edge `admin-cancel-subscription` body `{ user_id, mode: 'at_period_end'|'immediate' }` → `{ success, mode, stripe_status, cancel_at_period_end }`;
  exige admin; erro 404 "Usuário não possui assinatura Stripe ativa". Grava `activities` + `admin_audit_logs` no OrcaOne.
  A tela também manda `reason` — **a edge hoje ignora**; o motivo fica só na Auditoria do AstraBytes.
- `admin_payment_financial_health_check()` → jsonb `{ ok, checkedAt, checks[{key,label,ok,detail}], anomalies[], duplicateClients[] }`;
  `assert_admin()` (20260724000008).
- `get_admin_gmv_resumo()` → json `{ contas, pagantes, gmv_total, gmv_medio_por_conta, gmv_medio_por_pagante, taxa_pagantes, em_risco }`;
  `pode_ler_analytics_admin()` (área financeiro/crescimento) (20260915000001).
- Mantidas: `get_admin_saas_revenue(p_meses)` e `get_admin_revenue_metrics()` via `carregarReceita`.

## O que ficou de fora e por quê
- **register_manual_payment / refund_manual_payment: NÃO implementados.** Pelas migrações
  (20260728000008 e 20260729000001) as duas são do próprio assinante: `register` recusa com
  "Pagamento não pertence ao usuário autenticado" quando `owner <> auth.uid()`, e `refund` só acha registro
  com `user_id = auth.uid()`. São os recebimentos dos clientes DO assinante (orçamento, agenda, OS, pedido),
  não pagamento da assinatura do OrcaOne. Chamar do admin falha sempre. Também não existe RPC/edge de admin para
  registrar pagamento manual de assinatura (procurei em migrations e functions). A aba explica isso numa nota.
  Se o desejo é "assinante pagou por Pix, liberar o plano", o caminho existente é mudar o plano em Assinantes
  (`admin_update_user_plan`); um pagamento manual de assinatura de verdade exigiria RPC nova no OrcaOne
  (ex.: gravar em `saas_invoices` com origem manual) — decisão do dono.
- LTVDashboard: é sobre o GMV/LTV dos assinantes; usei só o resumo agregado (`get_admin_gmv_resumo`).
  As views de distribuição/coortes ficam para Crescimento, se for o caso.
- Filtro por plano (Grátis/Pro) do painel original: omitido para manter a tela simples (o plano aparece em cada linha).
- Os `detail` das verificações de saúde vêm crus do banco (ex.: "payment_record pendente/baixavel").

## Mock (`scratchpad/mockoo.d/dinheiro.mjs`)
get_admin_subscriptions (u1 ativa com Stripe, u2 em teste com Stripe, u3 atrasada sem Stripe; filtros de status/plano/paginação),
admin-cancel-subscription (404 sem Stripe; immediate → canceled/free e reflete em `contas`), health check (1 falha, 2 anomalias),
gmv_resumo; `/__dinheiro_negar` faz o GMV responder "Access denied"; `/__dinheiro_log` devolve estado + log.acoes.

## Teste (`scratchpad/teste-dinheiro.mjs`, mock 18062, preview 4182) — 19/19 OK, 0 erros de console
desconectado; título; 4 métricas; atalho de falhas; filtros Ativas/Em teste/Atrasadas/Todas; sem Stripe não oferece cancelar;
confirmar travado sem motivo; cancelamento chega na edge com user_id/mode/reason; lista relida mostra "Cancelada";
linha na Auditoria; Ver assinante → `#/orcaone-assinantes/u1`; saúde (resultado + falha listada); GMV; GMV sem permissão mostra
a frase do erroOO e a saúde continua; celular 390px sem rolagem lateral. Prints em `scratchpad/shots-dinheiro/`.
Build final (`dist-dinheiro-ok`) sem erro; auditor Neo Classic: 0 erros, 0 avisos.

## Pedidos para arquivos compartilhados
- `orcaoneAdmin.js` / `useConsultaOO`: `invalidarOO(prefixo)` apaga o cache e avisa, mas o efeito do hook só roda quando
  `chave/conexao/ativo` mudam — a tela que está aberta fica em "Lendo o OrcaOne…" para sempre. Contornei chamando
  `recarregar()` depois do `acaoOO`. Sugestão: no hook, reler quando `item` sumir do cache estando ativo
  (ex.: incluir `!cache.has(chave)`/versão nas dependências do efeito). Afeta todas as telas que usam `invalidar`.
- OrcaOne (fora do AstraBytes): `admin-cancel-subscription` poderia gravar `body.reason` em `admin_audit_logs.metadata`.

---

## Fase A — domínio "crescimento" (Crescimento + E-mails)

## Arquivos
- `src/telas/orcaone/Crescimento.jsx` (substitui o stub) — rota `orcaone-crescimento`
- `src/telas/orcaone/Emails.jsx` (substitui o stub) — rota `orcaone-emails`
- `src/telas/orcaone/CrescimentoDados.js` (novo) — carregadores das duas telas (só leitura, via `rpcOO`/`tabelaOO`)
- Mock: `scratchpad/mockoo.d/crescimento.mjs`; teste: `scratchpad/teste-crescimento.mjs`

## Crescimento — o que a tela faz
Painel com 4 abas (cada uma com no máximo 4 métricas) e período 7/30/90 dias nas abas que dependem dele.
- **Visão geral**: assinantes (+novos no mês, variação), ativos em 30 dias (% da base), orçamentos no mês (vs. mês passado),
  taxa de aprovação; gráficos `NcBarras` de contas novas e de orçamentos por semana (8 semanas); volume de negócio do
  período (criados, enviados, aprovados/recusados, pagos, valor aprovado/pago); GMV agregado (dinheiro que os assinantes
  receberam — dito que não é receita do OrcaOne). MRR ficou de fora de propósito: é da tela Receita.
- **Funil**: `NcFunil` das contas criadas no período (Criou conta → Completou cadastro → Criou orçamento → Enviou ao cliente),
  métricas de topo, conversão final e "maior perda" entre etapas; saúde da base (cadastro concluído, catálogo, logo, com `NcProgress`).
- **Retenção**: ativos 7d/30d, usaram uma vez só, nunca usaram; tabela de coortes mensais (mês de entrada × % ativo no 1º mês,
  +1, +2, +3, +6 meses — soma os modos de uso); placar dos alertas de risco de cancelamento (90 dias: total, voltaram a usar,
  em aberto). Alertas individuais NÃO aparecem (já viram tarefa).
- **Ramos**: ramos declarados, maior ramo, sem ramo informado; lista por ramo com contas, ativos em 30 dias e etiqueta
  "Pouco uso" (≥5 contas e <20% ativas).
- Cada bloco carrega sozinho: função ausente ou área negada mostra a frase do `erroOO` só naquele bloco; se tudo falha,
  `EstadoOrcaone` mostra o erro. Dock: uma ação ("Atualizar").

### RPCs/tabelas usadas (assinaturas conferidas na última migração)
| Chamada | Assinatura | Porteiro |
|---|---|---|
| `get_admin_dashboard_stats()` | → json (total_users, active_users_30d, quotes_this/last_month, approved_quotes_this_month, conversion_rate, new_users_this/last_month, total_quotes, total_clients, mrr*) — 20260910000002 | `has_role admin` (super admin) |
| `admin_activation_funnel(p_days int=30)` | → table(etapa text, ordem int, total bigint) — 20260721000011 | `assert_admin_area('crescimento')` |
| `admin_retention_stats()` | → table(ativos_7d, ativos_30d, total_contas, usou_uma_vez_so, nunca_usou) | crescimento |
| `admin_business_volume(p_days int=30)` | → table(criados, enviados, aprovados, recusados, pagos, valor_aprovado numeric, valor_pago numeric, taxa_conversao numeric) | crescimento |
| `admin_base_health()` | → table(total_contas, novas_7d, novas_30d, onboarding_ok, com_logo, com_catalogo) | crescimento |
| `admin_industry_breakdown()` | → table(profissao text, contas, ativos_30d) | crescimento |
| `get_admin_gmv_resumo()` | → json(contas, pagantes, gmv_total, gmv_medio_por_pagante, taxa_pagantes, …) — 20260915000001 | `pode_ler_analytics_admin()` (financeiro ou crescimento) |
| `cohort_retention_monthly` (view) | select cohort_month, primary_mode, month_number, users_in_cohort, active_users (últimos 6 meses, month_number ≤ 6) | invólucro 20260914000001 |
| `churn_alerts` (tabela) | select status where detected_at ≥ 90 dias — só contagem | RLS admin (mesma do ChurnTab) |
| `profiles`, `quotes` | `select('id',{count:'exact',head:true})` por semana (16 HEADs; quotes com `deleted_at is null`) — só contagem, nenhuma linha | RLS admin (mesmo que DashboardTab) |

## E-mails — o que a tela faz
- Aviso de silêncio no topo quando o último envio com sucesso tem mais de 12 h (ou nunca houve) — explica o caso RESEND_FROM_EMAIL.
- Métricas: enviados 24 h (7 d), falhas 24 h (7 d), "desistiu de enviar" (DLQ total), endereços bloqueados.
- Aba **Envios**: filtro de situação (Tudo/Falharam/Devolvidos/Desistiu/Enviados → `p_status` no banco, 200 mais recentes) +
  busca local por tipo, domínio ou erro. Endereço vem mascarado do OrcaOne.
- Aba **Endereços bloqueados**: lista com motivo (devolveu / marcou como spam / pediu para não receber) + busca.
- Dock: "Atualizar".

| Chamada | Assinatura (20260922000002) | Porteiro |
|---|---|---|
| `get_admin_email_health()` | → jsonb(enviados_24h, falhados_24h, dlq_24h, suprimidos_24h, enviados_7d, falhados_7d, dlq_total, ultimo_envio_ok, total_suprimidos) | `has_admin_area(...,'manutencao')` |
| `get_admin_email_log(p_status text=null, p_limit int=50)` | → table(id, template_name, recipient_email (mascarado sem reveal_data), status, error_message, created_at); limite máx. 200 | manutencao |
| `get_admin_email_suppressed(p_limit int=50)` | → table(id, email (mascarado), reason, created_at) | manutencao |

## Ficou de fora e por quê
- **Retirar endereço da supressão**: não existe RPC nem edge function para isso; `suppressed_emails` é append-only de propósito
  (migração 20260526191313: "no DELETE or UPDATE policies to prevent bypassing suppression"). A tela explica que isso fica no
  OrcaOne. Se quiser: pedir ao OrcaOne uma RPC `admin_unsuppress_email(p_id uuid, p_motivo text)` com
  `has_admin_area('manutencao')`, auditoria, e recusando `reason='complaint'`; aí entra um botão com motivo em `NcModal` + `acaoOO`.
- Nenhuma escrita nestas telas (só leitura), então não há `acaoOO`.
- Funil por modo de uso, tempo entre etapas e LTV por assinante (FunnelChart/LTVDashboard): listas por pessoa ou detalhe
  técnico demais; a tela mostra só o agregado. Alertas individuais de churn: já viram tarefa.

## Mock (`mockoo.d/crescimento.mjs`)
Responde todas as RPCs acima, as contagens HEAD de `profiles`/`quotes` (Content-Range), `cohort_retention_monthly`
(7 meses × 2 modos) e as 3 RPCs de e-mail (filtro por `p_status`). `churn_alerts` já vem do mock base. Controle
`POST /__cresc {negarGeral, semFuncaoRamos, negarEmail, silencio}` simula negação de área, função ausente e silêncio de envio.
Ações de leitura registradas em `log.acoes` (funil com p_days, filtros de contagem, filtro do log).

## Teste (`node teste-crescimento.mjs <scratchpad>`, mock 18063, preview 4183)
33/33 OK, 0 erros de console: estado desconectado; 4 métricas por aba; gráficos; volume e GMV; funil e "maior perda";
troca de período relê com `p_days=90`; contagem ignora excluídos; coortes (7 linhas); placar de risco; ramos com "Pouco uso";
função ausente e área negada viram frase só no bloco afetado (resto de pé); e-mails: busca por domínio, filtro DLQ vai para a
RPC, bloqueados com motivo, aviso de silêncio, sem área manutenção → frase do erroOO; celular 390 px sem rolagem horizontal;
nada do OrcaOne no localStorage. Build normal (`dist-crescimento-ok`) OK; auditor: 0 erros, 0 avisos.

## Pedidos para arquivos compartilhados
- `src/neo/NcTable.jsx`/CSS: com `ordenavel:false` o cabeçalho de coluna `tipo:'numero'` fica alinhado à esquerda enquanto o
  valor vai à direita (visível na tabela de coortes). Alinhar o `th.numero` à direita também quando não há botão.
- `src/neo/NcChart.jsx`: `NcBarras` não mostra o valor em cima da barra nem eixo Y (só a grade); um `mostrarValor` ajudaria a
  ler os gráficos semanais sem passar o mouse.

---

## Fase A — domínio SEGURANÇA (admins, auditoria, recursos, uso do sistema)

Arquivos (todos em `/home/claude/rainbyte-neo/src/telas/orcaone/`):

| Arquivo | Situação |
|---|---|
| `Seguranca.jsx` | substituiu o stub — "Admins e auditoria" |
| `SegurancaDados.js` | novo — leituras, ações (`acaoOO`), rótulos, máscara LGPD, `useLeituraOO` |
| `Recursos.jsx` | substituiu o stub — "Recursos e beta" |
| `Saude.jsx` | ampliado com abas (a aba "Agora" é o conteúdo antigo, sem mudança de lógica) |
| `SaudeUso.jsx` | novo — abas Banco de dados / Arquivos / Uso / Testes de carga (só leitura) |

Mock: `scratchpad/mockoo.d/seguranca.mjs`. Teste: `scratchpad/seg/teste.mjs` (Playwright, mock 18064, preview 4184).

---

## 1. Admins e auditoria (`orcaone-seguranca`)

Abas: **Admins · Ações dos admins · Auditoria de orçamento · Saúde da auditoria · Quem consultou**.
4 métricas fixas: Super admins · Admins por área · Ações de admin (7 dias) · Auditoria (Em dia / Atenção).
Dock: **Dar acesso de admin**.

- **Admins** (lista + ficha): junta super admins (`user_roles`) e admins por área (`admin_area_grants`) por pessoa; marca "Você".
  Na ficha: nível por área (Sem acesso / Só ver / Pode agir), ações sensíveis (capacidades) e Tornar/Tirar super admin.
  - Tirar área, tornar super, tirar super e **dar** capacidade sensível → `NcModal` com **motivo obrigatório**.
    Mudar nível de uma área (ver ↔ agir) e tirar capacidade → direto (reduz ou ajusta, não amplia o acesso total).
  - Não dá para tirar o **próprio** super admin (botão desabilitado + checagem em `tirarSuper` + o erro `your own` do servidor vira frase)
    nem o **último** super admin (idem, `last admin`).
  - O motivo vai para a Auditoria do AstraBytes (texto do `acaoOO`) **e** para o registro do OrcaOne via `log_admin_action('motivo_registrado', …, {motivo, via:'AstraBytes'})` — sem efeito fatal se falhar.
- **Ações dos admins**: `get_admin_audit_logs`, humanizado (Virou super admin, Mudou recurso · ligado para todos, Publicou aviso…), filtro Admins / Recursos / Avisos.
- **Auditoria de orçamento**: busca por período + ação (`search_quote_audit`) ou pelo ID (`get_quote_audit_timeline`). Abrir a trilha chama `log_admin_audit_access` (com o "Motivo da consulta", opcional) — passa a aparecer em "Quem consultou".
- **Saúde da auditoria**: reconciliação fato × evento (`get_admin_audit_health`) + rotinas `cron` (`admin_retention_jobs_status`). Cada metade falha sozinha sem derrubar a outra.
- **Quem consultou**: `admin_access_history`.

### LGPD (regras do CLAUDE.md do OrcaOne)
- O `summary` dos eventos de orçamento **nunca** é mostrado (embute nome do cliente final).
- Orçamento citado pelo código curto `O-XXXX` (`refCurto`), igual ao OrcaOne.
- Detalhe do evento mostra campo a campo com máscara: nome → "Maria S."; telefone/e-mail/PIX/CPF/endereço → "•••".
- Sem opção de "revelar" aqui: fica no OrcaOne, para quem tem a capacidade `reveal_data` (nota na tela).
- Nada de assinante vai para o store: as linhas de Auditoria do AstraBytes citam o orçamento pelo código e os admins pelo e-mail (conta de equipe). O teste confere que nenhuma linha leva nome do cliente final, e-mail do dono do orçamento ou nome do negócio.

### RPCs / tabelas usadas (assinatura da última migração)
| Chamada | Assinatura | Checagem no servidor |
|---|---|---|
| `get_admin_users()` | → `(user_id, email, role, created_at)` | has_role admin |
| tabela `admin_area_grants` | `user_id, area, level, created_at` (RLS: super admin vê todas) | — (sem `level` antes da 009 → relê sem a coluna) |
| `get_admin_user_details(p_user_id)` | e-mail de admin só por área | suporte |
| `find_user_by_email(p_email)` | → `(user_id, email, business_name)` | has_role admin |
| `grant_admin_area(p_user_id, p_area, p_level)` | `admin_area`, `admin_grant_level` ('view'/'manage') | super admin |
| `revoke_admin_area(p_user_id, p_area)` | | super admin |
| `add_admin_role(p_user_id)` → bool | erros `already an admin`, `not found` | has_role admin |
| `remove_admin_role(p_user_id)` → bool | erros `your own`, `last admin` | has_role admin |
| `admin_user_capabilities(p_user_id)` | → `(capability)` | super admin |
| `grant_capability / revoke_capability(p_user_id, p_cap)` | | super admin |
| `log_admin_action(p_action_type, p_entity_type, p_entity_id, p_old_value, p_new_value, p_metadata)` | só para gravar o motivo | has_role admin |
| `get_admin_audit_logs(p_limit, p_offset, p_entity_type)` | | has_role admin |
| `get_admin_audit_health(p_dias)` → json `{dias, ultimo_evento, areas[]}` | | has_role admin |
| `admin_retention_jobs_status()` | → `(jobname, schedule, active, ultima_execucao, ultimo_status)` | assert_admin |
| `search_quote_audit(p_limit, p_offset, p_user_id, p_action, p_date_from, p_date_to)` | | has_role admin |
| `get_quote_audit_timeline(p_quote_id, p_limit, p_offset)` | | has_role admin |
| `log_admin_audit_access(p_target_user, p_reason)` | silenciosa | só grava se has_role admin |
| `admin_access_history(p_limit)` | | conformidade |

## 2. Recursos e beta (`orcaone-recursos`)

Tabela `feature_flags (id, key, name, description, enabled_for_all, enabled_for_admin, created_at, updated_at)`.
Lista + ficha; busca e filtro (Ligados / Em beta / Desligados); 4 métricas (Recursos, Para todos, Em beta, Desligados); dock "Atualizar".
Cada recurso tem 3 estados num seletor: **Desligado** (false/false) · **Só admins (beta)** (false/true) · **Todos os assinantes** (true/true).
- Qualquer mudança que **entra ou sai de "todos"** pede confirmação + motivo (muda o app de toda a base). Beta ↔ desligado é direto.
- Escrita: `tabelaOO('feature_flags').update(...).eq('id').select('id')`. A RLS (migração 012) exige a capacidade `manage_flags` e **barra sem erro** (0 linhas) — a tela detecta e diz "falta a capacidade Ligar e desligar recursos".
- O registro no OrcaOne é automático (gatilho `trg_audit_feature_flags`, migração 20260910000002) — por isso não chamo `log_admin_action` como o hook antigo fazia; só o motivo vai por `log_admin_action`.
- Histórico do recurso na ficha (`get_admin_audit_logs` com `p_entity_type='feature_flag'`).
- Aviso para regras que o app aplica por cima da tabela (de `useFeatureFlags.ts`): `feature_catalog` sempre ligado; `ai_*` dependem de chave no código.

**Liberar por conta: o modelo não permite.** `feature_flags` só tem os dois booleanos; não há tabela de override por usuário. `src/constants/betaFeatures.ts` **não existe** no snapshot em `/home/claude/oo-src` (nem `src/constants/` nem `src/config/`), então não deu para conferir se há lista de beta no código. Liberação por plano (`FLAG_TO_MODULE` / `PLAN_MODULES`) é por assinatura, não por flag — citado na nota da tela.
Criar/excluir recurso ficou de fora: um recurso sem código que o leia não faz nada; nasce junto com o código no OrcaOne.

## 3. Saúde do sistema (`orcaone-saude`) — ampliada

Abas: **Agora** (incidentes, testes sintéticos, alertas — o conteúdo de antes, dock "Abrir incidente" intacto) · **Banco de dados** · **Arquivos** · **Uso** · **Testes de carga**. Uma faixa de métricas por aba, no máximo 4.
- Banco: `get_system_database_stats()` → registros, tabelas, **tamanho estimado** (a RPC calcula linhas × constante — a tela diz que é estimativa, não o disco), maior tabela; barras das 10 maiores.
- Arquivos: `get_system_storage_stats()` → arquivos, espaço, pastas, pastas públicas; lista de buckets.
- Uso: `get_system_api_stats()` → ações hoje, assinantes ativos hoje, erros hoje, ações no mês; barras por dia (14 dias) e por parte do sistema (30 dias).
- Testes de carga: tabela `performance_tests` (só leitura, 20 últimos) → resposta p95, taxa de erro, pedidos/s, variação do p95 vs. teste anterior. Disparar teste fica no OrcaOne.
Todas exigem super admin (has_role / RLS); sem ele, a aba mostra a frase do erro.

## Mock (`mockoo.d/seguranca.mjs`)
Cobre todas as RPCs e tabelas acima, com estado: 2 super admins (adm-1 = eu, adm-2), u3 admin por área (suporte + conformidade só ver), capacidades, 3 flags, registro, saúde com divergência em Pagamentos e um job falhando, eventos de orçamento com nome/telefone de cliente final (para provar a máscara), stats do sistema e 2 testes de carga. `remove_admin_role` reproduz os erros `your own` / `last admin`. `/__semflags` simula a RLS de `feature_flags` devolvendo 0 linhas. Ações em `log.acoes`.

## Teste — 45/45 OK, 0 erros de console
`node seg/teste.mjs <pasta>` (rodar do scratchpad). Cobre: desconectado; lista e áreas; "Você"; bloqueio de tirar o próprio super; motivo obrigatório (sem motivo nada é chamado); `remove_admin_role` + motivo em `log_admin_action` + linha na Auditoria; mudar nível; tirar área com modal; ler/dar capacidade; novo admin por e-mail com área "só ver"; registro humanizado + filtro; busca de orçamento sem nome de cliente; abrir trilha grava `log_admin_audit_access` com o motivo; nome mascarado "Maria S."; saúde/rotinas; quem consultou; recursos (modal p/ "todos", PATCH, beta direto, aviso de regra do app, RLS 0 linhas vira frase); Saúde: aba Agora preservada + 4 abas novas com ≤ 4 métricas; linhas da Auditoria sem dado de assinante/cliente final.
Build normal (`dist-seguranca-ok`) sem erro; `auditar.py`: **0 erros, 0 avisos** no projeto todo.

## O que ficou de fora e por quê
- **Criar conta de admin do zero** (`admin-create-user`, devolve senha temporária): manuseio de senha fica melhor no OrcaOne; aqui só se dá acesso a quem já tem conta.
- **Impersonação** e **revelar nomes completos** na auditoria: regra do brief / LGPD — só no OrcaOne.
- **Trilha completa de um assinante** (`admin_user_audit_filtered` / `admin_user_audit_timeline`, aba "Auditoria" do UserAuditTimeline): não estava no pedido; a peça natural é a ficha da conta (domínio assinantes). Os helpers `refCurto`, `valorSeguro`, `registrarConsulta` em `SegurancaDados.js` servem para isso.
- **Liberar recurso por conta**: o modelo não tem (ver acima).
- Linhas do registro de admin feitas pelo "sistema" (UUID zerado, sem perfil) não aparecem: `get_admin_audit_logs` faz `JOIN profiles` — limitação da RPC, citada na nota da tela.
- Paginação: registro e eventos mostram até 100/50 itens (sem "carregar mais").

## Pedidos para arquivos compartilhados
1. **`orcaoneAdmin.js` → `useConsultaOO` não relê depois de `invalidarOO`.** O efeito só roda quando muda `chave/conexao/ativo`; depois de uma ação, o cache some e a tela fica parada em "Lendo o OrcaOne…" (achado no teste: a lista de admins sumia depois de tirar um super admin). Contornei com `useLeituraOO` (em `SegurancaDados.js`), que relê quando `em == null` sem erro e sem estar carregando. Sugestão: levar isso para o próprio `useConsultaOO` (ex.: incluir `item` nas dependências / reler no `avisar()` quando a chave do hook foi apagada) — as telas dos outros agentes têm o mesmo problema. Depois, trocar `useLeituraOO` por `useConsultaOO` nos meus três arquivos.
2. **`erroOO`**: a regex `negado` casa com "area|área" — qualquer mensagem com a palavra "área" (ex.: "Apenas super admin pode conceder áreas") vira "não tem acesso à área X". Funciona, mas engole mensagens úteis; sugiro casar só `denied|permission|not allowed|forbidden|assert_admin`.
3. Não precisei de CSS novo. Dentro de uma `NcList` uso `<div className="nc-pane">` para o detalhe de um evento expandido; se existir/vier a existir um "detalhe de linha" canônico no `neo/`, troco.
