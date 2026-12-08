# Pontes do WhatsApp e do e-mail: segurança e operação (dez/2026)

Vale só para o **app interno**. As pontes (`wa-bridge`, `email-bridge`) não existem no comercial.

## O que mudou

| | Antes | Agora |
|---|---|---|
| Quem pode chamar as pontes | Quem tivesse o token. O token vai no JavaScript do site, então qualquer pessoa | Token **e** sessão de quem entrou no AstraBytes, com `EXIGIR_SESSAO=true` |
| Banner da assinatura (`/send`) | O nodemailer recebia a URL como `path`, que também aceita arquivo local (dava para ler `/proc/self/environ`, com a senha da caixa) | O banner é baixado pela ponte: só `https`, só de host liberado, só imagem, até 2 MB. O envio roda com `disableFileAccess` e `disableUrlAccess` |
| Envio de e-mail | Sem limite | No máximo 20 destinatários por envio, 20 envios por minuto e 200 por hora, e endereço inválido é recusado |
| Reenviar no WhatsApp | Podia mandar a mensagem duas vezes | Cada envio tem uma chave (`idem` = id da fala). Repetir a chave devolve o primeiro envio em vez de mandar outro |
| WhatsApp desconectado | Ninguém sabia. `/saude` respondia "ok" | `/saude` diz o estado real (503 fora do ar), e a ponte manda push "WhatsApp fora do ar" depois de 5 min e "WhatsApp de volta" quando volta |
| Caixa de e-mail sem conexão | `/health` só com token | `/saude` pública (sem dado sensível), e `/health` traz o motivo em português |
| Erros | "Evolution recusou (400)", "fetch failed", mensagem crua do IMAP | Frases para o atendente. O detalhe técnico vai para o log (e para `tecnico` na resposta do e-mail) |
| E-mail novo (IDLE) | Relia dois dias de e-mails inteiros a cada mensagem | Busca só os UIDs novos. Lido ou apagado no webmail passa a refletir no app (eventos `flags`/`expunge` e uma reconciliação a cada 5 min) |
| Memória | Caches e `estado.json` cresciam para sempre | E-mail: até 2.000 em cache, no máximo 2× `SYNC_DAYS`. WhatsApp: ticks e o "já respondido pelo plantão" são podados |
| E-mail em várias abas | Toda aba criava a conversa | Só a aba líder cria |
| Node / dependências | Node 20 (fora de suporte desde abr/2026), nodemailer com falha alta, `"rainbyte-neo": "file:.."` | Node 22, nodemailer 10, sem a dependência estranha, `npm audit` limpo |
| Docker | Logs sem teto, sem healthcheck | Logs com no máximo 30 MB por serviço, e healthcheck nas pontes e no Postgres |

## Como publicar (ordem importa)

1. **Copie para a VPS** as pastas `wa-bridge/`, `email-bridge/` e `vps/`, em `/opt/astrabytes/`.

2. **No `vps/.env`**, acrescente:
   ```
   SUPABASE_URL=https://vcshisnhmkuxapvlhozg.supabase.co
   SUPABASE_ANON_KEY=<a chave publishable/anon do banco interno>
   EXIGIR_SESSAO=false
   PONTE_INTERNA_TOKEN=<gere: node -e "console.log(crypto.randomUUID()+crypto.randomUUID())">
   ```
   As variáveis do `environment:` do compose **sobrescrevem** o `email-bridge/.env`, então ponha essas no `vps/.env`.

3. **Suba as pontes:**
   ```
   cd /opt/astrabytes/vps && docker compose up -d --build
   ```
   Confira:
   - `curl https://ponte.astrabytes.com.br/saude`
   - `curl https://email.astrabytes.com.br/saude`

   Os dois devem responder 200. 503 quer dizer canal fora do ar: o corpo diz qual.

4. **Ligue a sessão no app**: no Cloudflare (Settings → Build), crie `VITE_PONTE_SESSAO=true` e refaça o deploy. Sem essa variável, o app não manda a sessão. Isso é de propósito: a ponte antiga (1.6) recusa o header novo, e mandá-lo antes de atualizar a VPS derrubaria o WhatsApp no painel.

5. **Troque os dois tokens** (`BRIDGE_TOKEN` da ponte e do e-mail), porque os atuais estão no JavaScript que já foi publicado. Atualize:
   - na VPS: `vps/.env` e `email-bridge/.env`;
   - no Cloudflare (Settings → Build): `VITE_WABRIDGE_TOKEN` e `VITE_MAILBRIDGE_TOKEN`;
   - o `MAILBRIDGE_TOKEN` da ponte.

   Depois, refaça o deploy do app e suba as pontes de novo.

6. **Com o app novo no ar**, troque para `EXIGIR_SESSAO=true` no `vps/.env` e rode `docker compose up -d` de novo. A partir daí, o token sozinho não abre mais nada.

7. **Monitor externo** (UptimeRobot, grátis): um monitor HTTP para cada `/saude`, com alerta por e-mail.

## O que ainda falta (não é só código)

- **Duas abas ou dois aparelhos ainda podem criar a mesma conversa.** A aba líder é decidida por aparelho (`localStorage`), e o `store` grava a coleção inteira com "última escrita vence". A solução definitiva é a criação de conversas e a triagem passarem para o servidor, com mensagens em tabelas próprias. Isso é o próximo projeto.
- **O plantão considera "app aberto" como "alguém atendendo".** Uma aba esquecida aberta impede a resposta automática.
- **Backup:** o Postgres da Evolution e o volume `wa_bridge_data` ainda não têm cópia agendada.
- **Cloudflare Access em `astrabytes.com.br`.** É configuração no painel, não código.
