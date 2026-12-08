import React, { useEffect, useState } from 'react';
import { pode, semPermissao } from '../telas/equipe/regras.js';
import { QrCode, Smartphone, RefreshCw, FileDown, Paperclip } from 'lucide-react';
import { NcTag, NcModal, NcKv, NcButton, NcSection } from '../neo';
import {
  useConexoes, ROTULO_WA, ROTULO_MAIL, verificarAgora, evolutionReady, mailReady, sincronizarEmails,
} from './sincronia.js';
import { connectInstance, logoutInstance, fetchMediaBase64, evolutionInstancia, fetchProfilePic, fotoEmCache } from './evolution.js';
import { NcAvatar } from '../neo';
import { destinoWhatsapp, quemNoChamado, modoPonte } from './sincronia.js';
import { iniciaisDe } from '../dados/store.js';
import { downloadAttachment } from './mailbridge.js';
import { NcTexto } from '../neo/NcFields.jsx';
import { LogIn, LogOut } from 'lucide-react';
import {
  orcaoneReady, useOrcaone, ROTULO_OO, entrarOrcaone, sairOrcaone, sincronizarOrcaone, rotinaLenta, EMAIL_PADRAO_OO,
} from './orcaone.js';
import { qtd } from '../dados/texto.js';

/* Peças de interface das integrações. Só componentes Neo —
   nenhuma medida ou cor aqui; o QR usa .nc-qr (neo/app.css). */

export function SinalWhatsapp() {
  const { wa, fila } = useConexoes();
  const [texto, tom] = ROTULO_WA[wa] || ROTULO_WA.unknown;
  return <NcTag tone={tom} dot={wa === 'open'}>{fila ? `${texto} · ${fila} na fila` : texto}</NcTag>;
}

export function SinalEmail() {
  const { mail } = useConexoes();
  const [texto, tom] = ROTULO_MAIL[mail] || ROTULO_MAIL.off;
  return <NcTag tone={tom} dot={mail === 'open'}>{texto}</NcTag>;
}

/** Conectar o WhatsApp: QR que se renova até o celular parear. */
export function ModalWhatsapp({ onClose, onAviso }) {
  const { wa } = useConexoes();
  const [qr, setQr] = useState({ base64: '', code: '' });
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (wa === 'open' || !evolutionReady || ['offline', 'badkey', 'off'].includes(wa)) return undefined;
    let vivo = true;
    const pedir = () => connectInstance()
      .then((r) => { if (vivo) { setQr(r); setErro(''); } })
      .catch((e) => vivo && setErro(e.message));
    pedir();
    const id = setInterval(() => { pedir(); verificarAgora(); }, 20000);
    const rapido = setInterval(verificarAgora, 4000);
    return () => { vivo = false; clearInterval(id); clearInterval(rapido); };
  }, [wa]);

  const [confirmando, setConfirmando] = useState(false);
  async function desconectar() {
    if (!pode('whatsapp:desconectar')) { onAviso(semPermissao('whatsapp:desconectar')); return; }
    // Duas etapas, como a confirmação do original: o primeiro toque só pergunta.
    if (!confirmando) { setConfirmando(true); onAviso('A empresa para de receber e enviar mensagens até alguém ler o QR de novo. Toque de novo para confirmar.'); return; }
    setConfirmando(false);
    const ok = await logoutInstance();
    await verificarAgora();
    onAviso(ok ? 'WhatsApp desconectado.' : 'A Evolution não aceitou o logout.');
  }

  const conectado = wa === 'open';
  return (
    <NcModal
      title={conectado ? 'WhatsApp conectado' : 'Conectar o WhatsApp'}
      description={conectado ? `Instância ${evolutionInstancia}. As mensagens entram em Suporte → WhatsApp.` : 'No celular: WhatsApp → Aparelhos conectados → Conectar aparelho, e aponte para o código.'}
      fecharLabel="Fechar"
      acaoLabel={conectado ? (confirmando ? 'Sim, desconectar' : 'Desconectar') : 'Verificar agora'}
      acao={conectado ? desconectar : verificarAgora}
      onClose={onClose}
    >
      <NcKv label="Situação"><SinalWhatsapp /></NcKv>
      {!conectado && wa === 'offline' && <NcKv label="O que fazer">{modoPonte ? 'A ponte está no ar, mas não consegue falar com a Evolution. Veja: docker compose logs wa-bridge (na pasta evolution).' : 'Suba a Evolution: npm run evolution (precisa do Docker aberto).'}</NcKv>}
      {!conectado && wa === 'semponte' && <NcKv label="O que fazer">Suba a ponte: docker compose up -d na pasta evolution (precisa do Docker aberto).</NcKv>}
      {!conectado && wa === 'badkey' && <NcKv label="O que fazer">{modoPonte ? 'A EVOLUTION_APIKEY de evolution/.env não bate com a da Evolution.' : 'A apikey do .env.local não bate com a do evolution/docker-compose.yml.'}</NcKv>}
      {!conectado && erro && <NcKv label="Erro">{erro}</NcKv>}
      {!conectado && qr.base64 && <img className="nc-qr" src={qr.base64.startsWith('data:') ? qr.base64 : `data:image/png;base64,${qr.base64}`} alt="Código QR para conectar o WhatsApp" />}
      {!conectado && qr.code && <NcKv label="Código de pareamento">{qr.code}</NcKv>}
      {!conectado && !qr.base64 && !erro && !['offline', 'badkey', 'off'].includes(wa) && <NcKv label="Código">Gerando o QR…</NcKv>}
    </NcModal>
  );
}

