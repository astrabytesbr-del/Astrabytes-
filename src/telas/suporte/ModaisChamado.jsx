import React, { useMemo, useState } from 'react';
import { Plus, MessagesSquare, Building2 } from 'lucide-react';
import {
  NcModal, NcSelect, NcButton, NcMetrics, NcMetric, NcList, NcRow, NcTag, NcEmpty, NcGrupoMensagens, agrupar,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcSegmentado, NcCheckbox, NcSwitch, NcHora } from '../../neo/NcFields.jsx';
import { opColaboradores, opProjetos } from '../../app/opcoes.js';
import { PRIORIDADES } from '../../app/ModalTarefa.jsx';
import { useCollection, store, nomeCliente, nomeColaborador, iniciaisDe } from '../../dados/store.js';
import { chaveBR, quando } from '../../dados/datas.js';
import { quemNoChamado, modoPonte, enviarPlantao } from '../../integracoes/sincronia.js';
import CadastroSelect from '../sistema/CadastroSelect.jsx';
import {
  TIPOS_DEV, AMBIENTES, converterEmTarefa, finalizar, gerenciar, opLista, estadoDe, assumir, registrarEspiada, padraoChamado,
} from './chamado.js';
import { horarioAtendimento, salvarHorario, DIAS_SEMANA, foraDoHorario, proximoTurno } from './expediente.js';

/* Os três modais do chamado que o RainByte abre tanto na lista
   quanto no chat: enviar para o dev (ficha técnica), finalizar
   (registro do atendimento) e gerenciar (transferir). Um
   formulário só, usado em Chamados e em Conversas. */

/** TriagemModal — "Enviar para desenvolvimento" com a ficha técnica. */
export function ModalTriagem({ chamado, onClose, onAviso, onPronto }) {
  const [f, setF] = useState({
    tipo: 'bug', modulo: chamado.sistema || '', ambiente: 'Produção', passos: '', esperado: '', obtido: '', projeto_id: '',
  });
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  function enviar() {
    const r = converterEmTarefa(chamado, f);
    if (r.erro) { onAviso(r.erro); onClose(); return; }
    onAviso(`Virou a tarefa ${r.tarefa.codigo}, em A fazer. O chamado está com o desenvolvimento.`);
    onPronto?.(r.tarefa);
    onClose();
  }
  return (
    <NcModal
      title={`Enviar ${chamado.codigo} para o desenvolvimento`}
      description="Vira uma tarefa em A fazer, ligada a este chamado. Quando a tarefa andar no quadro, o chamado acompanha."
      fecharLabel="Cancelar"
      acaoLabel="Enviar para o dev"
      acao={enviar}
      onClose={onClose}
    >
      <NcSegmentado label="O que é?" value={f.tipo} onChange={muda('tipo')} options={TIPOS_DEV} />
      <div className="nc-form-row">
        <NcTexto label="Qual módulo ou sistema?" value={f.modulo} onChange={muda('modulo')} placeholder="Ex.: RainERP — Financeiro" opcional />
        <NcSelect label="Em que ambiente?" value={f.ambiente} onChange={muda('ambiente')} options={AMBIENTES} />
      </div>
      <NcSelect label="Em qual projeto?" value={f.projeto_id} onChange={muda('projeto_id')} options={opProjetos('Sem projeto')} />
      <NcTextoLongo label="Como reproduzir?" value={f.passos} onChange={muda('passos')} placeholder="1) … 2) … 3) …" opcional />
      <div className="nc-form-row">
        <NcTexto label="O que deveria acontecer?" value={f.esperado} onChange={muda('esperado')} opcional />
        <NcTexto label="O que está acontecendo?" value={f.obtido} onChange={muda('obtido')} opcional />
      </div>
    </NcModal>
  );
}

/** FinalizarChamadoModal — registro do atendimento. Só o responsável é
    obrigatório; sem assunto ou descrição, pede confirmação. */
