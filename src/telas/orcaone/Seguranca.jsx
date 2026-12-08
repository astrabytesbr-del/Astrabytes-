import React, { useState } from 'react';
import {
  ShieldCheck, Crown, UserCog, UserPlus, ScrollText, FileSearch, HeartPulse, Eye, KeyRound, Search, CircleCheck,
  TriangleAlert, Clock, ToggleRight, Megaphone, UserMinus,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcTabs, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcDock, NcEmpty,
  NcModal, NcButton, NcChip, NcKv, NcNote, NcSelect,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcEmail, NcSegmentado, NcSwitch, NcCheckbox } from '../../neo/NcFields.jsx';
import { rpcOO, dataBR, dataHoraBR } from '../../integracoes/orcaoneAdmin.js';
import { EstadoOrcaone } from './Estado.jsx';
import {
  AREAS_OO, CAPACIDADES_OO, nomeArea, nomeCampo, refCurto, valorSeguro, ACAO_ORCAMENTO, QUEM_FEZ, ACAO_ADMIN, ENTIDADE_ADMIN,
  useLeituraOO, carregarAdmins, carregarCapacidades, carregarRegistro, carregarSaudeAuditoria, carregarAcessos, buscarPessoa,
  concederArea, revogarArea, tornarSuper, tirarSuper, mudarCapacidade, registrarConsulta, resumoRegistro,
} from './SegurancaDados.js';
import { qtd } from '../../dados/texto.js';

/* Admins e auditoria do OrcaOne: quem pode o quê no painel,
   o que os admins fizeram, a trilha de um orçamento e quem
   consultou a auditoria de quem. Impersonação e "revelar nomes"
   ficam só no OrcaOne. */

const ABAS = [
  { id: 'admins', label: 'Admins', Icon: UserCog },
  { id: 'acoes', label: 'Ações dos admins', Icon: ScrollText },
  { id: 'orcamento', label: 'Auditoria de orçamento', Icon: FileSearch },
  { id: 'saude', label: 'Saúde da auditoria', Icon: HeartPulse },
  { id: 'acessos', label: 'Quem consultou', Icon: Eye },
];
const NIVEIS = [{ value: 'none', label: 'Sem acesso' }, { value: 'view', label: 'Só ver' }, { value: 'manage', label: 'Pode agir' }];
const FILTROS_REGISTRO = [{ value: '', label: 'Tudo' }, { value: 'user_role', label: 'Admins' }, { value: 'feature_flag', label: 'Recursos' }, { value: 'announcement', label: 'Avisos' }];
const PERIODOS = [{ value: '1', label: 'Últimas 24 h' }, { value: '7', label: 'Últimos 7 dias' }, { value: '30', label: 'Últimos 30 dias' }, { value: '90', label: 'Últimos 90 dias' }];
const ACOES_BUSCA = [{ value: '', label: 'Todas as ações' }, ...Object.entries(ACAO_ORCAMENTO).filter(([k]) => k.startsWith('quote.')).map(([value, [label]]) => ({ value, label }))];
const ICONE_ENTIDADE = { user_role: Crown, feature_flag: ToggleRight, announcement: Megaphone };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SETE_DIAS = 7 * 864e5;

