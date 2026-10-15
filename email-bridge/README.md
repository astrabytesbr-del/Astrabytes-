# RainByte email-bridge

Ponte IMAP/SMTP da caixa do **suporte** para o Command Center (o navegador não fala IMAP/SMTP). 100% open source: [ImapFlow](https://github.com/postalsys/imapflow) + [Nodemailer](https://nodemailer.com) + mailparser (MIT).

## Como funciona

```
Caixa suporte@dominio ──IMAP (IDLE)──► email-bridge ──REST──► Command Center (Chamados, canal e-mail)
Cliente recebe resposta ◄──SMTP (thread In-Reply-To)── email-bridge ◄──POST /send── atendente responde no app
```

- E-mail novo na caixa → aparece no app (polling do front a cada 15s) → vira chamado (canal `email`) ou entra no chamado existente (mesmo thread/remetente).
- Resposta do atendente sai pela caixa oficial com `In-Reply-To`/`References` — o cliente recebe na **mesma conversa**.

## Subir (local)

```bash
cd email-bridge
cp .env.example .env    # preencha host/usuário/senha da caixa
npm install
npm start               # porta 8025
```

Ou via Docker: `docker compose up -d --build`

## Ligar no app

No `.env.local` da raiz do projeto (Vite):

```
VITE_MAILBRIDGE_URL=http://localhost:8025
VITE_MAILBRIDGE_TOKEN=o-mesmo-BRIDGE_TOKEN-do-bridge
```

## API

| Rota | O quê |
|---|---|
| `GET /health` | `{ ok, imap, user, count }` |
| `GET /messages` | E-mails recebidos (últimos `SYNC_DAYS` dias, até 100) |
| `POST /send` | `{ to, subject, text, inReplyTo?, references? }` → envia por SMTP |

Todas exigem o header `x-bridge-token` quando `BRIDGE_TOKEN` está definido.

## Produção (futuro)

Em VPS, rodar o bridge junto do app e **manter o token forte**; a evolução natural é movê-lo para Edge Function/worker com fila, anexos via Supabase Storage (ver `INTEGRACOES` no CLAUDE.md).