export function ModalFinalizar({ chamado, onClose, onAviso, onPronto }) {
  const [f, setF] = useState({ assunto: chamado.assunto || '', descricao: chamado.registro || '', responsavel_id: chamado.responsavel_id || '' });
  const [tentou, setTentou] = useState(false);
  const [vazio, setVazio] = useState(null);
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  function concluir() {
    finalizar(chamado, { assunto: f.assunto.trim(), descricao: f.descricao.trim(), responsavel_id: f.responsavel_id });
    onAviso(`${chamado.codigo} finalizado. Se o cliente responder, ele reabre sozinho.`);
    onPronto?.();
    onClose();
  }
  function salvar() {
    setTentou(true);
    if (!f.responsavel_id) return;
    const faltando = [!f.assunto.trim() && 'o assunto', !f.descricao.trim() && 'a descrição do atendimento'].filter(Boolean);
    if (faltando.length) { setVazio(faltando); return; }
    concluir();
  }

  if (vazio) {
    return (
      <NcModal
        title="Finalizar sem registro?"
        description={`Você vai finalizar sem preencher ${vazio.join(' e ')}. O chamado fecha sem esse registro no histórico — depois não dá para saber o que foi feito.`}
        fecharLabel="Voltar e preencher"
        acaoLabel="Finalizar assim mesmo"
        acao={concluir}
        onClose={() => setVazio(null)}
      />
    );
  }
  return (
    <NcModal
      title={`Finalizar ${chamado.codigo}`}
      description="Deixe registrado o que foi feito. É o que conta a história deste atendimento depois."
      fecharLabel="Cancelar"
      acaoLabel="Finalizar atendimento"
      acao={salvar}
      onClose={onClose}
    >
      <NcTexto label="Qual foi o assunto?" value={f.assunto} onChange={muda('assunto')} opcional />
      <NcTextoLongo label="O que foi feito e como resolveu?" value={f.descricao} onChange={muda('descricao')} opcional />
      <NcSelect label="Quem é o responsável?" value={f.responsavel_id} onChange={muda('responsavel_id')} options={opColaboradores('Escolha o responsável')} />
      {tentou && !f.responsavel_id && <span className="nc-label">Escolha quem é o responsável para finalizar.</span>}
    </NcModal>
  );
}

/** TicketManageModal — transferir: responsável, departamento, urgência e tags. */
export function ModalGerir({ chamado, onClose, onAviso }) {
  const [f, setF] = useState({
    responsavel_id: chamado.responsavel_id || '', departamento: chamado.departamento || '', prioridade: chamado.prioridade || 'media', tags: chamado.tags || [],
  });
  const [novaTag, setNovaTag] = useState('');
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const tags = [...new Set([...opLista('tag').map((o) => o.value), ...f.tags])];
  return (
    <NcModal
      title={`Gerenciar ${chamado.codigo}`}
      description="Trocar o responsável deixa uma nota interna na conversa."
      fecharLabel="Cancelar"
      acaoLabel="Salvar"
      acao={() => { gerenciar(chamado, f); onAviso('Chamado atualizado.'); onClose(); }}
      onClose={onClose}
    >
      <div className="nc-form-row">
        <NcSelect label="Para quem passar?" value={f.responsavel_id} onChange={muda('responsavel_id')} options={opColaboradores('Sem responsável')} />
        <CadastroSelect tipo="departamento" label="Qual departamento?" value={f.departamento} onChange={muda('departamento')} padrao={padraoChamado('departamento')} onAviso={onAviso} />
      </div>
      <NcSegmentado label="Qual a urgência?" value={f.prioridade} onChange={muda('prioridade')} options={PRIORIDADES} />
      <div>
        <span className="nc-label">Quais etiquetas?</span>
        <div className="nc-opcoes">
          {tags.map((t) => (
            <NcCheckbox key={t} label={t} checked={f.tags.includes(t)} onChange={(on) => setF((x) => ({ ...x, tags: on ? [...x.tags, t] : x.tags.filter((y) => y !== t) }))} />
          ))}
        </div>
      </div>
      <div className="nc-form-row">
        <NcTexto label="Nova etiqueta" value={novaTag} onChange={setNovaTag} placeholder="Ex.: VIP" opcional />
        <div className="nc-chips">
          <NcButton
            size="sm"
            Icon={Plus}
            disabled={!novaTag.trim()}
            onClick={() => { const t = novaTag.trim(); setF((x) => ({ ...x, tags: x.tags.includes(t) ? x.tags : [...x.tags, t] })); setNovaTag(''); }}
          >
            Incluir etiqueta
          </NcButton>
        </div>
      </div>
    </NcModal>
  );
}

