import React, { useState } from 'react';
import { Pencil, Trash2, MessagesSquare, Send, FolderKanban, ArrowUp, ArrowDown, Rocket, GitPullRequest } from 'lucide-react';
import { NcModal, NcSelect, NcKv, NcButton, NcTag, NcSection, NcList, NcRow, NcEmpty } from '../../neo';
import { NcTexto } from '../../neo/NcFields.jsx';
import { useCollection, nomeProjeto, nomeCliente, store } from '../../dados/store.js';
import { quando } from '../../dados/datas.js';
import { NOMES_PRIORIDADE, TONS_PRIORIDADE } from '../../app/ModalTarefa.jsx';
import { nomesResponsaveis, chamadoDaTarefa, comentar, diasParada, deploysDaTarefa, pullsDaTarefa } from './regras.js';
import { orcaoneReady } from '../../integracoes/orcaone.js';
import { ContaOrcaoneDoCliente } from '../../integracoes/ContaOrcaone.jsx';

/* TaskDetailsModal: informações gerais, origem, engenharia,
   descrição, comentários e histórico de movimentações. */

const dataHora = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return '—'; } };

function linhasDoHistorico(t, nomeColuna) {
  const h = t.historico || [];
  if (h.length) {
    return [...h].reverse().map((e, i) => ({
      id: i,
      quando: dataHora(e.em),
      texto: e.tipo === 'criar'
        ? `${e.quem} criou a tarefa em ${nomeColuna(e.para)}`
        : `${e.quem} moveu de ${nomeColuna(e.de)} para ${nomeColuna(e.para)}`,
    }));
  }
  // Tarefas antigas: o que dá para contar pelas datas do fluxo.
  return [
    t.concluida_em && { id: 'c', quando: t.concluida_em, texto: 'Concluída' },
    t.iniciada_em && { id: 'i', quando: t.iniciada_em, texto: 'Começou a andar' },
    t.criada_em && { id: 'a', quando: t.criada_em, texto: 'Criada' },
  ].filter(Boolean);
}

