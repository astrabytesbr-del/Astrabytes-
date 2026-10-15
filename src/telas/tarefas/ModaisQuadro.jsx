import React, { useMemo, useState } from 'react';
import { Download, Trash2, Eraser } from 'lucide-react';
import {
  NcModal, NcSelect, NcButton, NcSearch, NcList, NcRow, NcTag, NcKv, NcEmpty, NcMetrics, NcMetric, NcChip,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcNumero, NcSwitch, NcData, NcSegmentado, NcCheckbox, NcCampo } from '../../neo/NcFields.jsx';
import { opCadastro, opColaboradores, opProjetos, opClientes } from '../../app/opcoes.js';
import { comNovo } from '../../neo/cadastroRapido.js';
import { baixarCsv } from '../../app/exportar.js';
import { PRIORIDADES, TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../../app/ModalTarefa.jsx';
import Responsaveis from './Responsaveis.jsx';
import { responsaveisDe, nomesResponsaveis } from './regras.js';

/* Departamentos do cadastro; os do original como reserva. */
const DEPTS_PADRAO = ['Desenvolvimento', 'Suporte', 'Comercial', 'RH', 'Marketing', 'Financeiro'];
const opDepartamentos = (vazio) => {
  const cad = opCadastro('departamento');
  return comNovo([{ value: '', label: vazio }, ...(cad.length ? cad : DEPTS_PADRAO.map((d) => ({ value: d, label: d })))], 'cadastro:departamento');
};

const dataDe = (iso) => { try { return iso ? new Date(iso).toLocaleDateString('pt-BR') : '—'; } catch { return '—'; } };

/* ---------------------------------------------------------
   Configurar etapa (ColumnConfigModal): nome, limite WIP e,
   nos quadros por departamento, a coluna de entrega.
   --------------------------------------------------------- */
export function ModalEtapa({ coluna, mostrarFinal = false, onSalvar, onApagar, onClose }) {
  const nova = !coluna;
  const [nome, setNome] = useState(coluna?.nome || '');
  const [wip, setWip] = useState(coluna?.wip ? String(coluna.wip) : '');
  const [final, setFinal] = useState(!!coluna?.final);
  const [tentou, setTentou] = useState(false);
  const [apagando, setApagando] = useState(false);

  if (apagando) {
    return (
      <NcModal
        title={`Apagar a etapa "${coluna.nome}"?`}
        description="Só dá para apagar etapa sem cards."
        fecharLabel="Não, manter a etapa"
        acaoLabel="Sim, apagar"
        acao={onApagar}
        onClose={() => setApagando(false)}
      />
    );
  }

  return (
    <NcModal
      title={nova ? 'Nova etapa' : `Configurar "${coluna.nome}"`}
      description="O limite força o time a concluir antes de puxar tarefa nova."
      acaoLabel={nova ? 'Criar etapa' : 'Salvar etapa'}
      acao={() => {
        setTentou(true);
        if (!nome.trim()) return;
        const patch = { nome: nome.trim(), wip: Math.max(0, Number(wip) || 0) };
        if (mostrarFinal) patch.final = final;
        onSalvar(patch);
      }}
      onClose={onClose}
    >
      <NcTexto label="Como se chama a etapa?" value={nome} onChange={setNome} erro={tentou && !nome.trim() ? 'Dê um nome à etapa.' : null} autoFocus />
      <NcNumero label="Quantos cards cabem nela?" value={wip} onChange={setWip} opcional ajuda="Zero ou vazio = sem limite. Cheia, a entrada fica bloqueada." />
      {mostrarFinal && (
        <NcSwitch label="É a etapa de entrega" descricao="Cards aqui contam como concluídos. O quadro tem só uma." checked={final} onChange={setFinal} />
      )}
      {onApagar && <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagando(true)}>Apagar esta etapa</NcButton>}
    </NcModal>
  );
}

/* ---------------------------------------------------------
   Filtros do quadro de desenvolvimento (painel FILTROS)
   --------------------------------------------------------- */
