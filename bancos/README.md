# Bancos do AstraBytes (Supabase)

| Pasta | Projeto Supabase | Ref | Para quê |
|---|---|---|---|
| `bancos/interno` | AstraBytes OrcaOne (interno) | `vcshisnhmkuxapvlhozg` | O painel da empresa (`painel.astrabytes.com.br`) |
| `bancos/comercial` | AstraBytes comercial | `vdsvcjughzpvqtbrdbtp` | A versão para clientes (ainda sem tabelas) |

Cada pasta tem o **próprio histórico** de migrations. Os dois bancos não têm o mesmo
formato: o interno usa o modelo de documento do app de hoje; o comercial vai nascer
relacional, com RLS por papel. O que valer para os dois é copiado nas duas pastas.

## Uma vez por PC

O `supabase login` é um só por PC e fica com o **OrcaOne**. O AstraBytes usa o
próprio token, lido de `.env.supabase` (fora do Git), sem mexer nesse login.

1. Em supabase.com, logado na **conta do AstraBytes**: Account → Access Tokens →
   Generate new token.
2. Crie `.env.supabase` na raiz do `rainbyte-neo`:
   ```
   SUPABASE_ACCESS_TOKEN=sbp_...
   ```
   Opcional, para não digitar a senha do banco a cada comando:
   `SUPABASE_DB_PASSWORD_INTERNO=...` e `SUPABASE_DB_PASSWORD_COMERCIAL=...`
3. Ligue as pastas aos projetos:
   ```
   npm run banco:interno:ligar
   npm run banco:comercial:ligar
   ```

Não rode `supabase login` nesta pasta: ele troca o login do OrcaOne.

## Mudar o banco

```
npm run banco:interno:nova -- adiciona_campo_x     # cria o arquivo em bancos/interno/supabase/migrations
#   escreva o SQL no arquivo criado
npm run banco:interno:testar     # mostra o que vai aplicar, sem aplicar
npm run banco:interno            # aplica o que falta
npm run banco:interno:status     # o que já foi aplicado (local × remoto)
```

O mesmo vale trocando `interno` por `comercial`.

## Regras

1. **Nunca edite uma migration que já foi aplicada.** Para corrigir, crie outra.
2. **Banco antes do site.** O Cloudflare Pages publica a cada push na `main`.
   Aplique a migration, depois dê o push. Mudança que remove ou renomeia coluna:
   primeiro adicione a nova, publique o código, e remova a antiga numa migration depois.
3. **Migration e código no mesmo commit.**
4. Chave que vai no app: só a **publishable/anon**. A `service_role` e a senha do banco
   nunca entram no repositório.

## Primeiro acesso do interno

Depois do primeiro `npm run banco:interno`: crie o seu login em Authentication → Users
e rode `bancos/interno/primeiro_acesso.sql` no SQL Editor (trocando o e-mail).
Desligue **"Allow new users to sign up"** em Authentication → Sign In / Providers.
