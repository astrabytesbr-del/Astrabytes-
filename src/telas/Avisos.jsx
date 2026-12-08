import React, { useEffect, useState } from 'react';
import {
  Bell, CheckCheck, Eraser, SquareCheckBig, Wallet, Users, UsersRound, Settings, TriangleAlert, MailOpen, Mail, Trash2, BellRing,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcChip, NcSpacer, NcButton, NcMetrics, NcMetric,
  NcList, NcRow, NcTag, NcEmpty, NcDock, NcModal, NcKv,
} from '../neo';
import { useCollection, store, registrar } from '../dados/store.js';
import { meusAvisos, quandoAviso, alertasAutomaticos } from './tarefas/regras.js';
import { qtd } from '../dados/texto.js';

/* Central de avisos — a tela do sino (NotificacoesView).
   Notificação não é mensagem, não é auditoria, não é pendência e
   não é toast. Aqui mora só o que aconteceu e diz respeito a você:
   os avisos endereçados a você e os gerais. */

const ICONE = {
  'Sua tarefa': SquareCheckBig,
  Financeiro: Wallet,
  'Sua equipe': UsersRound,
  Clientes: Users,
  Sistema: Settings,
  Aprovações: TriangleAlert,
  Comunicados: Bell,
};

const ABAS = [
  { id: 'todas', label: 'Todas', Icon: Bell },
  { id: 'naolidas', label: 'Não lidas', Icon: Mail },
  { id: 'lidas', label: 'Lidas', Icon: MailOpen },
];

