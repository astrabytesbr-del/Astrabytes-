import React, { useMemo, useState } from 'react';
import { Save, RotateCcw, Tags, Clock3, ArrowRight } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSection, NcKv, NcButton, NcTag, NcDock, NcSelect,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcSwitch } from '../../neo/NcFields.jsx';
import { useSettings, useCollection } from '../../dados/store.js';
import { SECOES_CONFIG, PERMISSAO_SECAO, PADROES_CONFIG } from '../../dados/configSchema.js';
import { euPosso } from './Usuarios.jsx';
import CadastroSelect from './CadastroSelect.jsx';
import { PainelConexoes } from '../../integracoes/Conexoes.jsx';
import { PainelCelular } from '../../integracoes/Celular.jsx';

/* =========================================================
   SEÇÃO DE CONFIGURAÇÃO — o <SettingsSection> do RainByte
   =========================================================
   Uma tela genérica, desenhada pelo esquema (configSchema.js):
   blocos com campos tipados. Nada é salvo campo a campo — a
   pessoa mexe, revisa e salva no dock (a única ação da tela).
   "Cadastro" leva para a lista mestra; "futuro" explica o que
   depende do servidor, sem fingir que funciona.
   ========================================================= */

/** Pode salvar a seção? (RBAC por seção — ARQUITETURA-CONFIG). */
export function possoEditarSecao(secao) {
  return (PERMISSAO_SECAO[secao] || ['config:editar']).some((p) => euPosso(p));
}

function Campo({ c, valor, muda, cadastros, onIr, onAviso }) {
  switch (c.t) {
    case 'switch':
      return <NcSwitch label={c.l} descricao={c.ajuda} checked={!!valor} onChange={muda} />;
    case 'numero':
      return <NcTexto label={c.l} ajuda={c.ajuda} value={valor ?? ''} onChange={muda} inputMode="numeric" />;
    case 'texto':
      return <NcTexto label={c.l} ajuda={c.ajuda} value={valor ?? ''} onChange={muda} />;
    case 'longo':
      return <NcTextoLongo label={c.l} ajuda={c.ajuda} value={valor ?? ''} onChange={muda} />;
    case 'select':
      return <NcSelect label={c.l} value={valor} onChange={muda} options={c.opcoes} />;
    case 'cadastro': {
      const itens = cadastros.filter((x) => x.tipo === c.tipo);
      // `escolher`: o ManagedSelect do original — guarda um item da
      // lista (ex.: conta bancária padrão) e leva à gestão da lista.
      // Digitar um nome que não existe cadastra na hora (ManagedSelect).
      if (c.escolher) {
        return (
          <div>
            <CadastroSelect tipo={c.tipo} label={c.l} value={valor ?? ''} onChange={muda} ajuda={c.ajuda} onAviso={onAviso} />
            <NcButton size="sm" variant="quiet" Icon={Tags} onClick={() => onIr(`cadastros/${c.tipo}`)}>
              {itens.length} itens — gerenciar a lista
            </NcButton>
          </div>
        );
      }
      return (
        <NcKv label={c.l}>
          <NcButton size="sm" variant="quiet" Icon={Tags} onClick={() => onIr(`cadastros/${c.tipo}`)}>
            {itens.length} itens — gerenciar
          </NcButton>
        </NcKv>
      );
    }
    case 'atalho':
      return (
        <NcKv label={c.l}>
          <NcButton size="sm" variant="quiet" Icon={ArrowRight} onClick={() => onIr(c.rota)}>{c.rotulo}</NcButton>
          {c.ajuda ? ` ${c.ajuda}` : ''}
        </NcKv>
      );
    default:
      return (
        <NcKv label={c.l}>
          <NcTag tone="gray">Depende do servidor</NcTag> {c.ajuda}
        </NcKv>
      );
  }
}

/* Campos curtos (número, texto, seleção) vão dois a dois. */
const CURTO = new Set(['numero', 'texto', 'select']);
function emLinhas(campos) {
  const out = [];
  let par = null;
  campos.forEach((c) => {
    if (CURTO.has(c.t)) {
      if (par) { out.push([par, c]); par = null; } else par = c;
    } else {
      if (par) { out.push([par]); par = null; }
      out.push([c]);
    }
  });
  if (par) out.push([par]);
  return out;
}

export default function ConfigSecao({ nav, onAviso, onIr, canal, secao }) {
  const esquema = SECOES_CONFIG[secao];
  const [cfg, salvarCfg] = useSettings();
  const cadastros = useCollection('cadastros');
  // Chave nova no esquema (ex.: um evento a mais) ainda não está no
  // que foi salvo antes: vale o padrão até alguém mudar.
  const salvo = { ...(PADROES_CONFIG[secao] || {}), ...(cfg[secao] || {}) };
  const [rascunho, setRascunho] = useState(() => ({ ...salvo }));

  const campos = useMemo(() => esquema.blocos.flatMap((b) => b.campos).filter((c) => c.def !== undefined), [esquema]);
  const mudou = campos.some((c) => String(rascunho[c.k] ?? '') !== String(salvo[c.k] ?? ''));

  function salvar() {
    // RBAC: no original, settings_write exige config:editar; algumas
    // seções têm dono próprio (PERMISSAO_SECAO).
    if (!possoEditarSecao(secao)) { onAviso('Seu papel não pode mudar esta seção. Peça a quem administra.'); return; }
    const pronto = {};
    campos.forEach((c) => { pronto[c.k] = c.t === 'numero' ? Number(String(rascunho[c.k]).replace(',', '.')) || 0 : rascunho[c.k]; });
    salvarCfg(secao, pronto);
    onAviso('Configurações salvas. Já valem para todo mundo.');
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title={esquema.titulo} subtitle={esquema.objetivo} />
        <NcPanel>
          {esquema.blocos.map((b) => (b.componente === 'conexoes' ? <PainelConexoes key={b.titulo} onAviso={onAviso} /> : b.componente === 'celular' ? <PainelCelular key={b.titulo} onAviso={onAviso} /> : (
            <NcSection key={b.titulo} title={b.titulo}>
              {emLinhas(b.campos).map((linha) => {
                const campos = linha.map((c) => (
                  <Campo
                    key={c.k}
                    c={c}
                    valor={rascunho[c.k]}
                    muda={(v) => setRascunho((r) => ({ ...r, [c.k]: v }))}
                    cadastros={cadastros}
                    onIr={onIr}
                    onAviso={onAviso}
                  />
                ));
                return linha.length === 2 ? <div className="nc-form-row" key={linha[0].k}>{campos}</div> : campos;
              })}
            </NcSection>
          )))}
          {mudou && (
            <NcButton size="sm" variant="quiet" Icon={RotateCcw} onClick={() => setRascunho({ ...salvo })}>Desfazer o que não foi salvo</NcButton>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: canal.Icon, title: esquema.titulo, subtitle: !possoEditarSecao(secao) ? 'só leitura para o seu papel' : mudou ? 'há mudanças não salvas' : 'tudo salvo' }}
        action={{ Icon: mudou ? Save : Clock3, title: 'Salvar alterações', subtitle: mudou ? 'Valem para todo mundo' : 'Nada mudou ainda', onClick: mudou ? salvar : () => onAviso('Nada mudou ainda.') }}
      />
    </>
  );
}

/** Uma tela por seção do esquema — a rota escolhe a seção. */
export const telaDaSecao = (secao) => function TelaSecao(props) {
  return <ConfigSecao {...props} secao={secao} />;
};
