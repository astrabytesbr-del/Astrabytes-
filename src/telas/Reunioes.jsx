import React, { useMemo, useState } from 'react';
import {
  CalendarDays, Plus, CalendarClock, History, CircleCheck, CircleX, Pencil, Video, PhoneCall, Copy, Repeat, ChartColumn, List, Gavel,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcTabs, NcSpacer, NcButton, NcSearch, NcChip,
  NcList, NcRow, NcTag, NcKv, NcEmpty, NcSection, NcAvatar, NcMetrics, NcMetric,
  NcDock, NcModal, NcSelect,
} from '../neo';
import { NcTexto, NcTextoLongo, NcData, NcHora, NcCheckbox, NcSegmentado } from '../neo/NcFields.jsx';
import { useCollection, store, iniciais, nomeColaborador, nomeCliente, CURRENT_USER } from '../dados/store.js';
import { diasAte, quando, hojeBR, chaveBR, lerBR, paraBR, noMesAtual } from '../dados/datas.js';
import {
  ehOnline, podeEntrar, nomeDaSala, linkDaSala, abrirEmAba, copiarLink, chamarParticipantes, configJitsi,
} from '../integracoes/jitsi.js';
import { SalaDeVideo } from '../integracoes/Reuniao.jsx';
import { avisar, minutos, rotuloDuracao, fimDe } from './equipe/regras.js';
import { MODELOS, RECORRENCIAS, OCORRENCIAS, rotuloRecorrencia } from './reunioes/modelos.js';
import { ESTADOS_DECISAO } from './reunioes/Decisoes.jsx';
import { qtd } from '../dados/texto.js';

/* Agenda do time (MeetingsView do RainByte).

   • Reunião tem início e fim; a duração é a conta entre os dois.
   • Recorrente (todo dia, semana, 15 dias, mês) gera as próximas
     ocorrências de uma vez, ligadas pela mesma `serie`; cancelar
     pergunta se é só esta ou a série toda.
   • Online ganha sala de vídeo (Jitsi) ao salvar, com link fixo.
   • Cancelar não apaga — a reunião fica no histórico.
   • Quem participa recebe o convite no sino (e o aviso, se cancelar).
   • Entrar na chamada de uma reunião de hoje a marca "em andamento".
   • A decisão tomada na reunião é registrada daqui mesmo, já ligada
     a ela (o original pedia o nome da reunião à mão, em Decisões).
   • O período também filtra por um dia com reunião — o calendário
     lateral do original. */

const ABAS = [
  { id: 'proximas', label: 'Próximas', Icon: CalendarClock },
  { id: 'passadas', label: 'Já aconteceram', Icon: History },
  { id: 'todas', label: 'Agenda completa', Icon: List },
];

export const ESTADO_REUNIAO = {
  agendada: ['Agendada', 'purple'],
  andamento: ['Em andamento', 'orange'],
  concluida: ['Aconteceu', 'green'],
  cancelada: ['Cancelada', 'coral'],
};
const ATIVA = ['agendada', 'andamento'];
// Registro sem situação (antigo) conta como agendada.
const estadoDe = (r) => ESTADO_REUNIAO[r?.status] || ESTADO_REUNIAO.agendada;

const PERIODOS = [
  { value: '', label: 'Qualquer data' },
  { value: 'hoje', label: 'Hoje' },
  { value: 'semana', label: 'Próximos 7 dias' },
  { value: 'mes', label: 'Este mês' },
];

const novoForm = () => ({
  modelo: '', assunto: '', data: hojeBR(), hora: '14:00', fim: '15:00', recorrencia: 'nao', online: true, local: '',
  organizador_id: CURRENT_USER.colaborador_id, cliente_id: '', pauta: '', participantes: [CURRENT_USER.colaborador_id],
});

const duracaoDe = (ini, fim) => {
  const a = minutos(ini); const b = minutos(fim);
  if (a == null || b == null || b <= a) return null;
  return b - a;
};
const chave = (r) => chaveBR(r.data) + r.hora;

