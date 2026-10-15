import React from 'react';
import { Award, Heart } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcList, NcRow, NcAvatar, NcTag } from '../../neo';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { hojeBR, quando, cmpData, noMesAtual } from '../../dados/datas.js';

/* Reconhecimento (CulturaView › Kudos do RainByte): um obrigado
   público entre colegas. Como no original, escolhe-se de quem e
   para quem (para e mensagem são obrigatórios). O ranking do mês é
   contado, não premiado — serve para lembrar quem anda segurando
   o time. */

const cfg = {
  colecao: 'kudos',
  depende: ['colaboradores'],
  nomePlural: 'reconhecimentos',
  layout: 'lista',
  objetivo: (t) => `${t.filter((k) => noMesAtual(k.data)).length} reconhecimentos neste mês`,
  busca: (k) => `${nomeColaborador(k.de_id)} ${nomeColaborador(k.para_id)} ${k.mensagem}`,
  chips: [{ id: 'meus', label: 'Para mim', filtro: (k) => k.para_id === CURRENT_USER.colaborador_id }],
  ordenar: cmpData('data'),
  topo: (todos) => {
    const cont = {};
    todos.filter((k) => noMesAtual(k.data)).forEach((k) => { cont[k.para_id] = (cont[k.para_id] || 0) + 1; });
    const ranking = Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (!ranking.length) return null;
    return (
      <NcSection title="Mais lembrados neste mês">
        <NcList>
          {ranking.map(([id, n]) => (
            <NcRow key={id} statica>
              <span className="nc-row-lead"><NcAvatar iniciais={iniciais(id)} size="sm" /></span>
              <span className="nc-row-main"><strong>{nomeColaborador(id)}</strong><small>{store.get('colaboradores', id)?.cargo}</small></span>
              <span className="nc-row-side"><NcTag tone="orange">{n} reconhecimento{n === 1 ? '' : 's'}</NcTag></span>
            </NcRow>
          ))}
        </NcList>
      </NcSection>
    );
  },
  linha: (k) => ({
    lead: { Icon: Heart, tone: 'coral' },
    titulo: `${nomeColaborador(k.de_id).split(' ')[0]} para ${nomeColaborador(k.para_id).split(' ')[0]}`,
    sub: `“${k.mensagem}” · ${quando(k.data)}`,
  }),
  detalhe: (k) => [['De', nomeColaborador(k.de_id)], ['Para', nomeColaborador(k.para_id)], ['Mensagem', k.mensagem], ['Quando', `${k.data} · ${quando(k.data)}`]],
  podeEditar: (k) => k.de_id === CURRENT_USER.colaborador_id,
  podeApagar: (k) => k.de_id === CURRENT_USER.colaborador_id,
  campos: [
    { k: 'de_id', l: 'De quem?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'para_id', l: 'Quem merece o reconhecimento?', t: 'select', novo: 'colaboradores', opcoes: (f) => opColaboradores('Escolha a pessoa').filter((o) => !o.value || o.value !== f.de_id), meia: true, obrigatorio: true, erro: 'Escolha quem vai receber.' },
    { k: 'mensagem', l: 'Pelo quê?', t: 'longo', obrigatorio: true, placeholder: 'Ex.: segurou o atendimento da Delta no sábado' },
  ],
  form: {
    titulo: 'Reconhecer alguém', descricao: 'Fica visível para todo o time.', acao: 'Publicar',
    dock: 'Reconhecer alguém', dockSub: 'Um obrigado público',
    padrao: () => ({ de_id: CURRENT_USER.colaborador_id, para_id: '', data: hojeBR() }),
    tituloEditar: () => 'Editar reconhecimento',
    validar: (f) => ({ para_id: f.para_id && f.para_id === f.de_id ? 'Escolha outra pessoa — reconhecimento é para um colega.' : null }),
    aoCriar: (k) => store.notificar({ titulo: `${nomeColaborador(k.de_id).split(' ')[0]} reconheceu seu trabalho`, detalhe: k.mensagem, categoria: 'Sua equipe', rota: 'reconhecimento' }),
    avisoCriado: () => 'Publicado. Obrigado por reconhecer!',
  },
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'reconhecimentos.csv',
    colunas: [
      { rotulo: 'De', valor: (k) => nomeColaborador(k.de_id) }, { rotulo: 'Para', valor: (k) => nomeColaborador(k.para_id) },
      { rotulo: 'Mensagem', valor: 'mensagem' }, { rotulo: 'Quando', valor: 'data' },
    ],
  },
  dock: { contexto: (v) => ({ title: `${v.length} reconhecimentos`, subtitle: 'do mais novo ao mais antigo' }), acao: { Icon: Award, title: 'Reconhecer alguém', subtitle: 'Um obrigado público' } },
};

export default function Reconhecimento(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