/** HorarioModal — horário de atendimento e a resposta de fora do expediente.
    Quem manda é a escala (Presença e jornada): se ninguém está de turno,
    é fora do horário. Dias e horas daqui só valem sem escala nenhuma. */
export function ModalHorario({ onClose, onAviso }) {
  const [f, setF] = useState(horarioAtendimento);
  const [tentou, setTentou] = useState(false);
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const comEscala = store.list('colaboradores').some((c) => c.ativo !== false && c.escala);
  const semDia = !f.dias.length;
  function salvar() {
    setTentou(true);
    if (semDia || !f.autoResposta.trim() || (modoPonte && f.plantaoOn && !String(f.plantaoTexto || '').trim())) return;
    salvarHorario(f);
    enviarPlantao();
    onAviso('Horário de atendimento salvo.');
    onClose();
  }
  const agora = f.horarioOn ? (foraDoHorario() ? 'Agora está fora do expediente.' : 'Agora está dentro do expediente.') : '';
  const volta = proximoTurno();
  return (
    <NcModal
      title="Quando a equipe atende?"
      description={comEscala
        ? 'A escala da equipe (Presença e jornada) decide o expediente: se ninguém está de turno, é fora do horário.'
        : 'Ninguém tem escala definida ainda, então valem os dias e horas abaixo.'}
      fecharLabel="Cancelar"
      acaoLabel="Salvar"
      acao={salvar}
      onClose={onClose}
    >
      <NcSwitch
        label="Responder sozinho fora do horário"
        descricao={[agora, volta && `O atendimento volta ${volta}.`].filter(Boolean).join(' ')}
        checked={f.horarioOn}
        onChange={muda('horarioOn')}
      />
      <div className="nc-form-row">
        <NcHora label="Começa às" value={f.inicio} onChange={muda('inicio')} />
        <NcHora label="Termina às" value={f.fim} onChange={muda('fim')} />
      </div>
      <div>
        <span className="nc-label">Em quais dias?</span>
        <div className="nc-opcoes">
          {DIAS_SEMANA.map((d) => (
            <NcCheckbox key={d.value} label={d.label} checked={f.dias.includes(d.value)} onChange={(on) => setF((x) => ({ ...x, dias: on ? [...x.dias, d.value].sort() : x.dias.filter((y) => y !== d.value) }))} />
          ))}
        </div>
        {tentou && semDia && <span className="nc-label">Marque pelo menos um dia.</span>}
      </div>
      <NcTextoLongo
        label="O que responder fora do horário?"
        value={f.autoResposta}
        onChange={muda('autoResposta')}
        ajuda="Pode usar {cliente}, {chamado} e {proximoTurno}. O app já acrescenta quando o atendimento volta e o número do chamado."
        erro={tentou && !f.autoResposta.trim() ? 'Escreva a mensagem de fora do horário.' : null}
      />
      <NcSwitch label="Pedir identificação a quem não tem cadastro" checked={f.pedirIdent} onChange={muda('pedirIdent')} />
      {f.pedirIdent && (
        <NcTextoLongo label="Como pedir a identificação?" value={f.msgIdent} onChange={muda('msgIdent')} ajuda="Vai só para contato desconhecido, junto da mensagem de fora do expediente." />
      )}
      {/* Plantão: só com a ponte do WhatsApp (ela responde mesmo com o app fechado). */}
      {modoPonte && (
        <>
          <NcSwitch
            label="Plantão: responder quando ninguém estiver com o app aberto"
            descricao="A ponte do WhatsApp manda uma mensagem por contato a cada período. Não responde bloqueados, quem pediu para sair nem outros robôs."
            checked={f.plantaoOn}
            onChange={muda('plantaoOn')}
          />
          {f.plantaoOn && (
            <>
              <NcTextoLongo label="O que o plantão responde?" value={f.plantaoTexto} onChange={muda('plantaoTexto')} erro={tentou && !String(f.plantaoTexto || '').trim() ? 'Escreva a mensagem do plantão.' : null} />
              <NcSelect
                label="Responder o mesmo contato de novo depois de"
                value={String(f.plantaoHoras)}
                onChange={(v) => setF((x) => ({ ...x, plantaoHoras: Number(v) }))}
                options={[{ value: '4', label: '4 horas' }, { value: '12', label: '12 horas' }, { value: '24', label: '1 dia' }, { value: '48', label: '2 dias' }]}
              />
            </>
          )}
        </>
      )}
    </NcModal>
  );
}