export default function DetalheTarefa({ tarefa, colunas, proxima, onMover, onProxima, onEditar, onApagar, onSubir, onDescer, onIr, onAviso, onClose }) {
  const sprints = useCollection('sprints');
  useCollection('deploys');
  useCollection('pulls');
  const [comentario, setComentario] = useState('');
  const nomeColuna = (id) => colunas.find((c) => c.id === id)?.nome || '—';
  const coluna = colunas.find((c) => c.id === tarefa.coluna_id);
  const chamado = chamadoDaTarefa(tarefa);
  const clienteId = tarefa.cliente_id || store.get('projetos', tarefa.projeto_id)?.cliente_id || null;
  const release = tarefa.release_id ? store.get('releases', tarefa.release_id) : null;
  const parada = diasParada(tarefa);
  const historico = linhasDoHistorico(tarefa, nomeColuna);
  const comentarios = tarefa.comentarios || [];
  const deploys = deploysDaTarefa(tarefa);
  const pulls = pullsDaTarefa(tarefa);

  function enviarComentario() {
    const texto = comentario.trim();
    if (!texto) return;
    comentar(tarefa, texto);
    setComentario('');
    onAviso('Comentário adicionado.');
  }

  return (
    <NcModal
      title={tarefa.titulo}
      description={`${tarefa.codigo} · ${coluna?.nome || '—'}${tarefa.arquivada_em ? ' · arquivada' : ''}`}
      fecharLabel="Fechar"
      acaoLabel={proxima ? `Mover para ${proxima.nome}` : undefined}
      acao={proxima ? onProxima : undefined}
      onClose={onClose}
    >
      <NcSection title="Informações gerais">
        <NcKv label="Prioridade"><NcTag tone={TONS_PRIORIDADE[tarefa.prioridade]}>{NOMES_PRIORIDADE[tarefa.prioridade]}</NcTag></NcKv>
        <NcKv label="Responsáveis">{nomesResponsaveis(tarefa)}</NcKv>
        <NcKv label="Projeto">{nomeProjeto(tarefa.projeto_id)}</NcKv>
        <NcKv label="Cliente">{nomeCliente(clienteId)}</NcKv>
        <NcKv label="Prazo">{tarefa.prazo ? `${tarefa.prazo} · ${quando(tarefa.prazo)}` : 'Sem prazo'}</NcKv>
        {(tarefa.tags || []).length > 0 && (
          <NcKv label="Etiquetas"><span className="nc-chips">{tarefa.tags.map((tg) => <NcTag key={tg} tone="purple">{tg}</NcTag>)}</span></NcKv>
        )}
        {tarefa.criada_em && <NcKv label="Criada em">{tarefa.criada_em}</NcKv>}
        {tarefa.movida_em && <NcKv label="Última movimentação">{dataHora(tarefa.movida_em)}</NcKv>}
        {parada >= 7 && <NcKv label="Sem movimento">há {parada} dias — destravar ou repriorizar</NcKv>}
        {chamado && <NcKv label="Origem">Atendimento {chamado.codigo} · {chamado.assunto}</NcKv>}
      </NcSection>

      {(tarefa.sprint_id || tarefa.pontos || release) && (
        <NcSection title="Engenharia">
          {tarefa.sprint_id && <NcKv label="Sprint">{sprints.find((s) => s.id === tarefa.sprint_id)?.nome || '—'}</NcKv>}
          <NcKv label="Pontos">{tarefa.pontos || 0}</NcKv>
          {release && <NcKv label="Release">{release.versao} — {release.nome}</NcKv>}
        </NcSection>
      )}

      <NcSection title="Descrição">
        <span className="nc-leitura">{tarefa.descricao || 'Sem descrição.'}</span>
      </NcSection>

      <NcSelect label="Levar para outra etapa" value={tarefa.coluna_id} onChange={onMover} options={colunas.map((c) => ({ value: c.id, label: c.nome }))} />
      <div className="nc-chips">
        <NcButton size="sm" Icon={Pencil} onClick={onEditar}>Editar</NcButton>
        <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={onApagar}>Apagar</NcButton>
        {chamado && <NcButton size="sm" variant="quiet" Icon={MessagesSquare} onClick={() => onIr(`atendimento/${chamado.id}`)}>Abrir a conversa</NcButton>}
        {tarefa.projeto_id && <NcButton size="sm" variant="quiet" Icon={FolderKanban} onClick={() => onIr(`projetos/${tarefa.projeto_id}`)}>Abrir o projeto</NcButton>}
        {onSubir && <NcButton size="sm" variant="quiet" Icon={ArrowUp} onClick={onSubir}>Subir na etapa</NcButton>}
        {onDescer && <NcButton size="sm" variant="quiet" Icon={ArrowDown} onClick={onDescer}>Descer na etapa</NcButton>}
        {coluna?.final && <NcTag tone="green" dot>Concluída</NcTag>}
      </div>

      <NcSection title={`Código e deploys${deploys.length + pulls.length ? ` · ${deploys.length + pulls.length}` : ''}`}>
        {deploys.length + pulls.length === 0 ? (
          <NcEmpty Icon={Rocket} title="Nada ligado ainda">
            {tarefa.sem_deploy ? 'Marcada como sem necessidade de deploy.' : `Ligue um pull request ou deploy a ${tarefa.codigo} na tela Código e CI/CD.`}
          </NcEmpty>
        ) : (
          <NcList>
            {pulls.map((p) => (
              <NcRow key={p.id} onClick={() => onIr('devops')} aria-label={`Abrir o pull request ${p.codigo || p.titulo}`}>
                <span className="nc-row-lead"><GitPullRequest strokeWidth={1.8} aria-hidden="true" className="nc-icon purple" /></span>
                <span className="nc-row-main"><strong>{p.titulo || p.codigo}</strong><small>{p.codigo ? `${p.codigo} · ` : ''}{p.status || '—'}</small></span>
              </NcRow>
            ))}
            {deploys.map((d) => (
              <NcRow key={d.id} onClick={() => onIr('devops')} aria-label={`Abrir o deploy ${d.versao || d.id}`}>
                <span className="nc-row-lead"><Rocket strokeWidth={1.8} aria-hidden="true" className="nc-icon green" /></span>
                <span className="nc-row-main"><strong>{d.versao || d.id} · {d.ambiente || '—'}</strong><small>{d.quando || ''} · {d.status || '—'}</small></span>
              </NcRow>
            ))}
          </NcList>
        )}
      </NcSection>

      <NcSection title={`Comentários${comentarios.length ? ` · ${comentarios.length}` : ''}`}>
        {comentarios.length === 0 ? (
          <NcEmpty title="Ninguém comentou ainda">Registre aqui decisões e combinados sobre a tarefa.</NcEmpty>
        ) : (
          <NcList>
            {comentarios.map((c) => (
              <NcRow key={c.id} statica>
                <span className="nc-row-main"><strong>{c.quem}</strong><small>{dataHora(c.em)} · {c.texto}</small></span>
              </NcRow>
            ))}
          </NcList>
        )}
        <NcTexto label="Escreva um comentário" value={comentario} onChange={setComentario} placeholder="Ex.: validei com o cliente, pode seguir" />
        <NcButton size="sm" Icon={Send} onClick={enviarComentario} disabled={!comentario.trim()}>Comentar</NcButton>
      </NcSection>

      <NcSection title="Histórico de movimentações">
        {historico.length === 0 ? <NcEmpty title="Sem movimentos registrados" /> : (
          <NcList>
            {historico.map((h) => (
              <NcRow key={h.id} statica>
                <span className="nc-row-main"><strong>{h.texto}</strong><small>{h.quando}</small></span>
              </NcRow>
            ))}
          </NcList>
        )}
      </NcSection>

      {tarefa.oo_user && orcaoneReady && <ContaOrcaoneDoCliente userId={tarefa.oo_user} onAviso={onAviso} />}
    </NcModal>
  );
}
