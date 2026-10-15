import React, { useState } from 'react';
import { Ban } from 'lucide-react';
import { NcModal, NcSelect, NcButton, NcEmpty } from '../../neo';
import { useCollection } from '../../dados/store.js';
import { ligarDeploy, dispensarDeploy } from './regras.js';

/* DeployPromptModal do RainByte: a tarefa foi para a entrega e
   ainda não tem deploy ligado. Três saídas: ligar um deploy que
   está sem tarefa, dizer que não precisa (não pergunta mais) ou
   deixar para depois. Única versão: o quadro, a Sprint atual e a
   aba "Sem deploy" de Código e CI/CD abrem este mesmo diálogo. */

export default function ModalDeploy({ tarefa, onAviso, onClose }) {
  const deploys = useCollection('deploys');
  const livres = deploys.filter((d) => !d.tarefa_id);
  const [escolhido, setEscolhido] = useState(livres[0]?.id || '');

  return (
    <NcModal
      title={`${tarefa.codigo} foi entregue. Teve deploy?`}
      description={`“${tarefa.titulo}” ainda não tem deploy ligado. Ligue um agora, diga que não precisa ou decida depois.`}
      fecharLabel="Decidir depois"
      acaoLabel={livres.length ? 'Ligar este deploy' : undefined}
      acaoDisabled={!escolhido}
      acao={livres.length ? () => { ligarDeploy(tarefa, escolhido); onAviso(`${tarefa.codigo} ligada ao deploy.`); onClose(); } : undefined}
      onClose={onClose}
    >
      {livres.length ? (
        <NcSelect
          label="Qual deploy levou esta tarefa?"
          value={escolhido}
          onChange={setEscolhido}
          options={livres.map((d) => ({ value: d.id, label: `${d.ambiente || '—'} · ${d.versao || d.id} · ${d.quando || ''}` }))}
        />
      ) : (
        <NcEmpty title="Nenhum deploy livre agora">
          Quando sair um deploy, ligue a tarefa a ele pela tela Código e CI/CD.
        </NcEmpty>
      )}
      <NcButton
        size="sm"
        variant="quiet"
        Icon={Ban}
        onClick={() => { dispensarDeploy(tarefa); onAviso(`Certo — ${tarefa.codigo} não precisa de deploy.`); onClose(); }}
      >
        Não precisa de deploy
      </NcButton>
    </NcModal>
  );
}

export { ModalDeploy as ModalDeployTarefa };
