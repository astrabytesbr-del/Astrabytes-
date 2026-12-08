import React, { useEffect, useState } from 'react';
import { Settings2, TriangleAlert, Gauge, KeyRound } from 'lucide-react';
import { NcMetrics, NcMetric, NcSection, NcEmpty, NcNote, NcButton, NcModal, NcKv, NcProgress, NcTag, NcSelect } from '../../neo';
import { NcDinheiro } from '../../neo/NcFields.jsx';
import { lerDecimal, formatarDecimal } from '../../neo/mascaras.js';
import { useConsultaOO, reais } from '../../integracoes/orcaoneAdmin.js';
import { custosDeReferencia, salvarCustos } from './economiaDados.js';
import {
  PLANOS_RESEND, PRECOS_CONFERIDOS_EM, configResend, salvarConfigResend, carregarUsoResend, calcularUsoResend, avisarCotaResend,
} from './resendDados.js';
import { qtd } from '../../dados/texto.js';

/* Uso e custo do Resend: quanto da cota do mês já foi, para onde
   vai até o fim do mês e quanto isso custa. A pergunta que a tela
   responde é "vou estourar?" — no Free estourar é e-mail parado. */

const mil = (v) => Number(v || 0).toLocaleString('pt-BR');
const usd = (v) => (v == null ? '—' : `US$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const tom = (pct) => (pct >= 100 ? 'coral' : pct >= 80 ? 'orange' : 'green');

const ERROS = {
  sem_chave: 'O OrcaOne não tem a chave do Resend nos segredos das funções (RESEND_API_KEY).',
  chave_sem_permissao: 'A chave do Resend do OrcaOne só tem permissão de envio e não lê o uso. Crie no Resend uma chave "Full access" e grave como RESEND_USAGE_API_KEY nos segredos das funções do OrcaOne.',
};

export default function UsoResend({ onAviso }) {
  const d = useConsultaOO('resend:uso', carregarUsoResend, { validade: 300000 });
  const [cfg, setCfg] = useState(configResend);
  const [editando, setEditando] = useState(null);
  const c = d.valor?.resend ? calcularUsoResend(d.valor, cfg) : null;

  useEffect(() => { if (c) avisarCotaResend(c, configResend()); }, [c?.pct]); // eslint-disable-line react-hooks/exhaustive-deps

  function salvar() {
    const novo = { plano: editando.plano, dolar: lerDecimal(editando.dolar) || 0 };
    salvarConfigResend(novo);
    setCfg(configResend());
    setEditando(null);
    onAviso('Plano do Resend salvo.');
  }
  function usarNaMargem() {
    salvarCustos({ ...custosDeReferencia(), emailPorMil: Math.round(c.porMilBrl * 100) / 100 });
    onAviso(`Margem por plano agora usa ${reais(c.porMilBrl)} por 1.000 e-mails.`);
  }

  const botaoPlano = (
    <NcButton size="sm" variant="quiet" Icon={Settings2} onClick={() => setEditando({ plano: cfg.plano, dolar: cfg.dolar ? formatarDecimal(cfg.dolar) : '' })}>
      Plano e cotação
    </NcButton>
  );

  let corpo;
  if (d.erro) {
    const semFuncao = /404|not found|Function not found|Failed to send a request/i.test(d.erro);
    corpo = (
      <NcEmpty Icon={TriangleAlert} title={semFuncao ? 'A função de uso ainda não foi publicada no OrcaOne' : 'Não deu para ler o uso do Resend'}>
        {semFuncao ? 'Publique a função admin-resend-uso no Supabase do OrcaOne (supabase functions deploy admin-resend-uso).' : d.erro}
      </NcEmpty>
    );
  } else if (!d.valor) {
    corpo = <NcEmpty Icon={Gauge} title="Lendo o uso do Resend…" />;
  } else if (d.valor.resend_erro) {
    corpo = <NcEmpty Icon={KeyRound} title="O Resend não respondeu o uso">{ERROS[d.valor.resend_erro] || `O Resend devolveu ${d.valor.resend_erro}.`}</NcEmpty>;
  } else {
    corpo = (
      <>
        <NcMetrics>
          <NcMetric label="Usados no mês" value={mil(c.usado)} hint={`de ${mil(c.limite)} · ${c.pct}%${c.recebidos ? ` · ${mil(c.recebidos)} recebidos` : ''}`} tone={tom(c.pct)} />
          <NcMetric label="Previsto até o fim do mês" value={mil(c.projecao)} hint={`${c.pctProjecao}% da cota · faltam ${c.diasRestantes} ${qtd(c.diasRestantes, 'dia', 'dias')}`} tone={tom(c.pctProjecao)} />
          <NcMetric
            label="Gasto previsto no mês"
            value={c.brlPrevisto != null ? reais(c.brlPrevisto) : usd(c.usdPrevisto)}
            hint={c.plano ? `${c.plano.nome}${c.brlPrevisto != null ? ` · ${usd(c.usdPrevisto)}` : ' · defina a cotação para ver em R$'}` : 'escolha o plano'}
            tone="purple"
          />
          <NcMetric
            label="Custo por 1.000 e-mails"
            value={c.porMilBrl != null ? reais(c.porMilBrl) : usd(c.porMilUsd)}
            hint={c.plano?.id === 'free' ? 'plano gratuito' : 'pelo volume previsto'}
            tone="gray"
          />
        </NcMetrics>

        {c.planoDivergente && (
          <NcNote>
            <TriangleAlert strokeWidth={1.9} className="nc-icon orange" aria-hidden="true" />{' '}
            O plano escolhido ({c.plano.nome}, {mil(c.plano.limite)} e-mails) não bate com o limite que o Resend informa ({mil(c.limite)}). A cota usa o número do Resend; confira o plano em "Plano e cotação".
          </NcNote>
        )}

        <NcSection title="Cota do mês">
          <NcProgress value={c.pct} tone={tom(c.pct)} />
          {c.diario && (
            <NcKv label="Cota de hoje (Free)">
              {mil(c.diario.usado)} de {mil(c.diario.limite)} · {c.diario.pct}% <NcTag tone={tom(c.diario.pct)}>{c.diario.pct >= 100 ? 'esgotada' : 'renova à meia-noite UTC'}</NcTag>
            </NcKv>
          )}
          {c.pctProjecao >= 100 && (
            <NcNote>
              <TriangleAlert strokeWidth={1.9} className="nc-icon coral" aria-hidden="true" />{' '}
              {c.bloqueia
                ? `No ritmo atual o OrcaOne passa de ${mil(c.limite)} e-mails antes do fim do mês, e no Free os envios PARAM (orçamento, senha, avisos). Suba para o Pro antes disso.`
                : `No ritmo atual passa de ${mil(c.limite)} e-mails: o excedente custa ${usd(c.plano?.excedente)} por 1.000 — se o excedente não estiver ligado no Resend, os envios param no limite.`}
            </NcNote>
          )}
        </NcSection>

        <NcSection title="Conferência com o OrcaOne">
          <NcKv label="Enviados segundo o Resend">{c.enviadosResend != null ? mil(c.enviadosResend) : '—'}</NcKv>
          <NcKv label="Registrados no log do OrcaOne">{c.enviadosLog != null ? mil(c.enviadosLog) : '—'}</NcKv>
          {c.semRegistro > 0 && (
            <NcNote>
              {mil(c.semRegistro)} {qtd(mil(c.semRegistro), 'e-mail', 'e-mails')} saíram pelo Resend sem passar pelo registro do OrcaOne. Hoje três funções ainda chamam o Resend
              direto (admin-send-user-email, scheduled-notifications, send-contact-email); vale levá-las para o enviarEmail compartilhado.
            </NcNote>
          )}
        </NcSection>

        {c.porMilBrl != null && (
          <div className="nc-chips">
            <NcButton size="sm" variant="quiet" onClick={usarNaMargem}>Usar {reais(c.porMilBrl)} por 1.000 na Margem por plano</NcButton>
          </div>
        )}
        <NcNote>
          Preços dos planos conferidos em {PRECOS_CONFERIDOS_EM} — o Resend não informa preço pela API. O mês da cota é o do calendário em UTC.
        </NcNote>
      </>
    );
  }

  return (
    <NcSection title="Uso e custo do Resend">
      <div className="nc-chips">
        {botaoPlano}
        {d.valor && <NcButton size="sm" variant="quiet" onClick={() => d.recarregar().then(() => onAviso('Uso do Resend atualizado.'))}>Atualizar</NcButton>}
      </div>
      {corpo}
      {editando && (
        <NcModal
          title="Plano do Resend"
          description="O preço não vem do Resend: escolha o plano contratado e a cotação do dólar para ver o gasto em reais."
          acaoLabel="Salvar"
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          <NcSelect
            label="Plano contratado"
            value={editando.plano}
            onChange={(v) => setEditando((e) => ({ ...e, plano: v }))}
            options={[{ value: 'auto', label: 'Descobrir pelo limite do Resend' }, ...PLANOS_RESEND.map((p) => ({ value: p.id, label: `${p.nome} — ${usd(p.usd)}/mês` }))]}
            novo={false}
          />
          <NcDinheiro label="Cotação do dólar (R$)" ajuda="Ex.: o valor do cartão no último fechamento, com IOF." value={editando.dolar} onChange={(v) => setEditando((e) => ({ ...e, dolar: v }))} opcional />
        </NcModal>
      )}
    </NcSection>
  );
}
