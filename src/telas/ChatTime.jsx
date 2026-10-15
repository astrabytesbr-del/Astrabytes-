import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessagesSquare, MessageCirclePlus, Send, Hash, FolderKanban, Megaphone, Video, Users, CheckCheck,
  UserRound, AtSign, Inbox, BellRing, FileSpreadsheet,
} from 'lucide-react';
import { possoVerAcessos } from './conhecimento/relatoriosAcessos.js';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcTabs,
  NcList, NcRow, NcTag, NcEmpty, NcButton, NcDock, NcModal, NcSelect, NcAvatar,
  NcGrupoMensagens, NcDivisorNaoLidas, agrupar,
} from '../neo';
import { NcMore } from '../neo/NcMore.jsx';
import { useCollection, store, iniciaisDe, nomeColaborador, CURRENT_USER } from '../dados/store.js';
import { hojeBR, dataRelativa, horaAgora } from '../dados/datas.js';
import {
  useChatDoTime, marcarVisto, enviarNoTime, dmId, rotaDoCanal, GERAL,
} from '../dados/chat.js';
import { chamarParticipantes, abrirEmAba, linkDaSala } from '../integracoes/jitsi.js';

/* =========================================================
   CHAT DO TIME — geral, departamentos, projetos e diretas
   =========================================================
   Mesmo modelo de conversa do Neo Classic usado em Conversas
   (Fonte 16): grupos por autor, divisor de dia, divisor de não
   lidas e compositor embaixo. Aqui não há cliente nem nota
   interna — tudo já é interno —, então o compositor fica só com
   o texto, a menção e o Enviar.

   O canal é o assunto; a pessoa é a direta. Os canais vêm do
   cadastro (departamentos, projetos ativos, pessoas): ninguém
   precisa criar canal à mão.
   ========================================================= */

const TIPOS = {
  geral: { Icon: Megaphone, tone: 'blue', rotulo: 'Canal' },
  dep: { Icon: Hash, tone: 'teal', rotulo: 'Departamento' },
  prj: { Icon: FolderKanban, tone: 'purple', rotulo: 'Projeto' },
  dm: { Icon: UserRound, tone: 'skyblue', rotulo: 'Direta' },
};
const ABAS = [
  { id: 'tudo', label: 'Tudo', Icon: MessagesSquare, filtro: () => true },
  { id: 'canais', label: 'Canais', Icon: Hash, filtro: (c) => c.tipo === 'geral' || c.tipo === 'dep' },
  { id: 'projetos', label: 'Projetos', Icon: FolderKanban, filtro: (c) => c.tipo === 'prj' },
  { id: 'diretas', label: 'Diretas', Icon: UserRound, filtro: (c) => c.tipo === 'dm' },
];

const diaDe = (m) => new Date(m.em || 0).toLocaleDateString('pt-BR');
function diaHumano(dia) {
  if (dia === hojeBR()) return 'Hoje';
  if (dia === dataRelativa(-1)) return 'Ontem';
  return dia;
}
const primeiro = (nome) => String(nome || '').split(' ')[0];

/** Destaca @menções dentro do texto da bolha. */
function realcar(texto) {
  const partes = String(texto || '').split(/(@[\p{L}\p{N}_]+)/u);
  if (partes.length === 1) return texto;
  return partes.map((p, i) => (p.startsWith('@') ? <mark key={i} className="nc-mencao">{p}</mark> : p));
}

function trechoDe(m, eu) {
  if (!m) return 'Ninguém escreveu ainda';
  const quem = m.autor === eu ? 'Você: ' : `${primeiro(nomeColaborador(m.autor))}: `;
  return `${quem}${String(m.texto || '').replace(/\s+/g, ' ')}`;
}
function horaDaLista(m) {
  if (!m) return '';
  return diaDe(m) === hojeBR() ? m.hora : diaDe(m).slice(0, 5);
}

