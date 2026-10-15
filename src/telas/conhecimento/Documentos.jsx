import React from 'react';
import { FileText, FileSpreadsheet, FileImage, FileArchive, Upload, Share2, Lock, Download, History } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcList, NcRow } from '../../neo';
import { store, nomeColaborador, CURRENT_USER } from '../../dados/store.js';
import { hojeBR, quando, cmpData, diasAte } from '../../dados/datas.js';
import { baixarCsv } from '../../app/exportar.js';
import { nomesDoCadastro, materializarPadrao } from '../sistema/Cadastros.jsx';

/* Documentos (DocsView do RainByte): os arquivos do time, por
   pasta, com descrição, versões e quem vê. O envio real vai para
   o Supabase Storage; até lá, o registro guarda nome, tipo,
   tamanho, pasta, autor e o histórico de versões.

   Pastas: cadastro "pasta_documento" (Configurações → Cadastros).
   Escolher "Outra pasta…" no envio cria a pasta na hora — é o
   "Nova pasta" do RainByte, sem sair do formulário. */

const ICONE = {
  PDF: [FileText, 'coral'], Documento: [FileText, 'blue'], Planilha: [FileSpreadsheet, 'green'], Imagem: [FileImage, 'purple'],
  Design: [FileImage, 'purple'], Compactado: [FileArchive, 'gold'], Texto: [FileText, 'blue'],
};
const TIPOS = ['PDF', 'Documento', 'Planilha', 'Imagem', 'Compactado', 'Texto', 'Design'];
// Pastas: Cadastros → Pastas de documentos; vazio, vale o padrão (DOC_PASTAS do RainByte).
const NOVA = '__nova';
const LIMITE_KB = 20 * 1024 * 1024; // 20 GB, como o painel de armazenamento do RainByte

const tam = (kb) => (kb >= 1048576 ? `${(kb / 1048576).toFixed(1).replace('.', ',')} GB` : kb >= 1024 ? `${(kb / 1024).toFixed(1).replace('.', ',')} MB` : `${kb} KB`);

function tipoPorNome(nome) {
  const ext = String(nome).split('.').pop().toLowerCase();
  if (ext === 'pdf') return 'PDF';
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'Documento';
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return 'Planilha';
  if (['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'].includes(ext)) return 'Imagem';
  if (['zip', 'rar', '7z'].includes(ext)) return 'Compactado';
  if (['fig', 'sketch'].includes(ext)) return 'Design';
  return 'Texto';
}

function pastas() {
  return [...new Set([...nomesDoCadastro('pasta_documento'), ...store.list('documentos').map((d) => d.pasta).filter(Boolean)])];
}

/** "Financeiro / Contas a pagar" — a árvore do original, pela pasta pai. */
function caminho(nome) {
  const cad = store.list('cadastros').filter((c) => c.tipo === 'pasta_documento');
  const partes = [nome];
  let atual = cad.find((c) => c.nome === nome);
  for (let i = 0; atual?.pai && i < 8; i += 1) { partes.unshift(atual.pai); atual = cad.find((c) => c.nome === atual.pai); }
  return partes.join(' / ');
}

const versoesDe = (d) => (d.versoes?.length ? d.versoes : [{ v: 'v1.0', data: d.data, autor_id: d.autor_id }]);