/** Datas das ocorrências (meetingOccurrences do original). */
function ocorrencias(dataBR, recorrencia) {
  const base = lerBR(dataBR) || new Date();
  const passo = RECORRENCIAS.find((x) => x.value === recorrencia)?.passo;
  if (!passo) return [paraBR(base)];
  return Array.from({ length: OCORRENCIAS }, (_, i) => {
    const d = new Date(base);
    if (passo.meses) d.setMonth(base.getMonth() + i * passo.meses);
    else d.setDate(base.getDate() + i * passo.dias);
    return paraBR(d);
  });
}

/** Outras ocorrências da mesma série que ainda podem ser canceladas. */
function daSerie(r, todas) {
  if (!r.recorrencia || r.recorrencia === 'nao') return [];
  return todas.filter((x) => x.id !== r.id && ATIVA.includes(x.status)
    && (r.serie ? x.serie === r.serie : (x.assunto === r.assunto && x.recorrencia === r.recorrencia)));
}

function noPeriodo(r, periodo) {
  const n = diasAte(r.data);
  if (!periodo) return true;
  if (periodo.startsWith('dia:')) return r.data === periodo.slice(4);
  if (periodo === 'hoje') return n === 0;
  if (periodo === 'semana') return n != null && n >= 0 && n <= 7;
  return noMesAtual(r.data);
}

