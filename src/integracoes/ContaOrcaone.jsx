import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus, RefreshCw, Crown, Mail, Ban, CircleCheck, CalendarX, ExternalLink, X, UserRound,
} from 'lucide-react';
import { NcSection, NcKv, NcTag, NcButton, NcModal, NcEmpty, brl } from '../neo';
import { NcTexto, NcTextoLongo } from '../neo/NcFields.jsx';
import { NcMore } from '../neo/NcMore.jsx';
import { npsDaConta } from './orcaoneNegocio.js';
import {
  orcaoneReady, useOrcaone, fichaDaConta, contaPorEmail, ajustarTrial, mudarPlano, suspenderConta,
  enviarEmailConta, registrarAcao,
} from './orcaone.js';
import { qtd } from '../dados/texto.js';

/* =========================================================
   CONTA NO ORCAONE — a ficha do assinante dentro do RainByte
   =========================================================
   Responde as três perguntas de quem atende: em que plano a
   pessoa está, até quando vai o teste e se ela está usando.
   E resolve o pedido mais comum ("mais uns dias de teste")
   sem abrir o painel do OrcaOne.

   Tudo é lido ao vivo — nada daqui é gravado no RainByte.
   ========================================================= */

const dia = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
const diasAte = (iso) => Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
function haQuanto(iso) {
  if (!iso) return 'sem uso registrado';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  return `em ${dia(iso)}`;
}

/** Leitura comum da conta: o que mostrar em uma linha. */
export function resumoDaConta(f) {
  if (!f) return null;
  const sub = f.subscription || {};
  const suspensa = sub.is_suspended || sub.status === 'suspended';
  const trialAtivo = f.trial_ends_at && diasAte(f.trial_ends_at) > 0;
  const pro = sub.plan_type === 'pro' && ['active', 'trialing', 'past_due'].includes(sub.status);
  const plano = suspensa ? ['Conta suspensa', 'coral']
    : pro ? ['Pro', 'green']
      : trialAtivo ? ['Teste do Pro', 'purple']
        : ['Grátis', 'gray'];
  const faltam = trialAtivo ? diasAte(f.trial_ends_at) : null;
  const teste = !f.trial_ends_at ? null
    : trialAtivo ? [`Teste até ${dia(f.trial_ends_at)} · ${faltam === 1 ? 'último dia' : `faltam ${faltam} dias`}`, faltam <= 3 ? 'orange' : 'blue']
      : [`Teste acabou em ${dia(f.trial_ends_at)}`, 'gray'];
  const st = f.stats || {};
  const limite = st.free_plan_limit || 5;
  const noLimite = !pro && !trialAtivo && (st.quotes_this_cycle || 0) >= limite;
  const uso = pro || trialAtivo ? [`${st.quotes_this_cycle || 0} ${qtd(st.quotes_this_cycle || 0, 'orçamento', 'orçamentos')} no mês`, 'gray']
    : [`${st.quotes_this_cycle || 0} de ${limite} orçamentos no mês`, noLimite ? 'coral' : 'gray'];
  return { plano, teste, uso, ultimoUso: haQuanto(st.last_activity_at), pro, trialAtivo, suspensa, noLimite };
}

/** Carrega a conta (por id ou por e-mail) e mantém fresca. */
export function useContaOrcaone({ userId, email }) {
  const { conexao } = useOrcaone();
  const [id, setId] = useState(userId || null);
  const [ficha, setFicha] = useState(null);
  const [estado, setEstado] = useState('carregando');   // carregando · ok · sem-conta · erro · fora
  const [erro, setErro] = useState('');

  const carregar = useCallback(async (forcar = false) => {
    if (!orcaoneReady || conexao !== 'open') { setEstado('fora'); return; }
    try {
      setEstado((e) => (e === 'ok' ? e : 'carregando'));
      const alvo = userId || await contaPorEmail(email);
      if (!alvo) { setId(null); setEstado('sem-conta'); return; }
      setId(alvo);
      setFicha(await fichaDaConta(alvo, { forcar }));
      setEstado('ok');
    } catch (e) { setErro(e.message); setEstado('erro'); }
  }, [userId, email, conexao]);

  useEffect(() => { carregar(); }, [carregar]);
  return { id, ficha, estado, erro, recarregar: () => carregar(true) };
}

/** Linha de resumo no alto da conversa. Clica e abre a ficha. */
export function FaixaContaOrcaone({ conta, onAbrir }) {
  const r = resumoDaConta(conta.ficha);
  if (conta.estado !== 'ok' || !r) return null;
  return (
    <button type="button" className="nc-faixa-conta" onClick={onAbrir} aria-label="Ver a conta no OrcaOne">
      <NcTag tone={r.plano[1]} dot>{r.plano[0]}</NcTag>
      {r.teste && <NcTag tone={r.teste[1]}>{r.teste[0]}</NcTag>}
      <NcTag tone={r.uso[1]}>{r.uso[0]}</NcTag>
      <span className="nc-faixa-conta-uso">usou {r.ultimoUso}</span>
      <span className="nc-faixa-conta-abrir">Ver conta</span>
    </button>
  );
}

