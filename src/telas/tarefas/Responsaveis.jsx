import React from 'react';
import { X } from 'lucide-react';
import { NcSelect, NcChip } from '../../neo';
import { NcCampo } from '../../neo/NcFields.jsx';
import { opColaboradores } from '../../app/opcoes.js';
import { nomeColaborador } from '../../dados/store.js';

/* Vários responsáveis no mesmo card — o `ResponsavelSelect` +
   chips do RainByte. O primeiro da lista é o principal (é ele
   que conta na carga da Equipe e no Meu Dia). */

export default function Responsaveis({ label = 'Quem faz?', ids = [], onChange, erro, opcional }) {
  const restantes = opColaboradores().filter((o) => !ids.includes(o.value));
  return (
    <NcCampo
      label={label}
      opcional={opcional}
      erro={erro}
      ajuda={ids.length ? 'O primeiro nome é o responsável principal. Toque num nome para tirar.' : 'Pode escolher mais de uma pessoa.'}
    >
      {ids.length > 0 && (
        <div className="nc-chips">
          {ids.map((id) => (
            <NcChip key={id} active Icon={X} onClick={() => onChange(ids.filter((x) => x !== id))}>
              {nomeColaborador(id)}
            </NcChip>
          ))}
        </div>
      )}
      {/* O "+" cadastra a pessoa e já a acrescenta aos responsáveis. */}
      <NcSelect
        label="Adicionar responsável"
        compacto
        novo="colaboradores"
        onNovo={(id) => { if (id && !ids.includes(id)) onChange([...ids, id]); }}
        value=""
        onChange={(v) => { if (v) onChange([...ids, v]); }}
        options={[{ value: '', label: !restantes.length ? 'Todos já estão na lista' : ids.length ? 'Adicionar mais alguém' : 'Escolha quem faz' }, ...restantes]}
      />
    </NcCampo>
  );
}
