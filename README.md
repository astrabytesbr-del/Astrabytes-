# RainByte Neo — Command Center no estilo Neo Classic

Todos os módulos do `RAINBYTE/` (App.jsx: `modules`, `MENU_GROUPS` e `HUBS`)
reconstruídos com os componentes canônicos do `guia-react/`.

## Rodar

```bash
npm install
npm run dev        # http://127.0.0.1:5175
npm run build      # gera dist/
```

## Celular e tablet (app instalável)

O mesmo app, outra composição — decidida pelo espaço real (não pelo aparelho):

| Onde | Como fica |
|---|---|
| Celular (< 700 px, ou deitado) | cabeçalho compacto com Voltar · tela · botão flutuante com a ação · barra inferior **Início · Conversas · Menu · Tarefas · Avisos** |
| Tablet em pé (até 1024 px) | igual, mas lista e detalhe lado a lado |
| Notebook / desktop / tablet deitado grande | o Command Center de sempre (dock em cápsula) |

- Lista → detalhe vira navegação de app: toca no item, abre em tela cheia; **Voltar**
  (cabeçalho, botão do Android ou gesto do iPhone) volta para a lista.
- **Menu** (centro da barra) abre todas as telas por área, com busca ("fatur", "sprint"…).
- Formulários abrem como folha de baixo; Voltar do sistema fecha.
- Teclado aberto esconde a barra e o botão flutuante; enviar não fecha o teclado.
- Kanban desliza coluna a coluna; métricas viram carrossel.

**Instalar como app (PWA):** `npm run build` e sirva o `dist/` por **https**
(ou `localhost`). No Android: menu do Chrome → *Instalar app*. No iPhone: Safari →
Compartilhar → *Adicionar à Tela de Início*. Abre em tela cheia, com ícone e atalhos
(Conversas, Tarefas, Meu Dia, Nova reunião).

**Testar no celular pela rede de casa:** `npm run dev:rede` e abra
`http://IP-DO-PC:5175` no celular (mesmo Wi-Fi). As integrações que apontam para
`127.0.0.1` no `.env.local` passam a apontar sozinhas para o IP do PC. Pelo IP (http)
o app funciona, mas não instala — instalar exige https.

## Integrações reais — WhatsApp e e-mail

Copiadas do RainByte e ligadas às telas de Suporte. Sem as chaves no
`.env.local`, tudo continua funcionando em modo local (store).

```
rainbyte-neo/
  evolution/docker-compose.yml   Evolution API v2 + Postgres + Redis (porta 8081)
  email-bridge/                  Node: IMAP (IDLE) + SMTP + SSE (porta 8025)
    .env                         caixa, senha e BRIDGE_TOKEN (não vai pro git)
  src/integracoes/
    evolution.js                 cliente da Evolution (fila anti-ban, QR, mídia)
    mailbridge.js                cliente do bridge (REST + SSE)
    sincronia.js                 traz o que chega para o store e envia de verdade
    Conexoes.jsx                 QR, sinais de conexão, anexos, mídia
```

### Subir (3 terminais)

```bash
npm run evolution          # docker (Docker Desktop aberto) — só na 1ª vez demora
npm run bridge:instalar    # só na 1ª vez
npm run bridge             # deixa rodando
npm run dev                # o app
```

Depois: **Configurações → Integrações** (ou Suporte → WhatsApp → Conectar)
mostra o QR. No celular: WhatsApp → Aparelhos conectados → Conectar aparelho.
Se a instância não existir na Evolution, o app cria sozinho.

### O que acontece

| Chega / ação | Resultado |
|---|---|
| WhatsApp de número de cliente | entra no chamado aberto do cliente (ou abre um) |
| WhatsApp de número novo | abre chamado com o nome do contato; "Vincular cliente" depois |
| Resposta no Atendimento (canal WhatsApp) | sai pela Evolution, fila anti-ban (1,5–3 s, 20/min) |
| Clipe no compositor | envia imagem, vídeo ou documento |
| E-mail na caixa | **vira conversa sozinho** em Suporte → Conversas (fio por References, ou mesmo remetente + assunto); citação cortada, original em "Ver mensagem original" |
| E-mail que saiu pelo webmail | entra como bolha nossa no fio (sem duplicar o que saiu pelo app) |
| Cliente responde conversa resolvida | reabre e volta para "Esperando" |
| no-reply, mailer-daemon, e-mail com mais de 7 dias | não abre conversa sozinho (Caixa de e-mail → Abrir conversa) |
| Resposta em Conversas (canal E-mail) | sai por SMTP no mesmo fio, com anexos |
| Nota interna | fica no transcript, nunca sai para o cliente |
| Caixa de e-mail | a visão crua da caixa: lido / spam / arquivar refletem no IMAP |
| Mensagem nova | aviso no sino, com link para a conversa |

