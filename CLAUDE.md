# AstraBytes (rainbyte-neo)

Um repositório, **dois apps** e **dois bancos**. Toda mudança deve considerar os dois.

| | Interno | Comercial |
|---|---|---|
| Para quê | Gestão da própria empresa (suporte, WhatsApp, tarefas, financeiro, admin do OrcaOne) | Produto vendido a clientes (futuro) |
| Endereço | `painel.astrabytes.com.br` (atrás do Cloudflare Access) | `app.astrabytes.com.br` (ainda não publicado) |
| Supabase | `vcshisnhmkuxapvlhozg` | `vdsvcjughzpvqtbrdbtp` |
| Migrations | `bancos/interno/supabase/migrations` | `bancos/comercial/supabase/migrations` |
| Modelo de dados | Documento: `app_state` (uma linha jsonb por coleção, prefixo `neo:`), `users`, `orgs` | Relacional multi-cliente com RLS por `org_id` e papel (a desenhar) |
| Status | Em uso | Banco vazio, sem deploy |

## Regras para qualquer mudança

1. **Diga a qual app a mudança vale**: interno, comercial ou os dois. Na dúvida, pergunte.
2. **Módulos só do interno** não podem vazar para o comercial: admin do OrcaOne
   (`src/integracoes/orcaone*.js`), ponte própria do WhatsApp/Evolution (`wa-bridge`,
   `evolution`), email-bridge local. Quando a edição comercial existir, eles ficam
   atrás de `VITE_EDICAO=interno` (variável ainda não implementada; até lá o build é o interno).
3. **Mudou o banco → migration**, nunca SQL solto:
   - `npm run banco:interno:nova -- nome` / `npm run banco:comercial:nova -- nome`
   - aplicar com `npm run banco:interno` / `npm run banco:comercial`
   - se vale para os dois, uma migration em **cada** pasta (os históricos são separados
     e os modelos são diferentes; não force uma pasta comum)
   - nunca edite migration já aplicada
4. **Banco antes do site**: o Cloudflare Pages publica a cada push na `main`. Mudança que
   remove/renomeia coluna: adicionar → publicar código → remover numa migration depois.
5. **Migration e código no mesmo commit.**
6. O Supabase CLI deste projeto usa o token de `.env.supabase` via `bancos/sb.mjs`.
   **Não rodar `supabase login`** aqui (o login global do PC é do OrcaOne).

## Segurança (inviolável)

- No navegador só a chave **publishable/anon**. `service_role`, senha do banco, token do
  Supabase CLI (`sbp_`) e apikey da Evolution nunca entram no código nem no Git.
- A apikey da Evolution fica só em `evolution/.env` (a ponte usa; o app fala com a ponte por token).
- Senha do OrcaOne nunca no código nem no env (login na tela).
- Não guardar dados pessoais de assinantes do OrcaOne no banco do AstraBytes.
- No banco interno, permissões por papel são aplicadas pelo app (modelo de documento);
  o banco só garante o isolamento por org. O comercial **não** pode herdar esse limite.
- `.env*`, `evolution/segredos/`, `*.sql` fora de `bancos/`, `*.p8`, `*.pem` e
  `google-services.json` estão no `.gitignore`. Confira antes de commitar.

## Fora deste repositório

- **OrcaOne** é outro produto, outro repositório e outro banco (outra conta Supabase).
  SQL do OrcaOne (ex.: `docs/orcaone-sql/`) vai para as migrations do repositório do OrcaOne.
  Não escrever no repositório do OrcaOne sem pedir.

## Código e interface

- React 19 + Vite 7, design system **Neo Classic** (`src/neo`). Use a skill `neo-classic`.
- Antes de entregar: `python3 <skill neo-classic>/scripts/auditar.py .` com 0 erros e `npm run build`.
- Dados só pelo `store` (`src/dados/store.js`); nada de array mockado em tela.
- **Celular: teto de altura na área de cima** — cabeçalho 52 px + barra da tela 152 px (3 linhas)
  = 204 px fixos acima da lista; controles com altura máxima. Garantido pelo `NcPanel`
  (nunca monte `nc-panel-toolbar` à mão). Regra completa em `docs/regra-celular.md`.
- Regras de produto em `docs/` (ex.: `docs/regra-compositor-e-suporte.md` — ciclo
  Aguardando/Abertos/Encerrados e "atendente vê só os próprios").

## Infra

- Site: Cloudflare Workers com assets estáticos (`wrangler.jsonc`, worker `astrabytes`, build `npm run build`, saída `dist`, `NODE_VERSION=22`). Variáveis `VITE_*` em Settings → **Build** (não runtime). Rotas com `#/`: arquivo inexistente responde 404 de propósito.
- Service worker (`public/sw.js`): ao mudar a estratégia de cache, suba a `VERSAO`.
- Ponte do WhatsApp e email-bridge rodam no PC da empresa (docker em `evolution/`) e
  saem por Cloudflare Tunnel: `ponte.astrabytes.com.br`, `email.astrabytes.com.br`.
  A ponte aceita o painel por `APP_ORIGINS` em `evolution/.env`.
- App do celular: Capacitor 8 (`npm run mobile:*`, Node 22+), push pela ponte (`docs/app-celular.md`).