/** Botão do cabeçalho do WhatsApp: abre o modal de conexão. */
export function BotaoConexaoWhatsapp({ onAviso }) {
  const { wa } = useConexoes();
  const [aberto, setAberto] = useState(false);
  if (!evolutionReady) return <SinalWhatsapp />;
  return (
    <>
      <NcButton size="sm" variant="quiet" Icon={wa === 'open' ? Smartphone : QrCode} onClick={() => setAberto(true)}>
        {wa === 'open' ? 'Conectado' : 'Conectar'}
      </NcButton>
      {aberto && <ModalWhatsapp onClose={() => setAberto(false)} onAviso={onAviso} />}
    </>
  );
}

/** Mídia recebida: baixa sob demanda e abre numa aba. */
export function MidiaDaFala({ midia, onAviso }) {
  const [baixando, setBaixando] = useState(false);
  async function abrir() {
    setBaixando(true);
    try {
      const { base64, mimetype } = await fetchMediaBase64(midia.key);
      const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bin], { type: mimetype || midia.mime }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { onAviso(`Não deu para abrir: ${e.message}`); }
    setBaixando(false);
  }
  return (
    <NcButton size="sm" variant="quiet" Icon={FileDown} onClick={abrir} disabled={baixando}>
      {baixando ? 'Baixando…' : `Abrir ${midia.nome || midia.tipo}`}
    </NcButton>
  );
}

/** Anexos de um e-mail, com download pelo bridge. */
export function AnexosDoEmail({ email, onAviso }) {
  if (!email.anexos?.length) return null;
  return (
    <NcKv label="Anexos">
      {email.anexos.map((a) => (
        <NcButton
          key={a.index}
          size="sm"
          variant="quiet"
          Icon={Paperclip}
          onClick={() => downloadAttachment({ uid: email.uid, box: email.box, index: a.index, filename: a.nome }).catch((e) => onAviso(e.message))}
        >
          {a.nome}
        </NcButton>
      ))}
    </NcKv>
  );
}

/** Configurações → Integrações: estado ao vivo das duas pontes. */
export function PainelConexoes({ onAviso }) {
  const { wa, mail, conta, mailSync, waSync, ponte } = useConexoes();
  const [modal, setModal] = useState(false);
  const hora = (t) => (t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'ainda não');
  return (
    <NcSection title="Conexões ao vivo">
      <NcKv label="WhatsApp (Evolution API)">
        <SinalWhatsapp />{' '}
        {evolutionReady
          ? <NcButton size="sm" variant="quiet" Icon={wa === 'open' ? Smartphone : QrCode} onClick={() => setModal(true)}>{wa === 'open' ? 'Ver conexão' : 'Conectar'}</NcButton>
          : 'Preencha VITE_WABRIDGE_URL e VITE_WABRIDGE_TOKEN no .env.local (veja wa-bridge/README.md).'}
      </NcKv>
      {evolutionReady && <NcKv label="Última leitura do WhatsApp">{hora(waSync)} · {modoPonte ? 'pela ponte (wa-bridge)' : `direto na Evolution, instância ${evolutionInstancia}`}</NcKv>}
      {modoPonte && wa === 'semponte' && <NcKv label="O que fazer">Suba a ponte: docker compose up -d na pasta evolution (ou npm start em wa-bridge).</NcKv>}
      {modoPonte && ponte && (
        <NcKv label="Ponte do WhatsApp">
          {[ponte.ponte ? `ponte v${ponte.ponte}` : 'ponte antiga — rode docker compose up -d --build wa-bridge', ponte.versao ? `Evolution ${ponte.versao}` : '', ponte.webhook ? 'recebendo por webhook' : 'webhook ainda não configurado (a ponte tenta a cada 30 s)',
            ponte.plantao?.ativo ? 'plantão ligado' : 'plantão desligado'].filter(Boolean).join(' · ')}
        </NcKv>
      )}
      {!modoPonte && evolutionReady && <NcKv label="Atenção">Modo direto: a chave da Evolution está no navegador e mensagens que chegam com o app fechado há mais de 1 h se perdem. Use a ponte (wa-bridge).</NcKv>}
      <NcKv label="E-mail (email-bridge)">
        <SinalEmail />{' '}
        {mailReady
          ? <NcButton size="sm" variant="quiet" Icon={RefreshCw} onClick={() => verificarAgora().then(() => onAviso('Conexões verificadas.'))}>Verificar agora</NcButton>
          : 'Preencha VITE_MAILBRIDGE_URL e VITE_MAILBRIDGE_TOKEN no .env.local.'}
      </NcKv>
      {mailReady && mail === 'open' && <NcKv label="Caixa">{conta} · última sincronia {hora(mailSync)}</NcKv>}
      {mailReady && mail === 'offline' && <NcKv label="O que fazer">Suba o bridge: npm run bridge (lê email-bridge/.env).</NcKv>}
      {mailReady && mail === 'open' && <NcButton size="sm" variant="quiet" Icon={RefreshCw} onClick={() => sincronizarEmails({ todas: true }).then((n) => onAviso(n ? `${n} e-mail(s) novo(s).` : 'Caixa em dia.'))}>Sincronizar e-mails</NcButton>}
      {modal && <ModalWhatsapp onClose={() => setModal(false)} onAviso={onAviso} />}
      <PainelOrcaone onAviso={onAviso} />
    </NcSection>
  );
}

