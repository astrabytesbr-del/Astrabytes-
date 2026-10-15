import React from 'react';
import { Megaphone, Pin, PinOff, Send, EyeOff } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcAvatars } from '../../neo';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { hojeBR, quando, cmpData } from '../../dados/datas.js';
import { baixarCsv } from '../../app/exportar.js';
import { orcaoneReady, conexaoOrcaone } from '../../integracoes/orcaone.js';
import { publicarAviso, alternarAviso } from '../../integracoes/orcaoneNegocio.js';
import { usuarioAtual, usuarioPode } from '../sistema/Usuarios.jsx';
import { nomesDoCadastro } from '../sistema/Cadastros.jsx';

/* Comunicado pode sair também como aviso no app do OrcaOne (a
   faixa que os assinantes veem). Desligado por padrão: o mural é
   do time; ir para o cliente é decisão de quem publica. */
const textoParaApp = (c) => `${c.titulo}${c.corpo ? `: ${c.corpo}` : ''}`.replace(/\s+/g, ' ').slice(0, 280);
async function levarAoOrcaone(c, onAviso) {
  if (conexaoOrcaone() !== 'open') { onAviso?.('Entre no OrcaOne em Configurações → Integrações.'); return; }
  try {
    const id = await publicarAviso({ texto: textoParaApp(c) });
    store.update('comunicados', c.id, { oo_anuncio: id, oo_ativo: true });
    onAviso?.('Também está no app do OrcaOne.');
  } catch (e) { onAviso?.(`OrcaOne recusou: ${e.message}`); }
}

/* Comunicados internos: o mural do time. Abrir marca como lido
   (e "Lido por" mostra quem já viu). Publicar avisa todo mundo
   pelo sino. */

const lidoPorMim = (c) => (c.lido_por || []).includes(CURRENT_USER.colaborador_id);

// Assuntos do comunicado (Geral, RH, Tecnologia, Comercial no RainByte; RH aqui é "Pessoas").
// Lista em Cadastros → Assuntos de comunicado; vazia, vale o padrão.
const assuntos = () => nomesDoCadastro('categoria_comunicado');

/* Quem publica (comunicacao:broadcast do RainByte):
   - bloqueio individual de "Publicar comunicados" sempre impede;
   - com Configurações → Comunicação → "Só gestores publicam" ligado,
     só administrador, gestor ou quem recebeu a permissão;
   - desligado, todo o time publica. */
const PAPEIS_QUE_PUBLICAM = ['ADMIN', 'GESTOR'];
function podePublicar() {
  const u = usuarioAtual();
  if (!u) return true;
  if ((u.permissoes_bloq || []).includes('comunicacao:publicar')) return false;
  if (!store.settings().comunicacao?.comGestor) return true;
  const p = store.get('papeis', u.papel_id);
  return PAPEIS_QUE_PUBLICAM.includes(p?.codigo) || usuarioPode(u, 'comunicacao:publicar');
}

function exportarLista(lista, onAviso) {
  baixarCsv(`comunicados-${new Date().toISOString().slice(0, 10)}.csv`, [
    { rotulo: 'Título', valor: 'titulo' }, { rotulo: 'Assunto', valor: 'categoria' }, { rotulo: 'Publicado por', valor: (c) => nomeColaborador(c.autor_id) },
    { rotulo: 'Data', valor: 'data' }, { rotulo: 'Mensagem', valor: 'corpo' }, { rotulo: 'Fixado', valor: (c) => (c.fixado ? 'sim' : 'não') },
    { rotulo: 'Lido por', valor: (c) => (c.lido_por || []).length },
  ], lista);
  onAviso?.('Lista baixada. Abre direto no Excel.');
}

