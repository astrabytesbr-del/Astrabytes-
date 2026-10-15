import React, { useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal, Check } from 'lucide-react';
import { NcChip, NcSearch, NcSpacer, NcButton, NcModal, NcList, NcRow, NcTag } from '../../neo';
import { NcSwitch } from '../../neo/NcFields.jsx';

/* Barra do quadro no celular — UMA linha:
     [Quadro ▾]  [Filtros (n)]  ·····  [Buscar] [⋮]
   O quadro e os filtros rápidos ("Só as minhas", "Atrasadas")
   vão para folhas de baixo; a busca abre quando tocada (ou fica
   aberta enquanto tem texto). Desktop não usa esta barra. */
export default function BarraQuadroMovel({
  quadroNome, quadros, quadroAtual, onTrocarQuadro,
  termo, onTermo, rapidos, filtrosAtivos, onMaisFiltros, mais, rotuloBusca = 'Buscar tarefas',
}) {
  const [folha, setFolha] = useState(null); // 'quadro' | 'filtros'
  const [buscando, setBuscando] = useState(false);
  const ativos = filtrosAtivos + rapidos.filter((r) => r.active).length;
  const busca = buscando || Boolean(termo);

  return (
    <>
      <div className="nc-qm-barra">
        <NcChip Icon={ChevronDown} onClick={() => setFolha('quadro')}>{quadroNome}</NcChip>
        <NcChip Icon={SlidersHorizontal} active={ativos > 0} onClick={() => setFolha('filtros')}>
          {ativos ? `Filtros (${ativos})` : 'Filtros'}
        </NcChip>
        <NcSpacer />
        {!busca && <NcButton size="icon" variant="quiet" Icon={Search} aria-label={rotuloBusca} onClick={() => setBuscando(true)} />}
        {mais}
      </div>
      {busca && (
        <NcSearch value={termo} onChange={onTermo} placeholder="Buscar por código, nome ou etiqueta" label={rotuloBusca} />
      )}

      {folha === 'quadro' && (
        <NcModal title="Qual quadro?" description="Desenvolvimento e os quadros de cada área." fecharLabel="Fechar" onClose={() => setFolha(null)}>
          <NcList>
            {quadros.map((q) => (
              <NcRow key={q.value} selected={q.value === quadroAtual} onClick={() => { onTrocarQuadro(q.value); setFolha(null); }}>
                <span className="nc-row-main"><strong>{q.label}</strong></span>
                {q.value === quadroAtual && <span className="nc-row-side"><NcTag tone="blue"><Check strokeWidth={2.2} aria-hidden="true" /> Aberto</NcTag></span>}
              </NcRow>
            ))}
          </NcList>
        </NcModal>
      )}

      {folha === 'filtros' && (
        <NcModal title="Filtrar o quadro" description="Vale para todas as etapas." fecharLabel="Pronto" onClose={() => setFolha(null)}>
          {rapidos.map((r) => (
            <NcSwitch key={r.id} label={r.label} checked={r.active} onChange={r.onClick} />
          ))}
          <NcButton Icon={SlidersHorizontal} onClick={() => { setFolha(null); onMaisFiltros(); }}>
            {filtrosAtivos ? `Mais filtros e ordem (${filtrosAtivos})` : 'Mais filtros e ordem'}
          </NcButton>
        </NcModal>
      )}
    </>
  );
}