export default function Avisos({ nav, onAviso, onIr, canal }) {
  const todas = useCollection('notificacoes');
  const [aba, setAba] = useState('todas');
  const [categoria, setCategoria] = useState('');
  const [aberto, setAberto] = useState(null);
  const [limpando, setLimpando] = useState(false);

  useEffect(() => { alertasAutomaticos(); }, []);

  const notificacoes = meusAvisos(todas);
  const categorias = [...new Set(notificacoes.map((n) => n.categoria).filter(Boolean))];
  const lista = notificacoes.filter((n) => {
    if (aba === 'naolidas' && n.lido) return false;
    if (aba === 'lidas' && !n.lido) return false;
    if (categoria && n.categoria !== categoria) return false;
    return true;
  });
  const naoLidas = notificacoes.filter((n) => !n.lido).length;
  const lidas = notificacoes.filter((n) => n.lido);
  const atual = aberto ? notificacoes.find((n) => n.id === aberto) : null;

  function abrir(n) {
    if (!n.lido) {
      store.update('notificacoes', n.id, { lido: true, lido_em: new Date().toISOString() });
      // notifications.markRead do original: leitura vai para a Auditoria.
      registrar({ categoria: 'leitura', acao: 'ler', colecao: 'notificacoes', entidade_id: n.id, texto: `leu o aviso "${n.titulo}"` });
    }
    // Como no original: aviso com destino abre a tela do assunto direto;
    // sem destino, abre o detalhe aqui.
    if (n.rota) { onIr(n.rota); return; }
    setAberto(n.id);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="Avisos"
          subtitle={naoLidas ? `Sua central de avisos — ${naoLidas} não lido${naoLidas === 1 ? '' : 's'}.` : 'Você está em dia.'}
        />

        <NcPanel
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Filtro de avisos" />
              <div className="nc-chips">
                {categorias.map((c) => (
                  <NcChip key={c} active={categoria === c} onClick={() => setCategoria(categoria === c ? '' : c)}>
                    {c}
                  </NcChip>
                ))}
              </div>
              <NcSpacer />
              {naoLidas > 0 && (
                <NcButton
                  size="sm"
                  variant="quiet"
                  Icon={CheckCheck}
                  onClick={() => {
                    const pendentes = notificacoes.filter((n) => !n.lido);
                    pendentes.forEach((n) => store.update('notificacoes', n.id, { lido: true, lido_em: new Date().toISOString() }));
                    // Leitura vai para a Auditoria (categoria leitura), como no original.
                    registrar({ categoria: 'leitura', acao: 'ler_todas', colecao: 'notificacoes', texto: `marcou ${pendentes.length} ${qtd(pendentes.length, 'aviso', 'avisos')} como lido(s)`, meta: { quantidade: pendentes.length } });
                    onAviso('Tudo marcado como lido.');
                  }}
                >
                  Marcar todas como lidas
                </NcButton>
              )}
            </>
          }
        >
          <NcMetrics>
            <NcMetric label="Não lidos" value={naoLidas} hint="esperando você" tone={naoLidas ? 'coral' : 'green'} />
            <NcMetric label="Recebidos" value={notificacoes.length} hint="na sua central" tone="blue" />
          </NcMetrics>

          {lista.length === 0 ? (
            <NcEmpty Icon={Bell} title={aba === 'naolidas' ? 'Nada por ler' : aba === 'lidas' ? 'Nenhum aviso lido' : 'Nenhum aviso ainda'}>
              {aba === 'naolidas'
                ? 'Você viu tudo. Quando algo acontecer, aparece aqui e no sino.'
                : 'Quando alguém te passar uma tarefa, uma fatura vencer ou um contrato chegar perto do fim, avisamos aqui.'}
            </NcEmpty>
          ) : (
            <NcList>
              {lista.map((n) => {
                const Icone = ICONE[n.categoria] || Bell;
                return (
                  <NcRow key={n.id} onClick={() => abrir(n)} aria-label={`${n.titulo}. ${n.lido ? 'Lido' : 'Não lido'}. Abrir.`}>
                    <span className="nc-row-lead">
                      <Icone strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${n.prioridade === 'atencao' ? 'orange' : 'blue'}`} />
                    </span>
                    <span className="nc-row-main">
                      <strong>{n.titulo}</strong>
                      {/* Data relativa junto do detalhe: `nc-row-time`
                          tem largura fixa e "ontem 14:32" quebraria. */}
                      <small>{n.detalhe ? `${n.detalhe} · ` : ''}{quandoAviso(n)}</small>
                    </span>
                    <span className="nc-row-side">
                      <NcTag tone="gray">{n.categoria || 'Sistema'}</NcTag>
                      {!n.lido && <NcTag tone="blue" dot>Não lido</NcTag>}
                    </span>
                  </NcRow>
                );
              })}
            </NcList>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: naoLidas ? BellRing : Bell,
          title: naoLidas ? `${naoLidas} aviso${naoLidas === 1 ? '' : 's'} não lido${naoLidas === 1 ? '' : 's'}` : 'Nenhum aviso pendente',
          subtitle: `${lista.length} na tela · ${categoria || 'todas as categorias'}`,
        }}
        action={{
          Icon: Eraser,
          title: 'Limpar os lidos',
          subtitle: lidas.length ? `${lidas.length} saem da central` : 'Nenhum lido ainda',
          onClick: () => (lidas.length ? setLimpando(true) : onAviso('Nenhum aviso lido para limpar.')),
        }}
      />

      {atual && (
        <NcModal
          title={atual.titulo}
          description={`${atual.categoria || 'Sistema'} · ${quandoAviso(atual)}`}
          fecharLabel="Fechar"
          acaoLabel={atual.rota ? 'Abrir onde aconteceu' : undefined}
          acao={atual.rota ? () => { setAberto(null); onIr(atual.rota); } : undefined}
          onClose={() => setAberto(null)}
        >
          {atual.detalhe && <NcKv label="O que houve">{atual.detalhe}</NcKv>}
          <div className="nc-chips">
            <NcButton
              size="sm"
              variant="quiet"
              Icon={atual.lido ? Mail : MailOpen}
              onClick={() => { store.update('notificacoes', atual.id, { lido: !atual.lido }); setAberto(null); onAviso(atual.lido ? 'Marcado como não lido.' : 'Marcado como lido.'); }}
            >
              {atual.lido ? 'Marcar como não lido' : 'Marcar como lido'}
            </NcButton>
            <NcButton
              size="sm"
              variant="quiet"
              Icon={Trash2}
              onClick={() => {
                store.remove('notificacoes', atual.id);
                registrar({ categoria: 'leitura', acao: 'descartar', colecao: 'notificacoes', entidade_id: atual.id, texto: `descartou o aviso "${atual.titulo}"` });
                setAberto(null);
                onAviso('Aviso descartado.');
              }}
            >
              Descartar
            </NcButton>
          </div>
        </NcModal>
      )}

      {limpando && (
        <NcModal
          title={`Limpar ${lidas.length} aviso${lidas.length === 1 ? '' : 's'} lido${lidas.length === 1 ? '' : 's'}?`}
          description="Eles saem da sua central. Os não lidos ficam."
          fecharLabel="Não, manter"
          acaoLabel="Sim, limpar"
          acao={() => {
            lidas.forEach((n) => store.remove('notificacoes', n.id));
            registrar({ categoria: 'leitura', acao: 'limpar_lidas', colecao: 'notificacoes', texto: `limpou ${lidas.length} ${qtd(lidas.length, 'aviso lido', 'avisos lidos')}`, meta: { quantidade: lidas.length } });
            onAviso(`${lidas.length} ${qtd(lidas.length, 'aviso limpo', 'avisos limpos')}.`);
            setLimpando(false);
          }}
          onClose={() => setLimpando(false)}
        />
      )}
    </>
  );
}
