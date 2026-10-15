import React, { useEffect, useState } from 'react';
import { BellRing, Smartphone, Send, RefreshCw } from 'lucide-react';
import { NcSection, NcKv, NcButton, NcTag, NcNote, NcList, NcRow, NcEmpty } from '../neo';
import { NcSwitch } from '../neo/NcFields.jsx';
import { nomeColaborador } from '../dados/store.js';
import { modoPonte } from './evolution.js';
import {
  noApp, plataforma, useCelular, CATEGORIAS_PUSH, preferenciasPush, salvarPreferenciasPush,
  pedirPermissaoPush, testarPush, aparelhosDaPonte,
} from './celular.js';

const ROTULO_PERMISSAO = {
  granted: ['Liberadas', 'green'], denied: ['Bloqueadas no celular', 'coral'], prompt: ['Ainda não pedidas', 'orange'],
  'prompt-with-rationale': ['Ainda não pedidas', 'orange'], verificando: ['Verificando…', 'gray'], web: ['—', 'gray'],
};
const quando = (t) => (t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca');

/** Configurações → Notificações: o push do app do celular. */
export function PainelCelular({ onAviso }) {
  const cel = useCelular();
  const [prefs, setPrefs] = useState(preferenciasPush);
  const [aparelhos, setAparelhos] = useState(null);
  const carregar = () => (modoPonte ? aparelhosDaPonte().then(setAparelhos).catch(() => setAparelhos({ erro: true })) : null);
  useEffect(() => { carregar(); }, [cel.registrado]); // eslint-disable-line react-hooks/exhaustive-deps

  async function mudarCategoria(id, ligado) {
    setPrefs(await salvarPreferenciasPush({ categorias: { ...prefs.categorias, [id]: ligado } }));
  }

  const [rotulo, tom] = ROTULO_PERMISSAO[cel.permissao] || ROTULO_PERMISSAO.verificando;
  const servidor = aparelhos && !aparelhos.erro
    ? [aparelhos.fcm ? 'Android pronto' : 'Android sem Firebase', aparelhos.apns ? 'iPhone pronto' : 'iPhone sem chave da Apple'].join(' · ')
    : aparelhos?.erro ? 'a ponte não respondeu' : '…';

  return (
    <NcSection title="Notificações no celular (app)">
      {!modoPonte && <NcNote>O push passa pela ponte do WhatsApp (wa-bridge). Configure VITE_WABRIDGE_URL para ligar.</NcNote>}
      {modoPonte && <NcKv label="Servidor de push">{servidor}</NcKv>}

      {noApp ? (
        <>
          <NcKv label={`Neste ${plataforma === 'ios' ? 'iPhone' : 'Android'}`}>
            <NcTag tone={tom} dot={cel.permissao === 'granted'}>{rotulo}</NcTag>{' '}
            {cel.permissao !== 'granted' && cel.permissao !== 'denied' && (
              <NcButton size="sm" Icon={BellRing} onClick={() => pedirPermissaoPush().then((p) => onAviso(p === 'granted' ? 'Notificações liberadas.' : 'Sem permissão — dá para liberar nos ajustes do celular.'))}>Ativar notificações</NcButton>
            )}
            {cel.registrado && <NcButton size="sm" variant="quiet" Icon={Send} onClick={() => testarPush().then(() => onAviso('Teste enviado — feche o app para ver chegar.')).catch((e) => onAviso(`O teste não saiu: ${e.message}`))}>Enviar teste</NcButton>}
          </NcKv>
          {cel.permissao === 'denied' && <NcNote>As notificações estão bloqueadas nos ajustes do celular: Ajustes → Apps → AstraBytes → Notificações.</NcNote>}
          {cel.erro && <NcNote>{cel.erro}</NcNote>}
          <NcSwitch
            label="Mostrar o texto da mensagem na notificação"
            descricao="Desligado, aparece só &quot;Nova mensagem no WhatsApp&quot; — nada do conteúdo do cliente na tela bloqueada."
            checked={prefs.mostrarTexto}
            onChange={async (v) => setPrefs(await salvarPreferenciasPush({ mostrarTexto: !!v }))}
          />
          {CATEGORIAS_PUSH.map((c) => (
            <NcSwitch key={c.id} label={c.nome} descricao={c.ajuda} checked={prefs.categorias[c.id] !== false} onChange={(v) => mudarCategoria(c.id, !!v)} />
          ))}
        </>
      ) : (
        <NcNote>
          <Smartphone strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /> Instale o app AstraBytes no celular (Android ou iPhone) e entre com o seu usuário:
          as notificações de WhatsApp, e-mail, conversas e chat chegam mesmo com o app fechado. Quem está com o app aberto na tela recebe o aviso dentro do app.
        </NcNote>
      )}

      {modoPonte && aparelhos?.aparelhos && (
        aparelhos.aparelhos.length === 0 ? <NcEmpty Icon={Smartphone} title="Nenhum celular cadastrado ainda" /> : (
          <NcList>
            {aparelhos.aparelhos.map((a) => (
              <NcRow key={a.id} statica>
                <span className="nc-row-lead"><Smartphone strokeWidth={1.8} aria-hidden="true" className="nc-icon" /></span>
                <span className="nc-row-main">
                  <strong>{a.nome || (a.plataforma === 'ios' ? 'iPhone' : 'Android')}</strong>
                  <small>{[a.colaborador_id ? nomeColaborador(a.colaborador_id) : 'sem usuário', `último push ${quando(a.ultimoPush)}`].join(' · ')}</small>
                </span>
                <span className="nc-row-side"><NcTag tone={a.ativo ? 'green' : 'gray'} dot={a.ativo}>{a.ativo ? 'App aberto' : 'Recebe push'}</NcTag></span>
              </NcRow>
            ))}
          </NcList>
        )
      )}
      {modoPonte && aparelhos?.recentes?.length > 0 && (
        <NcKv label="Últimos envios">
          {aparelhos.recentes.slice(0, 5).map((r) => <div key={`${r.em}${r.aparelho}`}>{`${quando(r.em)} · ${r.aparelho} · ${r.titulo}${r.ok ? '' : ` — não saiu: ${r.motivo}`}`}</div>)}
        </NcKv>
      )}
      {modoPonte && <div className="nc-chips"><NcButton size="sm" variant="quiet" Icon={RefreshCw} onClick={carregar}>Atualizar lista</NcButton></div>}
    </NcSection>
  );
}
