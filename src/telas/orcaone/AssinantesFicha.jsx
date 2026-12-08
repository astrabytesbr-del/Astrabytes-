import React, { useState } from 'react';
import {
  Mail, Crown, CalendarPlus, CalendarX, Ban, CircleCheck, AtSign, CreditCard, KeyRound, RefreshCw,
  StickyNote, Pin, PinOff, Activity, UserRound, Store,
} from 'lucide-react';
import { NcSection, NcKv, NcTag, NcButton, NcModal, NcEmpty, NcTabs, NcList, NcRow, NcProgress, NcSelect } from '../../neo';
import { NcTexto, NcTextoLongo, NcEmail, NcCheckbox, NcRadios } from '../../neo/NcFields.jsx';
import { NcMore } from '../../neo/NcMore.jsx';
import { useConsultaOO, acaoOO, dataBR, dataHoraBR, reais, nomePlano } from '../../integracoes/orcaoneAdmin.js';
import { ajustarTrial, mudarPlano, suspenderConta, enviarEmailConta } from '../../integracoes/orcaone.js';
import {
  lerFicha, lerNotas, gravarNota, fixarNota, lerAtividades, ATIVIDADES_POR_VEZ, rotuloEntidade, rotuloAcao,
  mandarTrocaDeSenha, trocarEmail, cancelarAssinatura, ehPro, suspensa, testeAtivo, diasAte,
} from './assinantesDados.js';
import { qtd } from '../../dados/texto.js';

/* Ficha completa de um assinante, com as ações do painel admin
   do OrcaOne. Ação sensível (plano, suspender, trocar e-mail,
   cancelar assinatura) pede motivo e confirmação; o motivo vai
   para a linha da Auditoria do AstraBytes. Nenhum dado pessoal
   (e-mail, telefone) entra nessa linha — só o nome da empresa. */

const STATUS_ASS = {
  active: ['Ativa', 'green'], trialing: ['Em teste', 'purple'], past_due: ['Pagamento atrasado', 'orange'],
  canceled: ['Cancelada', 'coral'], suspended: ['Suspensa', 'coral'], inactive: ['Sem assinatura paga', 'gray'],
};
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOTIVO_MIN = 5;
const haQuanto = (iso) => {
  if (!iso) return 'nunca';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  return d < 60 ? `há ${d} dias` : `em ${dataBR(iso)}`;
};

function CampoMotivo({ value, onChange, ajuda }) {
  return (
    <NcTextoLongo
      label="Por quê?" value={value} onChange={onChange}
      ajuda={ajuda || 'Fica registrado na Auditoria do AstraBytes junto com o seu nome.'}
      erro={value && value.trim().length < MOTIVO_MIN ? `Escreva pelo menos ${MOTIVO_MIN} letras.` : null}
    />
  );
}