const TOM_360 = { Chamado: 'blue', Contrato: 'purple', Projeto: 'green', Fatura: 'gold' };

/** Contato360Modal — tudo o que o cliente tem com a gente, do mais novo ao mais antigo. */
export function ModalContato360({ chamado, onClose, onIr }) {
  const chamados = useCollection('chamados');
  const contratos = useCollection('contratos');
  const projetos = useCollection('projetos');
  const faturas = useCollection('faturas');
  const cid = chamado.cliente_id;
  const nome = cid ? nomeCliente(cid) : quemNoChamado(chamado);
  // Sem cliente vinculado, o histórico é o do mesmo contato (telefone ou e-mail).
  const mesmoContato = (c) => (cid ? c.cliente_id === cid
    : (chamado.telefone && c.telefone === chamado.telefone) || (chamado.email && c.email === chamado.email) || c.id === chamado.id);
  const eventos = useMemo(() => [
    ...chamados.filter(mesmoContato).map((c) => ({ tipo: 'Chamado', id: c.id, titulo: c.assunto, canal: c.canal, situacao: estadoDe(c.status).nome, data: String(c.aberto || '').split(' ')[0], rota: `chamados/${c.id}` })),
    ...(cid ? contratos.filter((x) => x.cliente_id === cid).map((x) => ({ tipo: 'Contrato', id: x.id, titulo: `${x.codigo || ''} ${x.tipo || 'Contrato'}`.trim(), canal: 'Comercial', situacao: x.status, data: x.inicio, rota: `contratos/${x.id}` })) : []),
    ...(cid ? projetos.filter((x) => x.cliente_id === cid).map((x) => ({ tipo: 'Projeto', id: x.id, titulo: x.nome, canal: 'Projetos', situacao: x.status, data: x.inicio, rota: `projetos/${x.id}` })) : []),
    ...(cid ? faturas.filter((x) => x.cliente_id === cid).map((x) => ({ tipo: 'Fatura', id: x.id, titulo: `${x.codigo || 'Fatura'}${x.itens ? ` · ${x.itens}` : ''}`, canal: 'Financeiro', situacao: x.status, data: x.emissao || x.vencimento, rota: `faturamento/${x.id}` })) : []),
  ].sort((a, b) => chaveBR(b.data).localeCompare(chaveBR(a.data))), [chamados, contratos, projetos, faturas, cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const conta = (t) => eventos.filter((e) => e.tipo === t).length;
  const ir = (rota) => { onClose(); onIr(rota); };
  return (
    <NcModal title={`Histórico de ${nome}`} description="Chamados, contratos, projetos e faturas deste cliente, do mais recente ao mais antigo." fecharLabel="Fechar" onClose={onClose}>
      <NcMetrics>
        <NcMetric label="Chamados" value={conta('Chamado')} tone="blue" />
        <NcMetric label="Contratos" value={conta('Contrato')} tone="purple" />
        <NcMetric label="Projetos" value={conta('Projeto')} tone="green" />
        <NcMetric label="Faturas" value={conta('Fatura')} tone="gold" />
      </NcMetrics>
      {cid && <div className="nc-chips"><NcButton size="sm" variant="quiet" Icon={Building2} onClick={() => ir(`clientes/${cid}`)}>Abrir a ficha do cliente</NcButton></div>}
      {eventos.length === 0 ? <NcEmpty Icon={MessagesSquare} title="Nada por aqui">Nenhuma interação encontrada para este contato.</NcEmpty> : (
        <NcList>
          {eventos.map((e) => (
            <NcRow key={`${e.tipo}${e.id}`} onClick={() => ir(e.rota)}>
              <span className="nc-row-main">
                <strong>{e.titulo || e.tipo}</strong>
                <small>{e.canal} · {e.data ? quando(e.data) : 'sem data'} · {e.situacao || '—'}</small>
              </span>
              <span className="nc-row-side"><NcTag tone={TOM_360[e.tipo]}>{e.tipo}</NcTag></span>
            </NcRow>
          ))}
        </NcList>
      )}
    </NcModal>
  );
}

/** EspiarChamadoModal — ler a conversa da fila sem assumir: o chamado
    continua sem responsável e o WhatsApp não recebe confirmação de leitura.
    Abra com abrirEspiada(), que deixa a espiada no registro de atividades. */
export function abrirEspiada(chamado, abrir) {
  registrarEspiada(chamado);
  abrir();
}

export function ModalEspiar({ chamado, onClose, onAviso, onIniciado }) {
  const falas = useCollection('falas');
  const quem = quemNoChamado(chamado);
  const grupos = useMemo(() => agrupar(falas
    .filter((f) => f.chamado_id === chamado.id && f.de !== 'nota')
    .sort((a, b) => (a.em || 0) - (b.em || 0))
    .map((f) => ({
      id: f.id,
      autor: f.de === 'deles' ? quem : f.de === 'bot' ? 'Resposta automática' : (f.autor ? nomeColaborador(f.autor) : 'Equipe'),
      iniciais: iniciaisDe(quem),
      lado: f.de === 'deles' ? 'deles' : 'nossa',
      texto: f.texto || (f.midia ? `[${f.midia.tipo}]` : f.anexos?.length ? `[arquivo] ${f.anexos[0].nome}` : ''),
      hora: f.hora,
    }))), [falas, chamado.id, quem]);
  function iniciar() {
    assumir(chamado);
    onAviso(`Atendimento de ${chamado.codigo} iniciado — você é o responsável.`);
    onIniciado?.(chamado);
    onClose();
  }
  return (
    <NcModal
      title={`Espiar ${chamado.codigo} · ${quem}`}
      description="Só leitura: o cliente não vê que a mensagem foi lida e o chamado continua na fila."
      fecharLabel="Fechar"
      acaoLabel="Iniciar atendimento"
      acao={iniciar}
      onClose={onClose}
    >
      {grupos.length === 0 ? <NcEmpty Icon={MessagesSquare} title="Sem mensagens">Este chamado ainda não tem mensagens.</NcEmpty> : (
        <div className="nc-chat-body">
          {grupos.map((g) => <NcGrupoMensagens key={g.mensagens[0].id} autor={g.autor} iniciais={g.iniciais} lado={g.lado} mensagens={g.mensagens} />)}
        </div>
      )}
    </NcModal>
  );
}

/** Bloquear contato — confirmação com a saída segura primeiro. */
export function ModalBloquear({ chamado, onClose, onConfirmar }) {
  return (
    <NcModal
      title={`Bloquear ${quemNoChamado(chamado)}?`}
      description="As mensagens deste número deixam de entrar no atendimento (nem conversa nova, nem resposta automática). O app também tenta bloquear no próprio WhatsApp; se não der, o bloqueio vale só aqui. Dá para desfazer quando quiser."
      fecharLabel="Não, manter o contato"
      acaoLabel="Sim, bloquear"
      acao={() => { onConfirmar(); onClose(); }}
      onClose={onClose}
    />
  );
}