export default function SegurancaOO({ nav, onIr, onAviso, canal }) {
  const [aba, setAba] = useState('admins');
  const [selId, setSelId] = useState(null);
  const [tipo, setTipo] = useState('');
  const [conf, setConf] = useState(null);       // { titulo, descricao, botao, executar(motivo), ok }
  const [motivo, setMotivo] = useState('');
  const [erroMotivo, setErroMotivo] = useState('');
  const [novo, setNovo] = useState(null);

  const dA = useLeituraOO('seg:admins', carregarAdmins);
  const dR = useLeituraOO('seg:registro:', () => carregarRegistro(''));
  const dRf = useLeituraOO(`seg:registro:${tipo}`, () => carregarRegistro(tipo), { ativo: aba === 'acoes' });
  const dS = useLeituraOO('seg:saude', carregarSaudeAuditoria);

  const adm = dA.valor;
  const lista = adm?.lista || [];
  const supers = lista.filter((a) => a.super);
  const sel = lista.find((a) => a.user_id === selId) || null;
  const nomeDe = (id) => lista.find((a) => a.user_id === id)?.email;
  const acoes7 = (dR.valor || []).filter((l) => Date.now() - new Date(l.created_at) < SETE_DIAS).length;
  const saudeOk = dS.valor?.saude ? dS.valor.saude.areas.every((a) => !a.ativa || a.ok) : null;
  const jobsFalhando = (dS.valor?.jobs || []).filter((j) => j.ultimo_status === 'failed').length;

  function confirmar(c) { setMotivo(''); setErroMotivo(''); setConf(c); }
  async function executarConf() {
    if (motivo.trim().length < 5) { setErroMotivo('Escreva o motivo (fica no registro do OrcaOne e na Auditoria daqui).'); return; }
    try { await conf.executar(motivo.trim()); onAviso(conf.ok); setConf(null); } catch (e) { onAviso(e.message); }
  }
  const agir = (p, ok) => p.then(() => onAviso(ok)).catch((e) => onAviso(e.message));

  function mudarNivel(a, area, nivel) {
    if (nivel === 'none') {
      confirmar({
        titulo: `Tirar a área "${nomeArea(area)}"?`, descricao: `${a.email || 'Essa pessoa'} deixa de ver e agir nessa parte do painel do OrcaOne.`,
        botao: 'Tirar acesso', ok: 'Acesso removido.', executar: (m) => revogarArea(a, area, m),
      });
      return;
    }
    agir(concederArea(a, area, nivel), nivel === 'view' ? 'Acesso "só ver" concedido.' : 'Acesso "pode agir" concedido.');
  }

  function alternarCap(a, cap, dar) {
    const c = CAPACIDADES_OO.find((x) => x.value === cap);
    if (!dar) { agir(mudarCapacidade(a, cap, false), 'Capacidade removida.'); return; }
    confirmar({
      titulo: `Dar "${c.label}"?`, descricao: `${c.hint}. É uma ação sensível: só dê a quem precisa para trabalhar.`,
      botao: 'Dar capacidade', ok: 'Capacidade concedida.', executar: (m) => mudarCapacidade(a, cap, true, m),
    });
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon} tone={canal.tone} title="Admins e auditoria"
          subtitle={adm ? `${supers.length} super admin(s) · ${lista.length - supers.length} ${qtd(lista.length - supers.length, 'admin', 'admins')} por área${saudeOk === false ? ' · auditoria com falha' : ''}` : 'Quem pode o quê no painel do OrcaOne'}
        />
        <NcPanel flush toolbar={<NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Partes da segurança" />}>
          {dA.conexao !== 'open' ? <div className="nc-pane">{EstadoOrcaone({ d: dA, onIr })}</div> : (
            <>
              <div className="nc-pane nc-pane-topo">
                <NcMetrics>
                  <NcMetric label="Super admins" value={adm ? supers.length : '—'} hint="veem e fazem tudo" tone={supers.length > 3 ? 'orange' : 'purple'} />
                  <NcMetric label="Admins por área" value={adm ? lista.length - supers.length : '—'} hint="acesso só ao que precisam" tone="blue" />
                  <NcMetric label="Ações de admin" value={dR.valor ? acoes7 : '—'} hint="nos últimos 7 dias" tone="gray" />
                  <NcMetric
                    label="Auditoria" value={saudeOk == null ? '—' : saudeOk && !jobsFalhando ? 'Em dia' : 'Atenção'}
                    hint={saudeOk === false ? 'eventos faltando' : jobsFalhando ? `${jobsFalhando} ${qtd(jobsFalhando, 'rotina', 'rotinas')} falhando` : 'registrando tudo'}
                    tone={saudeOk == null ? 'gray' : saudeOk && !jobsFalhando ? 'green' : 'coral'}
                  />
                </NcMetrics>
              </div>

              {aba === 'admins' && (EstadoOrcaone({ d: dA, area: 'manutencao (super admin)', onIr }) ? <div className="nc-pane">{EstadoOrcaone({ d: dA, area: 'manutencao (super admin)', onIr })}</div> : (
                <NcSplit wide>
                  <div className="nc-pane">
                    <NcList>
                      {lista.map((a) => (
                        <NcRow key={a.user_id} selected={selId === a.user_id} onClick={() => setSelId(a.user_id)}>
                          <span className="nc-row-lead">{a.super ? <Crown strokeWidth={1.8} aria-hidden="true" className="nc-icon purple" /> : <UserCog strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" />}</span>
                          <span className="nc-row-main">
                            <strong>{a.email || `Conta ${refCurto(a.user_id, 'U')}`}</strong>
                            <small>{a.super ? 'Todas as áreas' : Object.keys(a.areas).map((x) => `${nomeArea(x)}${a.areas[x] === 'view' ? ' (só ver)' : ''}`).join(' · ')}</small>
                          </span>
                          <span className="nc-row-side">
                            {a.user_id === adm.eu && <NcTag tone="green">Você</NcTag>}
                            <NcTag tone={a.super ? 'purple' : 'blue'}>{a.super ? 'Super admin' : 'Por área'}</NcTag>
                          </span>
                        </NcRow>
                      ))}
                    </NcList>
                  </div>
                  <div className="nc-pane">
                    {!sel ? (
                      <NcEmpty Icon={ShieldCheck} title="Escolha um admin">As áreas e as ações sensíveis dele abrem aqui. Para dar acesso a alguém novo, use o rodapé.</NcEmpty>
                    ) : (
                      <FichaAdmin
                        a={sel} eu={adm.eu} ultimoSuper={sel.super && supers.length <= 1}
                        onNivel={(area, n) => mudarNivel(sel, area, n)} onCap={(cap, dar) => alternarCap(sel, cap, dar)}
                        onSuper={() => confirmar(sel.super
                          ? { titulo: `Tirar o super admin de ${sel.email || 'esta conta'}?`, descricao: 'A pessoa perde o acesso total ao painel do OrcaOne na hora. As áreas dadas separadamente continuam.', botao: 'Tirar super admin', ok: 'Super admin removido.', executar: (m) => tirarSuper(sel, m, adm.eu) }
                          : { titulo: `Tornar ${sel.email || 'esta conta'} super admin?`, descricao: 'Super admin vê e faz tudo no OrcaOne, inclusive dar e tirar acesso de outros admins.', botao: 'Tornar super admin', ok: 'Agora é super admin.', executar: (m) => tornarSuper(sel, m) })}
                      />
                    )}
                  </div>
                </NcSplit>
              ))}

              {aba === 'acoes' && (
                <div className="nc-pane">
                  <div className="nc-chips">
                    {FILTROS_REGISTRO.map((f) => <NcChip key={f.value} active={tipo === f.value} onClick={() => setTipo(f.value)}>{f.label}</NcChip>)}
                  </div>
                  {EstadoOrcaone({ d: dRf, area: 'manutencao (super admin)', onIr }) || (dRf.valor.length === 0 ? <NcEmpty Icon={ScrollText} title="Nenhuma ação registrada">Nada desse tipo no registro do OrcaOne.</NcEmpty> : (
                    <NcList>
                      {dRf.valor.slice(0, 100).map((l) => {
                        const Icone = ICONE_ENTIDADE[l.entity_type] || ScrollText;
                        return (
                          <NcRow key={l.id} statica>
                            <span className="nc-row-lead"><Icone strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" /></span>
                            <span className="nc-row-main">
                              <strong>{ACAO_ADMIN[l.action_type] || l.action_type}</strong>
                              <small>{resumoRegistro(l, nomeDe)} · por {l.admin_email || 'sistema'} · {dataHoraBR(l.created_at)}</small>
                            </span>
                            <span className="nc-row-side"><NcTag tone="gray">{ENTIDADE_ADMIN[l.entity_type] || l.entity_type}</NcTag></span>
                          </NcRow>
                        );
                      })}
                    </NcList>
                  ))}
                  <NcNote>Mudanças em admins, recursos e avisos entram aqui sozinhas (gatilho no banco do OrcaOne), mesmo se feitas fora do painel. Linhas sem admin (rotinas internas) não aparecem nesta leitura.</NcNote>
                </div>
              )}

              {aba === 'orcamento' && <AuditoriaOrcamento onIr={onIr} />}
              {aba === 'saude' && <div className="nc-pane"><SaudeAuditoria d={dS} onIr={onIr} /></div>}
              {aba === 'acessos' && <div className="nc-pane"><Acessos onIr={onIr} /></div>}
            </>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: ShieldCheck, title: adm ? `${lista.length} ${qtd(lista.length, 'admin', 'admins')} no OrcaOne` : 'Admins e auditoria', subtitle: adm ? `${supers.length} super · ${acoes7} ${qtd(acoes7, 'ação', 'ações')} em 7 dias` : 'lendo…' }}
        action={{ Icon: UserPlus, title: 'Dar acesso de admin', subtitle: 'A alguém que já tem conta', onClick: () => (dA.conexao === 'open' ? setNovo({ email: '', achado: null, tipo: 'areas', areas: [], nivel: 'manage', motivo: '', erro: '' }) : onAviso('Entre no OrcaOne em Integrações.')) }}
      />

      {conf && (
        <NcModal title={conf.titulo} description={conf.descricao} fecharLabel="Cancelar" acaoLabel={conf.botao} acao={executarConf} onClose={() => setConf(null)}>
          <NcTextoLongo label="Por quê?" value={motivo} onChange={(v) => { setMotivo(v); setErroMotivo(''); }} erro={erroMotivo} placeholder="Ex.: saiu da equipe de suporte" />
        </NcModal>
      )}

      {novo && <NovoAdmin novo={novo} setNovo={setNovo} lista={lista} onCriarConta={() => { setNovo(null); onIr('orcaone-assinantes/nova'); }} onPronto={(id, msg) => { setNovo(null); setSelId(id); setAba('admins'); onAviso(msg); }} />}
    </>
  );
}

/* ---------- ficha de um admin ---------- */
function FichaAdmin({ a, eu, ultimoSuper, onNivel, onCap, onSuper }) {
  const dC = useLeituraOO(`seg:caps:${a.user_id}`, () => carregarCapacidades(a.user_id), { ativo: !a.super });
  const caps = new Set(dC.valor || []);
  const bloqueio = a.user_id === eu ? 'Você não pode tirar o seu próprio super admin.' : ultimoSuper ? 'É o último super admin — dê o papel a outra pessoa antes.' : '';
  return (
    <>
      <div className="nc-chips nc-ficha-acoes">
        <NcButton size="sm" variant={a.super ? 'quiet' : ''} Icon={a.super ? UserMinus : Crown} onClick={onSuper} disabled={a.super && !!bloqueio}>
          {a.super ? 'Tirar super admin' : 'Tornar super admin'}
        </NcButton>
      </div>
      <NcSection title={a.email || `Conta ${refCurto(a.user_id, 'U')}`}>
        <NcKv label="Tipo">{a.super ? 'Super admin — vê e faz tudo' : 'Admin por área'}</NcKv>
        <NcKv label="Desde">{dataBR(a.desde)}</NcKv>
        {a.super && bloqueio && <NcKv label="Atenção">{bloqueio}</NcKv>}
      </NcSection>
      <NcSection title="Áreas do painel">
        {a.super ? <NcNote>Super admin já tem todas as áreas. Para limitar, tire o super admin e dê só as áreas que a pessoa usa.</NcNote> : AREAS_OO.map((ar) => (
          <NcSegmentado key={ar.value} label={ar.label} ajuda={ar.hint} value={a.areas[ar.value] || 'none'} options={NIVEIS} onChange={(n) => n !== (a.areas[ar.value] || 'none') && onNivel(ar.value, n)} />
        ))}
      </NcSection>
      <NcSection title="Ações sensíveis">
        {a.super ? <NcNote>Super admin tem todas as ações sensíveis.</NcNote> : dC.erro ? <NcNote>{dC.erro}</NcNote> : CAPACIDADES_OO.map((c) => (
          <NcSwitch key={c.value} label={c.label} descricao={c.hint} checked={caps.has(c.value)} disabled={!dC.valor} onChange={(v) => onCap(c.value, v)} />
        ))}
      </NcSection>
    </>
  );
}

/* ---------- dar acesso a alguém novo ---------- */
function NovoAdmin({ novo, setNovo, lista, onPronto, onCriarConta }) {
  const set = (p) => setNovo({ ...novo, ...p, erro: '' });
  const [buscando, setBuscando] = useState(false);
  async function buscar() {
    if (novo.email.trim().length < 5) { set({ erro: 'Digite o e-mail da conta.' }); return; }
    setBuscando(true);
    try {
      const p = await buscarPessoa(novo.email);
      setNovo({ ...novo, achado: p, erro: p ? '' : 'Nenhuma conta do OrcaOne com esse e-mail. A pessoa precisa se cadastrar antes.' });
    } catch (e) { setNovo({ ...novo, erro: e.message }); } finally { setBuscando(false); }
  }
  async function dar() {
    const p = novo.achado;
    if (!p) { buscar(); return; }
    if (novo.motivo.trim().length < 5) { set({ erro: 'Escreva o motivo.' }); return; }
    const ja = lista.find((x) => x.user_id === p.user_id);
    const alvo = { user_id: p.user_id, email: p.email };
    try {
      if (novo.tipo === 'super') {
        if (ja?.super) { set({ erro: 'Essa pessoa já é super admin.' }); return; }
        await tornarSuper(alvo, novo.motivo.trim());
        onPronto(p.user_id, `${p.email} agora é super admin.`);
      } else {
        if (!novo.areas.length) { set({ erro: 'Marque pelo menos uma área.' }); return; }
        for (const ar of novo.areas) await concederArea(alvo, ar, novo.nivel); // eslint-disable-line no-await-in-loop
        onPronto(p.user_id, `${p.email} recebeu ${novo.areas.length} ${qtd(novo.areas.length, 'área', 'áreas')}.`);
      }
    } catch (e) { set({ erro: e.message }); }
  }
  return (
    <NcModal
      title="Dar acesso de admin" description="A pessoa já precisa ter conta no OrcaOne. Prefira dar só as áreas que ela usa — super admin vê e faz tudo."
      fecharLabel="Cancelar" acaoLabel={novo.achado ? 'Dar acesso' : 'Procurar conta'} acao={dar} onClose={() => setNovo(null)}
    >
      <NcEmail label="E-mail da conta no OrcaOne" value={novo.email} onChange={(v) => setNovo({ ...novo, email: v, achado: null, erro: '' })} erro={!novo.achado ? novo.erro : ''} autoFocus />
      {!novo.achado && <NcButton size="sm" Icon={Search} onClick={buscar} disabled={buscando}>{buscando ? 'Procurando…' : 'Procurar'}</NcButton>}
      {!novo.achado && <NcButton size="sm" variant="quiet" Icon={UserPlus} onClick={onCriarConta}>A pessoa ainda não tem conta? Criar conta da equipe</NcButton>}
      {novo.achado && (
        <>
          <NcKv label="Conta">{novo.achado.email}{novo.achado.business_name ? ` · ${novo.achado.business_name}` : ''}</NcKv>
          <NcSegmentado label="Que acesso?" value={novo.tipo} onChange={(v) => set({ tipo: v })} options={[{ value: 'areas', label: 'Algumas áreas' }, { value: 'super', label: 'Super admin' }]} />
          {novo.tipo === 'areas' && (
            <>
              {AREAS_OO.map((ar) => (
                <NcCheckbox key={ar.value} label={ar.label} descricao={ar.hint} checked={novo.areas.includes(ar.value)} onChange={(v) => set({ areas: v ? [...novo.areas, ar.value] : novo.areas.filter((x) => x !== ar.value) })} />
              ))}
              <NcSegmentado label="Nessas áreas, a pessoa…" value={novo.nivel} onChange={(v) => set({ nivel: v })} options={NIVEIS.slice(1)} />
            </>
          )}
          <NcTextoLongo label="Por quê?" value={novo.motivo} onChange={(v) => set({ motivo: v })} erro={novo.erro} placeholder="Ex.: entrou no time de suporte" />
        </>
      )}
    </NcModal>
  );
}

/* ---------- auditoria de um orçamento ---------- */
function AuditoriaOrcamento({ onIr }) {
  const [form, setForm] = useState({ id: '', dias: '7', acao: '', motivo: '' });
  const [busca, setBusca] = useState(null);       // filtros enviados
  const [aberto, setAberto] = useState(null);     // { id, owner, negocio }
  const [evSel, setEvSel] = useState(null);
  const [erro, setErro] = useState('');

  const chaveBusca = busca ? `seg:orc:${busca.dias}:${busca.acao}` : 'seg:orc:-';
  const dB = useLeituraOO(chaveBusca, () => rpcOO('search_quote_audit', {
    p_limit: 50, p_offset: 0, p_user_id: null, p_action: busca.acao || null,
    p_date_from: new Date(Date.now() - Number(busca.dias) * 864e5).toISOString(), p_date_to: new Date().toISOString(),
  }, 'conformidade'), { ativo: !!busca, validade: 15000 });
  const dT = useLeituraOO(`seg:orct:${aberto?.id || '-'}`, () => rpcOO('get_quote_audit_timeline', { p_quote_id: aberto.id, p_limit: 100, p_offset: 0 }, 'conformidade'), { ativo: !!aberto, validade: 15000 });

  function abrir(q) { setAberto(q); setEvSel(null); registrarConsulta(q.owner, q.id, form.motivo.trim()); }
  function buscar() {
    setErro('');
    const id = form.id.trim();
    if (id) {
      if (!UUID.test(id)) { setErro('Cole o ID completo do orçamento (o código longo com traços).'); return; }
      abrir({ id, owner: null, negocio: null });
      return;
    }
    setAberto(null); setBusca({ dias: form.dias, acao: form.acao });
  }

  return (
    <div className="nc-pane">
      <NcSection title="Procurar">
        <div className="nc-form-row">
          <NcTexto label="Orçamento (ID)" opcional value={form.id} onChange={(v) => setForm({ ...form, id: v })} placeholder="Cole o ID para ver a trilha completa" erro={erro} />
          <NcSelect label="Período" value={form.dias} onChange={(v) => setForm({ ...form, dias: v })} options={PERIODOS} />
          <NcSelect label="Que ação?" value={form.acao} onChange={(v) => setForm({ ...form, acao: v })} options={ACOES_BUSCA} />
        </div>
        <NcTexto label="Motivo da consulta" opcional value={form.motivo} onChange={(v) => setForm({ ...form, motivo: v })} placeholder="Ex.: chamado do assinante sobre orçamento sumido" ajuda="Abrir a trilha de um orçamento fica registrado no OrcaOne (quem consultou de quem)." />
        <div className="nc-chips"><NcButton size="sm" Icon={Search} onClick={buscar}>Buscar</NcButton></div>
      </NcSection>

      {busca && !aberto && (
        <NcSection title="Eventos encontrados">
          {EstadoOrcaone({ d: dB, area: 'conformidade (super admin)', onIr }) || (dB.valor.length === 0 ? <NcEmpty Icon={FileSearch} title="Nada nesse período" /> : (
            <NcList>
              {dB.valor.map((e) => {
                const [rot, tone] = ACAO_ORCAMENTO[e.action] || [e.action, 'gray'];
                return (
                  <NcRow key={e.id} onClick={() => abrir({ id: e.entity_id, owner: e.owner_user_id, negocio: e.business_name })}>
                    <span className="nc-row-lead"><FileSearch strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /></span>
                    <span className="nc-row-main">
                      <strong>Orçamento {refCurto(e.entity_id)} · {rot}</strong>
                      <small>{e.business_name || 'assinante'} · {QUEM_FEZ[e.actor_type] || e.actor_type} · {dataHoraBR(e.created_at)}</small>
                    </span>
                    <span className="nc-row-side">{e.status === 'error' && <NcTag tone="coral">Erro</NcTag>}<NcTag tone={tone}>{rot}</NcTag></span>
                  </NcRow>
                );
              })}
            </NcList>
          ))}
        </NcSection>
      )}

      {aberto && (
        <NcSection title={`Trilha do orçamento ${refCurto(aberto.id)}${aberto.negocio ? ` · ${aberto.negocio}` : ''}`}>
          {busca && <div className="nc-chips"><NcButton size="sm" variant="quiet" onClick={() => setAberto(null)}>Voltar à lista</NcButton></div>}
          {EstadoOrcaone({ d: dT, area: 'conformidade (super admin)', onIr }) || (dT.valor.length === 0 ? <NcEmpty Icon={FileSearch} title="Nenhum evento registrado para esse orçamento" /> : (
            <NcList>
              {dT.valor.map((e) => {
                const [rot, tone] = ACAO_ORCAMENTO[e.action] || [e.action, 'gray'];
                const aberta = evSel === e.id;
                const campos = (e.changed_fields?.length ? e.changed_fields : Object.keys(e.new_value || e.old_value || {})).slice(0, 10);
                return (
                  <React.Fragment key={e.id}>
                    <NcRow selected={aberta} onClick={() => setEvSel(aberta ? null : e.id)}>
                      <span className="nc-row-lead"><Clock strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /></span>
                      <span className="nc-row-main">
                        <strong>{rot}</strong>
                        <small>{QUEM_FEZ[e.actor_type] || e.actor_type} · {dataHoraBR(e.created_at)}{e.changed_fields?.length ? ` · mudou ${e.changed_fields.length} ${qtd(e.changed_fields.length, 'campo', 'campos')}` : ''}</small>
                      </span>
                      <span className="nc-row-side">{e.status === 'error' && <NcTag tone="coral">Erro</NcTag>}<NcTag tone={tone}>{rot}</NcTag></span>
                    </NcRow>
                    {aberta && (
                      <div className="nc-pane">
                        {campos.map((c) => <NcKv key={c} label={nomeCampo(c)}>{valorSeguro(c, e.old_value?.[c])} → {valorSeguro(c, e.new_value?.[c])}</NcKv>)}
                        <NcKv label="Origem">{e.source || '—'}</NcKv>
                        <NcKv label="IP">{e.ip_address || '—'}</NcKv>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </NcList>
          ))}
          <NcNote>Nome, contato e PIX do cliente final aparecem mascarados (LGPD). Para uma disputa que exija o nome completo, abra a auditoria no próprio OrcaOne com a capacidade "Revelar dados".</NcNote>
        </NcSection>
      )}

      {!busca && !aberto && <NcEmpty Icon={FileSearch} title="Procure um orçamento">Cole o ID de um orçamento para ver tudo o que aconteceu com ele, ou busque eventos por período e ação.</NcEmpty>}
    </div>
  );
}

/* ---------- saúde da auditoria e rotinas ---------- */
function SaudeAuditoria({ d, onIr }) {
  const est = EstadoOrcaone({ d, area: 'conformidade', onIr });
  if (est) return est;
  const { saude, erroSaude, jobs, erroJobs } = d.valor;
  return (
    <>
      <NcSection title="A auditoria está registrando tudo?">
        {!saude ? <NcNote>{erroSaude}</NcNote> : (
          <>
            <NcList>
              {saude.areas.map((a) => {
                const [rot, tone] = !a.ativa ? ['Ainda não ligada', 'gray'] : a.ok ? ['Em dia', 'green'] : ['Faltando eventos', 'coral'];
                return (
                  <NcRow key={a.area} statica>
                    <span className="nc-row-lead">{a.ok || !a.ativa ? <CircleCheck strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /> : <TriangleAlert strokeWidth={1.8} aria-hidden="true" className="nc-icon coral" />}</span>
                    <span className="nc-row-main"><strong>{a.area}</strong><small>{a.fato} {qtd(a.fato, 'criado', 'criados')} × {a.evento} {qtd(a.evento, 'evento', 'eventos')} em {saude.dias} dias · {a.detalhe}</small></span>
                    <span className="nc-row-side"><NcTag tone={tone}>{rot}</NcTag></span>
                  </NcRow>
                );
              })}
            </NcList>
            <NcKv label="Último evento gravado">{dataHoraBR(saude.ultimo_evento)}</NcKv>
          </>
        )}
      </NcSection>
      <NcSection title="Rotinas automáticas (retenção, limpeza, envios)">
        {!jobs ? <NcNote>{erroJobs}</NcNote> : jobs.length === 0 ? <NcEmpty Icon={Clock} title="Nenhuma rotina agendada" /> : (
          <NcList>
            {jobs.map((j) => {
              const [rot, tone] = !j.active ? ['Pausada', 'gray'] : j.ultimo_status === 'failed' ? ['Falhou', 'coral'] : j.ultimo_status === 'succeeded' ? ['Funcionando', 'green'] : j.ultimo_status ? [j.ultimo_status, 'blue'] : ['Nunca rodou', 'orange'];
              return (
                <NcRow key={j.jobname} statica>
                  <span className="nc-row-lead"><Clock strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /></span>
                  <span className="nc-row-main"><strong>{j.jobname}</strong><small>agenda {j.schedule} · última vez {dataHoraBR(j.ultima_execucao)}</small></span>
                  <span className="nc-row-side"><NcTag tone={tone}>{rot}</NcTag></span>
                </NcRow>
              );
            })}
          </NcList>
        )}
      </NcSection>
      <NcNote>Reconciliação, não volume: compara o que foi criado com o que foi registrado. Se um gatilho de auditoria cair, o sintoma é falta de linha — e só essa conta mostra.</NcNote>
    </>
  );
}

/* ---------- quem consultou a auditoria de quem ---------- */
function Acessos({ onIr }) {
  const d = useLeituraOO('seg:acessos', carregarAcessos);
  const est = EstadoOrcaone({ d, area: 'conformidade', onIr });
  if (est) return est;
  if (!d.valor.length) return <NcEmpty Icon={Eye} title="Ninguém consultou a auditoria ainda" />;
  return (
    <>
      <NcList>
        {d.valor.slice(0, 100).map((l) => (
          <NcRow key={l.id} statica>
            <span className="nc-row-lead"><KeyRound strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" /></span>
            <span className="nc-row-main">
              <strong>{l.admin_email || 'admin removido'} consultou {l.target_email || 'conta excluída'}</strong>
              <small>{l.reason || 'sem motivo informado'}{l.ip_address ? ` · IP ${l.ip_address}` : ''} · {dataHoraBR(l.created_at)}</small>
            </span>
          </NcRow>
        ))}
      </NcList>
      <NcNote>"Auditar os auditores": cada vez que alguém abre a trilha de um assinante, fica registrado aqui — inclusive as consultas feitas daqui do AstraBytes.</NcNote>
    </>
  );
}
