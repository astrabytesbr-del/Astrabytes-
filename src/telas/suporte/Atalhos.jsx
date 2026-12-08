import React, { useEffect, useState } from 'react';
import {
  MessageSquareQuote, BookOpen, KeyRound, UserRound, Link2, Paperclip, FileText, ArrowLeft, X, Search, TriangleAlert, Smartphone,
} from 'lucide-react';
import { NcTabs, NcSearch, NcList, NcRow, NcEmpty, NcButton, NcNote, NcModal, NcTag } from '../../neo';
import { NcEmail } from '../../neo/NcFields.jsx';
import { useCollection } from '../../dados/store.js';
import { temArquivo, abrirArquivo, linkTemporario } from '../../dados/arquivos.js';
import { conectadoOO, acaoOO, nomePlano, dataBR } from '../../integracoes/orcaoneAdmin.js';
import { contaPorEmail, fichaDaConta } from '../../integracoes/orcaone.js';
import { mandarTrocaDeSenha, testeAtivo } from '../orcaone/assinantesDados.js';
import { qtd } from '../../dados/texto.js';

/* Atalhos do atendimento: o que o atendente usa com a conversa aberta,
   sem sair dela. Mora no lugar da lista de conversas (na mesa) ou numa
   folha de baixo (no celular).

   Casas:
   • Respostas — respostas prontas e modelos de e-mail (entram no campo).
   • Conhecimento — artigo da base: anexar o arquivo (o manual em PDF),
     mandar o link do anexo ou do artigo, ou o texto.
   • OrcaOne — a conta do cliente no OrcaOne: link de troca de senha,
     ficha da conta, link do app.

   Nada é enviado direto: tudo entra no compositor (texto ou anexo) e
   o atendente confere e envia. A exceção é a troca de senha, que é uma
   ação no OrcaOne — pede confirmação e depois sugere a mensagem. */

const textoDoArtigo = (a) => String(a.conteudo || '').trim();
const situacao = (a) => a.status || 'publicado';
const appOrcaone = () => String(import.meta.env.VITE_ORCAONE_APP_URL || '').replace(/\/$/, '');

export default function Atalhos({
  semTopo = false, chamado, emailDoCliente, opcoesResposta, podeAnexar, onInserirResposta, onInserirTexto, onAnexar, onIr, onAviso, onFechar,
}) {
  const ooOk = conectadoOO();
  const casas = [
    { id: 'respostas', label: 'Respostas', Icon: MessageSquareQuote },
    { id: 'conhecimento', label: 'Conhecimento', Icon: BookOpen },
    ooOk && { id: 'orcaone', label: 'OrcaOne', Icon: KeyRound },
  ].filter(Boolean);
  const [casa, setCasa] = useState('respostas');

  return (
    <div className="nc-atalhos" aria-label="Atalhos do atendimento">
      {!semTopo && (
        <div className="nc-atalhos-topo">
          <strong>Atalhos</strong>
          <NcButton size="sm" variant="quiet" Icon={X} onClick={onFechar} aria-label="Fechar os atalhos" title="Voltar para a lista de conversas" />
        </div>
      )}
      <NcTabs tabs={casas} active={casa} onChange={setCasa} label="Casas dos atalhos" />
      {casa === 'respostas' && <CasaRespostas opcoes={opcoesResposta} onInserir={onInserirResposta} onAviso={onAviso} />}
      {casa === 'conhecimento' && <CasaConhecimento podeAnexar={podeAnexar} onAnexar={onAnexar} onInserirTexto={onInserirTexto} onAviso={onAviso} />}
      {casa === 'orcaone' && <CasaOrcaone chamado={chamado} emailDoCliente={emailDoCliente} onInserirTexto={onInserirTexto} onIr={onIr} onAviso={onAviso} />}
    </div>
  );
}

