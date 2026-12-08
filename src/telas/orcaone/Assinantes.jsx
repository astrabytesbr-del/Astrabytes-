import React, { useEffect, useRef, useState } from 'react';
import { Users, UserPlus, ListChecks, Mail, RefreshCw, Copy, SearchX } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcSelect, NcChip, NcSpacer, NcButton, NcList, NcRow, NcAvatar,
  NcTag, NcKv, NcEmpty, NcDock, NcModal, NcMetrics, NcMetric, NcNote, NcAcoesEmMassa, NcPaginacao,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcEmail, NcSwitch, NcCheckbox, NcSegmentado } from '../../neo/NcFields.jsx';
import { NcMore } from '../../neo/NcMore.jsx';
import { useConsultaOO, acaoOO, dataBR } from '../../integracoes/orcaoneAdmin.js';
import { enviarEmailConta } from '../../integracoes/orcaone.js';
import { iniciaisDe } from '../../dados/store.js';
import { EstadoOrcaone } from './Estado.jsx';
import FichaAssinante from './AssinantesFicha.jsx';
import {
  listarAssinantes, contagens, situacaoDaLinha, criarConta, POR_PAGINA, SITUACOES, PLANOS, AREAS_OO, CAPACIDADES_OO,
} from './assinantesDados.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   ASSINANTES DO ORCAONE — a gestão de contas
   =========================================================
   Lista com busca (empresa ou e-mail), filtro de plano e de
   situação, e a ficha completa ao lado: dados, plano, teste
   grátis, uso, notas internas e atividades, com as ações do
   painel admin do OrcaOne. Tudo lido ao vivo; nada de dado
   pessoal fica no AstraBytes.

   Em lote, só o que o painel do OrcaOne já faz e que cabe aqui:
   mandar e-mail para várias contas. "Estender teste em lote"
   não existe no painel — ficou de fora.
   ========================================================= */

const MOTIVO_MIN = 5;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NIVEIS = [{ value: 'none', label: 'Sem acesso' }, { value: 'view', label: 'Ver' }, { value: 'manage', label: 'Gerir' }];
const NOVA = () => ({ nome: '', email: '', superAdmin: false, niveis: Object.fromEntries(AREAS_OO.map((a) => [a.value, 'none'])), capacidades: [], motivo: '' });

