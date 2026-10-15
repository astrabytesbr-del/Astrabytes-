import React from 'react';
import { Blocks, Store } from 'lucide-react';
import { NcStage, NcScreenTitle, NcPanel, NcSection, NcDock, NcTag, NcKv } from '../../neo';
import { NcSwitch } from '../../neo/NcFields.jsx';
import { useCollection, store } from '../../dados/store.js';
import { euPosso } from './Usuarios.jsx';

/* Apps e módulos (entitlements): o que esta organização tem
   ligado na Suite RainByte. Hoje é cadastro; a cobrança e a
   liberação de verdade vêm do billing (Fonte 21). */

export default function Modulos({ nav, onAviso, canal }) {
  const modulos = useCollection('modulos');
  const ativos = modulos.filter((m) => m.ativo).length;

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Apps e módulos" subtitle={`${ativos} de ${modulos.length} ligados nesta organização.`} />
        <NcPanel>
          <NcSection title="Suite RainByte">
            {modulos.map((m) => (
              m.fixo ? (
                <NcKv key={m.id} label={m.nome}><NcTag tone="green">Sempre ligado</NcTag> {m.descricao}</NcKv>
              ) : (
                <NcSwitch
                  key={m.id}
                  label={m.nome}
                  descricao={m.descricao}
                  checked={m.ativo}
                  onChange={(v) => {
                    // Entitlements: no original, só administrador (is_admin) mexe.
                    if (!euPosso('config:editar')) { onAviso('Seu papel não pode ligar ou desligar módulos.'); return; }
                    store.update('modulos', m.id, { ativo: v });
                    onAviso(`${m.nome} ${v ? 'ligado' : 'desligado'}.`);
                  }}
                />
              )
            ))}
          </NcSection>
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Blocks, title: `${ativos} módulos ligados`, subtitle: 'liberação real vem do plano contratado' }}
        action={{ Icon: Store, title: 'Conhecer outros módulos', subtitle: 'Falar com o comercial', onClick: () => onAviso('O catálogo de módulos chega com o billing da Suite.') }}
      />
    </>
  );
}