export const FILTROS_VAZIOS = { projeto: '', cliente: '', responsavel: '', prioridades: ['alta', 'media', 'baixa'], ordem: 'manual' };
export const ORDENS = [
  { value: 'manual', label: 'Do jeito que está' },
  { value: 'prioridade', label: 'Prioridade' },
  { value: 'prazo', label: 'Prazo' },
  { value: 'responsavel', label: 'Responsável' },
  { value: 'cliente', label: 'Cliente' },
];

export function ModalFiltros({ filtros, onAplicar, onClose, comProjeto = true, ordens = ORDENS }) {
  const [f, setF] = useState(filtros);
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const prio = (p) => (on) => setF((x) => ({ ...x, prioridades: on ? [...x.prioridades, p] : x.prioridades.filter((y) => y !== p) }));
  return (
    <NcModal title="Filtrar o quadro" description="Os filtros só mudam o que aparece. A ordem real dos cards fica." acaoLabel="Aplicar filtros" acao={() => onAplicar(f)} onClose={onClose}>
      {comProjeto && (
        <div className="nc-form-row">
          <NcSelect label="De qual projeto?" value={f.projeto} onChange={muda('projeto')} options={opProjetos('Todos os projetos')} novo={false} />
          <NcSelect label="De qual cliente?" value={f.cliente} onChange={muda('cliente')} options={opClientes('Todos os clientes')} novo={false} />
        </div>
      )}
      <NcSelect label="De quem?" value={f.responsavel} onChange={muda('responsavel')} options={opColaboradores('Todas as pessoas')} novo={false} />
      <NcCampo label="Quais prioridades?">
        <div className="nc-chips">
          {PRIORIDADES.map((p) => <NcCheckbox key={p.value} label={p.label} checked={f.prioridades.includes(p.value)} onChange={prio(p.value)} />)}
        </div>
      </NcCampo>
      <NcSelect label="Ordenar os cards por" value={f.ordem} onChange={muda('ordem')} options={ordens} />
      <NcButton size="sm" variant="quiet" Icon={Eraser} onClick={() => setF(FILTROS_VAZIOS)}>Limpar filtros</NcButton>
    </NcModal>
  );
}

/* ---------------------------------------------------------
   Histórico de arquivados (KanbanHistoryModal / BoardHistoryModal)
   itens: [{ id, codigo, titulo, ids (responsáveis), projeto,
            prioridade, prazo, arquivada_em, extras: [[rótulo, valor]] }]
   --------------------------------------------------------- */
const PERIODOS = [
  { value: '', label: 'Qualquer período' },
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
];