Polling do WhatsApp: a cada 4 s, só na aba líder (duas abas não criam o
mesmo chamado). Em produção o certo é webhook (MESSAGES_UPSERT) + Edge
Function, com a apikey fora do navegador.

## Suporte do OrcaOne

Os chamados que os clientes abrem no OrcaOne (`support_tickets` / `support_messages`
no Supabase do OrcaOne) entram em **Suporte → Conversas** como canal **OrcaOne**, no
mesmo chat do WhatsApp e do e-mail. O OrcaOne continua sendo a fonte da verdade.

- Login em **Configurações → Integrações → Chamados do OrcaOne** com a conta de admin
  (precisa da área "suporte" no painel do OrcaOne). Senha não vai para o código.
- Leitura a cada 15 s; a descrição do chamado vira a primeira mensagem.
- Responder aqui grava como resposta do suporte (o cliente vê no app, com "não lidas").
  Chamado "aberto" vira "em análise", como no painel do OrcaOne.
- Resolver/Reabrir aqui muda o status lá; cliente que responde reabre aqui.
- Cliente do OrcaOne é casado com o cadastro de Clientes pelo e-mail.
- **Conta do assinante na conversa:** faixa no alto (plano, teste grátis, uso do mês,
  último uso) e ficha ao lado com as ações do painel admin do OrcaOne: +7/+14/+30 dias
  de teste, encerrar teste, mudar plano, mandar e-mail, suspender/reativar (com motivo).
  Cada ação vira nota interna na conversa e linha na Auditoria. A mesma ficha aparece
  em Clientes quando o e-mail do cliente tem conta no OrcaOne.
- Dados do assinante são lidos ao vivo e **não** são gravados no RainByte (LGPD) — do
  lado de cá fica só o id da conta.
- **Bug e sugestão viram trabalho:** chamado "bug" → tarefa no quadro (prazo 2 dias);
  "sugestão" → item do Backlog. Ligados à conversa; ao concluir, a conversa ganha a nota
  "pode avisar o cliente" e chega um aviso. Nada é enviado ao cliente sozinho.
- **Risco de cancelamento vira tarefa:** cada alerta aberto do OrcaOne (`churn_alerts`)
  vira "Reter <empresa>" no quadro (Pro = prioridade alta, prazo 1 dia). Concluir marca o
  alerta como tratado lá; se o cliente volta a usar (alerta "recuperado"), a tarefa fecha
  sozinha. A tarefa mostra a ficha da conta com as ações. Leitura a cada ~5 min.
- Nenhuma mudança no banco do OrcaOne: só RLS e RPCs que o admin já tem.

## Casa OrcaOne (Início → página 2)

| Tela | O que faz | Área de admin no OrcaOne |
|---|---|---|
| Receita | MRR medido (ou estimativa, dita como tal), pagantes, cancelamentos, cobranças com falha, gráfico mês a mês. **Cada mês recebido entra no caixa** (Lançamentos, categoria "OrcaOne (SaaS)") — Fluxo de caixa, DRE e Visão geral somam as duas empresas. | financeiro |
| Saúde do sistema | Incidentes, testes automáticos (cadastro, orçamento, agenda, pedido) e alertas 24 h. **Abrir incidente** = faixa de aviso para os usuários do OrcaOne; Encerrar tira. Incidente/alerta crítico novo → aviso no sino. | manutenção |
| Satisfação (NPS) | NPS de 90 dias (última nota de cada um). **Nota ≤ 6 dos últimos 30 dias vira tarefa** "Entender a nota N de <empresa>". A ficha da conta mostra a última nota. | admin |
| Pedidos LGPD | Exclusões e exportações. **Pedido aberto vira tarefa** com prazo de 15 dias; fecha sozinha quando o OrcaOne concluir. | conformidade |
| Avisos no app | Publicar, tirar do ar e reativar a faixa de avisos do OrcaOne. Comunicados do RainByte têm a opção "Mostrar também no app do OrcaOne". | admin |

**Metas com número real:** termine o resultado com `@mrr`, `@pagantes`, `@nps` ou
`@ativos` (ex.: `MRR do OrcaOne = 5000 @mrr`) e ele se atualiza sozinho.

Tudo é lido ao vivo (a cada ~5 min); no RainByte só fica o que vira trabalho
(tarefa, lançamento, aviso) — nunca a base de assinantes.

## Salas de reunião (Jitsi Meet)

Como no RainByte: reunião **online** ganha sala de vídeo ao salvar, com link fixo
(`https://meet.jit.si/RainByte-<assunto>-<id>`). Na Agenda: **Entrar na chamada**,
**Chamar participantes** (o app de cada um toca por 45 s, com aviso no sino) e
**Copiar link** (para mandar ao cliente). Reunião concluída ou cancelada não tem chamada.