function exportar(lista, onAviso) {
  baixarCsv(`documentos-${new Date().toISOString().slice(0, 10)}.csv`, [
    { rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Pasta', valor: 'pasta' }, { rotulo: 'Tipo', valor: 'tipo' },
    { rotulo: 'Tamanho', valor: (d) => tam(d.tamanho) }, { rotulo: 'Modificado', valor: 'data' },
    { rotulo: 'Enviado por', valor: (d) => nomeColaborador(d.autor_id) }, { rotulo: 'Quem vê', valor: (d) => (d.compartilhado ? 'Todo o time' : 'Só quem enviou') },
  ], lista);
  onAviso?.('Lista baixada. Abre direto no Excel.');
}

const cfg = {
  colecao: 'documentos',
  depende: ['colaboradores', 'cadastros'],
  nomePlural: 'documentos',
  objetivo: (t) => `${t.length} arquivos · ${tam(t.reduce((s, d) => s + (d.tamanho || 0), 0))} no total`,
  busca: (d) => `${d.nome} ${d.pasta} ${d.tipo} ${d.descricao || ''} ${nomeColaborador(d.autor_id)}`,
  chips: [
    { id: 'meus', label: 'Enviados por mim', filtro: (d) => d.autor_id === CURRENT_USER.colaborador_id },
    { id: 'compartilhados', label: 'Compartilhados', filtro: (d) => d.compartilhado },
  ],
  // Uma aba por pasta que tem arquivo (as "abas" e a árvore do RainByte).
  get abas() {
    const usadas = pastas().filter((p) => store.list('documentos').some((d) => d.pasta === p));
    return [{ id: 'todas', label: 'Todas' }, ...usadas.slice(0, 7).map((p) => ({ id: p, label: p, filtro: (d) => d.pasta === p }))];
  },
  ordenar: cmpData('data'),
  metricas: (t) => {
    const total = t.reduce((s, d) => s + (d.tamanho || 0), 0);
    return [
      { label: 'Arquivos', value: t.length, hint: `${new Set(t.map((d) => d.pasta)).size} pastas`, tone: 'blue' },
      { label: 'Enviados hoje', value: t.filter((d) => diasAte(d.data) === 0).length, hint: 'novos no dia', tone: 'green' },
      { label: 'Compartilhados', value: t.filter((d) => d.compartilhado).length, hint: 'o time inteiro vê', tone: 'purple' },
      { label: 'Espaço usado', value: tam(total), hint: `${Math.round((total / LIMITE_KB) * 100)}% de ${tam(LIMITE_KB)}`, tone: 'gold' },
    ];
  },
  linha: (d) => {
    const [I, tone] = ICONE[d.tipo] || ICONE.Texto;
    return {
      lead: { Icon: I, tone },
      titulo: d.nome,
      sub: `${caminho(d.pasta)} · ${tam(d.tamanho)} · ${nomeColaborador(d.autor_id)} · ${quando(d.data)}`,
      tags: [d.compartilhado ? { texto: 'Compartilhado', tone: 'teal' } : { texto: 'Privado', tone: 'gray' }],
    };
  },
  detalhe: (d) => [
    ['Arquivo', d.nome], ['Tipo', d.tipo], ['Tamanho', tam(d.tamanho)], ['Pasta', caminho(d.pasta)],
    ['Enviado por', nomeColaborador(d.autor_id)], ['Modificado', `${d.data} · ${quando(d.data)}`],
    ['Quem vê', d.compartilhado ? 'Todo o time' : 'Só quem enviou'],
    ['Descrição', d.descricao || 'Sem descrição.'],
  ],
  extra: (d) => (
    <NcSection title="Versões">
      <NcList>
        {[...versoesDe(d)].reverse().map((v, i) => (
          <NcRow key={v.v}>
            <span className="nc-row-lead"><History strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${i === 0 ? 'green' : 'gray'}`} /></span>
            <span className="nc-row-main"><strong>{v.v}{i === 0 ? ' · atual' : ''}</strong><small>{v.data} · {nomeColaborador(v.autor_id)}</small></span>
          </NcRow>
        ))}
      </NcList>
    </NcSection>
  ),
  acoes: (d, { onAviso }) => [
    { label: 'Baixar', Icon: Download, onClick: () => onAviso('O download sai do Supabase Storage quando o envio real estiver ligado.') },
    { label: d.compartilhado ? 'Tornar privado' : 'Compartilhar com o time', Icon: d.compartilhado ? Lock : Share2, quiet: true, onClick: () => { store.update('documentos', d.id, { compartilhado: !d.compartilhado }); onAviso(d.compartilhado ? 'Agora só você vê.' : 'O time inteiro já vê.'); } },
  ],
  // Botão Exportar do TelaRegistros: a lista como está na tela.
  exportar: (lista, ctx) => exportar(lista, ctx?.onAviso),
  campos: [
    { k: 'nome', l: 'Qual é o nome do arquivo?', t: 'texto', obrigatorio: true, foco: true, placeholder: 'contrato-cliente.pdf' },
    { k: 'tipo', l: 'Que tipo de arquivo?', t: 'select', opcoes: [{ value: '', label: 'Descobrir pelo nome' }, ...TIPOS], meia: true },
    { k: 'tamanho', l: 'Tamanho (KB)', t: 'numero', meia: true },
    { k: 'pasta', l: 'Em qual pasta?', t: 'select', novo: 'cadastro:pasta_documento', opcoes: () => [...pastas().map((p) => ({ value: p, label: caminho(p) })), { value: NOVA, label: 'Outra pasta…' }] },
    { k: 'pasta_nova', l: 'Qual é o nome da pasta nova?', t: 'texto', obrigatorio: true, quando: (f) => f.pasta === NOVA, placeholder: 'Jurídico', meia: true },
    { k: 'pasta_pai', l: 'Dentro de qual pasta?', t: 'select', quando: (f) => f.pasta === NOVA, opcoes: () => [{ value: '', label: 'Na raiz' }, ...pastas().map((p) => ({ value: p, label: caminho(p) }))], meia: true },
    { k: 'descricao', l: 'Do que se trata?', t: 'longo', placeholder: 'Descreva o documento' },
    { k: 'compartilhado', l: 'Compartilhar com o time', t: 'switch' },
  ],
  form: {
    titulo: 'Enviar documento', descricao: 'O arquivo em si vai para o armazenamento do Supabase; aqui fica o registro.', acao: 'Enviar',
    padrao: () => ({ tipo: '', pasta: pastas()[0], tamanho: '', compartilhado: true, autor_id: CURRENT_USER.colaborador_id, data: hojeBR(), descricao: '' }),
    preparar: (d, original) => {
      let pasta = d.pasta;
      if (pasta === NOVA) {
        pasta = String(d.pasta_nova || '').trim();
        materializarPadrao('pasta_documento');
        if (pasta && !store.list('cadastros').some((c) => c.tipo === 'pasta_documento' && c.nome === pasta)) {
          store.insert('cadastros', { tipo: 'pasta_documento', nome: pasta, pai: d.pasta_pai || '' });
        }
      }
      const { pasta_nova, pasta_pai, ...resto } = d; // eslint-disable-line no-unused-vars
      const base = { ...resto, pasta, tipo: d.tipo || tipoPorNome(d.nome), tamanho: Number(d.tamanho) || 0 };
      if (!original) return { ...base, versoes: [{ v: 'v1.0', data: hojeBR(), autor_id: CURRENT_USER.colaborador_id }] };
      // Trocar o arquivo (nome ou tamanho) é uma versão nova.
      if (original.nome !== base.nome || Number(original.tamanho) !== base.tamanho) {
        const vs = versoesDe(original);
        const [maior, menor] = vs[vs.length - 1].v.replace('v', '').split('.').map(Number);
        return { ...base, data: hojeBR(), versoes: [...vs, { v: `v${maior}.${(menor || 0) + 1}`, data: hojeBR(), autor_id: CURRENT_USER.colaborador_id }] };
      }
      return base;
    },
    avisoCriado: (d) => `${d.nome} enviado para ${d.pasta}.`,
  },
  dock: {
    contexto: (v, sel) => (sel ? { title: sel.nome, subtitle: `${sel.pasta} · ${tam(sel.tamanho)} · ${versoesDe(sel).slice(-1)[0].v}` } : { title: `${v.length} documentos`, subtitle: 'por pasta e por autor' }),
    acao: { Icon: Upload, title: 'Enviar documento', subtitle: 'PDF, planilha ou imagem' },
  },
};

export default function Documentos(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
