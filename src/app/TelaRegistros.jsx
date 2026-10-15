import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2, Plus, Inbox, Download } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcTabs, NcSearch, NcChip, NcSpacer, NcButton,
  NcMetrics, NcMetric, NcList, NcRow, NcAvatar, NcTag, NcKv, NcEmpty, NcSection,
  NcDock, NcModal, NcSelect,
} from '../neo';
import {
  NcTexto, NcTextoLongo, NcData, NcHora, NcDinheiro, NcSegmentado, NcSwitch, NcCheckbox,
  NcEmail, NcTelefone,
} from '../neo/NcFields.jsx';
import { lerDecimal, formatarDecimal } from '../neo/mascaras.js';
import { comNovo } from '../neo/cadastroRapido.js';
import { useCollection, useDependencias, store } from '../dados/store.js';
import { hojeBR } from '../dados/datas.js';
import { baixarCsv } from './exportar.js';
import CadastroSelect from '../telas/sistema/CadastroSelect.jsx';

/* =========================================================
   TELA DE REGISTROS — o "CrudListView" do RainByte, em Neo
   =========================================================

   Metade das abas dos hubs do RainByte é a mesma coisa: uma
   coleção, uma lista com busca e filtros, uma ficha, um
   formulário e, às vezes, um fluxo de aprovação. Em vez de
   trinta telas parecidas-mas-diferentes (o dano mais caro do
   Neo Classic), existe esta peça única, e cada tela só declara
   O QUE aparece:

     colecao · objetivo · busca · abas · chips · metricas
     linha · detalhe · extra · campos · form · acoes · dock

   Toda medida, cor e sombra continua vindo de `neo/`. Esta
   peça só monta NcStage → NcPanel → NcSplit/NcList → NcDock.
   ========================================================= */

const sempre = () => true;

/* Exportar a lista como está na tela. Duas formas de declarar:
     exportar: (lista, ctx) => { ... }              — a tela cuida de tudo
     exportar: { arquivo, colunas, pode?(ctx) }     — CSV padrão; o nome
       do arquivo ganha a data de hoje ("faturas-08-10-2026.csv"). */
function exportarLista(exp, lista, ctx, nomePlural) {
  if (typeof exp === 'function') { exp(lista, ctx); return; }
  if (exp.pode && !exp.pode(ctx)) { ctx.onAviso('Seu papel não exporta esta lista. Peça a um administrador.'); return; }
  const base = String(exp.arquivo || 'lista').replace(/\.csv$/i, '');
  baixarCsv(`${base}-${hojeBR().replace(/\//g, '-')}.csv`, exp.colunas, lista);
  ctx.onAviso(`${lista.length} ${lista.length === 1 ? 'registro exportado' : `${nomePlural || 'registros'} exportados`}. Abre direto no Excel.`);
}

function valorInicial(campo, registro) {
  const v = registro?.[campo.k];
  if (campo.t === 'dinheiro') return v == null || v === '' ? '' : formatarDecimal(v);
  if (campo.t === 'numero') return v == null ? '' : String(v);
  if (campo.t === 'checks') return Array.isArray(v) ? v : [];
  if (campo.t === 'switch') return !!v;
  return v ?? '';
}

function valorFinal(campo, bruto) {
  if (campo.t === 'dinheiro') return lerDecimal(bruto) || 0;
  if (campo.t === 'numero') return bruto === '' ? null : Number(String(bruto).replace(',', '.'));
  if (typeof bruto === 'string') return bruto.trim();
  return bruto;
}

function opcoesDe(campo, form) {
  const o = typeof campo.opcoes === 'function' ? campo.opcoes(form) : (campo.opcoes || []);
  const lista = o.map((x) => (typeof x === 'string' ? { value: x, label: x } : x));
  // O map perde a marca do cadastro rápido (comNovo): repassa.
  return o.novo ? comNovo(lista, o.novo) : lista;
}

