import React from 'react';
import { PlugZap, TriangleAlert } from 'lucide-react';
import { NcEmpty, NcButton } from '../../neo';

/* O que toda tela da casa OrcaOne mostra quando ainda não dá
   para ler: sem login, sem permissão da área, ou carregando. */
export function EstadoOrcaone({ d, area, onIr }) {
  if (d.conexao !== 'open') {
    return (
      <NcEmpty Icon={PlugZap} title="OrcaOne desconectado">
        Entre com a conta de admin do OrcaOne em Configurações → Integrações.{' '}
        <NcButton size="sm" variant="quiet" onClick={() => onIr('cfg-integracoes')}>Ir para Integrações</NcButton>
      </NcEmpty>
    );
  }
  if (d.erro) return <NcEmpty Icon={TriangleAlert} title="Não deu para ler">{d.erro} {area ? `(área "${area}" no painel admin do OrcaOne)` : ''}</NcEmpty>;
  if (!d.valor) return <NcEmpty Icon={PlugZap} title="Lendo o OrcaOne…" />;
  return null;
}
