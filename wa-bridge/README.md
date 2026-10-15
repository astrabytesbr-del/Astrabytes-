# AstraBytes wa-bridge

Ponte entre o AstraBytes e a Evolution API (WhatsApp). Sem dependências: só Node 20.

```
Cliente no WhatsApp ─► Evolution ──webhook──► wa-bridge ──SSE + cursor──► AstraBytes
                       Evolution ◄──REST (apikey)── wa-bridge ◄──token── AstraBytes
```

## O que ela resolve

| Antes (app direto na Evolution) | Com a ponte |
|---|---|
| A apikey mestra ficava no navegador | A apikey fica só na ponte; o app usa um token que só envia/lê conversas |
| Com o app fechado ninguém recebia; ao abrir, só a última 1 h entrava | Tudo chega por webhook e fica guardado (30 dias); o app busca o que perdeu pelo cursor |
| "Enviada" = a Evolution aceitou | Tiques de verdade: 1 tique, entregue (2), lida (azul); alerta se ficar 10 min em 1 tique |
| Fila anti-ban no navegador | Fila na ponte com "digitando…" proporcional ao texto |
| Ninguém respondia com o app fechado | Plantão: uma resposta por contato a cada período (não responde bloqueado, opt-out nem outro robô) |
| Contato "@lid" casava pelo nome | A ponte aprende o par LID ↔ número e devolve o número |

## Subir com o docker (recomendado)

A ponte sobe junto da Evolution, pelo `evolution/docker-compose.yml`:

```bash
cd evolution
# 1) backup do banco antes de atualizar a Evolution
docker exec evolution-postgres pg_dump -U evolution evolution > backup-evolution.sql
# 2) segredos em evolution/.env (veja evolution/.env.example)
# 3) subir
docker compose up -d --build
docker compose logs -f evolution wa-bridge
```

Na primeira subida da 2.3.7 a Evolution migra o banco sozinha. Se o WhatsApp
aparecer desconectado depois, é só ler o QR de novo (Configurações → Integrações).

## Ligar no app (.env.local)

```
VITE_WABRIDGE_URL=http://localhost:8090
VITE_WABRIDGE_TOKEN=o-mesmo-BRIDGE_TOKEN
# e APAGUE a VITE_EVOLUTION_APIKEY: com a ponte ela não é usada
```

Reinicie o `npm run dev`. Em Configurações → Integrações aparece
"pela ponte (wa-bridge)", a versão da Evolution e se o webhook está ativo.

## Sem docker (teste)

```bash
cd wa-bridge
cp .env.example .env    # EVOLUTION_URL=http://localhost:8081, PUBLIC_WEBHOOK_URL=http://host.docker.internal:8090
npm start
```

## Rotas

Todas pedem o header `x-bridge-token` (no SSE: `?token=`).

| Rota | O quê |
|---|---|
| `GET /estado` | conexão, fila, apps conectados, webhook ok, versão da Evolution, plantão |
| `GET /eventos` | SSE: avisa que há coisa nova (`seq`) |
| `GET /mensagens?desde=&aPartirDe=` | eventos depois do cursor: `msg`, `ack`, `conexao` (500 por vez) |
| `POST /enviar/texto` | `{ para, texto }` → `{ id }` |
| `POST /enviar/midia` | `{ para, mediatype, mimetype, fileName, caption, base64 }` |
| `POST /ler` | `{ itens: [{ remoteJid, id }] }` — tique azul para o cliente |
| `POST /foto` · `/midia` | foto do contato · mídia em base64 |
| `POST /conectar` · `/desconectar` · `/bloquear` | QR, logout, bloquear contato |
| `POST /config` | `{ plantao: { ativo, texto, horas, silenciar[] } }` (o app manda sozinho) |
| `POST /webhook/<WEBHOOK_SECRET>` | só a Evolution chama |

A ponte também faz uma **varredura a cada 2 min** (busca as últimas mensagens na
Evolution) para cobrir webhook perdido, e configura o webhook da instância sozinha.

## Trava contra laço de robôs

- **Plantão (ponte):** uma resposta por contato por período (padrão 12 h), teto de 30 por hora,
  só para mensagem recente, nunca para grupo/lista/canal, bloqueado, opt-out ou texto com cara
  de robô ("assistente virtual", "digite 1"…).
- **Triagem (app):** contada a partir das falas guardadas (recarregar não zera). Pausa e chama
  um humano com 3 mensagens iguais seguidas, 8 respostas em 10 min, 15 respostas ao mesmo número
  em 24 h, frase de atendimento automático, ou 2 respostas chegando em menos de 3 s depois da nossa.

## Push no celular (v1.5)

A ponte também é a **central de push** do app AstraBytes (Android/iPhone): avisa
WhatsApp novo, e-mail novo no suporte (escutando o email-bridge) e o que o app pedir
(chat do time, conversa transferida, @menção, tarefa recebida). Android pelo Firebase
(FCM v1, conta de serviço), iPhone direto no APNs (chave .p8). Quem está com o app
aberto na tela não recebe push. Rotas `POST /push/registrar · /push/presenca ·
/push/preferencias · /push/enviar · /push/teste · /push/aparelhos · /push/sair · /push/carteira` (esta diz de quem é cada conversa quando o admin fecha a carteira).
Passo a passo: `docs/app-celular.md`.
