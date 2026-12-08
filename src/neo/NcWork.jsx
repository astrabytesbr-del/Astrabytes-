import React, { useEffect, useRef, useState } from 'react';
import { Search, Inbox, Plus } from 'lucide-react';
import { usePublicarTitulo } from './titulo.jsx';
import { infoCadastroRapido, abrirCadastroRapido } from './cadastroRapido.js';
import { empilharCamada } from './camadas.js';
import { useComposicao, useCamadaVoltar } from './composicao.jsx';
import { useAparenciaOpcional } from './aparencia.jsx';
import { NcMore } from './NcMore.jsx';
import './work.css';

/* =========================================================
   COMPONENTES COMPARTILHADOS DAS TELAS DE TRABALHO
   =========================================================

   Toda tela interna do RainByte se monta com estas peças.
   Nenhuma tela cria painel, aba, campo, lista ou modal próprio —
   é isso que mantém o sistema reconhecível como uma coisa só.

   Ver CLAUDE.md, seção "Estrutura fixa das telas".
   ========================================================= */

/** Palco das telas de trabalho — mesma caixa da grade de cards. */
export function NcStage({ children }) {
  return <section className="work-stage nc-screen">{children}</section>;
}

/**
 * Título da tela: ícone, nome curto e uma linha de objetivo em
 * linguagem humana. O cabeçalho do sistema nunca muda; é aqui que
 * a tela se apresenta.
 */