/** Foto de perfil do contato do WhatsApp (cache + fila da Evolution). */
export function useFotoDoChamado(c, { prioridade = false } = {}) {
  const alvo = c?.canal === 'WhatsApp' && evolutionReady ? destinoWhatsapp(c) : '';
  const [url, setUrl] = useState(() => fotoEmCache(alvo));
  useEffect(() => {
    let vivo = true;
    setUrl(fotoEmCache(alvo));
    if (alvo) fetchProfilePic(alvo, { prioridade }).then((u) => { if (vivo) setUrl(u); });
    return () => { vivo = false; };
  }, [alvo]);
  return url;
}

/** Avatar da conversa: foto do WhatsApp quando houver, senão iniciais. */
export function AvatarDaConversa({ chamado, size = '', online = false }) {
  const foto = useFotoDoChamado(chamado, { prioridade: size !== 'sm' });
  return <NcAvatar iniciais={iniciaisDe(quemNoChamado(chamado))} foto={foto} size={size} online={online} />;
}

export function SinalOrcaone() {
  const { conexao } = useOrcaone();
  const [texto, tom] = ROTULO_OO[conexao] || ROTULO_OO.off;
  return <NcTag tone={tom} dot={conexao === 'open'}>{texto}</NcTag>;
}

/** OrcaOne: login da conta de suporte (a sessão fica só neste navegador). */
function PainelOrcaone({ onAviso }) {
  const { conexao, conta, erro, sync } = useOrcaone();
  const [email, setEmail] = useState(EMAIL_PADRAO_OO);
  const [senha, setSenha] = useState('');
  const [entrando, setEntrando] = useState(false);
  if (!orcaoneReady) {
    return <NcKv label="Chamados do OrcaOne"><SinalOrcaone /> Preencha VITE_ORCAONE_URL e VITE_ORCAONE_ANON_KEY no .env.local.</NcKv>;
  }
  async function entrar() {
    setEntrando(true);
    try { await entrarOrcaone(email.trim(), senha); setSenha(''); onAviso('Conectado ao suporte do OrcaOne.'); } catch (e) { onAviso(e.message); }
    setEntrando(false);
  }
  return (
    <>
      <NcKv label="Chamados do OrcaOne">
        <SinalOrcaone />{' '}
        {conexao === 'open' && (
          <>
            <NcButton size="sm" variant="quiet" Icon={RefreshCw} onClick={() => sincronizarOrcaone().then(async (n) => { const a = await rotinaLenta(); onAviso([n ? `${n} mensagem(ns) nova(s)` : 'Chamados em dia', a ? `${a} ${qtd(a, 'alerta', 'alertas')} de cancelamento viraram tarefa` : ''].filter(Boolean).join(' · ') + '.'); })}>Sincronizar</NcButton>
            <NcButton size="sm" variant="quiet" Icon={LogOut} onClick={() => sairOrcaone().then(() => onAviso('Saiu do OrcaOne.'))}>Sair</NcButton>
          </>
        )}
      </NcKv>
      {conexao === 'open' && <NcKv label="Conta">{conta} · última leitura {sync ? new Date(sync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'ainda não'}</NcKv>}
      {conexao === 'sem-permissao' && <NcKv label="O que fazer">A conta {conta} entrou, mas não tem a área "suporte" no painel de admin do OrcaOne.</NcKv>}
      {erro && conexao !== 'open' && <NcKv label="Detalhe">{erro}</NcKv>}
      {['sem-login', 'sem-permissao', 'offline'].includes(conexao) && (
        <>
          <div className="nc-form-row">
            <NcTexto label="E-mail da conta de suporte do OrcaOne" type="email" value={email} onChange={setEmail} />
            <NcTexto label="Senha" type="password" value={senha} onChange={setSenha} ajuda="Fica só neste navegador (sessão do OrcaOne), nunca no código." />
          </div>
          <NcButton size="sm" Icon={LogIn} onClick={entrar} disabled={entrando || !email || !senha}>{entrando ? 'Entrando…' : 'Entrar no OrcaOne'}</NcButton>
        </>
      )}
    </>
  );
}