Configurações → Integrações → Reuniões em vídeo: servidor Jitsi, prefixo das salas
e "abrir dentro do app". Na meet.jit.si pública a chamada **embutida** é encerrada
em 5 minutos (regra do Jitsi), por isso o padrão é abrir em aba nova; com servidor
próprio ou JaaS, ligue o modo embutido.

## Navegação — o "submenu" do RainByte em Neo Classic

No RainByte retrô, telas do mesmo domínio eram um **HUB**: um item na barra
lateral com as telas-irmãs em **abas**. No Neo Classic o hub vira uma
**casa do domínio**: a mesma grade da home, um card por aba, todos na cor da
área. O disco do dock vira **Voltar**.

```
INÍCIO ──┬── Meu Dia · Painel · Tarefas · Relatórios · Metas · Avisos · Guia     (telas diretas)
         ├── Projetos ─────── Projetos · Roadmap · Backlog · Sprints · Sprint atual ·
         │   (2 páginas)      Fluxo de entrega · Releases · Rastreabilidade │
         │                    Cronograma · Horas faturáveis · Código e CI/CD · Produtos
         ├── Reuniões ─────── Agenda · Decisões
         ├── Comercial ────── Pipeline · Clientes · Contratos
         ├── Suporte ──────── Conversas (WhatsApp + e-mail no mesmo chat) · Chamados · WhatsApp · Caixa de e-mail
         ├── Financeiro ───── Visão geral · Lançamentos · A receber · A pagar · Fluxo de caixa ·
         │                    Faturamento · Assinaturas · Despesas · Orçamento e DRE · Análise
         ├── Equipe ───────── Pessoas · Presença · Ausências · Reembolsos · 1:1 e feedback ·
         │                    Reconhecimento · Check-ins · Entrada e saída
         ├── Conhecimento ─── Base · Documentos · Comunicados
         └── Configurações ── Geral · Segurança · Notificações · Operação · Financeiro · Pessoas ·
             (2 páginas)      Comercial · Suporte · Comunicação · Integrações │ Dados e backup ·
                              Aparência · Cadastros · Usuários e permissões · Auditoria · Apps
Cabeçalho ── Meu perfil · Avisos (sino) · Mensagens
```

Rotas no hash: `#/casa/financeiro` (casa), `#/faturamento` (tela),
`#/faturamento/fa3` (registro aberto), `#/despesas/novo` (formulário aberto).
Esc volta um nível; as setas trocam a página da home e das casas.

O mapa inteiro mora em `src/app/catalogo.js` (`DOMINIOS` = os HUBS).

## Automações (as mesmas do RainByte)

- Fatura paga → entrada no caixa · Assinaturas → "Gerar faturas" do ciclo
- Despesa até o limite → aprovada sozinha; acima → aprovação → conta a pagar
- Reembolso aprovado → conta a pagar → pago
- Oportunidade ganha → cliente novo · perdida → pede o motivo
- Ausência aprovada → sai da escala (Presença) · saldo de férias calculado
- Chamado ou e-mail → vira tarefa / chamado; resposta do e-mail entra no chamado
- Roadmap → backlog → sprint → release (changelog automático pelas etiquetas)
- Encerrar sprint → o que sobrou volta ao backlog
- Progresso de projeto, sprint, meta e carga da equipe: sempre derivados
- Toda escrita gera linha na Auditoria; navegação também

## Dados

- **Sem `.env.local`** → modo local (`localStorage`).
- **Com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`** → login com a conta do
  RainByte; grava na `app_state` da org em coleções `neo:*` (não mistura com o
  app retrô), com Realtime e controle de versão (`rev`).
- Configurações → Dados e backup: baixar cópia, restaurar cópia, voltar à semente.

## Estrutura

```
src/
  neo/        componentes Neo Classic (guia-react) + NcCronograma + app.css
  dados/      store.js · seed.js · seed2.js · configSchema.js · datas.js · supabase.js
  app/        catalogo.js · telas.js · Casa.jsx · TelaRegistros.jsx · opcoes.js · ModalTarefa.jsx
  telas/      telas de primeiro nível
    projetos/ equipe/ comercial/ suporte/ financeiro/ conhecimento/ reunioes/ sistema/
```

`TelaRegistros.jsx` é a peça única das telas de cadastro (o `CrudListView` do
RainByte): cada tela só declara coleção, busca, filtros, métricas, linha, ficha,
formulário, ações e dock — nenhuma tela desenha lista, ficha ou modal próprio.

## Regras (Neo Classic)

- Três faixas: cabeçalho · palco · dock. Dock com navegação, contexto e UMA ação.
- Nenhuma medida, sombra, raio ou cor dentro de `telas/` — só em `neo/`.
- No máximo 10 canais por página e 4 métricas por tela.
- Nenhum array mockado em tela: dado novo nasce no `store`.

Antes de entregar mudanças: `python3 auditar.py .` (skill neo-classic) e `npm run build`.