/** Um campo do formulário, escolhido pelo tipo declarado. */
function Campo({ campo, form, muda, erro }) {
  const v = form[campo.k];
  const on = (x) => muda(campo.k, x);
  const comum = { label: campo.l, ajuda: campo.ajuda, opcional: !campo.obrigatorio, erro };
  switch (campo.t) {
    case 'longo': return <NcTextoLongo {...comum} value={v} onChange={on} placeholder={campo.placeholder} />;
    case 'data': return <NcData {...comum} value={v} onChange={on} />;
    case 'hora': return <NcHora {...comum} value={v} onChange={on} />;
    case 'dinheiro': return <NcDinheiro {...comum} value={v} onChange={on} />;
    case 'email': return <NcEmail {...comum} value={v} onChange={on} />;
    case 'telefone': return <NcTelefone {...comum} value={v} onChange={on} />;
    case 'numero': return <NcTexto {...comum} value={v} onChange={on} inputMode="decimal" sufixo={campo.sufixo} />;
    case 'cadastro':
      return <CadastroSelect tipo={campo.tipo} label={campo.l} value={v} onChange={on} opcional={!campo.obrigatorio} ajuda={campo.ajuda} erro={erro} padrao={campo.padrao} />;
    case 'select':
      return <NcSelect label={campo.l} value={v} onChange={on} options={opcoesDe(campo, form)} novo={campo.novo} />;
    case 'segmentado':
      return <NcSegmentado label={campo.l} value={v} onChange={on} options={opcoesDe(campo, form)} ajuda={campo.ajuda} />;
    case 'switch': return <NcSwitch label={campo.l} descricao={campo.ajuda} checked={!!v} onChange={on} />;
    case 'checks':
      return (
        <div>
          <span className="nc-label">{campo.l}</span>
          <div className="nc-opcoes">
            {opcoesDe(campo, form).map((o) => (
              <NcCheckbox
                key={o.value}
                label={o.label}
                checked={(v || []).includes(o.value)}
                onChange={(marcado) => on(marcado ? [...(v || []), o.value] : (v || []).filter((x) => x !== o.value))}
              />
            ))}
          </div>
        </div>
      );
    default:
      return <NcTexto {...comum} value={v} onChange={on} placeholder={campo.placeholder} autoFocus={campo.foco} />;
  }
}

/** Agrupa campos `meia` dois a dois numa linha do formulário. */
function linhasDoFormulario(campos) {
  const linhas = [];
  let par = null;
  campos.forEach((c) => {
    if (c.meia) {
      if (par) { linhas.push([par, c]); par = null; } else par = c;
    } else {
      if (par) { linhas.push([par]); par = null; }
      linhas.push([c]);
    }
  });
  if (par) linhas.push([par]);
  return linhas;
}