export default function Reunioes({ nav, onAviso, onIr, canal, param }) {
  const reunioes = useCollection('reunioes');
  const colaboradores = useCollection('colaboradores');
  const clientes = useCollection('clientes');
  const decisoes = useCollection('decisoes');

  const inicial = reunioes.find((r) => r.id === param);
  const [aba, setAba] = useState(inicial && (diasAte(inicial.data) ?? 0) < 0 ? 'passadas' : 'proximas');
  const [termo, setTermo] = useState('');
  const [estado, setEstado] = useState(null);
  const [periodo, setPeriodo] = useState('');
  const [selecionada, setSelecionada] = useState(param && param !== 'nova' && param !== 'novo' ? param : null);
  const ehNovo = param === 'novo' || param === 'nova';
  const [editando, setEditando] = useState(ehNovo ? 'nova' : null);
  const [form, setForm] = useState(novoForm);
  const [tentou, setTentou] = useState(false);
  const [cancelar, setCancelar] = useState(null);
  const [escopo, setEscopo] = useState('esta');
  const [sala, setSala] = useState(null);
  const [relatorio, setRelatorio] = useState(false);
  const [decisao, setDecisao] = useState(null);
  const [tentouDecisao, setTentouDecisao] = useState(false);

  function entrar(r) {
    // Começou: a reunião de hoje passa a "em andamento" ao entrar na sala.
    if (r.status === 'agendada' && diasAte(r.data) === 0) store.update('reunioes', r.id, { status: 'andamento' });
    if (configJitsi().jitsiEmbutir) setSala(r);
    else abrirEmAba(r);
  }

  const lista = useMemo(() => {
    const t = termo.trim().toLowerCase();
    const futura = (r) => (diasAte(r.data) ?? 0) >= 0 && ATIVA.includes(r.status);
    return reunioes
      .filter((r) => (aba === 'todas' ? true : aba === 'proximas' ? futura(r) : !futura(r)))
      .filter((r) => !estado || r.status === estado)
      .filter((r) => noPeriodo(r, periodo))
      .filter((r) => !t || `${r.assunto || ''} ${nomeColaborador(r.organizador_id)}`.toLowerCase().includes(t))
      .sort((a, b) => (aba === 'passadas' ? chave(b).localeCompare(chave(a)) : chave(a).localeCompare(chave(b))));
  }, [reunioes, aba, estado, periodo, termo]);

  const reuniao = reunioes.find((r) => r.id === selecionada) || lista[0] || null;
  const proxima = reunioes
    .filter((r) => ATIVA.includes(r.status) && (diasAte(r.data) ?? -1) >= 0)
    .sort((a, b) => chave(a).localeCompare(chave(b)))[0];
  const daSemana = reunioes.filter((r) => { const n = diasAte(r.data); return ATIVA.includes(r.status) && n != null && n >= 0 && n <= 7; }).length;

  // Estatísticas do original (este mês, concluídas, agendadas, horas de reunião).
  const horasTotais = reunioes.filter((r) => r.status !== 'cancelada')
    .reduce((s, r) => s + (duracaoDe(r.hora, fimDe(r)) ?? (Number(r.duracao) || 0)), 0);

  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const alterna = (id) => setForm((f) => ({
    ...f,
    participantes: f.participantes.includes(id) ? f.participantes.filter((p) => p !== id) : [...f.participantes, id],
  }));

  function aplicarModelo(v) {
    const m = MODELOS.find((x) => x.value === v);
    if (!m) { setForm((f) => ({ ...f, modelo: '' })); return; }
    setForm((f) => ({
      ...f, modelo: v, assunto: f.assunto || m.label, hora: m.inicio, fim: m.fim, recorrencia: m.recorrencia, online: m.online, pauta: m.pauta.join('\n'),
    }));
  }

  function abrirNova() {
    setForm(novoForm());
    setTentou(false);
    setEditando('nova');
  }
  function abrirEdicao() {
    setForm({
      ...novoForm(), ...reuniao, modelo: '', online: ehOnline(reuniao), local: ehOnline(reuniao) ? '' : reuniao.local,
      fim: fimDe(reuniao), recorrencia: reuniao.recorrencia || 'nao', organizador_id: reuniao.organizador_id || CURRENT_USER.colaborador_id,
      cliente_id: reuniao.cliente_id || '', pauta: (reuniao.pauta || []).join('\n'),
    });
    setTentou(false);
    setEditando(reuniao.id);
  }

  const duracaoForm = duracaoDe(form.hora, form.fim);
  const erros = {
    assunto: !form.assunto.trim() ? 'Escreva o assunto.' : null,
    data: !lerBR(form.data) ? 'Escolha o dia.' : null,
    hora: minutos(form.hora) == null ? 'Diga a hora de começar.' : null,
    fim: minutos(form.fim) == null ? 'Diga a hora de terminar.' : (!duracaoForm ? 'Termina antes de começar.' : null),
    local: !form.online && !form.local.trim() ? 'Diga onde vai ser.' : null,
  };
  const erro = (k) => (tentou ? erros[k] : null);

  function salvar() {
    setTentou(true);
    if (Object.values(erros).some(Boolean)) return;
    const { modelo, ...resto } = form; // eslint-disable-line no-unused-vars
    const dados = {
      ...resto,
      assunto: form.assunto.trim(),
      local: form.online ? 'Online · sala de vídeo' : form.local.trim(),
      duracao: duracaoForm,
      cliente_id: form.cliente_id || null,
      pauta: form.pauta.split('\n').map((p) => p.trim()).filter(Boolean),
      participantes: [...new Set([form.organizador_id, ...form.participantes].filter(Boolean))],
      status: form.status || 'agendada',
    };
    if (editando === 'nova') {
      const datas = ocorrencias(dados.data, dados.recorrencia);
      const serie = datas.length > 1 ? `se${Date.now().toString(36)}` : null;
      const criadas = datas.map((data) => {
        const r = store.insert('reunioes', { ...dados, data, serie });
        // A sala nasce com a reunião e não muda mais (o link pode ir por e-mail).
        if (r.online) store.update('reunioes', r.id, { sala: nomeDaSala(r) });
        return r;
      });
      const convidados = dados.participantes.filter((id) => id !== CURRENT_USER.colaborador_id);
      if (convidados.length) {
        const nomes = convidados.map((id) => nomeColaborador(id).split(' ')[0]);
        avisar('reuniao', {
          titulo: `Convite enviado: ${dados.assunto}`,
          detalhe: `${dados.data} às ${dados.hora} — para ${nomes.slice(0, 3).join(', ')}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ''}`,
          categoria: 'Reuniões', rota: `agenda/${criadas[0].id}`,
        });
      }
      setAba('proximas');
      setSelecionada(criadas[0].id);
      onAviso(criadas.length > 1
        ? `${criadas.length} reuniões marcadas (${rotuloRecorrencia(dados.recorrencia).toLowerCase()}).`
        : `Marcada para ${quando(dados.data)} às ${dados.hora}.`);
    } else {
      store.update('reunioes', editando, { ...dados, ...(dados.online && !reuniao.sala ? { sala: nomeDaSala({ ...reuniao, ...dados }) } : {}) });
      onAviso('Reunião atualizada.');
    }
    setEditando(null);
  }

  function confirmarCancelamento() {
    const alvo = escopo === 'serie' ? [cancelar, ...daSerie(cancelar, reunioes)] : [cancelar];
    alvo.forEach((r) => store.update('reunioes', r.id, { status: 'cancelada' }));
    const avisados = (cancelar.participantes || []).filter((id) => id !== CURRENT_USER.colaborador_id);
    if (avisados.length) {
      avisar('reuniao', {
        titulo: `Cancelada: ${cancelar.assunto}`,
        detalhe: alvo.length > 1 ? `A série toda (${alvo.length} reuniões)` : `${cancelar.data} às ${cancelar.hora}`,
        categoria: 'Reuniões', rota: `agenda/${cancelar.id}`,
      });
    }
    onAviso(alvo.length > 1 ? `Série cancelada (${alvo.length} reuniões).` : 'Reunião cancelada.');
    setCancelar(null);
  }

  const organizadores = Object.entries(reunioes.reduce((m, r) => {
    const n = nomeColaborador(r.organizador_id);
    return { ...m, [n]: (m[n] || 0) + 1 };
  }, {})).sort((a, b) => b[1] - a[1]);
  const conta = (s) => reunioes.filter((r) => r.status === s).length;

  // Dias com reunião (o calendário do original marcava esses dias com um ponto).
  const diasComReuniao = Object.entries(reunioes.filter((r) => r.status !== 'cancelada' && (diasAte(r.data) ?? -99) >= -31 && (diasAte(r.data) ?? 99) <= 62)
    .reduce((m, r) => ({ ...m, [r.data]: (m[r.data] || 0) + 1 }), {}))
    .sort((a, b) => chaveBR(a[0]).localeCompare(chaveBR(b[0])));
  const opcoesPeriodo = [
    ...PERIODOS,
    ...diasComReuniao.map(([data, n]) => ({ value: `dia:${data}`, label: `${data.slice(0, 5)} · ${quando(data)} · ${n} reunião${n === 1 ? '' : 'ões'}` })),
  ];

  const erroDecisao = decisao && !decisao.titulo.trim() ? 'Escreva a decisão.' : null;
  function salvarDecisao() {
    setTentouDecisao(true);
    if (erroDecisao) return;
    store.insert('decisoes', {
      titulo: decisao.titulo.trim(), descricao: decisao.descricao.trim(), reuniao_id: decisao.reuniao_id,
      responsavel_id: decisao.responsavel_id || null, status: decisao.status, data: hojeBR(),
    });
    onAviso('Decisão registrada nesta reunião.');
    setDecisao(null);
  }
  const serieDoCancelamento = cancelar ? daSerie(cancelar, reunioes) : [];

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={canal.label}
          subtitle={daSemana ? `${daSemana} marcada${daSemana === 1 ? '' : 's'} para os próximos 7 dias` : 'Nenhuma reunião marcada para esta semana'}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={(v) => { setAba(v); setSelecionada(null); }} label="Quais reuniões" />
              <NcSearch value={termo} onChange={setTermo} placeholder="Assunto ou quem organiza" label="Buscar reuniões" />
              <NcSelect compacto label="Período" value={periodo} onChange={setPeriodo} options={opcoesPeriodo} />
              <div className="nc-chips">
                {Object.entries(ESTADO_REUNIAO).map(([id, [rotulo]]) => (
                  <NcChip key={id} active={estado === id} onClick={() => setEstado(estado === id ? null : id)}>{rotulo}</NcChip>
                ))}
              </div>
              <NcSpacer />
              <NcButton size="sm" variant="quiet" Icon={ChartColumn} onClick={() => setRelatorio(true)}>Relatório</NcButton>
            </>
          }
        >
          <div className="nc-pane nc-pane-topo">
            <NcMetrics>
              <NcMetric label="Neste mês" value={reunioes.filter((r) => noMesAtual(r.data)).length} hint="reuniões na agenda" tone="blue" />
              <NcMetric label="Agendadas" value={conta('agendada') + conta('andamento')} hint="ainda vão acontecer" tone="purple" />
              <NcMetric label="Aconteceram" value={conta('concluida')} hint={`${conta('cancelada')} ${qtd(conta('cancelada'), 'cancelada', 'canceladas')}`} tone="green" />
              <NcMetric label="Horas de reunião" value={rotuloDuracao(horasTotais)} hint="sem contar as canceladas" tone="orange" />
            </NcMetrics>
          </div>
          <NcSplit wide>
            <div className="nc-pane">
              {lista.length === 0 ? (
                <NcEmpty Icon={CalendarDays} title={aba === 'proximas' ? 'Agenda livre' : 'Nada por aqui'}>
                  {termo || estado || periodo ? 'Tente outra palavra ou tire o filtro.' : aba === 'proximas' ? 'Nenhuma reunião pela frente. Marque uma pelo rodapé.' : 'As reuniões que acontecerem ou forem canceladas aparecem aqui.'}
                </NcEmpty>
              ) : (
                <NcList>
                  {lista.map((r) => (
                    <NcRow key={r.id} selected={reuniao?.id === r.id} onClick={() => setSelecionada(r.id)}>
                      <span className="nc-row-time">{r.hora}</span>
                      <span className="nc-row-main">
                        <strong>{r.assunto}</strong>
                        <small>{r.data} · {quando(r.data)} · {nomeColaborador(r.organizador_id)} · {(r.participantes || []).length} {qtd((r.participantes || []).length, 'pessoa', 'pessoas')}</small>
                      </span>
                      <span className="nc-row-side">
                        {r.recorrencia && r.recorrencia !== 'nao' && <NcTag tone="gray">{rotuloRecorrencia(r.recorrencia)}</NcTag>}
                        {ehOnline(r) && ATIVA.includes(r.status) && <NcTag tone="blue">Vídeo</NcTag>}
                        <NcTag tone={estadoDe(r)[1]}>{estadoDe(r)[0]}</NcTag>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </div>

            <div className="nc-pane">
              {!reuniao ? (
                <NcEmpty Icon={CalendarDays} title="Escolha uma reunião">
                  A pauta e quem participa aparecem aqui.
                </NcEmpty>
              ) : (
                <>
                  {reuniao.status !== 'cancelada' && (
                    <div className="nc-ficha-acoes">
                      {ATIVA.includes(reuniao.status) && podeEntrar(reuniao) && <NcButton size="sm" Icon={Video} onClick={() => entrar(reuniao)}>Entrar na chamada</NcButton>}
                      {ATIVA.includes(reuniao.status) && podeEntrar(reuniao) && (
                        <NcButton
                          size="sm"
                          variant="quiet"
                          Icon={PhoneCall}
                          onClick={() => { const n = chamarParticipantes(reuniao); onAviso(n ? `Chamando ${n} participante${n === 1 ? '' : 's'}…` : 'Não há outros participantes para chamar.'); }}
                        >
                          Chamar participantes
                        </NcButton>
                      )}
                      {ATIVA.includes(reuniao.status) && (
                        <>
                          <NcButton size="sm" variant="quiet" Icon={Pencil} onClick={abrirEdicao}>Editar</NcButton>
                          <NcButton size="sm" variant="quiet" Icon={CircleCheck} onClick={() => { store.update('reunioes', reuniao.id, { status: 'concluida' }); onAviso('Marcada como realizada.'); }}>Aconteceu</NcButton>
                          <NcButton size="sm" variant="quiet" Icon={CircleX} onClick={() => { setEscopo('esta'); setCancelar(reuniao); }}>Cancelar</NcButton>
                        </>
                      )}
                      <NcButton
                        size="sm"
                        variant="quiet"
                        Icon={Gavel}
                        onClick={() => { setTentouDecisao(false); setDecisao({ titulo: '', descricao: '', reuniao_id: reuniao.id, responsavel_id: reuniao.organizador_id || '', status: 'em-analise' }); }}
                      >
                        Registrar decisão
                      </NcButton>
                    </div>
                  )}
                  <NcSection title={reuniao.assunto}>
                    <NcKv label="Quando">{reuniao.data} · {reuniao.hora} às {fimDe(reuniao)} · {rotuloDuracao(duracaoDe(reuniao.hora, fimDe(reuniao)) ?? reuniao.duracao)}</NcKv>
                    {reuniao.recorrencia && reuniao.recorrencia !== 'nao' && <NcKv label="Repete">{rotuloRecorrencia(reuniao.recorrencia)}</NcKv>}
                    <NcKv label="Onde">{ehOnline(reuniao) ? 'Online · sala de vídeo' : reuniao.local}</NcKv>
                    {ehOnline(reuniao) && (
                      <NcKv label="Sala">
                        {ATIVA.includes(reuniao.status) ? (
                          <>
                            <button type="button" className="nc-link" onClick={() => entrar(reuniao)}>{linkDaSala(reuniao)}</button>{' '}
                            <NcButton size="sm" variant="quiet" Icon={Copy} onClick={() => copiarLink(reuniao).then((ok) => onAviso(ok ? 'Link copiado. Pode mandar para o cliente.' : 'Não deu para copiar — selecione o link.'))}>Copiar link</NcButton>
                          </>
                        ) : `Sem chamada — reunião ${estadoDe(reuniao)[0].toLowerCase()}`}
                      </NcKv>
                    )}
                    <NcKv label="Quem organiza">{nomeColaborador(reuniao.organizador_id)}</NcKv>
                    {reuniao.cliente_id && (
                      <NcKv label="Cliente">
                        <button type="button" className="nc-link" onClick={() => onIr(`clientes/${reuniao.cliente_id}`)}>{nomeCliente(reuniao.cliente_id)}</button>
                      </NcKv>
                    )}
                    <NcKv label="Situação">{estadoDe(reuniao)[0]}</NcKv>
                  </NcSection>

                  {decisoes.filter((d) => d.reuniao_id === reuniao.id).length > 0 && (
                    <NcSection title="Decisões tomadas">
                      <NcList>
                        {decisoes.filter((d) => d.reuniao_id === reuniao.id).map((d) => (
                          <NcRow key={d.id} onClick={() => onIr(`decisoes/${d.id}`)}>
                            <span className="nc-row-main"><strong>{d.titulo}</strong><small>{d.descricao}</small></span>
                          </NcRow>
                        ))}
                      </NcList>
                    </NcSection>
                  )}

                  <NcSection title="Pauta">
                    {!(reuniao.pauta || []).length ? (
                      <NcEmpty title="Sem pauta">Reunião sem pauta costuma demorar mais. Edite para incluir os assuntos.</NcEmpty>
                    ) : (
                      <ol className="nc-pauta">{reuniao.pauta.map((p) => <li key={p}>{p}</li>)}</ol>
                    )}
                  </NcSection>

                  <NcSection title={`Participantes · ${(reuniao.participantes || []).length}`}>
                    <NcList>
                      {(reuniao.participantes || []).map((id) => (
                        <NcRow key={id} statica>
                          <span className="nc-row-lead"><NcAvatar iniciais={iniciais(id)} size="sm" /></span>
                          <span className="nc-row-main">
                            <strong>{nomeColaborador(id)}</strong>
                            <small>{store.get('colaboradores', id)?.cargo || ''}</small>
                          </span>
                          {id === reuniao.organizador_id && <span className="nc-row-side"><NcTag tone="purple">Organiza</NcTag></span>}
                        </NcRow>
                      ))}
                    </NcList>
                  </NcSection>
                </>
              )}
            </div>
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: CalendarClock,
          title: proxima ? `Próxima: ${quando(proxima.data)} às ${proxima.hora}` : 'Agenda livre',
          subtitle: proxima ? proxima.assunto : 'nenhuma reunião marcada',
        }}
        action={{ Icon: Plus, title: 'Nova reunião', subtitle: 'Quando, onde e com quem', onClick: abrirNova }}
      />

      {editando && (
        <NcModal
          title={editando === 'nova' ? 'Sobre o que é a reunião?' : `Editar ${reuniao?.assunto}`}
          description={editando === 'nova'
            ? 'Um assunto claro e uma pauta curta fazem a reunião terminar no horário.'
            : 'A alteração vale só para esta reunião — as outras da série continuam como estão.'}
          fecharLabel="Cancelar"
          acaoLabel={editando === 'nova' ? 'Marcar reunião' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {editando === 'nova' && (
            <NcSelect
              label="Começar de um modelo?"
              value={form.modelo}
              onChange={aplicarModelo}
              options={[{ value: '', label: 'Não, começar do zero' }, ...MODELOS.map((m) => ({ value: m.value, label: `${m.label} · ${m.inicio}–${m.fim} · ${rotuloRecorrencia(m.recorrencia).toLowerCase()}` }))]}
            />
          )}
          <NcTexto label="Qual é o assunto?" value={form.assunto} onChange={muda('assunto')} erro={erro('assunto')} autoFocus />
          <div className="nc-form-row">
            <NcData label="Que dia?" value={form.data} onChange={muda('data')} erro={erro('data')} />
            {editando === 'nova' && (
              <NcSelect label="Repete?" value={form.recorrencia} onChange={muda('recorrencia')} options={RECORRENCIAS.map(({ value, label }) => ({ value, label }))} />
            )}
          </div>
          <div className="nc-form-row">
            <NcHora label="Começa às" value={form.hora} onChange={muda('hora')} erro={erro('hora')} intervalo={15} />
            <NcHora label="Termina às" value={form.fim} onChange={muda('fim')} erro={erro('fim')} intervalo={15} ajuda={duracaoForm ? `Duração: ${rotuloDuracao(duracaoForm)}` : undefined} />
          </div>
          <NcSegmentado
            label="Como vai ser?"
            value={form.online ? 'online' : 'presencial'}
            onChange={(v) => setForm((f) => ({ ...f, online: v === 'online' }))}
            options={[{ value: 'online', label: 'Online (sala de vídeo)', Icon: Video }, { value: 'presencial', label: 'Presencial', Icon: CalendarDays }]}
          />
          <div className="nc-form-row">
            {form.online
              ? <NcTexto label="Onde?" value="A sala de vídeo é criada ao salvar" onChange={() => {}} leitura />
              : <NcTexto label="Onde?" value={form.local} onChange={muda('local')} erro={erro('local')} placeholder="Ex.: sala de reuniões, no cliente" />}
            <NcSelect
              label="Quem organiza?"
              value={form.organizador_id}
              onChange={muda('organizador_id')}
              options={colaboradores.filter((c) => c.ativo).map((c) => ({ value: c.id, label: c.nome }))}
              novo="colaboradores"
            />
          </div>
          <NcSelect
            label="É com algum cliente?"
            value={form.cliente_id}
            onChange={muda('cliente_id')}
            options={[{ value: '', label: 'Não, é interna' }, ...clientes.filter((c) => c.status !== 'inativo').map((c) => ({ value: c.id, label: c.nome }))]}
            novo="clientes"
          />
          <span className="nc-label">Quem participa?</span>
          <div className="nc-opcoes">
            {colaboradores.filter((c) => c.ativo).map((c) => (
              <NcCheckbox key={c.id} label={c.nome} checked={form.participantes.includes(c.id) || c.id === form.organizador_id} disabled={c.id === form.organizador_id} onChange={() => alterna(c.id)} />
            ))}
          </div>
          <NcTextoLongo label="O que vai ser tratado?" opcional ajuda="Um assunto por linha." value={form.pauta} onChange={muda('pauta')} />
        </NcModal>
      )}

      {sala && <SalaDeVideo reuniao={sala} onFechar={() => setSala(null)} onAviso={onAviso} />}

      {cancelar && (
        <NcModal
          title={`Cancelar “${cancelar.assunto}”?`}
          description={serieDoCancelamento.length
            ? `Ela se repete (${rotuloRecorrencia(cancelar.recorrencia).toLowerCase()}). Sai da agenda, mas continua no histórico como cancelada.`
            : 'Ela sai da agenda e a chamada deixa de existir, mas continua no histórico como cancelada.'}
          fecharLabel="Não, manter"
          acaoLabel={escopo === 'serie' ? `Sim, cancelar ${serieDoCancelamento.length + 1}` : 'Sim, cancelar'}
          acao={confirmarCancelamento}
          onClose={() => setCancelar(null)}
        >
          {serieDoCancelamento.length > 0 && (
            <NcSegmentado
              label="O que você quer cancelar?"
              value={escopo}
              onChange={setEscopo}
              options={[{ value: 'esta', label: 'Só esta', Icon: CalendarDays }, { value: 'serie', label: `A série toda (${serieDoCancelamento.length + 1})`, Icon: Repeat }]}
            />
          )}
        </NcModal>
      )}

      {decisao && (
        <NcModal
          title="O que foi decidido?"
          description={`Fica ligada a “${store.get('reunioes', decisao.reuniao_id)?.assunto}” e aparece em Decisões.`}
          fecharLabel="Cancelar"
          acaoLabel="Registrar decisão"
          acao={salvarDecisao}
          onClose={() => setDecisao(null)}
        >
          <NcTexto label="A decisão, numa frase" value={decisao.titulo} onChange={(v) => setDecisao((d) => ({ ...d, titulo: v }))} erro={tentouDecisao ? erroDecisao : null} placeholder="Ex.: Adotar Supabase como backend" autoFocus />
          <NcTextoLongo label="Por quê, e o que muda?" opcional value={decisao.descricao} onChange={(v) => setDecisao((d) => ({ ...d, descricao: v }))} />
          <NcSelect
            label="Quem acompanha?"
            value={decisao.responsavel_id}
            onChange={(v) => setDecisao((d) => ({ ...d, responsavel_id: v }))}
            options={[{ value: '', label: 'Ninguém por enquanto' }, ...colaboradores.filter((c) => c.ativo).map((c) => ({ value: c.id, label: c.nome }))]}
            novo="colaboradores"
          />
          <NcSegmentado
            label="Situação"
            value={decisao.status}
            onChange={(v) => setDecisao((d) => ({ ...d, status: v }))}
            options={Object.entries(ESTADOS_DECISAO).map(([value, [label]]) => ({ value, label }))}
          />
        </NcModal>
      )}

      {relatorio && (
        <NcModal title="Relatório de reuniões" description="Totais por situação e por quem organiza." fecharLabel="Fechar" onClose={() => setRelatorio(false)}>
          <NcSection title="Por situação">
            <NcKv label="Total">{reunioes.length}</NcKv>
            {Object.entries(ESTADO_REUNIAO).map(([id, [rotulo]]) => <NcKv key={id} label={rotulo}>{conta(id)}</NcKv>)}
            <NcKv label="Horas de reunião">{rotuloDuracao(horasTotais)}</NcKv>
          </NcSection>
          <NcSection title="Por quem organiza">
            {organizadores.map(([nome, n]) => <NcKv key={nome} label={nome}>{n}</NcKv>)}
          </NcSection>
        </NcModal>
      )}
    </>
  );
}
