import React, { useState } from 'react';
import { Megaphone, Plus, EyeOff, Eye } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSection, NcList, NcRow, NcTag, NcDock, NcEmpty, NcModal, NcButton,
} from '../../neo';
import { NcTexto, NcTextoLongo } from '../../neo/NcFields.jsx';
import { useDadoOrcaone, carregarAvisos, publicarAviso, alternarAviso } from '../../integracoes/orcaoneNegocio.js';
import { EstadoOrcaone } from './Estado.jsx';
import { qtd } from '../../dados/texto.js';

/* Avisos no app do OrcaOne: a faixa que todos os usuários veem
   ao entrar (novidade, manutenção, promoção). Publicar, tirar do
   ar e reativar daqui. Comunicados do RainByte também podem sair
   para cá com um clique (Conhecimento → Comunicados). */

export default function AvisosAppOrcaone({ nav, onIr, onAviso, canal }) {
  const d = useDadoOrcaone('avisos', carregarAvisos);
  const avisos = d.valor || [];
  const [novo, setNovo] = useState(null);
  const ativos = avisos.filter((a) => a.is_active);

  async function salvar() {
    if (!novo.texto.trim()) { onAviso('Escreva o aviso.'); return; }
    try { await publicarAviso(novo); setNovo(null); onAviso('Publicado — já aparece no app do OrcaOne.'); } catch (e) { onAviso(e.message); }
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Avisos no app" subtitle={d.valor ? `${ativos.length} no ar agora no OrcaOne` : 'A faixa de aviso que os usuários do OrcaOne veem'} />
        <NcPanel>
          {EstadoOrcaone({ d, area: 'admin', onIr }) || (
            <NcSection title="Avisos">
              {avisos.length === 0 ? <NcEmpty Icon={Megaphone} title="Nenhum aviso publicado" /> : (
                <NcList>
                  {avisos.map((a) => (
                    <NcRow key={a.id} statica>
                      <span className="nc-row-lead"><Megaphone strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${a.is_active ? 'purple' : 'gray'}`} /></span>
                      <span className="nc-row-main"><strong>{a.content}</strong><small>{new Date(a.created_at).toLocaleDateString('pt-BR')}{a.link ? ` · link: ${a.link_text || a.link}` : ''}</small></span>
                      <span className="nc-row-side">
                        <NcTag tone={a.is_active ? 'green' : 'gray'} dot={a.is_active}>{a.is_active ? 'No ar' : 'Fora do ar'}</NcTag>
                        <NcButton size="sm" variant="quiet" Icon={a.is_active ? EyeOff : Eye} onClick={() => alternarAviso(a.id, !a.is_active).then(() => onAviso(a.is_active ? 'Tirado do ar.' : 'De volta ao ar.')).catch((e) => onAviso(e.message))}>
                          {a.is_active ? 'Tirar do ar' : 'Pôr no ar'}
                        </NcButton>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Megaphone, title: `${ativos.length} ${qtd(ativos.length, 'aviso', 'avisos')} no ar`, subtitle: 'no app do OrcaOne' }}
        action={{ Icon: Plus, title: 'Novo aviso', subtitle: 'Aparece para todos os usuários', onClick: () => (d.conexao === 'open' ? setNovo({ texto: '', link: '', linkTexto: '' }) : onAviso('Entre no OrcaOne em Integrações.')) }}
      />
      {novo && (
        <NcModal title="Novo aviso no OrcaOne" description="Uma frase curta. Aparece como faixa no app de todos os usuários até você tirar do ar." fecharLabel="Cancelar" acaoLabel="Publicar" acao={salvar} onClose={() => setNovo(null)}>
          <NcTextoLongo label="Aviso" value={novo.texto} onChange={(v) => setNovo({ ...novo, texto: v })} placeholder="Ex.: Novidade: agora dá para enviar o orçamento direto pelo WhatsApp." />
          <div className="nc-form-row">
            <NcTexto label="Link" opcional value={novo.link} onChange={(v) => setNovo({ ...novo, link: v })} placeholder="https://…" />
            <NcTexto label="Texto do link" opcional value={novo.linkTexto} onChange={(v) => setNovo({ ...novo, linkTexto: v })} placeholder="Saiba mais" />
          </div>
        </NcModal>
      )}
    </>
  );
}