export default function FichaAssinante({ id, onAviso, onMudou }) {
  const d = useConsultaOO(`assinantes:ficha:${id}`, () => lerFicha(id), { validade: 30000 });
  const [aba, setAba] = useState('resumo');
  const [modal, setModal] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [campos, setCampos] = useState({});
  const campo = (k) => (v) => setCampos((c) => ({ ...c, [k]: v }));
  const notas = useConsultaOO(`assinantes:notas:${id}`, () => lerNotas(id));

  if (d.conexao !== 'open') return null;
  if (d.erro && !d.valor) return <NcEmpty Icon={UserRound} title="Não deu para abrir a conta">{d.erro}</NcEmpty>;
  if (!d.valor) return <NcEmpty Icon={RefreshCw} title="Abrindo a conta…" />;

  const f = d.valor;
  const sub = f.subscription || {};
  const st = f.stats || {};
  const nome = f.business_name || 'assinante sem nome';
  const pro = ehPro(sub.plan_type) && ['active', 'trialing', 'past_due'].includes(sub.status);
  const susp = suspensa(sub.status, sub);
  const teste = testeAtivo(f.trial_ends_at);
  const podeCancelar = Boolean(sub.stripe_subscription_id) && sub.status === 'active' && !sub.cancel_at_period_end;
  const motivo = (campos.motivo || '').trim();
  const motivoOk = motivo.length >= MOTIVO_MIN;

  const abrir = (m, iniciais = {}) => { setCampos({ motivo: '', ...iniciais }); setModal(m); };
  async function fazer({ texto, executar, aviso }) {
    setOcupado(true);
    try {
      /* Relê na hora o que está na tela (ficha, lista e números) em vez
         de invalidar o cache: assim nada pisca em branco. */
      const r = await acaoOO({ texto, executar });
      onAviso(typeof aviso === 'function' ? aviso(r) : aviso);
      setModal(null);
      await Promise.all([d.recarregar(), onMudou?.()]);
    } catch (e) { onAviso(`O OrcaOne recusou: ${e.message}`); }
    setOcupado(false);
  }
  const estender = (dias) => fazer({
    texto: `estendeu o teste grátis de ${nome} em ${dias} dias`,
    executar: () => ajustarTrial(id, dias, f.trial_ends_at),
    aviso: (nova) => `Teste grátis vai até ${dataBR(nova)}.`,
  });

  const acoes = [
    { id: 'plano', nome: 'Mudar o plano', Icon: Crown, onClick: () => abrir('plano', { plano: pro ? 'free' : 'pro' }) },
    { id: 't7', nome: '+7 dias de teste', Icon: CalendarPlus, onClick: () => estender(7) },
    { id: 't14', nome: '+14 dias de teste', Icon: CalendarPlus, onClick: () => estender(14) },
    { id: 't30', nome: '+30 dias de teste', Icon: CalendarPlus, onClick: () => estender(30) },
    teste && { id: 'enc', nome: 'Encerrar o teste agora', Icon: CalendarX, onClick: () => abrir('encerrar') },
    { id: 'senha', nome: 'Mandar link para trocar a senha', Icon: KeyRound, onClick: () => abrir('senha') },
    { id: 'trocar', nome: 'Trocar o e-mail de acesso', Icon: AtSign, onClick: () => abrir('trocar', { novo: '' }) },
    podeCancelar && { id: 'cancelar', nome: 'Cancelar a assinatura', Icon: CreditCard, perigosa: true, onClick: () => abrir('cancelar', { modo: 'at_period_end' }) },
    susp
      ? { id: 'reativar', nome: 'Reativar a conta', Icon: CircleCheck, onClick: () => abrir('reativar') }
      : { id: 'suspender', nome: 'Suspender a conta', Icon: Ban, perigosa: true, onClick: () => abrir('suspender') },
    { id: 'atualizar', nome: 'Atualizar a ficha', Icon: RefreshCw, onClick: () => { d.recarregar(); notas.recarregar(); } },
  ].filter(Boolean);

  const [rotSit, tomSit] = STATUS_ASS[susp ? 'suspended' : sub.status] || STATUS_ASS.inactive;
  const listaNotas = notas.valor || [];
  const usados = st.quotes_this_cycle || 0;
  const teto = st.free_plan_limit || 5;

  return (
    <>
      <div className="nc-chips nc-ficha-acoes">
        <NcButton size="sm" Icon={Mail} onClick={() => abrir('email', { assunto: '', mensagem: '' })} disabled={ocupado}>Mandar e-mail</NcButton>
        <NcMore rotulo={`a conta ${nome}`} acoes={acoes} />
      </div>

      <NcSection title={nome}>
        <div className="nc-chips">
          <NcTag tone={pro ? 'green' : 'gray'} dot>{pro ? 'Pro' : 'Grátis'}</NcTag>
          {teste && <NcTag tone="purple">{`Em teste · faltam ${diasAte(f.trial_ends_at)} ${qtd(diasAte(f.trial_ends_at), 'dia', 'dias')}`}</NcTag>}
          {susp && <NcTag tone="coral">Suspensa</NcTag>}
          {sub.cancel_at_period_end && <NcTag tone="orange">Cancelamento agendado</NcTag>}
          {f.is_admin && <NcTag tone="blue">Admin do OrcaOne</NcTag>}
        </div>
      </NcSection>

      <NcTabs
        label="Partes da ficha" active={aba} onChange={setAba}
        tabs={[
          { id: 'resumo', label: 'Resumo', Icon: UserRound },
          { id: 'notas', label: `Notas internas${listaNotas.length ? ` (${listaNotas.length})` : ''}`, Icon: StickyNote },
          { id: 'atividades', label: 'Atividades', Icon: Activity },
        ]}
      />

      {aba === 'resumo' && (
        <>
          <NcSection title="Dados">
            <NcKv label="E-mail">{f.email || '—'}</NcKv>
            {f.phone && <NcKv label="Telefone">{f.phone}</NcKv>}
            {f.industry && <NcKv label="Ramo">{f.industry}</NcKv>}
            {f.store_slug && <NcKv label="Vitrine"><span className="nc-link-texto"><Store strokeWidth={1.8} aria-hidden="true" /> /loja/{f.store_slug}</span></NcKv>}
            <NcKv label="Cliente desde">{dataHoraBR(f.created_at)}</NcKv>
            <NcKv label="Cadastro inicial">{f.onboarding_completed ? 'concluído' : 'ainda não terminou'}</NcKv>
          </NcSection>

          <NcSection title="Plano e assinatura">
            <NcKv label="Plano">{nomePlano(sub.plan_type)}</NcKv>
            <NcKv label="Situação"><NcTag tone={tomSit}>{rotSit}</NcTag></NcKv>
            {sub.current_period_end && <NcKv label={sub.cancel_at_period_end ? 'Acaba em' : 'Próximo vencimento'}>{dataBR(sub.current_period_end)}</NcKv>}
            {sub.stripe_subscription_id && <NcKv label="Assinatura no Stripe">{sub.stripe_subscription_id}</NcKv>}
          </NcSection>

          <NcSection title="Teste grátis">
            <NcKv label="Situação">
              {!f.trial_ends_at ? 'não tem' : teste ? `vai até ${dataBR(f.trial_ends_at)} (faltam ${diasAte(f.trial_ends_at)} dias)` : `acabou em ${dataBR(f.trial_ends_at)}`}
            </NcKv>
            <div className="nc-chips">
              <NcButton size="sm" variant="quiet" Icon={CalendarPlus} disabled={ocupado} onClick={() => estender(7)}>+7 dias</NcButton>
              <NcButton size="sm" variant="quiet" Icon={CalendarPlus} disabled={ocupado} onClick={() => estender(14)}>+14 dias</NcButton>
              {teste && <NcButton size="sm" variant="quiet" Icon={CalendarX} disabled={ocupado} onClick={() => abrir('encerrar')}>Encerrar agora</NcButton>}
            </div>
          </NcSection>

          <NcSection title="Como usa o OrcaOne">
            {!pro && (
              <NcKv label="Orçamentos neste mês">
                {usados} de {teto}{usados >= teto ? ' — bateu o limite do grátis' : ` · restam ${teto - usados}`}
                <NcProgress value={Math.min(100, Math.round((usados / teto) * 100))} tone={usados >= teto ? 'coral' : usados >= teto - 1 ? 'orange' : 'green'} />
              </NcKv>
            )}
            <NcKv label="Orçamentos">{st.total_quotes || 0} feitos · {st.approved_quotes || 0} aprovados · {st.rejected_quotes || 0} recusados · {st.conversion_rate || 0}% de conversão</NcKv>
            <NcKv label="Valor orçado">{reais(st.quotes_value || 0)}</NcKv>
            <NcKv label="Valor aprovado">{reais(st.approved_value || 0)}</NcKv>
            <NcKv label="Clientes dele">{st.total_clients || 0}</NcKv>
            <NcKv label="Recibos">{st.total_receipts || 0}</NcKv>
            <NcKv label="Itens na biblioteca">{st.total_library_items || 0}</NcKv>
            <NcKv label="Último orçamento">{haQuanto(st.last_quote_at)}</NcKv>
            <NcKv label="Último uso">{haQuanto(st.last_activity_at)}</NcKv>
          </NcSection>
        </>
      )}

      {aba === 'notas' && <NotasDaConta id={id} nome={nome} notas={notas} onAviso={onAviso} />}
      {aba === 'atividades' && <AtividadesDaConta id={id} />}

      {modal === 'email' && (
        <NcModal title={`E-mail para ${nome}`} description="Sai pelo e-mail do OrcaOne, com a marca dele."
          fecharLabel="Cancelar" acaoLabel={ocupado ? 'Enviando…' : 'Enviar'} acaoDisabled={ocupado || !campos.assunto?.trim() || !campos.mensagem?.trim()}
          acao={() => fazer({ texto: `mandou e-mail para ${nome}: "${campos.assunto.trim()}"`, executar: () => enviarEmailConta(id, campos.assunto.trim(), campos.mensagem.trim()), aviso: 'E-mail enviado.' })}
          onClose={() => setModal(null)}>
          <NcTexto label="Qual é o assunto?" value={campos.assunto} onChange={campo('assunto')} maxLength={200} autoFocus />
          <NcTextoLongo label="Mensagem" value={campos.mensagem} onChange={campo('mensagem')} maxLength={5000} />
        </NcModal>
      )}
      {modal === 'plano' && (
        <NcModal title={`Mudar o plano de ${nome}?`}
          description={campos.plano === 'pro' ? 'Libera o Pro por 1 ano, sem cobrança automática. Use para cortesia ou acerto manual.' : 'A pessoa perde os recursos do Pro na hora. A cobrança no Stripe não é cancelada por aqui — use "Cancelar a assinatura" para isso.'}
          fecharLabel="Não mudar" acaoLabel={ocupado ? 'Mudando…' : 'Mudar plano'} acaoDisabled={ocupado || !motivoOk || campos.plano === (pro ? 'pro' : 'free')}
          acao={() => fazer({ texto: `mudou o plano de ${nome} para ${nomePlano(campos.plano)} — motivo: ${motivo}`, executar: () => mudarPlano(id, campos.plano), aviso: `Plano mudado para ${nomePlano(campos.plano)}.` })}
          onClose={() => setModal(null)}>
          <NcSelect label="Plano novo" value={campos.plano} onChange={campo('plano')} options={[{ value: 'free', label: 'Grátis' }, { value: 'pro', label: 'Pro (1 ano)' }]} />
          <CampoMotivo value={campos.motivo} onChange={campo('motivo')} />
        </NcModal>
      )}
      {modal === 'encerrar' && (
        <NcModal title="Encerrar o teste agora?" description={`${nome} volta para o plano Grátis (${teto} orçamentos por mês) na hora.`}
          fecharLabel="Não, manter o teste" acaoLabel={ocupado ? 'Encerrando…' : 'Sim, encerrar'} acaoDisabled={ocupado}
          acao={() => fazer({ texto: `encerrou o teste grátis de ${nome}`, executar: () => ajustarTrial(id, null), aviso: 'Teste grátis encerrado.' })}
          onClose={() => setModal(null)} />
      )}
      {modal === 'senha' && (
        <NcModal title="Mandar link para trocar a senha?" description={`O OrcaOne manda para ${f.email} um e-mail com o link para criar uma senha nova. O pedido fica na auditoria do OrcaOne.`}
          fecharLabel="Cancelar" acaoLabel={ocupado ? 'Mandando…' : 'Mandar link'} acaoDisabled={ocupado}
          acao={() => fazer({ texto: `pediu troca de senha para ${nome}`, executar: () => mandarTrocaDeSenha(id), aviso: 'Link de troca de senha enviado.' })}
          onClose={() => setModal(null)} />
      )}
      {modal === 'trocar' && (
        <NcModal title={`Trocar o e-mail de acesso de ${nome}?`} description="O e-mail novo já entra confirmado. A pessoa passa a entrar no OrcaOne só com ele."
          fecharLabel="Não trocar" acaoLabel={ocupado ? 'Trocando…' : 'Trocar e-mail'} acaoDisabled={ocupado || !motivoOk || !EMAIL_OK.test((campos.novo || '').trim())}
          acao={() => fazer({ texto: `trocou o e-mail de acesso de ${nome} — motivo: ${motivo}`, executar: () => trocarEmail(id, campos.novo), aviso: 'E-mail de acesso trocado.' })}
          onClose={() => setModal(null)}>
          <NcKv label="E-mail atual">{f.email}</NcKv>
          <NcEmail label="Qual é o e-mail novo?" value={campos.novo} onChange={campo('novo')} autoFocus erro={campos.novo && !EMAIL_OK.test(campos.novo.trim()) ? 'Esse e-mail não parece certo.' : null} />
          <CampoMotivo value={campos.motivo} onChange={campo('motivo')} ajuda="Ex.: pedido do titular por chamado, e-mail antigo perdido." />
        </NcModal>
      )}
      {modal === 'cancelar' && (
        <NcModal title={`Cancelar a assinatura de ${nome}?`} description="Cancela no Stripe. Ao fim do período a pessoa usa até o dia pago; na hora, perde o Pro agora e não há estorno automático."
          fecharLabel="Não, manter a assinatura" acaoLabel={ocupado ? 'Cancelando…' : 'Cancelar assinatura'} acaoDisabled={ocupado || !motivoOk}
          acao={() => fazer({
            texto: `cancelou a assinatura de ${nome} (${campos.modo === 'immediate' ? 'na hora' : 'ao fim do período'}) — motivo: ${motivo}`,
            executar: () => cancelarAssinatura(id, campos.modo),
            aviso: campos.modo === 'immediate' ? 'Assinatura cancelada agora.' : 'Cancelamento agendado para o fim do período.',
          })}
          onClose={() => setModal(null)}>
          <NcRadios label="Quando?" value={campos.modo} onChange={campo('modo')} options={[
            { value: 'at_period_end', label: 'Ao fim do período pago', descricao: 'Recomendado' },
            { value: 'immediate', label: 'Agora', descricao: 'Sem estorno automático' },
          ]} />
          <CampoMotivo value={campos.motivo} onChange={campo('motivo')} />
        </NcModal>
      )}
      {modal === 'suspender' && (
        <NcModal title={`Suspender ${nome}?`} description="A pessoa deixa de entrar no OrcaOne e a vitrine sai do ar. Dá para reativar depois. O motivo fica registrado nos dois sistemas."
          fecharLabel="Não suspender" acaoLabel={ocupado ? 'Suspendendo…' : 'Suspender'} acaoDisabled={ocupado || !motivoOk}
          acao={() => fazer({ texto: `suspendeu ${nome} — motivo: ${motivo}`, executar: () => suspenderConta(id, true, motivo), aviso: (av) => `Conta suspensa.${av ? ` ${av}` : ''}` })}
          onClose={() => setModal(null)}>
          <CampoMotivo value={campos.motivo} onChange={campo('motivo')} ajuda="Ex.: chargeback, uso indevido, pedido do titular." />
        </NcModal>
      )}
      {modal === 'reativar' && (
        <NcModal title={`Reativar ${nome}?`} description="A pessoa volta a entrar no OrcaOne e a vitrine volta ao ar."
          fecharLabel="Não reativar" acaoLabel={ocupado ? 'Reativando…' : 'Reativar'} acaoDisabled={ocupado}
          acao={() => fazer({ texto: `reativou ${nome}`, executar: () => suspenderConta(id, false, null), aviso: (av) => `Conta reativada.${av ? ` ${av}` : ''}` })}
          onClose={() => setModal(null)} />
      )}
    </>
  );
}

