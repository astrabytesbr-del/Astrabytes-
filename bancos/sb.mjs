#!/usr/bin/env node
/* Supabase CLI com o token da conta do AstraBytes.
   O `supabase login` é um só por PC (o OrcaOne usa o dele). Aqui o token
   vem de .env.supabase (fora do Git) e vale só para este comando — o
   login global do PC fica intacto.

   .env.supabase (na raiz do rainbyte-neo):
     SUPABASE_ACCESS_TOKEN=sbp_...            (conta do AstraBytes)
     SUPABASE_DB_PASSWORD_INTERNO=...         (opcional: não pergunta a senha)
     SUPABASE_DB_PASSWORD_COMERCIAL=...       (opcional)
*/
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const arquivo = join(raiz, '.env.supabase');
const vars = {};
if (existsSync(arquivo)) {
  for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !linha.trim().startsWith('#')) vars[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
if (!vars.SUPABASE_ACCESS_TOKEN) {
  console.error('\nFalta o token da conta do AstraBytes.');
  console.error('1) supabase.com (logado na conta do AstraBytes) → Account → Access Tokens → Generate new token');
  console.error(`2) crie ${arquivo} com a linha:  SUPABASE_ACCESS_TOKEN=sbp_...\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
const banco = (args[args.indexOf('--workdir') + 1] || '').split(/[\\/]/).pop();   // interno | comercial
const env = { ...process.env, SUPABASE_ACCESS_TOKEN: vars.SUPABASE_ACCESS_TOKEN };
const senha = vars[`SUPABASE_DB_PASSWORD_${banco.toUpperCase()}`];
if (senha) env.SUPABASE_DB_PASSWORD = senha;
else delete env.SUPABASE_DB_PASSWORD;   // nunca herda a senha de outro projeto

const r = spawnSync('npx', ['--yes', 'supabase', ...args], { stdio: 'inherit', env, cwd: raiz, shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