function CasaRespostas({ opcoes, onInserir, onAviso }) {
  const [termo, setTermo] = useState('');
  const t = termo.trim().toLowerCase();
  const lista = opcoes.filter((o) => !t || `${o.nome} ${o.texto || ''}`.toLowerCase().includes(t));
  if (!opcoes.length) {
    return <NcEmpty Icon={MessageSquareQuote} title="Nenhuma resposta pronta">Cadastre em Configurações → Cadastros → Respostas prontas.</NcEmpty>;
  }
  return (
    <>
      <NcSearch value={termo} onChange={setTermo} placeholder="Buscar resposta" label="Buscar resposta pronta" />
      {lista.length === 0 ? <NcEmpty Icon={Search} title="Nenhuma resposta com isso" /> : (
        <NcList>
          {lista.map((o) => (
            <NcRow key={o.id} onClick={() => { onInserir(o.id); onAviso(`"${o.nome}" entrou no campo da mensagem.`); }}>
              <span className="nc-row-lead"><MessageSquareQuote strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
              <span className="nc-row-main">
                <strong>{o.nome}</strong>
                {o.texto && <small>{String(o.texto).replace(/\s+/g, ' ')}</small>}
              </span>
            </NcRow>
          ))}
        </NcList>
      )}
    </>
  );
}