/** Ícone do canal ou avatar da pessoa — mesma posição na lista e no cabeçalho. */
function MarcaDoCanal({ canal, size = '' }) {
  if (canal.tipo === 'dm') return <NcAvatar iniciais={iniciaisDe(canal.nome)} online={!!canal.colab?.online} size={size} />;
  const t = TIPOS[canal.tipo];
  return <span className={`nc-icon ${t.tone} nc-chat-marca ${size}`.trim()} aria-hidden="true"><t.Icon strokeWidth={1.7} /></span>;
}

export default function ChatTime({ nav, onAviso, onIr, canal: tela, param }) {
  const { canais, porCanal, msgs, visto, naoLidas, eu } = useChatDoTime();
  const colaboradores = useCollection('colaboradores');

  const [termo, setTermo] = useState('');
  const [aba, setAba] = useState('tudo');
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const [aberto, setAberto] = useState(() => param || null);
  const [rascunhos, setRascunhos] = useState({});
  const [novaAberta, setNovaAberta] = useState(false);
  const [pessoaNova, setPessoaNova] = useState('');
  const [membrosAbertos, setMembrosAbertos] = useState(false);
  const [divisor, setDivisor] = useState({ id: null, quantas: 0 });
  const corpo = useRef(null);
  const marcaDivisor = useRef(null);
  const campo = useRef(null);

  useEffect(() => { if (param) setAberto(param); }, [param]);

  /* Ordem da lista: quem falou por último primeiro; sem conversa,
     os canais (geral, departamentos, projetos) antes das pessoas. */
  const ordem = { geral: 0, dep: 1, prj: 2, dm: 3 };
  const filtroAba = ABAS.find((a) => a.id === aba).filtro;
  const lista = canais
    .filter((c) => filtroAba(c) || c.id === aberto)
    .filter((c) => !soNaoLidas || porCanal[c.id]?.naoLidas || c.id === aberto)
    .filter((c) => !termo || `${c.nome} ${c.descricao} ${porCanal[c.id]?.texto || ''}`.toLowerCase().includes(termo.toLowerCase()))
    .sort((a, b) => ((porCanal[b.id]?.ultima?.em || 0) - (porCanal[a.id]?.ultima?.em || 0)) || (ordem[a.tipo] - ordem[b.tipo]) || a.nome.localeCompare(b.nome));

  // Canal aberto: o da rota, ou o primeiro com novidade, ou o Geral.
  const canalAberto = canais.find((c) => c.id === aberto) || null;
  useEffect(() => {
    if (aberto) return;
    const comNovidade = canais.find((c) => c.membros.includes(eu) && porCanal[c.id]?.naoLidas);
    setAberto((comNovidade || canais.find((c) => c.id === GERAL))?.id || null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const conversa = useMemo(
    () => msgs.filter((m) => m.canal === aberto).sort((a, b) => (a.em || 0) - (b.em || 0)),
    [msgs, aberto],
  );

  /* Abrir: guarda onde começam as não lidas e marca como visto. */
  useEffect(() => {
    if (!canalAberto) return;
    setDivisor({ id: canalAberto.id, quantas: porCanal[canalAberto.id]?.naoLidas || 0 });
    marcarVisto(canalAberto.id);
  }, [canalAberto?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Com o canal aberto, o que chega já é lido. */
  const ultimaDoAberto = conversa.at(-1);
  useEffect(() => {
    if (!canalAberto || !ultimaDoAberto || ultimaDoAberto.autor === eu) return;
    if ((ultimaDoAberto.em || 0) > (visto[canalAberto.id] || 0)) marcarVisto(canalAberto.id);
  }, [ultimaDoAberto?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const naFim = useRef(true);
  useEffect(() => {
    const el = corpo.current;
    if (!el) return;
    if (marcaDivisor.current) marcaDivisor.current.scrollIntoView({ block: 'center' });
    else el.scrollTop = el.scrollHeight;
    naFim.current = true;
  }, [aberto, divisor.id]);
  useEffect(() => {
    const el = corpo.current;
    if (el && naFim.current) el.scrollTop = el.scrollHeight;
  }, [conversa.length]);
  const aoRolar = () => {
    const el = corpo.current;
    if (el) naFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  /* ---------- transcript ---------- */
  const blocos = useMemo(() => {
    if (!canalAberto) return [];
    const deOutros = conversa.filter((m) => m.autor !== eu);
    const primeiraNaoLida = divisor.id === canalAberto.id && divisor.quantas > 0 ? deOutros[Math.max(0, deOutros.length - divisor.quantas)]?.id : null;
    const out = [];
    let dia = null;
    let corrida = [];
    const fechar = () => { if (corrida.length) { agrupar(corrida).forEach((g) => out.push({ tipo: 'grupo', g })); corrida = []; } };
    conversa.forEach((m) => {
      const d = diaDe(m);
      if (d !== dia) { fechar(); out.push({ tipo: 'dia', d }); dia = d; }
      if (m.id === primeiraNaoLida) { fechar(); out.push({ tipo: 'divisor', quantas: divisor.quantas }); }
      const meu = m.autor === eu;
      const nome = nomeColaborador(m.autor);
      corrida.push({
        id: m.id,
        autor: meu ? 'Você' : nome,
        iniciais: iniciaisDe(nome),
        lado: meu ? 'nossa' : 'deles',
        texto: realcar(m.texto),
        hora: m.hora,
        quando: new Date(m.em || 0).toLocaleString('pt-BR'),
        conteudo: m.chamada ? <ConviteDeChamada m={m} /> : null,
      });
    });
    fechar();
    return out;
  }, [conversa, canalAberto, divisor, eu]);

  /* ---------- compositor ---------- */
  const rascunho = rascunhos[aberto] || '';
  const mudarRascunho = (t) => setRascunhos((r) => ({ ...r, [aberto]: t }));
  const linhas = Math.min(6, Math.max(1, rascunho.split('\n').length));

  function enviar() {
    const texto = rascunho.trim();
    if (!canalAberto || !texto) return;
    enviarNoTime(canalAberto.id, texto);
    mudarRascunho('');
    naFim.current = true;
  }

  function mencionar(id) {
    if (!id) return;
    const nome = primeiro(nomeColaborador(id));
    mudarRascunho(`${rascunho}${rascunho && !rascunho.endsWith(' ') ? ' ' : ''}@${nome} `);
    campo.current?.focus();
  }

  function abrirCanal(id) {
    setAberto(id);
    if (window.location.hash !== `#/${rotaDoCanal(id)}`) window.history.replaceState(null, '', `#/${rotaDoCanal(id)}`);
  }

  function comecarDireta() {
    if (!pessoaNova) return;
    abrirCanal(dmId(eu, pessoaNova));
    setAba('tudo');
    setNovaAberta(false);
    setPessoaNova('');
  }

  /* Chamada de vídeo no canal: vira uma reunião de agora (fica na
     Agenda), faz tocar o app de quem é do canal e deixa o convite
     na conversa para quem chegar depois. */
  function chamadaDeVideo() {
    if (!canalAberto) return;
    const assunto = canalAberto.tipo === 'dm' ? `Chamada com ${primeiro(canalAberto.nome)}` : `Chamada — ${canalAberto.nome}`;
    const reuniao = store.insert('reunioes', {
      assunto, data: hojeBR(), hora: horaAgora(), duracao: 30, local: 'Vídeo (Jitsi)', online: true,
      organizador_id: eu, participantes: canalAberto.membros, pauta: [], status: 'agendada', cliente_id: null,
    });
    const n = chamarParticipantes(reuniao);
    enviarNoTime(canalAberto.id, `Comecei uma chamada de vídeo: ${assunto}.`, { chamada: reuniao.id, link: linkDaSala(reuniao) });
    abrirEmAba(reuniao);
    onAviso(n ? `Chamando ${n} pessoa${n === 1 ? '' : 's'} do canal…` : 'Sala aberta. O convite ficou na conversa.');
  }

  const membros = canalAberto ? canalAberto.membros.map((id) => colaboradores.find((c) => c.id === id)).filter(Boolean) : [];
  const online = membros.filter((c) => c.online).length;
  const subtitulo = !canalAberto ? '' : canalAberto.tipo === 'dm'
    ? [canalAberto.descricao, canalAberto.colab?.online ? 'online agora' : 'fora agora — vê quando voltar'].filter(Boolean).join(' · ')
    : `${canalAberto.descricao}${canalAberto.tipo !== 'geral' || membros.length ? ` · ${online} online` : ''}`;
  const souMembro = canalAberto?.membros.includes(eu);

  const maisAcoes = canalAberto ? [
    canalAberto.tipo !== 'dm' && { id: 'membros', nome: `Quem está no canal (${membros.length})`, Icon: Users, onClick: () => setMembrosAbertos(true) },
    canalAberto.tipo === 'prj' && { id: 'projeto', nome: 'Abrir o projeto', Icon: FolderKanban, onClick: () => onIr(`projetos/${canalAberto.projeto_id}`) },
    canalAberto.tipo === 'dm' && { id: 'pessoa', nome: 'Ver a ficha da pessoa', Icon: UserRound, onClick: () => onIr(`pessoas/${canalAberto.colab.id}`) },
    porCanal[canalAberto.id]?.naoLidas > 0 && { id: 'lido', nome: 'Marcar como lido', Icon: CheckCheck, onClick: () => marcarVisto(canalAberto.id) },
    'Notification' in window && Notification.permission === 'default' && {
      id: 'avisos', nome: 'Avisar no computador', Icon: BellRing,
      onClick: () => Notification.requestPermission().then((p) => onAviso(p === 'granted' ? 'Pronto: diretas e menções avisam mesmo com o app minimizado.' : 'Sem permissão do navegador para avisar.')),
    },
    possoVerAcessos() && { id: 'relatorio', nome: 'Gerar relatório do chat…', Icon: FileSpreadsheet, onClick: () => onIr('relatorios/chat-canais') },
  ].filter(Boolean) : [];

  const pessoas = colaboradores.filter((c) => c.ativo !== false && c.id !== eu);
  const tipoAberto = canalAberto ? TIPOS[canalAberto.tipo] : null;

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={tela.Icon}
          tone={tela.tone}
          title={tela.label}
          subtitle={naoLidas ? `${naoLidas} mensage${naoLidas === 1 ? 'm' : 'ns'} nova${naoLidas === 1 ? '' : 's'} para você` : 'Tudo lido'}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Tipo de conversa" />
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar canal, pessoa ou mensagem" label="Buscar no chat do time" />
              <NcChip active={soNaoLidas} onClick={() => setSoNaoLidas((v) => !v)}>Não lidas</NcChip>
              <NcSpacer />
            </>
          }
        >
          <NcSplit wide>
            <div className="nc-pane">
              {lista.length === 0 ? (
                <NcEmpty Icon={Inbox} title={termo ? 'Nada encontrado' : 'Nada por aqui'}>
                  {termo ? `Nenhum canal ou mensagem com "${termo}".` : soNaoLidas ? 'Você leu tudo. Desligue o filtro Não lidas para ver as conversas.' : 'Os canais nascem do cadastro de departamentos, projetos e pessoas.'}
                </NcEmpty>
              ) : (
                <NcList>
                  {lista.map((c) => {
                    const r = porCanal[c.id];
                    const meu = c.membros.includes(eu);
                    return (
                      <NcRow key={c.id} selected={aberto === c.id} onClick={() => abrirCanal(c.id)}>
                        <span className="nc-row-lead"><MarcaDoCanal canal={c} size="sm" /></span>
                        <span className="nc-row-main">
                          <strong>{c.tipo === 'dm' ? c.nome : `# ${c.nome}`}</strong>
                          <small className="nc-conversa-trecho">{r?.ultima ? trechoDe(r.ultima, eu) : c.descricao}</small>
                        </span>
                        <span className="nc-row-side coluna">
                          <span className="nc-conversa-hora">{horaDaLista(r?.ultima)}</span>
                          <span>
                            {r?.mencoes > 0 && c.id !== aberto && <NcTag tone="orange"><AtSign strokeWidth={2} aria-label="menção" /></NcTag>}{' '}
                            {r?.naoLidas > 0 && c.id !== aberto && meu && <NcTag tone="blue" dot>{r.naoLidas} {r.naoLidas === 1 ? 'nova' : 'novas'}</NcTag>}
                            {!r?.naoLidas && c.tipo !== 'dm' && !meu && <NcTag tone="gray">outro time</NcTag>}
                          </span>
                        </span>
                      </NcRow>
                    );
                  })}
                </NcList>
              )}
            </div>

            {canalAberto ? (
              <div className="nc-chat">
                <div className="nc-chat-head">
                  <MarcaDoCanal canal={canalAberto} />
                  <span className="nc-row-main">
                    <strong>{canalAberto.tipo === 'dm' ? canalAberto.nome : `# ${canalAberto.nome}`}</strong>
                    <small>{subtitulo}</small>
                  </span>
                  <span className="nc-chat-acoes">
                    <span className="nc-chat-tipo"><NcTag tone={tipoAberto.tone}>{tipoAberto.rotulo}</NcTag></span>
                    <NcButton size="sm" Icon={Video} onClick={chamadaDeVideo} aria-label="Chamada de vídeo"><span className="nc-rotulo-longo">Chamada de vídeo</span></NcButton>
                    <NcMore rotulo="o canal" acoes={maisAcoes} />
                  </span>
                </div>

                <div className="nc-chat-body" ref={corpo} onScroll={aoRolar}>
                  {blocos.length === 0 ? (
                    <NcEmpty Icon={MessagesSquare} title={canalAberto.tipo === 'dm' ? `Comece a conversa com ${primeiro(canalAberto.nome)}` : 'Ninguém escreveu ainda'}>
                      {canalAberto.tipo === 'dm' ? 'Só vocês dois veem esta conversa.' : 'Diga oi para o canal pelo campo abaixo.'}
                    </NcEmpty>
                  ) : blocos.map((b, i) => {
                    if (b.tipo === 'dia') return <span key={`d${b.d}`} className="nc-dia" role="separator">{diaHumano(b.d)}</span>;
                    if (b.tipo === 'divisor') return <div key="divisor" ref={marcaDivisor}><NcDivisorNaoLidas quantas={b.quantas} /></div>;
                    return (
                      <NcGrupoMensagens
                        key={b.g.mensagens[0].id || i}
                        autor={b.g.autor}
                        iniciais={b.g.iniciais}
                        lado={b.g.lado}
                        mensagens={b.g.mensagens}
                      />
                    );
                  })}
                </div>

                <div className="nc-composer coluna">
                  {!souMembro && (
                    <p className="nc-composer-aviso">
                      <Users strokeWidth={1.8} aria-hidden="true" />
                      Você não é deste {canalAberto.tipo === 'prj' ? 'projeto' : 'departamento'} · <strong>o time vê o que você escrever aqui</strong>
                    </p>
                  )}
                  <label className="nc-compositor-texto">
                    <textarea
                      ref={campo}
                      rows={linhas}
                      value={rascunho}
                      placeholder={canalAberto.tipo === 'dm' ? `Escreva para ${primeiro(canalAberto.nome)}` : `Escreva para # ${canalAberto.nome} — use @ para chamar alguém`}
                      aria-label="Mensagem para o time"
                      onChange={(e) => mudarRascunho(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
                    />
                  </label>
                  <div className="nc-composer-acoes">
                    {canalAberto.tipo !== 'dm' && membros.length > 1 && (
                      <NcSelect
                        compacto
                        label="Mencionar alguém"
                        value=""
                        onChange={mencionar}
                        options={[{ value: '', label: '@ Mencionar…' }, ...membros.filter((c) => c.id !== eu).map((c) => ({ value: c.id, label: `@${primeiro(c.nome)} — ${c.cargo || c.dept || ''}` }))]}
                      />
                    )}
                    <span className="nc-spacer" />
                    <NcButton
                      variant="solid"
                      Icon={Send}
                      aria-label="Enviar mensagem"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={enviar}
                      disabled={!rascunho.trim()}
                    >
                      <span className="nc-rotulo-longo">Enviar mensagem</span>
                    </NcButton>
                  </div>
                </div>
              </div>
            ) : (
              <div className="nc-pane">
                <NcEmpty Icon={MessagesSquare} title="Escolha um canal ou uma pessoa">
                  Geral, departamentos e projetos ficam como canais; as conversas diretas são só entre duas pessoas.
                </NcEmpty>
              </div>
            )}
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={canalAberto ? {
          Icon: tipoAberto.Icon,
          title: canalAberto.tipo === 'dm' ? `Conversa com ${primeiro(canalAberto.nome)}` : `# ${canalAberto.nome}`,
          subtitle: `${conversa.length} mensage${conversa.length === 1 ? 'm' : 'ns'} · ${canalAberto.tipo === 'dm' ? 'direta' : `${membros.length} pessoa${membros.length === 1 ? '' : 's'}`}`,
        } : {
          Icon: MessagesSquare,
          title: 'Chat do time',
          subtitle: naoLidas ? `${naoLidas} não lida${naoLidas === 1 ? '' : 's'}` : 'tudo lido',
        }}
        action={{ Icon: MessageCirclePlus, title: 'Nova conversa', subtitle: 'Mensagem direta para alguém do time', onClick: () => setNovaAberta(true) }}
      />

      {novaAberta && (
        <NcModal
          title="Com quem você quer falar?"
          description="A conversa direta fica só entre vocês dois."
          fecharLabel="Cancelar"
          acaoLabel="Abrir conversa"
          acao={comecarDireta}
          onClose={() => { setNovaAberta(false); setPessoaNova(''); }}
        >
          <NcSelect
            label="Pessoa"
            value={pessoaNova}
            onChange={setPessoaNova}
            options={[{ value: '', label: 'Escolha a pessoa' }, ...pessoas.map((c) => ({ value: c.id, label: `${c.nome} — ${[c.cargo, c.dept].filter(Boolean).join(', ')}${c.online ? ' · online' : ''}` }))]}
            novo="colaboradores"
          />
        </NcModal>
      )}

      {membrosAbertos && canalAberto && (
        <NcModal
          title={`Quem está em # ${canalAberto.nome}`}
          description={canalAberto.tipo === 'prj' ? 'O responsável e quem tem tarefa aberta no projeto.' : canalAberto.tipo === 'dep' ? 'Quem tem este departamento no cadastro de pessoas.' : 'Todas as pessoas ativas.'}
          fecharLabel="Fechar"
          onClose={() => setMembrosAbertos(false)}
        >
          <NcList>
            {membros.map((c) => (
              <NcRow
                key={c.id}
                onClick={c.id === eu ? undefined : () => { setMembrosAbertos(false); abrirCanal(dmId(eu, c.id)); }}
                statica={c.id === eu}
              >
                <span className="nc-row-lead"><NcAvatar iniciais={iniciaisDe(c.nome)} online={!!c.online} size="sm" /></span>
                <span className="nc-row-main">
                  <strong>{c.id === eu ? `${c.nome} (você)` : c.nome}</strong>
                  <small>{[c.cargo, c.dept].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="nc-row-side">{c.id !== eu && <NcTag tone={c.online ? 'green' : 'gray'} dot={c.online}>{c.online ? 'Online' : 'Fora'}</NcTag>}</span>
              </NcRow>
            ))}
          </NcList>
        </NcModal>
      )}
    </>
  );
}

/* Convite de chamada dentro da bolha: entra na mesma sala. */
function ConviteDeChamada({ m }) {
  const reuniao = useCollection('reunioes').find((r) => r.id === m.chamada);
  const ativa = reuniao && reuniao.status === 'agendada';
  return (
    <span className="nc-bubble-anexos">
      {ativa ? (
        <NcButton size="sm" variant="quiet" Icon={Video} onClick={() => abrirEmAba(reuniao)}>Entrar na chamada</NcButton>
      ) : (
        <NcTag tone="gray">Chamada encerrada</NcTag>
      )}
    </span>
  );
}