const cfg = {
  colecao: 'comunicados',
  depende: ['colaboradores', 'settings', 'cadastros'],
  nomePlural: 'comunicados',
  layout: 'lista',
  objetivo: (t) => `${t.filter((c) => !lidoPorMim(c)).length} que você ainda não leu`,
  busca: (c) => `${c.titulo} ${c.corpo} ${c.categoria}`,
  get chips() {
    return [
      { id: 'naolidos', label: 'Não lidos', filtro: (c) => !lidoPorMim(c) },
      { id: 'fixados', label: 'Fixados', filtro: (c) => c.fixado },
      ...assuntos().map((x) => ({ id: x, label: x, filtro: (c) => c.categoria === x })),
    ];
  },
  metricas: (t) => [
    { label: 'Comunicados', value: t.length, hint: 'publicados', tone: 'blue' },
    { label: 'Fixados', value: t.filter((c) => c.fixado).length, hint: 'em destaque', tone: 'gold' },
    { label: 'Não lidos', value: t.filter((c) => !lidoPorMim(c)).length, hint: 'por você', tone: t.some((c) => !lidoPorMim(c)) ? 'orange' : 'green' },
  ],
  // O EXPORTAR do CrudListView: a lista como está na tela (botão do TelaRegistros).
  exportar: (lista, ctx) => exportarLista(lista, ctx?.onAviso),
  ordenar: (a, b) => (Number(b.fixado) - Number(a.fixado)) || cmpData('data')(a, b),
  // Abrir é ler: marca como lido na primeira vez.
  aoAbrir: (c) => {
    if (!lidoPorMim(c)) store.update('comunicados', c.id, { lido_por: [...(c.lido_por || []), CURRENT_USER.colaborador_id] });
  },
  linha: (c) => {
    return {
      lead: c.fixado ? { Icon: Pin, tone: 'orange' } : { iniciais: iniciais(c.autor_id) },
      titulo: c.titulo,
      sub: `${nomeColaborador(c.autor_id)} · ${c.categoria} · ${quando(c.data)} · lido por ${(c.lido_por || []).length}`,
      tags: [!lidoPorMim(c) && { texto: 'Novo', tone: 'orange', dot: true }],
    };
  },
  detalhe: (c) => {
    return [['Publicado por', nomeColaborador(c.autor_id)], ['Quando', `${c.data} · ${quando(c.data)}`], ['Assunto', c.categoria],
      c.oo_anuncio && ['No app do OrcaOne', c.oo_ativo ? 'no ar para os assinantes' : 'tirado do ar']];
  },
  extra: (c) => (
    <>
      <NcSection><p className="nc-leitura">{c.corpo}</p></NcSection>
      <NcSection title={`Lido por ${(c.lido_por || []).length}`}>
        <NcAvatars ids={c.lido_por || []} resolve={iniciais} />
      </NcSection>
    </>
  ),
  acoes: (c, { onAviso }) => [
    orcaoneReady && !c.oo_anuncio && { label: 'Publicar no OrcaOne', Icon: Send, quiet: true, onClick: () => levarAoOrcaone(c, onAviso) },
    orcaoneReady && c.oo_anuncio && {
      label: c.oo_ativo ? 'Tirar do OrcaOne' : 'Voltar ao OrcaOne', Icon: c.oo_ativo ? EyeOff : Send, quiet: true,
      onClick: () => alternarAviso(c.oo_anuncio, !c.oo_ativo).then(() => { store.update('comunicados', c.id, { oo_ativo: !c.oo_ativo }); onAviso(c.oo_ativo ? 'Saiu do app do OrcaOne.' : 'De volta ao app do OrcaOne.'); }).catch((e) => onAviso(e.message)),
    },
    { label: c.fixado ? 'Desafixar' : 'Fixar no topo', Icon: c.fixado ? PinOff : Pin, quiet: true, onClick: () => { store.update('comunicados', c.id, { fixado: !c.fixado }); onAviso(c.fixado ? 'Desafixado.' : 'Fixado no topo.'); } },
  ],
  podeEditar: (c) => c.autor_id === CURRENT_USER.colaborador_id,
  campos: [
    { k: 'titulo', l: 'Qual é o assunto?', t: 'texto', obrigatorio: true, foco: true },
    { k: 'categoria', l: 'Sobre o quê?', t: 'segmentado', opcoes: () => assuntos() },
    { k: 'corpo', l: 'A mensagem', t: 'longo', placeholder: 'Escreva o comunicado' },
    { k: 'fixado', l: 'Fixar no topo', t: 'switch' },
    { k: 'no_orcaone', l: 'Mostrar também no app do OrcaOne (para os assinantes)', t: 'switch', quando: () => orcaoneReady },
  ],
  form: {
    titulo: 'Novo comunicado', descricao: 'Todo o time recebe um aviso no sino.', acao: 'Publicar',
    validar: () => (podePublicar() ? {} : { titulo: 'Seu papel não publica comunicados (Configurações → Comunicação). Peça a um gestor.' }),
    padrao: () => ({ categoria: assuntos().includes('Geral') ? 'Geral' : assuntos()[0], fixado: !!store.settings().comunicacao?.comFixar, autor_id: CURRENT_USER.colaborador_id, data: hojeBR(), lido_por: [CURRENT_USER.colaborador_id] }),
    aoCriar: (c, ctx) => {
      store.notificar({ titulo: `Comunicado: ${c.titulo}`, detalhe: (c.corpo || '').slice(0, 80), categoria: 'Comunicados', rota: `comunicacao/${c.id}` });
      if (c.no_orcaone) levarAoOrcaone(c, ctx?.onAviso);
    },
    avisoCriado: () => 'Publicado. O time foi avisado.',
  },
  dock: {
    contexto: (v) => ({ title: `${v.length} comunicados`, subtitle: `${v.filter((c) => !lidoPorMim(c)).length} não lido(s)` }),
    acao: { Icon: Megaphone, title: 'Novo comunicado', subtitle: 'Avisa o time todo' },
  },
};

export default function Comunicacao(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}

