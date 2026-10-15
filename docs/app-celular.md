# AstraBytes no celular (Android e iPhone) com notificações push

O mesmo app React roda dentro de um app nativo (Capacitor 8). As notificações
saem da **ponte do WhatsApp** (`wa-bridge`), que já fica ligada 24 h no PC da empresa.

```
Cliente WhatsApp ─► Evolution ─► wa-bridge ──FCM──► Android
E-mail suporte ─► email-bridge ─►   │      ──APNs─► iPhone
Colega no app (chat, transferência) ┘
```

## O que avisa

| Categoria | Quando |
|---|---|
| WhatsApp | Mensagem nova de cliente (rajada vira 1 aviso: "3 mensagens · …") |
| E-mail do suporte | E-mail novo na caixa (a ponte escuta o email-bridge) |
| Conversas e chamados | Conversa passada para você; @menção numa conversa |
| Chat do time | Mensagem direta; @menção no chat |
| Tarefas e projetos | Card/tarefa que chegou para você |
| Avisos do sistema | Demais avisos dirigidos a você |

- Quem está com o app **aberto na tela** não recebe push (o aviso aparece dentro do app).
- Cada pessoa liga/desliga as categorias no próprio celular: **Configurações → Notificações → Notificações no celular**.
- "Mostrar o texto da mensagem" desligado = aparece só "Nova mensagem no WhatsApp" na tela bloqueada (LGPD: o texto passa pelo Google/Apple para chegar).
- Tocar na notificação abre a conversa certa. Botão voltar do Android fecha a janela de cima; na Início, minimiza.

## 1. Requisitos

- **Node 22 ou mais novo** no PC (`node -v`). O Capacitor 8 exige.
- **Android:** Android Studio atualizado (já traz o JDK). Celular com "Depuração USB" ligada, ou o emulador.
- **iPhone:** um **Mac com Xcode** atualizado e uma conta **Apple Developer** (US$ 99/ano) — sem isso a Apple não libera push nem instalação fora do Xcode.
- Uma conta Google para o **Firebase** (grátis).

## 2. Instalar

```bash
cd C:\RAINBYTE\rainbyte-neo
npm install
```

## 3. O celular precisa enxergar o PC

1. Em `evolution/.env`: `PONTE_PORTA=8090` (abre a ponte na rede local; o token continua obrigatório).
   `docker compose up -d --build wa-bridge` (na pasta `evolution`).
2. Copie `.env.mobile.example` para `.env.mobile` e troque `192.168.0.10` pelo IP do PC
   (`ipconfig` → Endereço IPv4). Use o mesmo `BRIDGE_TOKEN` de `evolution/.env`.
3. Libere a porta 8090 (e 8025, do e-mail) no Firewall do Windows para a rede **privada**.

> **Fora da empresa (4G, outra rede):** publique a ponte e o email-bridge com HTTPS —
> o jeito mais simples é o **Cloudflare Tunnel** (`cloudflared`, grátis), que dá um endereço
> `https://ponte.suaempresa.com.br` sem abrir porta no roteador. Aí `.env.mobile` aponta para
> esses endereços. HTTP puro só funciona na rede local (o app aceita por isso).

## 4. Firebase (push no Android) — 10 minutos

1. https://console.firebase.google.com → **Adicionar projeto** (ex.: "AstraBytes").
2. **Adicionar app → Android**, nome do pacote **`br.com.rainbyte.astrabytes`**.
   Baixe o **`google-services.json`** e salve em **`android/app/google-services.json`**.
3. **Configurações do projeto → Contas de serviço → Gerar nova chave privada**.
   Salve o JSON como **`evolution/segredos/firebase-conta-servico.json`**.
4. Em `evolution/.env`: `FCM_CREDENCIAIS=/app/segredos/firebase-conta-servico.json`
   e `docker compose up -d --build wa-bridge`. O log não deve mais dizer "Android desligado".

## 5. Apple (push no iPhone)

1. https://developer.apple.com → **Certificates, IDs & Profiles → Keys → "+"**,
   marque **Apple Push Notifications service (APNs)**. Baixe o **`AuthKey_XXXX.p8`**
   (só dá para baixar uma vez) e salve como **`evolution/segredos/AuthKey.p8`**.
2. Anote o **Key ID** (da chave) e o **Team ID** (canto superior direito da conta).
3. Em `evolution/.env`: `APNS_CHAVE=/app/segredos/AuthKey.p8`, `APNS_KEY_ID=…`, `APNS_TEAM_ID=…`.
   `APNS_AMBIENTE=sandbox` enquanto instala pelo Xcode; `producao` para TestFlight/App Store
   (a ponte também tenta o outro ambiente sozinha e lembra qual funcionou).
4. No Mac, `npm run mobile:ios` abre o Xcode. Em **Signing & Capabilities**: escolha o Team,
   confira **Push Notifications** e **Background Modes → Remote notifications**
   (o projeto já vem com `App.entitlements` e o modo de fundo no `Info.plist`).

## 6. Gerar e instalar

```bash
npm run mobile:android   # build com .env.mobile + abre o Android Studio → ▶ Run
npm run mobile:ios       # no Mac: abre o Xcode → ▶ Run
npm run mobile:rodar     # Android direto no celular conectado por USB
```

Depois de qualquer mudança no app: `npm run mobile:build` (gera e copia para android/ios).
Para distribuir: Android Studio → **Build → Generate Signed App Bundle/APK**;
Xcode → **Product → Archive** (TestFlight/App Store).

## 7. Conferir

1. Abra o app no celular, entre com seu usuário e aceite as notificações.
2. **Configurações → Notificações → Notificações no celular**: "Liberadas" e o aparelho na lista.
3. **Enviar teste**, feche o app e veja chegar.
4. Mande um WhatsApp para o número da empresa com o app fechado.

Se não chegar, a mesma tela mostra **Últimos envios** com o motivo
(ex.: "Android sem Firebase", token inválido). No PC: `docker compose logs -f wa-bridge`.

## Arquivos

| Onde | O quê |
|---|---|
| `capacitor.config.json` | id `br.com.rainbyte.astrabytes`, nome, splash, barra de status, teclado |
| `android/`, `ios/` | projetos nativos (ícones e splash da marca, permissões, push) |
| `src/integracoes/celular.js` | permissão, registro do aparelho, toque na notificação, voltar, presença |
| `src/integracoes/pushEnviar.js` | `avisarNoCelular()` — chat, transferência, menção, tarefa |
| `src/integracoes/Celular.jsx` | painel em Configurações → Notificações |
| `wa-bridge/push.js` | central de push: FCM v1, APNs, e-mail, presença, rajadas |
| `evolution/segredos/` | chaves do Firebase e da Apple (fora do Git) |