function CasaConhecimento({ podeAnexar, onAnexar, onInserirTexto, onAviso }) {
  const artigos = useCollection('artigos').filter((a) => situacao(a) === 'publicado');
  const [termo, setTermo] = useState('');
  const [abertoId, setAbertoId] = useState(null);
  const [ocupado, setOcupado] = useState('');
  const aberto = artigos.find((a) => a.id === abertoId);
  const t = termo.trim().toLowerCase();
  const lista = artigos
    .filter((a) => !t || `${a.titulo} ${a.categoria || ''} ${a.conteudo || ''} ${(a.anexos || []).map((x) => x.nome).join(' ')}`.toLowerCase().includes(t))
    .sort((a, b) => Number(Boolean(b.fixado)) - Number(Boolean(a.fixado)) || (b.anexos?.length || 0) - (a.anexos?.length || 0));

  async function anexar(ax) {
    setOcupado(ax.nome);
    try {
      const arq = await abrirArquivo(ax);
      onAnexar([arq]);
      onAviso(`${ax.nome} anexado. Confira e envie.`);
    } catch (e) { onAviso(e.message); } finally { setOcupado(''); }
  }
  async function mandarLink(ax) {
    setOcupado(ax.nome);
    try {
      const url = await linkTemporario(ax, 7);
      if (!url) { onAviso('Link só existe com o banco conectado. Anexe o arquivo.'); return; }
      onInserirTexto(`${ax.nome}: ${url}\n(o link vale por 7 dias)`);
      onAviso('Link do arquivo entrou no campo da mensagem.');
    } catch (e) { onAviso(e.message); } finally { setOcupado(''); }
  }

  if (aberto) {
    const anexos = aberto.anexos || [];
    return (
      <div className="nc-atalhos-artigo">
        <NcButton size="sm" variant="quiet" Icon={ArrowLeft} onClick={() => setAbertoId(null)}>Todos os artigos</NcButton>
        <strong className="nc-atalhos-titulo">{aberto.titulo}</strong>
        <small>{[aberto.codigo, aberto.categoria].filter(Boolean).join(' · ')}</small>

        {anexos.length > 0 && (
          <NcList>
            {anexos.map((ax) => {
              const ok = temArquivo(ax);
              return (
                <NcRow key={ax.nome} statica>
                  <span className="nc-row-lead"><FileText strokeWidth={1.8} aria-hidden="true" className="nc-icon purple" /></span>
                  <span className="nc-row-main">
                    <strong>{ax.nome}</strong>
                    <small>{ok ? (ocupado === ax.nome ? 'buscando…' : 'pronto para enviar') : 'registrado sem o arquivo — anexe de novo no artigo'}</small>
                  </span>
                  <span className="nc-row-side">
                    {ok && podeAnexar && <NcButton size="sm" Icon={Paperclip} disabled={Boolean(ocupado)} onClick={() => anexar(ax)}>Anexar</NcButton>}
                    {ok && ax.caminho && <NcButton size="sm" variant="quiet" Icon={Link2} disabled={Boolean(ocupado)} onClick={() => mandarLink(ax)} aria-label={`Mandar link de ${ax.nome}`} title="Mandar link (vale 7 dias)" />}
                  </span>
                </NcRow>
              );
            })}
          </NcList>
        )}
        {!podeAnexar && anexos.some(temArquivo) && <NcNote>Este canal não leva anexo: mande o link do arquivo.</NcNote>}

        {(aberto.links || []).length > 0 && (
          <NcList>
            {aberto.links.map((l) => (
              <NcRow key={l.url} onClick={() => { onInserirTexto(`${l.titulo ? `${l.titulo}: ` : ''}${l.url}`); onAviso('Link entrou no campo da mensagem.'); }}>
                <span className="nc-row-lead"><Link2 strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
                <span className="nc-row-main"><strong>{l.titulo || l.url}</strong><small>inserir o link na mensagem</small></span>
              </NcRow>
            ))}
          </NcList>
        )}

        {textoDoArtigo(aberto) && (
          <>
            <p className="nc-atalhos-previa">{textoDoArtigo(aberto)}</p>
            <NcButton size="sm" variant="quiet" Icon={MessageSquareQuote} onClick={() => { onInserirTexto(textoDoArtigo(aberto)); onAviso('Texto do artigo entrou no campo da mensagem.'); }}>
              Usar o texto na mensagem
            </NcButton>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <NcSearch value={termo} onChange={setTermo} placeholder="Buscar manual, artigo ou arquivo" label="Buscar na base de conhecimento" />
      {artigos.length === 0 ? <NcEmpty Icon={BookOpen} title="A base de conhecimento está vazia">Cadastre manuais e procedimentos em Conhecimento.</NcEmpty>
        : lista.length === 0 ? <NcEmpty Icon={Search} title="Nenhum artigo com isso" /> : (
          <NcList>
            {lista.map((a) => {
              const n = (a.anexos || []).filter(temArquivo).length;
              return (
                <NcRow key={a.id} onClick={() => setAbertoId(a.id)}>
                  <span className="nc-row-lead"><BookOpen strokeWidth={1.8} aria-hidden="true" className="nc-icon green" /></span>
                  <span className="nc-row-main">
                    <strong>{a.titulo}</strong>
                    <small>{[a.categoria, n ? `${n} ${qtd(n, 'arquivo', 'arquivos')}` : null, (a.links || []).length ? `${a.links.length} ${qtd(a.links.length, 'link', 'links')}` : null].filter(Boolean).join(' · ')}</small>
                  </span>
                  {n > 0 && <span className="nc-row-side"><NcTag tone="purple">{n === 1 ? 'arquivo' : `${n} arquivos`}</NcTag></span>}
                </NcRow>
              );
            })}
          </NcList>
        )}
    </>
  );
}

function CasaOrcaone({ chamado, emailDoCliente, onInserirTexto, onIr, onAviso }) {
  const [email, setEmail] = useState(emailDoCliente || '');
  const [conta, setConta] = useState({ estado: 'buscando', id: chamado?.oo_user || null, ficha: null, erro: '' });
  const [confirmando, setConfirmando] = useState(false);

  async function buscar(porEmail) {
    setConta((c) => ({ ...c, estado: 'buscando', erro: '' }));
    try {
      const id = chamado?.oo_user || (porEmail ? await contaPorEmail(porEmail) : null);
      if (!id) { setConta({ estado: 'nada', id: null, ficha: null, erro: '' }); return; }
      const ficha = await fichaDaConta(id).catch(() => null);
      setConta({ estado: 'ok', id, ficha, erro: '' });
    } catch (e) { setConta({ estado: 'erro', id: null, ficha: null, erro: e.message }); }
  }
  useEffect(() => { buscar(emailDoCliente); }, [chamado?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nome = conta.ficha?.business_name || conta.ficha?.full_name || conta.ficha?.email || 'Conta do OrcaOne';
  const plano = conta.ficha?.subscription?.plan_type;

  async function trocarSenha() {
    setConfirmando(false);
    try {
      await acaoOO({ texto: `pediu troca de senha para ${nome} pelo atendimento ${chamado?.codigo || ''}`.trim(), executar: () => mandarTrocaDeSenha(conta.id) });
      onInserirTexto('Pronto! Enviamos para o seu e-mail um link para criar uma senha nova. Se não aparecer em alguns minutos, confira a caixa de spam.');
      onAviso('Link de troca de senha enviado. Uma mensagem para o cliente entrou no campo.');
    } catch (e) { onAviso(`Não saiu: ${e.message}`); }
  }

  return (
    <>
      {conta.estado === 'buscando' && <NcEmpty Icon={Search} title="Procurando a conta no OrcaOne…" />}
      {conta.estado === 'erro' && <NcEmpty Icon={TriangleAlert} title="Não deu para buscar no OrcaOne">{conta.erro}</NcEmpty>}
      {conta.estado === 'nada' && (
        <>
          <NcNote>Não achei uma conta do OrcaOne para este contato. Digite o e-mail que o cliente usa no OrcaOne.</NcNote>
          <NcEmail label="E-mail da conta no OrcaOne" value={email} onChange={setEmail} />
          <NcButton size="sm" Icon={Search} disabled={!email.trim()} onClick={() => buscar(email.trim())}>Procurar</NcButton>
        </>
      )}
      {conta.estado === 'ok' && (
        <>
          <div className="nc-atalhos-conta">
            <UserRound strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" />
            <span><strong>{nome}</strong><small>{!conta.ficha ? 'conta encontrada' : testeAtivo(conta.ficha.trial_ends_at) ? `teste do Pro até ${dataBR(conta.ficha.trial_ends_at)}` : `plano ${nomePlano(plano)}`}</small></span>
          </div>
          <NcList>
            <NcRow onClick={() => setConfirmando(true)}>
              <span className="nc-row-lead"><KeyRound strokeWidth={1.8} aria-hidden="true" className="nc-icon orange" /></span>
              <span className="nc-row-main"><strong>Mandar link para trocar a senha</strong><small>o OrcaOne envia o e-mail; a mensagem para o cliente entra no campo</small></span>
            </NcRow>
            <NcRow onClick={() => onIr(`orcaone-assinantes/${conta.id}`)}>
              <span className="nc-row-lead"><UserRound strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
              <span className="nc-row-main"><strong>Abrir a ficha da conta</strong><small>plano, teste grátis, uso, suspensão, e-mail</small></span>
            </NcRow>
            {appOrcaone() && (
              <NcRow onClick={() => { onInserirTexto(`Acesse o OrcaOne por aqui: ${appOrcaone()}`); onAviso('Link do OrcaOne entrou no campo da mensagem.'); }}>
                <span className="nc-row-lead"><Smartphone strokeWidth={1.8} aria-hidden="true" className="nc-icon green" /></span>
                <span className="nc-row-main"><strong>Mandar o link do OrcaOne</strong><small>{appOrcaone()}</small></span>
              </NcRow>
            )}
          </NcList>
        </>
      )}
      {confirmando && (
        <NcModal
          title="Mandar link para trocar a senha?"
          description={`O OrcaOne manda para o e-mail da conta ${nome} um link para criar uma senha nova. Fica na auditoria do OrcaOne e do AstraBytes.`}
          acaoLabel="Sim, mandar o link"
          acao={trocarSenha}
          onClose={() => setConfirmando(false)}
        />
      )}
    </>
  );
}