function Lead({ lead }) {
  if (!lead) return null;
  if (lead.iniciais) return <span className="nc-row-lead"><NcAvatar iniciais={lead.iniciais} online={lead.online} size="sm" /></span>;
  if (lead.time) return <span className="nc-row-time">{lead.time}</span>;
  const I = lead.Icon;
  return <span className="nc-row-lead"><I strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${lead.tone || 'gray'}`} /></span>;
}

function Tags({ tags = [] }) {
  return tags.filter(Boolean).map((t) => (
    <NcTag key={t.texto} tone={t.tone} dot={t.dot}>{t.texto}</NcTag>
  ));
}

function Corpo({ cfg, canal, nav, onAviso, onIr, param, secoes, secao, onSecao, secoesComo }) {
  const todos = useCollection(cfg.colecao);
  // Coleções lidas por linha/detalhe/extra (ex.: tarefas de uma sprint).
  useDependencias(cfg.depende || ['tarefas', 'colaboradores', 'clientes', 'projetos', 'settings']);
  const [termo, setTermo] = useState('');
  const [aba, setAba] = useState(cfg.abas?.[0]?.id || null);
  const [chip, setChip] = useState(cfg.chipInicial || null);
  const novoNaRota = param === 'novo' || param === 'nova';
  const [selecionado, setSelecionado] = useState(novoNaRota ? null : (param || null));
  const [aberto, setAberto] = useState(cfg.layout === 'lista' && param && !novoNaRota ? param : null);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState({});
  const [tentou, setTentou] = useState(false);
  const [apagar, setApagar] = useState(null);

  const ctx = { onAviso, onIr, store, todos, selecionar: setSelecionado };

  const visiveis = useMemo(() => {
    const t = termo.trim().toLowerCase();
    const filtroAba = cfg.abas?.find((a) => a.id === aba)?.filtro || sempre;
    const filtroChip = cfg.chips?.find((c) => c.id === chip)?.filtro || sempre;
    const filtroBase = cfg.base || sempre;
    const lista = todos.filter((r) => filtroBase(r) && filtroAba(r) && filtroChip(r)
      && (!t || (cfg.busca ? cfg.busca(r) : JSON.stringify(r)).toLowerCase().includes(t)));
    return cfg.ordenar ? [...lista].sort(cfg.ordenar) : lista;
  }, [todos, termo, aba, chip, cfg]);

  const split = cfg.layout !== 'lista';
  const atual = todos.find((r) => r.id === (split ? selecionado : aberto))
    || (split && !selecionado ? visiveis[0] : null) || null;

  const campos = (typeof cfg.campos === 'function' ? cfg.campos(form) : (cfg.campos || []))
    .filter((c) => !c.quando || c.quando(form));
  const erros = {};
  if (tentou) {
    campos.forEach((c) => {
      const v = form[c.k];
      if (c.obrigatorio && (v === '' || v == null || (Array.isArray(v) && !v.length))) erros[c.k] = c.erro || 'Preencha este campo.';
    });
    Object.assign(erros, cfg.form?.validar?.(form) || {});
  }
  const temErro = Object.values(erros).some(Boolean);

  function abrirNovo() {
    const base = cfg.form?.padrao?.() || {};
    const lista = typeof cfg.campos === 'function' ? cfg.campos(base) : cfg.campos;
    setForm({ ...base, ...Object.fromEntries(lista.map((c) => [c.k, valorInicial(c, base)])) });
    setTentou(false);
    setEditando('novo');
  }

  function abrirEdicao(r) {
    const lista = typeof cfg.campos === 'function' ? cfg.campos(r) : cfg.campos;
    setForm({ ...r, ...Object.fromEntries(lista.map((c) => [c.k, valorInicial(c, r)])) });
    setTentou(false);
    setEditando(r.id);
    setAberto(null);
  }

  function salvar() {
    setTentou(true);
    const errosAgora = {};
    campos.forEach((c) => {
      const v = form[c.k];
      if (c.obrigatorio && (v === '' || v == null || (Array.isArray(v) && !v.length))) errosAgora[c.k] = true;
    });
    Object.assign(errosAgora, cfg.form?.validar?.(form) || {});
    if (Object.values(errosAgora).some(Boolean)) { onAviso('Confira os campos marcados.'); return; }
    const novo = editando === 'novo';
    const original = novo ? null : todos.find((r) => r.id === editando);
    let dados = { ...form };
    campos.forEach((c) => { dados[c.k] = valorFinal(c, form[c.k]); });
    if (cfg.form?.preparar) dados = cfg.form.preparar(dados, original);
    if (novo) {
      const criado = store.insert(cfg.colecao, { ...(cfg.form?.padrao?.() || {}), ...dados });
      cfg.form?.aoCriar?.(criado, ctx);
      setSelecionado(criado.id);
      onAviso(cfg.form?.avisoCriado?.(criado) || 'Pronto, registrado.');
    } else {
      const salvo = store.update(cfg.colecao, editando, dados);
      cfg.form?.aoEditar?.(salvo, original, ctx);
      onAviso('Alterações salvas.');
    }
    setEditando(null);
  }

  // #/tela/novo abre o formulário direto (atalho do dock da casa).
  useEffect(() => {
    if (novoNaRota && cfg.campos && (!cfg.podeCriar || cfg.podeCriar())) abrirNovo();
    else if (param) { const r = todos.find((x) => x.id === param); if (r) cfg.aoAbrir?.(r, ctx); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const metricas = cfg.metricas ? cfg.metricas(todos, visiveis).slice(0, 4) : null;
  const acoesDe = (r) => (r && cfg.acoes ? cfg.acoes(r, ctx).filter(Boolean) : []);
  const podeEditar = (r) => cfg.campos && (cfg.podeEditar ? cfg.podeEditar(r) : true);
  const podeApagar = (r) => cfg.apagar !== false && (cfg.podeApagar ? cfg.podeApagar(r) : true);

  const botoesDoRegistro = (r) => (
    <>
      {acoesDe(r).map((a) => (
        <NcButton key={a.label} size="sm" variant={a.quiet ? 'quiet' : ''} Icon={a.Icon} onClick={() => a.onClick(r)}>{a.label}</NcButton>
      ))}
      {podeEditar(r) && <NcButton size="sm" Icon={Pencil} onClick={() => abrirEdicao(r)}>Editar</NcButton>}
      {podeApagar(r) && <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(r)}>{cfg.apagar?.rotulo || 'Apagar'}</NcButton>}
    </>
  );

  const ficha = (r) => {
    const linha = cfg.linha(r, ctx);
    return (
      <>
        <NcSection title={cfg.tituloFicha ? cfg.tituloFicha(r) : linha.titulo}>
          {(cfg.detalhe ? cfg.detalhe(r, ctx) : []).filter(Boolean).map(([k, v]) => (
            <NcKv key={k} label={k}>{v ?? '—'}</NcKv>
          ))}
        </NcSection>
        {cfg.extra && cfg.extra(r, ctx)}
      </>
    );
  };

  const lista = visiveis.length === 0 ? (
    <NcEmpty Icon={cfg.vazio?.Icon || canal.Icon || Inbox} title={cfg.vazio?.titulo || 'Nada por aqui'}>
      {termo || chip ? 'Tente outra palavra ou tire o filtro.' : (cfg.vazio?.texto || 'Quando houver registros, eles aparecem aqui.')}
    </NcEmpty>
  ) : (
    <NcList>
      {visiveis.map((r) => {
        const l = cfg.linha(r, ctx);
        return (
          <NcRow
            key={r.id}
            selected={split ? atual?.id === r.id : undefined}
            onClick={() => { cfg.aoAbrir?.(r, ctx); if (split) setSelecionado(r.id); else setAberto(r.id); }}
          >
            <Lead lead={l.lead} />
            <span className="nc-row-main">
              <strong>{l.titulo}</strong>
              {l.sub && <small>{l.sub}</small>}
            </span>
            {(l.tags || l.valor) && (
              <span className="nc-row-side">
                <Tags tags={l.tags} />
                {l.valor && <span className={`nc-row-value ${l.valor.classe || ''}`.trim()}>{l.valor.texto}</span>}
              </span>
            )}
          </NcRow>
        );
      })}
    </NcList>
  );

  const ctxDock = cfg.dock?.contexto
    ? cfg.dock.contexto(visiveis, split ? atual : null, todos)
    : { title: `${visiveis.length} ${cfg.nomePlural || 'registros'}`, subtitle: termo || chip || aba ? 'filtrado' : 'todos' };

  /* Controle de acesso do cadastro: cfg.podeCriar() falso → o botão
     explica em vez de abrir o formulário (regra-cadastro-rapido.md). */
  const novoGuardado = () => {
    if (cfg.podeCriar && !cfg.podeCriar()) { onAviso(cfg.semPermissao || 'Seu papel não permite cadastrar aqui. Peça a um administrador.'); return; }
    abrirNovo();
  };
  const acaoDock = cfg.dock?.acao
    ? { ...cfg.dock.acao, onClick: cfg.dock.acao.onClick ? () => cfg.dock.acao.onClick({ ...ctx, visiveis }) : novoGuardado }
    : { Icon: Plus, title: cfg.form?.dock || 'Novo registro', subtitle: cfg.form?.dockSub || 'Preencha o essencial', onClick: novoGuardado };

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={cfg.titulo || canal.label}
          subtitle={cfg.objetivo ? cfg.objetivo(todos, visiveis) : undefined}
        />

        <NcPanel
          flush={split}
          toolbar={
            <>
              {secoes && (secoesComo === 'select'
                ? <NcSelect compacto label="Qual lista?" value={secao} onChange={onSecao} options={secoes.map((x) => ({ value: x.id, label: x.label }))} />
                : <NcTabs tabs={secoes} active={secao} onChange={onSecao} label="Seções desta tela" />)}
              {cfg.abas && <NcTabs tabs={cfg.abas} active={aba} onChange={setAba} label="Recorte da lista" />}
              <NcSearch value={termo} onChange={setTermo} placeholder={cfg.placeholder || 'Buscar'} label={`Buscar em ${cfg.titulo || canal.label}`} />
              {cfg.chips && (
                <div className="nc-chips">
                  {cfg.chips.map((c) => (
                    <NcChip key={c.id} active={chip === c.id} onClick={() => setChip(chip === c.id ? null : c.id)}>{c.label}</NcChip>
                  ))}
                </div>
              )}
              <NcSpacer />
              {cfg.exportar && (
                <NcButton size="sm" variant="quiet" Icon={Download} onClick={() => exportarLista(cfg.exportar, visiveis, ctx, cfg.nomePlural)}>
                  Exportar
                </NcButton>
              )}
            </>
          }
        >
          {split ? (
            <>
            {/* Métricas em largura total, acima da lista e da ficha. */}
            {metricas && <div className="nc-pane nc-pane-topo"><NcMetrics>{metricas.map((m) => <NcMetric key={m.label} {...m} />)}</NcMetrics></div>}
            <NcSplit wide={cfg.largo !== false}>
              <div className="nc-pane">
                {lista}
              </div>
              <div className="nc-pane">
                {atual ? (
                  <>
                    {/* As ações do registro moram na ficha dele — a barra
                        de ferramentas fica para buscar e filtrar a lista. */}
                    <div className="nc-chips nc-ficha-acoes">{botoesDoRegistro(atual)}</div>
                    {ficha(atual)}
                  </>
                ) : (
                  <NcEmpty Icon={canal.Icon || Inbox} title="Escolha um item">A ficha completa abre aqui.</NcEmpty>
                )}
              </div>
            </NcSplit>
            </>
          ) : (
            <>
              {metricas && <NcMetrics>{metricas.map((m) => <NcMetric key={m.label} {...m} />)}</NcMetrics>}
              {cfg.topo && cfg.topo(todos, visiveis, ctx)}
              {lista}
            </>
          )}
        </NcPanel>
      </NcStage>

      <NcDock nav={nav} context={{ Icon: canal.Icon, ...ctxDock }} action={acaoDock} />

      {!split && atual && !editando && !apagar && (
        <NcModal
          title={cfg.linha(atual, ctx).titulo}
          description={cfg.linha(atual, ctx).sub}
          fecharLabel="Fechar"
          onClose={() => setAberto(null)}
        >
          {ficha(atual)}
          <div className="nc-chips">{botoesDoRegistro(atual)}</div>
        </NcModal>
      )}

      {editando && (
        <NcModal
          title={editando === 'novo' ? (cfg.form?.titulo || 'Novo registro') : (cfg.form?.tituloEditar?.(form) || 'Editar')}
          description={cfg.form?.descricao}
          fecharLabel="Cancelar"
          acaoLabel={editando === 'novo' ? (cfg.form?.acao || 'Salvar') : 'Salvar alterações'}
          acao={salvar}
          acaoDisabled={false}
          onClose={() => setEditando(null)}
        >
          {linhasDoFormulario(campos).map((linha) => (
            linha.length === 2 ? (
              <div className="nc-form-row" key={linha[0].k}>
                {linha.map((c) => <Campo key={c.k} campo={c} form={form} muda={(k, v) => setForm((f) => ({ ...f, [k]: v }))} erro={erros[c.k]} />)}
              </div>
            ) : (
              <Campo key={linha[0].k} campo={linha[0]} form={form} muda={(k, v) => setForm((f) => ({ ...f, [k]: v }))} erro={erros[linha[0].k]} />
            )
          ))}
          {temErro && <span className="nc-label">Confira os campos marcados.</span>}
        </NcModal>
      )}

      {apagar && (
        <NcModal
          title={cfg.apagar?.titulo ? cfg.apagar.titulo(apagar) : `Apagar ${cfg.linha(apagar, ctx).titulo}?`}
          description={cfg.apagar?.descricao ? cfg.apagar.descricao(apagar) : 'Isso não volta atrás.'}
          fecharLabel={cfg.apagar?.manter || 'Não, manter'}
          acaoLabel={cfg.apagar?.confirmar || 'Sim, apagar'}
          acao={() => {
            if (cfg.apagar?.executar) cfg.apagar.executar(apagar, ctx);
            else store.remove(cfg.colecao, apagar.id);
            onAviso(cfg.apagar?.aviso || 'Removido.');
            setApagar(null);
            setSelecionado(null);
            setAberto(null);
          }}
          onClose={() => setApagar(null)}
        />
      )}
    </>
  );
}

/**
 * Tela de registros. Com `cfg.secoes`, a barra ganha abas e
 * cada aba troca a configuração inteira (ex.: Código e CI/CD:
 * repositórios, pull requests, execuções, deploys).
 */
export default function TelaRegistros({ cfg, ...props }) {
  const [secao, setSecao] = useState(cfg.secoes?.[0]?.id || null);
  if (!cfg.secoes) return <Corpo cfg={cfg} {...props} />;
  const ativa = cfg.secoes.find((s) => s.id === secao);
  return (
    <Corpo
      key={secao}
      cfg={{ ...cfg, ...ativa.cfg }}
      {...props}
      secoes={cfg.secoes.map(({ id, label, Icon }) => ({ id, label, Icon }))}
      secao={secao}
      onSecao={setSecao}
      secoesComo={cfg.secoesComo || (cfg.secoes.length > 5 ? 'select' : 'abas')}
    />
  );
}