export function NcScreenTitle({ Icon, tone = 'blue', title, subtitle, children }) {
  /* A tela declara o título uma vez. Onde ele é desenhado é
     decisão da moldura: no palco quando confortável, no cabeçalho
     quando expandido (Fonte 18, seção 103.1). */
  usePublicarTitulo({ Icon, tone, title, subtitle });
  const { expandido } = useAparenciaOpcional();

  if (expandido) return children || null;

  return (
    <div className="nc-title">
      {Icon && (
        <span className={`nc-title-icon nc-icon ${tone}`} aria-hidden="true">
          <Icon strokeWidth={1.7} />
        </span>
      )}
      <div className="nc-title-text">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/** Superfície de porcelana que abriga o conteúdo da tela. */
/* Barra da tela com teto de altura (docs/regra-celular.md).
   Abas, busca, ⋮ e espaçador ficam como filhos diretos; todo o
   resto (etiquetas de estado, chips, seletores, botões) vai para
   UMA linha, `.nc-toolbar-linha`. No desktop essa linha é
   `display: contents` — nada muda. No celular ela vira uma faixa
   que rola de lado, e a barra nunca passa de três linhas, por
   mais filtros que a tela ponha. */
const FIXOS_DA_BARRA = new Set([NcTabs, NcSearch, NcMore, NcSpacer]);
function achatar(no, saida = []) {
  React.Children.forEach(no, (filho) => {
    if (filho === null || filho === undefined || typeof filho === 'boolean') return;
    if (React.isValidElement(filho) && filho.type === React.Fragment) achatar(filho.props.children, saida);
    else saida.push(filho);
  });
  return saida;
}
const TETO_BARRA_CELULAR = 152;   // 3 linhas: abas 38 + busca 44 + filtros 36 + respiros

function NcPanelToolbar({ toolbar }) {
  const ref = useRef(null);
  const itens = achatar(toolbar);
  const fixos = [];
  const linha = [];
  let abas = 0;
  itens.forEach((item, i) => {
    const el = React.isValidElement(item) ? React.cloneElement(item, { key: item.key ?? `b${i}` }) : item;
    /* Só o PRIMEIRO grupo de abas fica fixo; um segundo (ex.: tipo de
       item no Backlog) é filtro e vai para a linha que rola. */
    const ehAbas = React.isValidElement(item) && item.type === NcTabs;
    const fixo = React.isValidElement(item) && FIXOS_DA_BARRA.has(item.type) && !(ehAbas && abas > 0);
    if (ehAbas) abas += 1;
    (fixo ? fixos : linha).push(el);
  });

  /* Em desenvolvimento, avisa quem fizer uma barra passar do teto no celular. */
  useEffect(() => {
    if (!import.meta.env.DEV || !ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const obs = new ResizeObserver(() => {
      const el = ref.current;
      if (el?.closest('.app-shell.estreita') && el.offsetHeight > TETO_BARRA_CELULAR) {
        console.warn(`[regra-celular] barra da tela com ${el.offsetHeight}px (teto ${TETO_BARRA_CELULAR}px).`, el);
      }
    });
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);

  return (
    <div className="nc-panel-toolbar" ref={ref}>
      {fixos}
      {linha.length > 0 && <div className="nc-toolbar-linha">{linha}</div>}
    </div>
  );
}

export function NcPanel({ toolbar, children, flush = false }) {
  return (
    <div className="nc-panel">
      {toolbar && <NcPanelToolbar toolbar={toolbar} />}
      <div className={flush ? 'nc-panel-body flush' : 'nc-panel-body'}>{children}</div>
    </div>
  );
}

/** Duas colunas: lista à esquerda, detalhe à direita.
 *
 *  No celular (composição estreita) as duas colunas viram duas
 *  páginas: tocar num item da lista empurra o detalhe; Voltar
 *  (cabeçalho, botão do Android ou gesto) traz a lista de volta.
 *  Nenhuma tela precisa saber disso. Com link direto para um
 *  registro (#/clientes/cl1), já abre no detalhe. */
export function NcSplit({ children, wide = false }) {
  const { estreita } = useComposicao();
  const [detalhe, setDetalhe] = useState(() => {
    const partes = window.location.hash.replace(/^#\/?/, '').split('/');
    return Boolean(partes[1] && !['novo', 'nova'].includes(partes[1]));
  });
  useCamadaVoltar(estreita && detalhe, () => setDetalhe(false));

  /* Toque numa linha/cartão da lista abre o detalhe. Botões e
     campos dentro da lista (filtros, ações) não contam. */
  function aoTocarLista(e) {
    if (!estreita) return;
    const alvo = e.target.closest('.nc-row, .nc-card, .nc-lcard');
    if (!alvo || alvo.classList.contains('statica')) return;
    if (e.target.closest('input, select, textarea, a, .nc-chip') && !e.target.closest('.nc-row')) return;
    setDetalhe(true);
  }

  const classe = `nc-split${wide ? ' wide' : ''}${estreita ? (detalhe ? ' ver-detalhe' : ' ver-lista') : ''}`;
  const filhos = React.Children.toArray(children);
  return (
    <div className={classe}>
      {filhos[0] && React.cloneElement(filhos[0], { onClickCapture: aoTocarLista })}
      {filhos.slice(1)}
    </div>
  );
}

/** Abas — onde a complexidade documentada fica guardada. */
export function NcTabs({ tabs, active, onChange, label = 'Seções da tela' }) {
  return (
    <div className="nc-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          className="nc-tab"
          onClick={() => onChange(t.id)}
        >
          {t.Icon && <t.Icon strokeWidth={1.7} />}
          {t.label}
          {t.contagem > 0 && <span className="nc-tab-contagem" aria-label={`${t.contagem} na fila`}>{t.contagem}</span>}
        </button>
      ))}
    </div>
  );
}

/** Campo de busca — grande, acolhedor, com texto de ajuda. */
export function NcSearch({ value, onChange, placeholder = 'Buscar', label }) {
  return (
    <label className="nc-field grow">
      <Search strokeWidth={1.7} aria-hidden="true" />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label || placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Campo de texto genérico com rótulo. */
export function NcInput({ label, value, onChange, type = 'text', placeholder, autoFocus }) {
  return (
    <div>
      {label && <span className="nc-label">{label}</span>}
      <label className="nc-field block">
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}

/** Botão "+" do cadastro rápido (regra em cadastroRapido.js). */
export function NcBotaoNovo({ entidade, onCriado, termo }) {
  const info = infoCadastroRapido(entidade);
  if (!info) return null;
  return (
    <button
      type="button"
      className={`nc-btn icon nc-botao-novo${info.pode ? '' : ' sem-permissao'}`}
      aria-label={`Cadastrar ${info.rotulo}`}
      title={info.pode ? `Cadastrar ${info.rotulo}` : info.motivo}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => abrirCadastroRapido(entidade, onCriado, { termo })}
    >
      <Plus strokeWidth={2} />
    </button>
  );
}

/** Seletor com rótulo. Com `novo` (ou opções marcadas por comNovo)
    ganha o "+" de cadastro rápido ao lado. `novo={false}` desliga.
    `onNovo(valor)`: o que fazer com o item criado (padrão: onChange). */
export function NcSelect({ label, value, onChange, options, compacto = false, novo, onNovo }) {
  /* `compacto`: dentro da barra de ferramentas o rótulo visível
     desalinha a linha. O nome continua no aria-label. Filtro de
     barra não ganha o "+" da marca da lista — só com `novo` explícito. */
  const entidade = novo === false ? null : (typeof novo === 'string' ? novo : (compacto ? null : options?.novo || null));
  const campo = (
    <label className="nc-field block">
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
        ))}
      </select>
    </label>
  );
  return (
    <div>
      {label && !compacto && <span className="nc-label">{label}</span>}
      {entidade && infoCadastroRapido(entidade)
        ? <div className="nc-com-novo">{campo}<NcBotaoNovo entidade={entidade} onCriado={(v) => (onNovo || onChange)(v)} /></div>
        : campo}
    </div>
  );
}

/** Botão — `solid` só para a ação principal de um modal. */
export function NcButton({ children, Icon, variant = '', size = '', ...rest }) {
  return (
    <button type="button" className={`nc-btn ${variant} ${size}`.trim()} {...rest}>
      {Icon && <Icon strokeWidth={1.8} />}
      {children}
    </button>
  );
}

/** Chip de filtro — controle secundário, discreto por definição. */
export function NcChip({ children, Icon, active = false, onClick }) {
  return (
    <button type="button" className="nc-chip" aria-pressed={active} onClick={onClick}>
      {Icon && <Icon strokeWidth={1.8} />}
      {children}
    </button>
  );
}

/** Etiqueta de estado — nunca depende só de cor (guia, seção 24). */
export function NcTag({ children, tone = '', dot = false }) {
  return (
    <span className={`nc-tag ${tone}`.trim()}>
      {dot && <i aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Métrica — no máximo quatro por tela. */
export function NcMetric({ label, value, hint, tone = '' }) {
  return (
    <div className={`nc-metric ${tone}`.trim()}>
      <small>{label}</small>
      <strong>{value}</strong>
      {hint && <span>{hint}</span>}
    </div>
  );
}

export function NcMetrics({ children }) {
  return <div className="nc-metrics">{children}</div>;
}

/** Linha de lista — poucas colunas e uma ação direta. */
export function NcRow({ children, onClick, selected, statica = false, ...rest }) {
  const classe = `nc-row${statica ? ' static' : ''}`;
  if (statica && !onClick) {
    return <div className={classe} {...rest}>{children}</div>;
  }
  return (
    <button type="button" className={classe} aria-selected={selected} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}

export function NcList({ children }) {
  return <div className="nc-list">{children}</div>;
}

/** Avatar por iniciais — sem foto, sem mistura de estilos. */
export function NcAvatar({ iniciais, online = false, size = '', foto = '' }) {
  /* Foto quando houver; se não carregar (expirou, privada), volta às iniciais. */
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [foto]);
  return (
    <span className={`nc-avatar ${size} ${online ? 'online' : ''} ${foto && !falhou ? 'com-foto' : ''}`.replace(/\s+/g, ' ').trim()}>
      {foto && !falhou
        ? <img src={foto} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFalhou(true)} />
        : iniciais}
    </span>
  );
}

export function NcAvatars({ ids = [], resolve }) {
  return (
    <span className="nc-avatars">
      {ids.slice(0, 4).map((id) => (
        <NcAvatar key={id} iniciais={resolve(id)} size="sm" />
      ))}
      {ids.length > 4 && <NcAvatar iniciais={`+${ids.length - 4}`} size="sm" />}
    </span>
  );
}

/** Indicador de progresso. */
export function NcProgress({ value = 0, tone = '' }) {
  return (
    <div className={`nc-progress ${tone}`.trim()} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/** Estado vazio — nunca uma tela em branco sem explicação. */
export function NcEmpty({ Icon = Inbox, title, children }) {
  return (
    <div className="nc-empty">
      <Icon strokeWidth={1.4} aria-hidden="true" />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

/** Seção com título curto dentro do painel. */
export function NcSection({ title, children }) {
  return (
    <section className="nc-section">
      {title && <h3>{title}</h3>}
      {children}
    </section>
  );
}

/** Par rótulo/valor — o jeito de mostrar detalhe sem virar tabela densa. */
export function NcKv({ label, children }) {
  return (
    <div className="nc-kv">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

/**
 * Modal — uma pergunta, uma ação principal, uma saída segura.
 * Esc fecha, o foco fica preso dentro e volta ao fechar.
 */
/* `amplo`: modal de LEITURA de conteúdo grande (prévia de relatório,
   tabela, documento). Ocupa quase a tela toda no computador e vira
   folha de altura cheia no celular; o corpo rola por dentro e os
   botões ficam sempre à vista (docs/regra-modais.md, seção "Amplo"). */
export function NcModal({ title, description, children, onClose, acao, acaoLabel, acaoDisabled, fecharLabel = 'Cancelar', amplo = false }) {
  const ref = useRef(null);
  // No celular o modal vira folha de baixo; o Voltar do sistema fecha.
  const { compacta } = useComposicao();
  useCamadaVoltar(compacta, onClose);
  const anterior = useRef(null);
  /* onClose costuma vir como função nova a cada render (arrow na tela).
     Se ele fosse dependência do efeito, cada letra digitada rodaria a
     limpeza — que devolve o foco para fora do modal — e o campo
     "travava" depois do primeiro caractere. Guardamos a versão mais
     recente numa ref e o efeito roda só ao abrir e ao fechar. */
  const fecharRef = useRef(onClose);
  fecharRef.current = onClose;

  useEffect(() => {
    anterior.current = document.activeElement;
    /* Pilha de camadas: com modal sobre modal, só o de cima responde
       ao Esc e prende o Tab (ver camadas.js). */
    const tirar = empilharCamada({
      aoEsc: () => fecharRef.current?.(),
      aoTab: (e) => {
        if (!ref.current) return;
        const focaveis = ref.current.querySelectorAll('button, input, select, textarea, [href]');
        if (!focaveis.length) return;
        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      },
    });
    return () => {
      tirar();
      anterior.current?.focus?.();
    };
  }, []);

  return (
    <div className="nc-overlay" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={amplo ? 'nc-dialog amplo' : 'nc-dialog'} ref={ref}>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
        <div className="nc-dialog-corpo">{children}</div>
        <div className="nc-dialog-actions">
          <NcButton variant="quiet" onClick={onClose}>{fecharLabel}</NcButton>
          {acao && (
            <NcButton variant="solid" onClick={acao} disabled={acaoDisabled} autoFocus>
              {acaoLabel}
            </NcButton>
          )}
        </div>
      </div>
    </div>
  );
}

export function NcSpacer() {
  return <span className="nc-spacer" />;
}