/**
 * Ficha completa com ações. `onNota(texto)` registra no
 * transcript da conversa (nota interna) o que foi feito.
 */
export function ContaOrcaone({ conta, onAviso, onNota, onFechar }) {
  const { id, ficha, estado, erro, recarregar } = conta;
  const [modal, setModal] = useState(null);       // encerrar · plano · email · suspender
  const [ocupado, setOcupado] = useState(false);
  const [assunto, setAssunto] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [motivo, setMotivo] = useState('');

  if (estado === 'fora') return <NcEmpty Icon={UserRound} title="OrcaOne desconectado">Entre na conta de suporte em Configurações → Integrações.</NcEmpty>;
  if (estado === 'carregando') return <NcEmpty Icon={RefreshCw} title="Abrindo a conta…" />;
  if (estado === 'sem-conta') return <NcEmpty Icon={UserRound} title="Sem conta no OrcaOne">Nenhum assinante com esse e-mail.</NcEmpty>;
  if (estado === 'erro') return <NcEmpty Icon={UserRound} title="Não deu para abrir a conta">{erro}</NcEmpty>;

  const r = resumoDaConta(ficha);
  const st = ficha.stats || {};
  const sub = ficha.subscription || {};

  async function fazer(acao, textoFeito) {
    setOcupado(true);
    try {
      const extra = await acao();
      const texto = typeof textoFeito === 'function' ? textoFeito(extra) : textoFeito;
      registrarAcao(`${texto} — ${ficha.business_name || 'assinante'}`);  // sem e-mail: dado do assinante não fica no AstraBytes
      onNota?.(`Ação no OrcaOne: ${texto}.`);
      onAviso(texto);
      setModal(null);
      await recarregar();
    } catch (e) { onAviso(`O OrcaOne recusou: ${e.message}`); }
    setOcupado(false);
  }
  const estender = (d) => fazer(() => ajustarTrial(id, d, ficha.trial_ends_at), (nova) => `Teste grátis estendido até ${dia(nova)}`);

  const mais = [
    { id: 't14', nome: '+14 dias de teste', Icon: CalendarPlus, onClick: () => estender(14) },
    { id: 't30', nome: '+30 dias de teste', Icon: CalendarPlus, onClick: () => estender(30) },
    r.trialAtivo && { id: 'enc', nome: 'Encerrar o teste agora', Icon: CalendarX, onClick: () => setModal('encerrar') },
    { id: 'plano', nome: r.pro ? 'Mudar para o plano Grátis' : 'Mudar para o plano Pro', Icon: Crown, onClick: () => setModal('plano') },
    { id: 'email', nome: 'Mandar e-mail', Icon: Mail, onClick: () => { setAssunto(''); setMensagem(''); setModal('email'); } },
    r.suspensa
      ? { id: 'reativar', nome: 'Reativar a conta', Icon: CircleCheck, onClick: () => fazer(() => suspenderConta(id, false, null), 'Conta reativada') }
      : { id: 'suspender', nome: 'Suspender a conta', Icon: Ban, perigosa: true, onClick: () => { setMotivo(''); setModal('suspender'); } },
    { id: 'atualizar', nome: 'Atualizar', Icon: RefreshCw, onClick: recarregar },
  ].filter(Boolean);

  return (
    <>
      <div className="nc-ficha-acoes">
        <NcButton size="sm" Icon={CalendarPlus} onClick={() => estender(7)} disabled={ocupado || r.suspensa}>+7 dias de teste</NcButton>
        <NcMore rotulo="a conta no OrcaOne" acoes={mais} />
        {onFechar && <NcButton size="sm" variant="quiet" Icon={X} onClick={onFechar} aria-label="Fechar a ficha">Fechar</NcButton>}
      </div>

      <NcSection title={ficha.business_name || ficha.email}>
        <NcKv label="Plano"><NcTag tone={r.plano[1]} dot>{r.plano[0]}</NcTag></NcKv>
        <NcKv label="Teste grátis">{r.teste ? r.teste[0] : 'não tem'}</NcKv>
        {sub.current_period_end && r.pro && <NcKv label="Renova em">{dia(sub.current_period_end)}{sub.cancel_at_period_end ? ' · vai cancelar' : ''}</NcKv>}
        <NcKv label="Uso no mês"><NcTag tone={r.uso[1]}>{r.uso[0]}</NcTag>{r.noLimite ? ' — bateu o limite do grátis' : ''}</NcKv>
        <NcKv label="Último uso">{r.ultimoUso}</NcKv>
        <NpsDaConta userId={id} />
        <NcKv label="Cliente desde">{dia(ficha.created_at)}{ficha.onboarding_completed ? '' : ' · não terminou o cadastro inicial'}</NcKv>
        <NcKv label="E-mail">{ficha.email}</NcKv>
        {ficha.phone && <NcKv label="Telefone">{ficha.phone}</NcKv>}
        {ficha.industry && <NcKv label="Ramo">{ficha.industry}</NcKv>}
      </NcSection>

      <NcSection title="Como usa o OrcaOne">
        <NcKv label="Orçamentos">{st.total_quotes || 0} feitos · {st.approved_quotes || 0} aprovados · {st.conversion_rate || 0}% de conversão</NcKv>
        <NcKv label="Valor aprovado">{brl(st.approved_value || 0)}</NcKv>
        <NcKv label="Clientes dele">{st.total_clients || 0}</NcKv>
        <NcKv label="Itens na biblioteca">{st.total_library_items || 0}</NcKv>
        <NcKv label="Último orçamento">{st.last_quote_at ? haQuanto(st.last_quote_at) : 'nenhum ainda'}</NcKv>
        {ficha.store_slug && <NcKv label="Vitrine"><span className="nc-link-texto"><ExternalLink strokeWidth={1.8} aria-hidden="true" /> {ficha.store_slug}</span></NcKv>}
      </NcSection>

      {modal === 'encerrar' && (
        <NcModal title="Encerrar o teste agora?" description={`${ficha.business_name || ficha.email} volta para o plano Grátis (${st.free_plan_limit || 5} orçamentos por mês) na hora.`}
          fecharLabel="Não, manter" acaoLabel={ocupado ? 'Encerrando…' : 'Sim, encerrar'} acaoDisabled={ocupado}
          acao={() => fazer(() => ajustarTrial(id, null), 'Teste grátis encerrado')} onClose={() => setModal(null)} />
      )}
      {modal === 'plano' && (
        <NcModal title={r.pro ? 'Mudar para o plano Grátis?' : 'Mudar para o plano Pro?'}
          description={r.pro ? 'A pessoa perde os recursos do Pro na hora. Use para ajuste manual — cobrança fica no Asaas.' : 'Libera o Pro por 1 ano, sem cobrança automática. Use para cortesia ou acerto manual.'}
          fecharLabel="Cancelar" acaoLabel={ocupado ? 'Mudando…' : 'Mudar plano'} acaoDisabled={ocupado}
          acao={() => fazer(() => mudarPlano(id, r.pro ? 'free' : 'pro'), r.pro ? 'Plano mudado para Grátis' : 'Plano mudado para Pro (1 ano)')} onClose={() => setModal(null)} />
      )}
      {modal === 'email' && (
        <NcModal title={`E-mail para ${ficha.business_name || ficha.email}`} description="Sai pelo e-mail do OrcaOne, com a marca dele."
          fecharLabel="Cancelar" acaoLabel={ocupado ? 'Enviando…' : 'Enviar'} acaoDisabled={ocupado || !assunto.trim() || !mensagem.trim()}
          acao={() => fazer(() => enviarEmailConta(id, assunto.trim(), mensagem.trim()), `E-mail enviado: "${assunto.trim()}"`)} onClose={() => setModal(null)}>
          <NcTexto label="Assunto" value={assunto} onChange={setAssunto} autoFocus />
          <NcTextoLongo label="Mensagem" value={mensagem} onChange={setMensagem} />
        </NcModal>
      )}
      {modal === 'suspender' && (
        <NcModal title="Suspender a conta?" description="A pessoa deixa de entrar no OrcaOne e a vitrine sai do ar. Dá para reativar depois. O motivo fica registrado nos dois sistemas."
          fecharLabel="Não suspender" acaoLabel={ocupado ? 'Suspendendo…' : 'Suspender'} acaoDisabled={ocupado || motivo.trim().length < 5}
          acao={() => fazer(() => suspenderConta(id, true, motivo.trim()), (aviso) => `Conta suspensa (${motivo.trim()})${aviso ? ` — ${aviso}` : ''}`)} onClose={() => setModal(null)}>
          <NcTextoLongo label="Por quê?" value={motivo} onChange={setMotivo} ajuda="Ex.: chargeback, uso indevido, pedido do titular." />
        </NcModal>
      )}
    </>
  );
}

