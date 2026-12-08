/* =========================================================
   ARQUIVOS — anexos que precisam existir de verdade
   =========================================================

   Hoje: anexos da Base de conhecimento (o manual em PDF que o
   atendente manda pelo WhatsApp ou e-mail a partir dos Atalhos).

   • REMOTO (login no Supabase): bucket privado "arquivos", na pasta
     da org (`<org_id>/<pasta>/<id>-<nome>`). O RLS do Storage só deixa
     cada org ler a própria pasta (bancos/interno, migration de arquivos).
   • LOCAL (sem banco): só arquivos pequenos, guardados no próprio
     registro (data URL) — o navegador não aguenta mais que isso.

   O registro guarda { nome, tamanho, tipo, caminho } ou { …, dados }.
   ========================================================= */

import { supabase } from './supabase.js';
import { store } from './store.js';

const BUCKET = 'arquivos';
export const LIMITE_LOCAL = 2 * 1024 * 1024;   // 2 MB por arquivo no modo local

const remoto = () => Boolean(supabase && store.modo() === 'remoto' && store.org());
export const guardaArquivos = () => remoto();

const nomeSeguro = (n) => String(n || 'arquivo')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80);

const comoDataUrl = (f) => new Promise((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = () => erro(new Error('Não deu para ler o arquivo.'));
  r.readAsDataURL(f);
});

/** Guarda o arquivo e devolve o que vai no registro. */
export async function guardarArquivo(pasta, arquivo) {
  const base = { nome: arquivo.name, tamanho: arquivo.size, tipo: arquivo.type || 'application/octet-stream' };
  if (remoto()) {
    const id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}${Math.random()}`).slice(0, 8);
    const caminho = `${store.org()}/${pasta}/${id}-${nomeSeguro(arquivo.name)}`;
    const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: base.tipo, upsert: false });
    if (error) throw new Error(`Não deu para guardar ${arquivo.name}: ${error.message}`);
    return { ...base, caminho };
  }
  if (arquivo.size > LIMITE_LOCAL) {
    throw new Error(`${arquivo.name} passa de 2 MB: sem o banco conectado o arquivo não cabe no navegador.`);
  }
  return { ...base, dados: await comoDataUrl(arquivo) };
}

/** O anexo tem o arquivo de verdade (dá para mandar)? */
export const temArquivo = (ax) => Boolean(ax && (ax.caminho || ax.dados || ax.url));

/** Arquivo pronto para anexar no WhatsApp/e-mail. */
export async function abrirArquivo(ax) {
  let blob;
  if (ax.caminho) {
    if (!supabase) throw new Error('O banco não está configurado neste app.');
    const { data, error } = await supabase.storage.from(BUCKET).download(ax.caminho);
    if (error) throw new Error(`Não deu para buscar ${ax.nome}: ${error.message}`);
    blob = data;
  } else if (ax.dados || ax.url) {
    const r = await fetch(ax.dados || ax.url);
    if (!r.ok) throw new Error(`Não deu para buscar ${ax.nome}.`);
    blob = await r.blob();
  } else {
    throw new Error(`${ax.nome} foi registrado sem o arquivo. Abra o artigo e anexe de novo.`);
  }
  return new File([blob], ax.nome, { type: ax.tipo || blob.type || 'application/octet-stream' });
}

/** Link que abre o arquivo sem login (vence em `dias`). Só no remoto. */
export async function linkTemporario(ax, dias = 7) {
  if (ax.url) return ax.url;
  if (!ax.caminho || !supabase) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(ax.caminho, dias * 86400, { download: ax.nome });
  if (error) throw new Error(error.message);
  return data?.signedUrl || null;
}

/** Abre o anexo numa aba (ler/baixar). */
export async function verArquivo(ax) {
  const url = ax.caminho ? await linkTemporario(ax, 1) : (ax.dados || ax.url);
  if (!url) throw new Error('Arquivo indisponível.');
  if (ax.dados) {
    const f = await abrirArquivo(ax);
    window.open(URL.createObjectURL(f), '_blank', 'noopener');
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
