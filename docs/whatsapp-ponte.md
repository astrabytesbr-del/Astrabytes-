# WhatsApp pela ponte (wa-bridge) — o que mudou e como subir

Detalhes técnicos e rotas: `wa-bridge/README.md`.

## O que mudou

| Antes | Agora |
|---|---|
| Evolution **2.2.3** (`atendai/evolution-api:latest`, repositório antigo) | **2.3.7** (`evoapicloud/evolution-api:v2.3.7`, versão fixa) |
| Versão do WhatsApp Web fixa e velha (`CONFIG_SESSION_PHONE_VERSION`) | Removida: a 2.3 busca a versão atual sozinha |
| Porta 8081 aberta para a rede, `CORS_ORIGIN: "*"` | Evolution e ponte só em `127.0.0.1`; navegador não fala com a Evolution |
| Apikey mestra no navegador (`VITE_EVOLUTION_APIKEY`) | Apikey só na ponte; o app usa `VITE_WABRIDGE_TOKEN` |
| App fechado = mensagem perdida (só a última 1 h entrava) | Webhook → ponte guarda 30 dias → o app recupera pelo cursor |
| "Enviada" = a Evolution aceitou | Tiques reais: Enviada (1) · Entregue (2) · Lida (azul) · "Ainda não entregue" após 10 min, com aviso |
| Cliente nunca via o tique azul | Abrir a conversa marca como lida no WhatsApp |
| Sem "digitando…" | "Digitando…" proporcional ao texto antes de cada envio |
| Ninguém respondia com o app fechado | Plantão (Horário de atendimento → Plantão): 1 resposta por contato por período |
| Contato `@lid` casava pelo nome (dois "João" viravam uma conversa) | A ponte aprende LID ↔ número; nada casa por nome |
| Trava do robô na memória da aba (recarregar zerava) | Trava contada pelas falas guardadas + detecção de outro robô + teto por número/dia |

## Como subir (uma vez)

O pacote já deixou prontos `evolution/.env` (com a mesma apikey e a mesma senha do banco
de antes, mais o token da ponte), o `docker-compose.yml` novo e o `.env.local` do app
apontando para a ponte. O compose antigo ficou em `evolution/docker-compose.yml.v2.2.3.bak`.

```bash
cd C:\RAINBYTE\rainbyte-neo\evolution
docker exec evolution-postgres pg_dump -U evolution evolution > backup-evolution.sql
docker compose up -d --build
docker compose logs -f evolution wa-bridge     # espere "webhook da instância apontado para a ponte"
```

Depois reinicie o `npm run dev`. Em **Configurações → Integrações** deve aparecer
"pela ponte (wa-bridge) · Evolution 2.3.7 · recebendo por webhook · plantão ligado".
Se o WhatsApp aparecer desconectado após a atualização, clique em **Conectar** e leia o QR.

### Se algo der errado

- Volte o compose antigo: renomeie `docker-compose.yml.v2.2.3.bak` para `docker-compose.yml`
  e `docker compose up -d`.
- Volte o app para o modo direto: restaure `.env.local.antes-da-ponte`.
