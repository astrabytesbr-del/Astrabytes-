# Compositor em linha, botão "novo" e telas do Suporte

## Botão "novo" no celular (FAB)

- O botão flutuante (`Nova tarefa`, `Novo atendimento`, `Escrever e-mail`…) mora numa
  **âncora de altura zero logo acima da barra inferior** (`.nc-fab-ancora`, em
  `ShellMovel.jsx`). Ele sobe 14 px a partir da borda de cima da barra — nunca a cobre,
  tenha a barra a altura que tiver (rótulos, área segura do iPhone, botão central).
- Não posicionar o FAB por `bottom: <altura da barra>`: a altura da barra muda por
  aparelho e foi isso que fez o botão sobrepor o dock.

## Compositor em linha (`.nc-composer-linha`)

Uma linha só: **[+ opções] [campo] [enviar]**. O transcript/leitura fica com a altura.

| Onde | Esquerda | Direita |
|---|---|---|
| Conversas / WhatsApp — celular e tablet | `+`: nota interna, anexar, resposta pronta | enviar (redondo) |
| Conversas / WhatsApp — mesa | Mensagem / Nota (segmentado) | anexar, resposta pronta (ícones), Enviar |
| Caixa de e-mail (todas) | `+`: responder a todos, anexar, resposta pronta | Responder |

- O `+` é o `NcMore` com `Icone={Plus}`, `nomeBotao`, `acima` (menu abre para cima,
  alinhado à esquerda) e `grande` (tamanho dos botões do compositor).
- Botões do compositor **não tiram o foco do campo** (`onMouseDown` com
  `preventDefault`): com o teclado aberto a barra de baixo some; se o campo perder o
  foco no meio do toque a barra volta, a tela pula e o toque cai fora do botão.
- "Resposta pronta" deixou de ser um `<select>` na linha: abre a lista
  `ModalRespostaPronta` (`src/telas/suporte/RespostaPronta.jsx`), com busca e prévia.

## Conversa aberta no celular

- A barra da lista (abas, busca, ⋮) some: o cabeçalho do chat já tem Resolver e o ⋮.
- Resolver/Reabrir viram ícone (o nome fica no `aria-label`).
- Na lista, a contagem de não lidas vira só o número e, nas telas de um canal só
  (WhatsApp), o selo do canal não aparece (seria repetição).
- Horário de atendimento, conexão do WhatsApp e ressincronizar e-mails ficam no ⋮ da
  barra ("Mais ações de as conversas").

## Caixa de e-mail

- **Barra:** pasta · `Filtros` (folha com Mostrar, Ordenar, Quem cuida, Cliente,
  Agrupar; o chip diz quantos valem) · busca · ⋮ (Sincronizar agora, selecionar
  vários, busca no servidor, pastas, regras, modelos, bloqueados) · sinal da conexão.
  No celular a busca desce para a segunda linha.
- **Cabeçalho do e-mail:** uma ação principal conforme o contexto (Ver na conversa /
  Abrir conversa / Não é spam / Voltar à entrada / Restaurar / Enviar agora), Arquivar e
  Lixeira como ícones (no celular, dentro do ⋮) e o ⋮ com o resto (finalizar ou reabrir
  atendimento, vincular, cadastrar cliente, encaminhar, favoritar, não lido, spam,
  pasta, adiar, imprimir, bloquear).
- **Linha de dados** (`.nc-meta-linha`): quem cuida e urgência (seletores compactos),
  cliente, chamado, cópias, etiquetas — no lugar do bloco "Quem cuida deste e-mail?".

## Ciclo do atendimento (Conversas, WhatsApp, E-mail)

| Aba | O que é | O que dá para fazer |
|---|---|---|
| **Aguardando** (com contador) | Chegou e ninguém assumiu | Ver a conversa (a triagem automática pode falar). **Não responde.** Botão **Assumir atendimento** |
| **Abertos** | Tem dono (quem assumiu ou para quem foi passado) | Só o **dono** responde. Outra pessoa vê "Este atendimento está com Fulano" e **Assumir para mim** |
| **Encerrados** | Resolvidos | Só ver. **Reabrir e responder** volta para Abertos com quem reabriu de dono |

- A regra mora em `src/telas/suporte/chamado.js`: `temDono`, `etapaDoAtendimento`, `souDono`, `esperaDe`.
- Na fila, a linha mostra **"esperando X min"** (desde a 1ª mensagem do cliente); em Abertos,
  **"Responder"** quando o cliente escreveu e ninguém respondeu ainda.
- Espiar a fila **não** manda o tique azul ao cliente: ele só aparece quando alguém assume.
- No ⋮ da bolha, Responder e Editar só aparecem para o dono.
- Cliente que volta a escrever depois de encerrado: no WhatsApp abre conversa nova na fila;
  no e-mail o chamado volta para a fila sem dono.
- Atendimento aberto pela equipe ("Novo atendimento", e-mail virado conversa) já nasce com dono.
- Registros antigos sem a marca `assumido` contam o responsável como dono.

## Quem vê os atendimentos (Configurações → Suporte)

Opção **"Atendente vê só os próprios atendimentos"** (desligada de fábrica), definida pelo admin.

| Quem | Aguardando | Abertos / Encerrados / Todas |
|---|---|---|
| Atendente (sem `atendimento:ver_todos`) | Vê todos (a fila é de todos) | Só os **dele** |
| Admin e Gestor (`atendimento:ver_todos`) | Vê todos | Vê **todos** |

- A regra mora em `podeVerAtendimento()` (`src/telas/suporte/chamado.js`); quem vê tudo é quem
  tem a permissão `atendimento:ver_todos` (Equipe → Papéis).
- Link direto para o atendimento de outra pessoa mostra "Este atendimento é de outra pessoa"
  (e com quem está), sem abrir a conversa.
- **Push no celular:** com a opção ligada, mensagem de WhatsApp de conversa com dono avisa só o
  dono e quem vê tudo; mensagem na fila (sem dono) avisa todos. O app manda à ponte quem é dono
  de cada número (`POST /push/carteira`, ponte 1.5).

## Atalhos do atendimento (botão ⚡ no compositor)

Com a conversa aberta, o ⚡ abre os **Atalhos** no lugar da lista de conversas (na mesa)
ou numa folha de baixo (no celular, pelo `+`). A conversa continua aberta ao lado.

| Casa | O que faz |
|---|---|
| **Respostas** | Respostas prontas e modelos de e-mail; tocar insere no campo |
| **Conhecimento** | Artigos publicados: **Anexar** o arquivo do artigo (ex.: manual em PDF), mandar o **link** do arquivo (vale 7 dias), inserir links ou o texto do artigo |
| **OrcaOne** | Acha a conta do cliente (pela conversa do OrcaOne ou pelo e-mail): **link de troca de senha** (com confirmação; a mensagem para o cliente entra no campo), abrir a ficha da conta, mandar o link do app |

- Nada sai sozinho: texto e anexo entram no compositor e o atendente confere e envia.
  A troca de senha é ação no OrcaOne e vai para a auditoria dos dois sistemas.
- Canal que não leva anexo (conversa do OrcaOne): a casa Conhecimento oferece o link.
- **Arquivos de verdade:** anexo da Base de conhecimento agora é guardado no bucket privado
  `arquivos` do Supabase interno (pasta da org; migration `bancos/interno/.../20261017120000_arquivos.sql`).
  Sem banco (modo local) só cabem arquivos até 2 MB. Anexos antigos (só o nome) aparecem
  como "registrado sem o arquivo" — anexe de novo no artigo.
- Código: `src/telas/suporte/Atalhos.jsx`, `src/dados/arquivos.js`.