/* ---------- notas internas (UserNotesSection) ---------- */
function NotasDaConta({ id, nome, notas, onAviso }) {
  const [texto, setTexto] = useState('');
  const [fixar, setFixar] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function salvar() {
    setOcupado(true);
    try {
      await acaoOO({ texto: `anotou na conta ${nome}`, executar: () => gravarNota(id, texto.trim(), fixar) });
      setTexto(''); setFixar(false);
      await notas.recarregar();
      onAviso('Nota salva no OrcaOne.');
    } catch (e) { onAviso(`O OrcaOne recusou: ${e.message}`); }
    setOcupado(false);
  }
  async function alternarFixa(n) {
    try {
      await acaoOO({ texto: `${n.is_pinned ? 'desafixou' : 'fixou'} uma nota da conta ${nome}`, executar: () => fixarNota(n.id, !n.is_pinned) });
      await notas.recarregar();
    } catch (e) { onAviso(`O OrcaOne recusou: ${e.message}`); }
  }

  return (
    <NcSection title="Notas internas">
      <NcTextoLongo label="Nova nota" value={texto} onChange={setTexto} placeholder="O que a equipe precisa saber desta conta?" maxLength={2000} />
      <div className="nc-chips">
        <NcCheckbox label="Fixar no topo" checked={fixar} onChange={setFixar} />
        <NcButton size="sm" Icon={StickyNote} disabled={ocupado || !texto.trim()} onClick={salvar}>{ocupado ? 'Salvando…' : 'Salvar nota'}</NcButton>
      </div>
      {notas.erro && !notas.valor ? <NcEmpty Icon={StickyNote} title="Não deu para ler as notas">{notas.erro}</NcEmpty>
        : !notas.valor ? <NcEmpty Icon={StickyNote} title="Lendo as notas…" />
          : notas.valor.length === 0 ? <NcEmpty Icon={StickyNote} title="Nenhuma nota">Anote aqui combinados e conversas com este assinante. Só a equipe vê.</NcEmpty>
            : (
              <NcList>
                {notas.valor.map((n) => (
                  <NcRow key={n.id} statica>
                    <span className="nc-row-main">
                      <strong>{n.note}</strong>
                      <small>{n.admin_email || 'admin'} · {dataHoraBR(n.created_at)}</small>
                    </span>
                    <span className="nc-row-side">
                      {n.is_pinned && <NcTag tone="gold">Fixada</NcTag>}
                      <NcButton size="sm" variant="quiet" Icon={n.is_pinned ? PinOff : Pin} onClick={() => alternarFixa(n)} aria-label={n.is_pinned ? 'Desafixar a nota' : 'Fixar a nota'}>{n.is_pinned ? 'Desafixar' : 'Fixar'}</NcButton>
                    </span>
                  </NcRow>
                ))}
              </NcList>
            )}
    </NcSection>
  );
}

