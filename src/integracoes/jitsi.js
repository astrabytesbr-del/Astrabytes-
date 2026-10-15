import { store, CURRENT_USER, nomeColaborador } from '../dados/store.js';

/* =========================================================
   SALAS DE REUNIÃO — Jitsi Meet
   =========================================================
   Portado do RainByte (MeetingsView): cada reunião online
   ganha uma sala única e estável, sem conta e sem backend.
   "Chamar participantes" faz tocar o app de quem participa
   (coleção `ligacoes`), com aviso no sino.

   ⚠ meet.jit.si pública: embutida num site, a chamada é
   encerrada em 5 minutos (regra do Jitsi desde 2024). Por isso
   o padrão é abrir em aba nova; dentro do app, só com servidor
   próprio ou JaaS (Configurações → Integrações).
   ========================================================= */

const PADRAO = { jitsiDominio: 'meet.jit.si', jitsiPrefixo: 'RainByte', jitsiEmbutir: false };
export const configJitsi = () => ({ ...PADRAO, ...(store.settings().integracoes || {}) });

const slug = (t) => String(t || 'Reuniao')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Reuniao';

/** Nome da sala: fixo pela reunião (o id não muda, o link também não). */
export function nomeDaSala(r) {
  if (r?.sala) return r.sala;
  return `${slug(configJitsi().jitsiPrefixo)}-${slug(r?.assunto)}-${r?.id ?? ''}`;
}
export const linkDaSala = (r) => `https://${configJitsi().jitsiDominio.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/${nomeDaSala(r)}`;

/** Reunião online? (campo novo `online`, ou local que é claramente virtual.) */
export const ehOnline = (r) => r?.online ?? /online|meet|jitsi|zoom|teams|v[ií]deo/i.test(String(r?.local || ''));
/** Só reunião marcada tem chamada — concluída ou cancelada, não. */
export const podeEntrar = (r) => r?.status === 'agendada' && ehOnline(r);

export function abrirEmAba(r) {
  try { window.open(linkDaSala(r), '_blank', 'noopener'); } catch { /* bloqueador de pop-up */ }
}

export async function copiarLink(r) {
  const link = linkDaSala(r);
  try { await navigator.clipboard.writeText(link); return true; } catch { return false; }
}

/** Faz tocar o app de cada participante (menos você). */
export function chamarParticipantes(r) {
  const para = [...new Set([...(r.participantes || []), r.organizador_id])].filter((id) => id && id !== CURRENT_USER.colaborador_id);
  if (!para.length) return 0;
  para.forEach((id) => {
    store.insert('ligacoes', {
      para: id, de: CURRENT_USER.colaborador_id, reuniao_id: r.id, titulo: r.assunto,
      sala: nomeDaSala(r), link: linkDaSala(r), quando: new Date().toISOString(), status: 'tocando',
    });
    store.notificar({
      titulo: `${CURRENT_USER.nome.split(' ')[0]} está chamando para a reunião`,
      detalhe: `${r.assunto} — para ${nomeColaborador(id)}`, categoria: 'Reuniões', prioridade: 'alta', rota: `agenda/${r.id}`,
    });
  });
  return para.length;
}

/* External API do Jitsi: carregada uma vez, do próprio servidor. */
let carregando = null;
export function carregarApiJitsi() {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  if (carregando) return carregando;
  const dominio = configJitsi().jitsiDominio.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  carregando = new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = `https://${dominio}/external_api.js`;
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => { carregando = null; erro(new Error('não carregou')); };
    document.body.appendChild(s);
  });
  return carregando;
}