export function ModalHistorico({ titulo, itens, comProjeto = false, arquivo, onRestaurar, onClose }) {
  const [q, setQ] = useState('');
  const [resp, setResp] = useState('');
  const [proj, setProj] = useState('');
  const [prio, setPrio] = useState('');
  const [per, setPer] = useState('');
  const [aberto, setAberto] = useState(null);

  const agora = Date.now();
  const linhas = useMemo(() => itens.filter((t) => {
    if (q && !`${t.codigo || ''} ${t.titulo} ${t.nomes}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (resp && !t.ids.includes(resp)) return false;
    if (proj && t.projeto !== proj) return false;
    if (prio && t.prioridade !== prio) return false;
    if (per) { const d = t.arquivada_em ? new Date(t.arquivada_em).getTime() : 0; if (!d || agora - d > Number(per) * 864e5) return false; }
    return true;
  }), [itens, q, resp, proj, prio, per, agora]);

  const projetos = [...new Set(itens.map((t) => t.projeto).filter(Boolean))].sort();
  const pessoas = [...new Set(itens.flatMap((t) => t.ids))];
  const ultima = itens.reduce((mx, t) => Math.max(mx, t.arquivada_em ? new Date(t.arquivada_em).getTime() : 0), 0);

  if (aberto) {
    const t = aberto;
    return (
      <NcModal
        title={t.codigo ? `${t.codigo} · ${t.titulo}` : t.titulo}
        description={`Arquivada em ${dataDe(t.arquivada_em)}.`}
        fecharLabel="Voltar ao histórico"
        acaoLabel="Devolver ao quadro"
        acao={() => { onRestaurar(t); setAberto(null); }}
        onClose={() => setAberto(null)}
      >
        <NcKv label="Responsáveis">{t.nomes}</NcKv>
        {t.projeto && <NcKv label="Projeto">{t.projeto}</NcKv>}
        <NcKv label="Prioridade">{NOMES_PRIORIDADE[t.prioridade] || '—'}</NcKv>
        <NcKv label="Prazo">{t.prazo || '—'}</NcKv>
        {(t.extras || []).map(([r, v]) => <NcKv key={r} label={r}>{v}</NcKv>)}
        {t.descricao && <NcKv label="Descrição"><span className="nc-leitura">{t.descricao}</span></NcKv>}
      </NcModal>
    );
  }

  return (
    <NcModal title={titulo} description="Concluídas que saíram do quadro. Continuam contando nos relatórios." fecharLabel="Fechar" onClose={onClose}>
      <NcMetrics>
        <NcMetric label="Arquivadas" value={itens.length} hint="no histórico" tone="purple" />
        <NcMetric label="Na lista" value={linhas.length} hint="depois dos filtros" tone="blue" />
        {comProjeto && <NcMetric label="Projetos" value={projetos.length} hint="diferentes" tone="green" />}
        <NcMetric label="Última" value={ultima ? new Date(ultima).toLocaleDateString('pt-BR') : '—'} hint="arquivada em" tone="gold" />
      </NcMetrics>
      <NcSearch value={q} onChange={setQ} placeholder="Buscar nas arquivadas" label="Buscar nas arquivadas" />
      <div className="nc-form-row">
        <NcSelect label="De quem?" value={resp} onChange={setResp} options={[{ value: '', label: 'Todas as pessoas' }, ...opColaboradores().filter((o) => pessoas.includes(o.value))]} />
        <NcSelect label="Prioridade" value={prio} onChange={setPrio} options={[{ value: '', label: 'Todas' }, ...PRIORIDADES]} />
      </div>
      <div className="nc-form-row">
        {comProjeto && <NcSelect label="Projeto" value={proj} onChange={setProj} options={[{ value: '', label: 'Todos' }, ...projetos.map((p) => ({ value: p, label: p }))]} />}
        <NcSelect label="Arquivada quando?" value={per} onChange={setPer} options={PERIODOS} />
      </div>
      <div className="nc-chips">
        <NcButton size="sm" variant="quiet" Icon={Eraser} onClick={() => { setQ(''); setResp(''); setProj(''); setPrio(''); setPer(''); }}>Limpar filtros</NcButton>
        <NcButton
          size="sm"
          Icon={Download}
          disabled={!linhas.length}
          onClick={() => baixarCsv(`${arquivo}.csv`, [
            ...(comProjeto ? [{ rotulo: 'Código', valor: 'codigo' }] : []),
            { rotulo: 'Título', valor: 'titulo' },
            { rotulo: 'Responsáveis', valor: 'nomes' },
            ...(comProjeto ? [{ rotulo: 'Projeto', valor: (t) => t.projeto || '' }] : []),
            { rotulo: 'Prioridade', valor: (t) => NOMES_PRIORIDADE[t.prioridade] || '' },
            { rotulo: 'Prazo', valor: 'prazo' },
            { rotulo: 'Arquivada em', valor: (t) => dataDe(t.arquivada_em) },
          ], linhas)}
        >
          Baixar planilha
        </NcButton>
      </div>
      {linhas.length === 0 ? (
        <NcEmpty title="Nada arquivado aqui">Use "Arquivar concluídas" no quadro, ou deixe o arquivamento automático fazer isso.</NcEmpty>
      ) : (
        <NcList>
          {linhas.map((t) => (
            <NcRow key={t.id} onClick={() => setAberto(t)} aria-label={`Ver ${t.titulo}`}>
              <span className="nc-row-main">
                <strong>{t.codigo ? `${t.codigo} · ` : ''}{t.titulo}</strong>
                <small>{t.nomes}{t.projeto ? ` · ${t.projeto}` : ''} · arquivada em {dataDe(t.arquivada_em)}</small>
              </span>
              <span className="nc-row-side"><NcTag tone={TONS_PRIORIDADE[t.prioridade]}>{NOMES_PRIORIDADE[t.prioridade] || '—'}</NcTag></span>
            </NcRow>
          ))}
        </NcList>
      )}
    </NcModal>
  );
}

/** Normaliza card/tarefa para o histórico. */
export function itemDeHistorico(t, extra = {}) {
  return { id: t.id, codigo: t.codigo, titulo: t.titulo, ids: responsaveisDe(t), nomes: nomesResponsaveis(t), prioridade: t.prioridade, prazo: t.prazo, arquivada_em: t.arquivada_em, descricao: t.descricao, ...extra };
}

/* ---------------------------------------------------------
   Novo quadro (NovoQuadroModal)
   --------------------------------------------------------- */
export function ModalNovoQuadro({ modelos, onCriar, onGerenciar, onClose }) {
  const [modeloId, setModeloId] = useState(modelos[0]?.id || '');
  const [nome, setNome] = useState('');
  const [dept, setDept] = useState('');
  const modelo = modelos.find((m) => m.id === modeloId) || modelos[0];
  return (
    <NcModal
      title="Novo quadro"
      description="Escolha um modelo: ele já traz as colunas do time."
      acaoLabel="Criar quadro"
      acaoDisabled={!modelo}
      acao={() => onCriar({ nome: nome.trim() || modelo.nome, departamento: dept || modelo.departamento, tipo: modelo.tipo, colunas: modelo.colunas })}
      onClose={onClose}
    >
      <NcCampo label="De qual modelo?" ajuda={modelo ? `Colunas: ${modelo.colunas.join(' · ')}` : null}>
        <div className="nc-chips">
          {modelos.map((m) => <NcChip key={m.id} active={m.id === modeloId} onClick={() => setModeloId(m.id)}>{m.nome}</NcChip>)}
          <NcChip onClick={onGerenciar}>Gerenciar modelos</NcChip>
        </div>
      </NcCampo>
      <NcTexto label="Como se chama o quadro?" opcional value={nome} onChange={setNome} placeholder={modelo?.nome || ''} />
      <NcSelect label="De qual departamento?" value={dept} onChange={setDept} options={opDepartamentos(modelo?.departamento ? `${modelo.departamento} (do modelo)` : 'Todos veem')} />
    </NcModal>
  );
}

/* ---------------------------------------------------------
   Modelos de quadro (TemplatesQuadroModal)
   --------------------------------------------------------- */
export function ModalModelos({ modelos, onAdicionar, onApagar, onClose }) {
  const [nome, setNome] = useState('');
  const [dept, setDept] = useState('');
  const [colunas, setColunas] = useState('');
  const [tentou, setTentou] = useState(false);
  const [apagar, setApagar] = useState(null);
  const lista = colunas.split('\n').map((s) => s.trim()).filter(Boolean);
  const erroNome = tentou && !nome.trim() ? 'Dê um nome ao modelo.' : null;
  const erroCols = tentou && lista.length < 2 ? 'Escreva pelo menos duas colunas.' : null;

  if (apagar) {
    return (
      <NcModal title={`Apagar o modelo "${apagar.nome}"?`} description="Quadros já criados com ele continuam iguais." fecharLabel="Não, manter" acaoLabel="Sim, apagar" acao={() => { onApagar(apagar); setApagar(null); }} onClose={() => setApagar(null)} />
    );
  }

  return (
    <NcModal
      title="Modelos de quadro"
      description="Cada modelo cria um quadro já com as colunas certas."
      fecharLabel="Fechar"
      acaoLabel="Adicionar modelo"
      acao={() => {
        setTentou(true);
        if (!nome.trim() || lista.length < 2) return;
        onAdicionar({ nome: nome.trim(), departamento: dept, colunas: lista });
        setNome(''); setDept(''); setColunas(''); setTentou(false);
      }}
      onClose={onClose}
    >
      <NcList>
        {modelos.map((m) => (
          <NcRow key={m.id} onClick={() => setApagar(m)} aria-label={`Apagar o modelo ${m.nome}`}>
            <span className="nc-row-main"><strong>{m.nome}</strong><small>{m.departamento || 'Qualquer departamento'} · {m.colunas.join(' · ')}</small></span>
            <span className="nc-row-side"><Trash2 strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" /></span>
          </NcRow>
        ))}
      </NcList>
      <NcTexto label="Nome do novo modelo" value={nome} onChange={setNome} erro={erroNome} />
      <NcSelect label="De qual departamento?" value={dept} onChange={setDept} options={opDepartamentos('Qualquer departamento')} />
      <NcTextoLongo label="Quais colunas?" value={colunas} onChange={setColunas} erro={erroCols} placeholder={'A fazer\nFazendo\nFeito'} ajuda="Uma por linha. A última é a de entrega." />
    </NcModal>
  );
}

/* ---------------------------------------------------------
   Configurar quadro (QuadroConfigModal) e apagar quadro
   --------------------------------------------------------- */
export function ModalConfigQuadro({ quadro, onSalvar, onClose }) {
  const [nome, setNome] = useState(quadro.nome || '');
  const [dept, setDept] = useState(quadro.departamento || '');
  const [tentou, setTentou] = useState(false);
  return (
    <NcModal
      title="Configurar quadro"
      description="Quadro com departamento só aparece para aquele time. Administrador e Gestor veem todos."
      acaoLabel="Salvar"
      acao={() => { setTentou(true); if (nome.trim()) onSalvar({ nome: nome.trim(), departamento: dept }); }}
      onClose={onClose}
    >
      <NcTexto label="Como se chama?" value={nome} onChange={setNome} erro={tentou && !nome.trim() ? 'Dê um nome ao quadro.' : null} autoFocus />
      <NcSelect label="Quem vê?" value={dept} onChange={setDept} options={opDepartamentos('Todos veem')} />
    </NcModal>
  );
}

/* ---------------------------------------------------------
   Card de quadro por departamento (NovoCardModal)
   --------------------------------------------------------- */
export function ModalCard({ colunas, colunaInicial, card, onSalvar, onApagar, onClose }) {
  const [f, setF] = useState(() => (card
    ? { titulo: card.titulo || '', coluna_id: card.coluna_id, responsaveis: responsaveisDe(card), prioridade: card.prioridade || 'media', prazo: card.prazo || '', descricao: card.descricao || '' }
    : { titulo: '', coluna_id: colunaInicial || colunas[0]?.id || '', responsaveis: [], prioridade: 'media', prazo: '', descricao: '' }));
  const [tentou, setTentou] = useState(false);
  const [apagando, setApagando] = useState(false);
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  if (apagando) {
    return <NcModal title={`Apagar o card "${card.titulo}"?`} description="Isso não volta atrás." fecharLabel="Não, manter o card" acaoLabel="Sim, apagar" acao={onApagar} onClose={() => setApagando(false)} />;
  }

  return (
    <NcModal
      title={card ? 'Editar card' : 'Novo card'}
      description={card ? 'As mudanças aparecem no quadro na hora.' : 'Só o título é obrigatório.'}
      acaoLabel={card ? 'Salvar alterações' : 'Adicionar card'}
      acao={() => {
        setTentou(true);
        if (!f.titulo.trim()) return;
        const [principal, ...outros] = f.responsaveis;
        onSalvar({ titulo: f.titulo.trim(), coluna_id: f.coluna_id, responsavel_id: principal || null, responsaveis: outros, prioridade: f.prioridade, prazo: f.prazo, descricao: f.descricao.trim() });
      }}
      onClose={onClose}
    >
      <NcTexto label="Qual o título?" value={f.titulo} onChange={muda('titulo')} erro={tentou && !f.titulo.trim() ? 'Dê um título ao card.' : null} autoFocus />
      <div className="nc-form-row">
        <NcSelect label="Em que coluna?" value={f.coluna_id} onChange={muda('coluna_id')} options={colunas.map((c) => ({ value: c.id, label: c.nome }))} />
        <NcData label="Para quando?" value={f.prazo} onChange={muda('prazo')} opcional />
      </div>
      <NcSegmentado label="Qual a prioridade?" value={f.prioridade} onChange={muda('prioridade')} options={PRIORIDADES} />
      <Responsaveis label="Quem cuida?" ids={f.responsaveis} onChange={muda('responsaveis')} opcional />
      <NcTextoLongo label="Descrição" opcional value={f.descricao} onChange={muda('descricao')} />
      {card && onApagar && <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagando(true)}>Apagar este card</NcButton>}
    </NcModal>
  );
}