/* ---------- últimas atividades (useUserActivities) ---------- */
function AtividadesDaConta({ id }) {
  const [quantas, setQuantas] = useState(ATIVIDADES_POR_VEZ);
  const d = useConsultaOO(`assinantes:ativ:${id}:${quantas}`, () => lerAtividades(id, quantas));
  const ultimo = React.useRef(null);
  if (d.valor) ultimo.current = d.valor;
  const v = d.valor || ultimo.current;
  if (d.erro && !v) return <NcEmpty Icon={Activity} title="Não deu para ler as atividades">{d.erro}</NcEmpty>;
  if (!v) return <NcEmpty Icon={Activity} title="Lendo as atividades…" />;
  if (!v.itens.length) return <NcEmpty Icon={Activity} title="Nenhuma atividade registrada">Quando a pessoa criar orçamentos, clientes ou recibos, aparece aqui.</NcEmpty>;
  const temMais = v.total != null ? v.itens.length < v.total : v.itens.length >= quantas;
  return (
    <NcSection title={v.total != null ? `Últimas atividades · ${v.itens.length} de ${v.total}` : 'Últimas atividades'}>
      <NcList>
        {v.itens.map((a) => (
          <NcRow key={a.id} statica>
            <span className="nc-row-main">
              <strong>{rotuloAcao(a.action)} · {rotuloEntidade(a.entity)}</strong>
              <small>{dataHoraBR(a.created_at)}{a.error_message ? ` · ${a.error_message}` : ''}</small>
            </span>
            <span className="nc-row-side">
              {a.status === 'error' ? <NcTag tone="coral">Deu erro</NcTag> : a.status === 'warning' ? <NcTag tone="orange">Aviso</NcTag> : null}
            </span>
          </NcRow>
        ))}
      </NcList>
      {temMais && (
        <div className="nc-chips">
          <NcButton size="sm" variant="quiet" disabled={d.carregando} onClick={() => setQuantas((q) => q + ATIVIDADES_POR_VEZ)}>{d.carregando ? 'Lendo…' : 'Mostrar mais'}</NcButton>
        </div>
      )}
    </NcSection>
  );
}