/** Na ficha do Cliente: só aparece se houver conta com o mesmo e-mail. */
export function ContaOrcaoneDoCliente({ email, userId, onAviso }) {
  const conta = useContaOrcaone({ email, userId });
  if (!orcaoneReady || ['fora', 'sem-conta', 'carregando'].includes(conta.estado)) return null;
  return (
    <div className="nc-conta-oo">
      <h3 className="nc-conta-oo-titulo">Conta no OrcaOne</h3>
      <ContaOrcaone conta={conta} onAviso={onAviso} />
    </div>
  );
}

/** Última nota de NPS da conta (lida ao vivo). */
function NpsDaConta({ userId }) {
  const [n, setN] = useState(undefined);
  useEffect(() => { let vivo = true; npsDaConta(userId).then((x) => vivo && setN(x)).catch(() => vivo && setN(null)); return () => { vivo = false; }; }, [userId]);
  if (n === undefined) return null;
  return (
    <NcKv label="NPS">
      {n ? <><NcTag tone={n.score >= 9 ? 'green' : n.score >= 7 ? 'orange' : 'coral'}>nota {n.score}</NcTag> em {dia(n.created_at)}{n.comment ? ` — "${n.comment}"` : ''}</> : 'ainda não respondeu'}
    </NcKv>
  );
}