export default function AssinantesOO({ nav, onIr, onAviso, canal, param }) {
  const [termo, setTermo] = useState('');
  const [busca, setBusca] = useState('');
  const [plano, setPlano] = useState('');
  const [situacao, setSituacao] = useState('');
  const [pagina, setPagina] = useState(1);
  const [aberto, setAberto] = useState(param && !['novo', 'nova'].includes(param) ? param : null);
  const [marcando, setMarcando] = useState(false);
  const [marcados, setMarcados] = useState([]);   // [{ user_id, business_name }]
  const [modal, setModal] = useState(param === 'novo' || param === 'nova' ? 'nova' : null);
  const [lote, setLote] = useState({ assunto: '', mensagem: '' });
  const [nova, setNova] = useState(NOVA);
  const [senhaTemp, setSenhaTemp] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  /* Busca espera a pessoa parar de digitar (como o painel: 500 ms). */
  useEffect(() => {
    const t = setTimeout(() => { setBusca(termo.trim()); setPagina(1); }, 450);
    return () => clearTimeout(t);
  }, [termo]);

  const numeros = useConsultaOO('assinantes:contagens', contagens);
  const d = useConsultaOO(`assinantes:lista:${busca}|${plano}|${situacao}|${pagina}`, () => listarAssinantes({ busca, plano, situacao, pagina }), { validade: 30000 });
  /* Ao trocar de filtro, a lista anterior fica na tela até a nova chegar. */
  const ultima = useRef(null);
  if (d.valor) ultima.current = d.valor;
  const lista = d.valor || ultima.current;
  const estado = EstadoOrcaone({ d: { ...d, valor: lista }, area: 'suporte', onIr });

  const n = numeros.valor;
  const linhas = lista?.linhas || [];
  const recarregarTudo = () => Promise.all([d.recarregar(), numeros.recarregar()]);

  function tocar(l) {
    if (!marcando) { setAberto(l.user_id); return; }
    setMarcados((m) => (m.some((x) => x.user_id === l.user_id) ? m.filter((x) => x.user_id !== l.user_id) : [...m, { user_id: l.user_id, business_name: l.business_name }]));
  }
  const filtrar = (fn) => (v) => { fn(v); setPagina(1); };

  async function enviarLote() {
    setOcupado(true);
    try {
      const { ok, falhas } = await acaoOO({
        texto: `mandou e-mail "${lote.assunto.trim()}" para ${marcados.length} ${qtd(marcados.length, 'assinante', 'assinantes')}`,
        executar: async () => {
          let certos = 0; const erradas = [];
          for (const m of marcados) {   // uma por vez, como o painel
            try { await enviarEmailConta(m.user_id, lote.assunto.trim(), lote.mensagem.trim()); certos += 1; } catch (e) { erradas.push(e.message); }
          }
          return { ok: certos, falhas: erradas };
        },
      });
      onAviso(falhas.length ? `E-mail enviado para ${ok} de ${marcados.length}. O OrcaOne recusou ${falhas.length}: ${falhas[0]}` : `E-mail enviado para ${ok} ${qtd(ok, 'assinante', 'assinantes')}.`);
      setModal(null); setMarcando(false); setMarcados([]); setLote({ assunto: '', mensagem: '' });
    } catch (e) { onAviso(`O OrcaOne recusou: ${e.message}`); }
    setOcupado(false);
  }

  const grantsNova = Object.values(nova.niveis).filter((x) => x !== 'none').length;
  const novaOk = EMAIL_OK.test(nova.email.trim()) && (nova.superAdmin || grantsNova > 0 || nova.capacidades.length > 0) && nova.motivo.trim().length >= MOTIVO_MIN;
  async function criarNova() {
    setOcupado(true);
    try {
      const nomeConta = nova.nome.trim() || 'conta sem nome';
      const r = await acaoOO({
        texto: `criou a conta de equipe ${nomeConta} (${nova.superAdmin ? 'super admin' : `${grantsNova} ${qtd(grantsNova, 'área', 'áreas')}`}) — motivo: ${nova.motivo.trim()}`,
        executar: () => criarConta(nova),
      });
      setNova(NOVA());
      recarregarTudo();
      if (r?.reused_existing) { setModal(null); onAviso('A conta já existia: as permissões foram aplicadas. A pessoa entra com a senha dela.'); } else { setSenhaTemp(r?.temp_password || ''); setModal('senha'); }
    } catch (e) { onAviso(`O OrcaOne recusou: ${e.message}`); }
    setOcupado(false);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon} tone={canal.tone} title="Assinantes"
          subtitle={n ? `${n.todos} ${qtd(n.todos, 'conta', 'contas')} no OrcaOne · ${n.pro} no Pro · ${n.novos} ${qtd(n.novos, 'nova', 'novas')} em 30 dias` : 'As contas do OrcaOne, lidas ao vivo'}
        />
        <NcPanel
          flush
          toolbar={
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por empresa ou e-mail" label="Buscar assinantes" />
              <NcSelect compacto label="Plano" value={plano} onChange={filtrar(setPlano)} options={PLANOS} />
              <NcSelect compacto label="Situação" value={situacao} onChange={filtrar(setSituacao)} options={SITUACOES} />
              {marcando && <NcChip Icon={ListChecks} active onClick={() => { setMarcando(false); setMarcados([]); }}>{`${marcados.length} ${qtd(marcados.length, 'marcado', 'marcados')} · sair`}</NcChip>}
              <NcSpacer />
              <NcMore
                rotulo="a lista de assinantes"
                acoes={[
                  !marcando && { id: 'marcar', nome: 'Selecionar várias contas', Icon: ListChecks, onClick: () => { setMarcando(true); setMarcados([]); } },
                  marcando && { id: 'todas', nome: `Marcar todas desta página (${linhas.length})`, Icon: ListChecks, onClick: () => setMarcados((m) => [...m, ...linhas.filter((l) => !m.some((x) => x.user_id === l.user_id)).map((l) => ({ user_id: l.user_id, business_name: l.business_name }))]) },
                  { id: 'atualizar', nome: 'Atualizar', Icon: RefreshCw, onClick: () => recarregarTudo().then(() => onAviso('Lista atualizada.')) },
                ].filter(Boolean)}
              />
            </>
          }
        >
          {estado || (
            <>
              <div className="nc-pane nc-pane-topo">
                <NcMetrics>
                  <NcMetric label="Assinantes" value={n ? n.todos : '—'} hint="contas no OrcaOne" tone="blue" />
                  <NcMetric label="Pagantes" value={n ? n.pro : '—'} hint="plano Pro" tone="green" />
                  <NcMetric label="Grátis" value={n ? n.gratis : '—'} hint="inclui quem está em teste" tone="gray" />
                  <NcMetric label="Novos" value={n ? n.novos : '—'} hint="últimos 30 dias" tone="purple" />
                </NcMetrics>
              </div>
              <NcSplit wide>
                <div className="nc-pane">
                  <NcAcoesEmMassa quantidade={marcados.length} onLimpar={() => setMarcados([])}>
                    <NcButton size="sm" Icon={Mail} onClick={() => setModal('lote')}>Mandar e-mail</NcButton>
                  </NcAcoesEmMassa>
                  {lista.recorte && <NcNote>{lista.recorte}</NcNote>}
                  {linhas.length === 0 ? (
                    <NcEmpty Icon={SearchX} title={busca || plano || situacao ? 'Ninguém com esses filtros' : 'Nenhum assinante ainda'}>
                      {busca || plano || situacao ? 'Tente outro nome ou tire um filtro.' : 'Quando alguém se cadastrar no OrcaOne, aparece aqui.'}
                    </NcEmpty>
                  ) : (
                    <>
                      <NcList>
                        {linhas.map((l) => {
                          const [rotulo, tom] = situacaoDaLinha(l, lista.fichas[l.user_id]);
                          const marcada = marcados.some((x) => x.user_id === l.user_id);
                          return (
                            <NcRow key={l.user_id} selected={marcando ? marcada : aberto === l.user_id} onClick={() => tocar(l)}>
                              <span className="nc-row-lead"><NcAvatar iniciais={iniciaisDe(l.business_name || l.email || '?')} size="sm" /></span>
                              <span className="nc-row-main">
                                <strong>{l.business_name || l.email}</strong>
                                <small>{l.email} · desde {dataBR(l.created_at)}{l.quotes_count != null ? ` · ${l.quotes_count} ${qtd(l.quotes_count, 'orçamento', 'orçamentos')}` : ''}</small>
                              </span>
                              <span className="nc-row-side">
                                {marcando && marcada && <NcTag tone="blue">Marcada</NcTag>}
                                <NcTag tone={tom} dot>{rotulo}</NcTag>
                              </span>
                            </NcRow>
                          );
                        })}
                      </NcList>
                      <NcPaginacao pagina={pagina} porPagina={POR_PAGINA} total={lista.total} onPagina={setPagina} />
                    </>
                  )}
                </div>
                <div className="nc-pane">
                  {aberto
                    ? <FichaAssinante key={aberto} id={aberto} onAviso={onAviso} onMudou={recarregarTudo} />
                    : <NcEmpty Icon={Users} title="Escolha um assinante">A ficha abre aqui: plano, teste grátis, uso, notas internas e atividades.</NcEmpty>}
                </div>
              </NcSplit>
            </>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: Users, title: n ? `${n.todos} assinantes` : 'Assinantes', subtitle: n ? `${n.pro} pagantes · ${n.gratis} no grátis` : 'lendo o OrcaOne…' }}
        action={marcando
          ? { Icon: Mail, title: marcados.length ? `Mandar e-mail (${marcados.length})` : 'Marque as contas', subtitle: 'Um e-mail para cada conta marcada', onClick: () => (marcados.length ? setModal('lote') : onAviso('Toque nas contas que vão receber o e-mail.')) }
          : { Icon: ListChecks, title: 'Escolher vários', subtitle: 'Para mandar o mesmo e-mail a várias contas', onClick: () => { setMarcando(true); setMarcados([]); } }}
      />

      {modal === 'lote' && (
        <NcModal title={`E-mail para ${marcados.length} ${qtd(marcados.length, 'assinante', 'assinantes')}`} description="Sai pelo e-mail do OrcaOne, um por conta, com a marca dele."
          fecharLabel="Cancelar" acaoLabel={ocupado ? 'Enviando…' : 'Enviar para todos'} acaoDisabled={ocupado || !lote.assunto.trim() || !lote.mensagem.trim()}
          acao={enviarLote} onClose={() => setModal(null)}>
          <NcKv label="Para">{marcados.slice(0, 5).map((m) => m.business_name || 'sem nome').join(', ')}{marcados.length > 5 ? ` e mais ${marcados.length - 5}` : ''}</NcKv>
          <NcTexto label="Qual é o assunto?" value={lote.assunto} onChange={(v) => setLote({ ...lote, assunto: v })} maxLength={200} autoFocus />
          <NcTextoLongo label="Mensagem" value={lote.mensagem} onChange={(v) => setLote({ ...lote, mensagem: v })} maxLength={5000} />
        </NcModal>
      )}

      {modal === 'nova' && (
        <NcModal
          title="Nova conta da equipe no OrcaOne"
          description="Cria uma conta com acesso ao painel admin do OrcaOne (é o que a função de criar conta do OrcaOne faz). Assinante novo não nasce aqui: ele se cadastra sozinho no app."
          fecharLabel="Cancelar" acaoLabel={ocupado ? 'Criando…' : 'Criar conta'} acaoDisabled={ocupado || !novaOk}
          acao={criarNova} onClose={() => setModal(null)}>
          <div className="nc-form-row">
            <NcTexto label="Qual é o nome?" value={nova.nome} onChange={(v) => setNova({ ...nova, nome: v })} opcional autoFocus />
            <NcEmail label="Qual é o e-mail?" value={nova.email} onChange={(v) => setNova({ ...nova, email: v })} erro={nova.email && !EMAIL_OK.test(nova.email.trim()) ? 'Esse e-mail não parece certo.' : null} />
          </div>
          <NcSwitch label="Super admin" descricao="Vê e faz tudo no painel do OrcaOne." checked={nova.superAdmin} onChange={(v) => setNova({ ...nova, superAdmin: v })} />
          {!nova.superAdmin && AREAS_OO.map((a) => (
            <NcSegmentado key={a.value} label={a.label} options={NIVEIS} value={nova.niveis[a.value]} onChange={(v) => setNova({ ...nova, niveis: { ...nova.niveis, [a.value]: v } })} />
          ))}
          {CAPACIDADES_OO.map((c) => (
            <NcCheckbox key={c.value} label={c.label} descricao={c.descricao} checked={nova.capacidades.includes(c.value)}
              onChange={(v) => setNova({ ...nova, capacidades: v ? [...nova.capacidades, c.value] : nova.capacidades.filter((x) => x !== c.value) })} />
          ))}
          <NcTextoLongo label="Por quê?" value={nova.motivo} onChange={(v) => setNova({ ...nova, motivo: v })}
            ajuda="Fica registrado na Auditoria do AstraBytes junto com o seu nome."
            erro={nova.motivo && nova.motivo.trim().length < MOTIVO_MIN ? `Escreva pelo menos ${MOTIVO_MIN} letras.` : null} />
        </NcModal>
      )}

      {modal === 'senha' && (
        <NcModal title="Conta criada" description="Passe esta senha temporária para a pessoa. Ela aparece só agora e não fica guardada em lugar nenhum; no primeiro acesso a pessoa troca."
          fecharLabel="Pronto" acao={() => navigator.clipboard?.writeText(senhaTemp || '').then(() => onAviso('Senha copiada.'))} acaoLabel="Copiar senha"
          onClose={() => { setSenhaTemp(null); setModal(null); }}>
          <NcKv label="Senha temporária"><Copy strokeWidth={1.8} aria-hidden="true" className="nc-icon" /> {senhaTemp || '—'}</NcKv>
        </NcModal>
      )}
    </>
  );
}
