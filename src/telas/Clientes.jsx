import React, { useEffect, useMemo, useState } from 'react';
import { Users, Plus, Pencil, Trash2, Receipt, MessagesSquare, FolderKanban, FileSignature, Download } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcButton,
  NcList, NcRow, NcAvatar, NcTag, NcKv, NcEmpty, NcSection,
  NcDock, NcModal, NcSelect, NcMetrics, NcMetric, brlCurto,
} from '../neo';
import { NcTexto, NcTextoLongo, NcEmail, NcTelefone, NcDocumento, NcData } from '../neo/NcFields.jsx';
import { validarEmail, validarTelefone, validarDocumento, digitos } from '../neo/mascaras.js';
import {
  useCollection, store, iniciaisDe, contratoVencendo, lancamentoVencido, progressoProjeto,
} from '../dados/store.js';
import { orcaoneReady } from '../integracoes/orcaone.js';
import { ContaOrcaoneDoCliente } from '../integracoes/ContaOrcaone.jsx';
import { quando, diasAte } from '../dados/datas.js';
import { baixarCsv } from '../app/exportar.js';
import { opCadastro } from '../app/opcoes.js';
import { comNovo } from '../neo/cadastroRapido.js';
import { euPosso } from './sistema/Usuarios.jsx';
import { estadoDe } from './suporte/chamado.js';
import { estadoContrato } from './comercial/Contratos.jsx';
import BotaoFluxo, { SugestaoFluxo } from '../app/fluxos/BotaoFluxo.jsx';
import { qtd } from '../dados/texto.js';

/* Cadastro de clientes: lista à esquerda, ficha à direita com
   tudo que liga o cliente ao resto do sistema — cobranças,
   atendimentos e projetos. Cada ligação abre a tela certa. */

const STATUS = {
  ativo: ['Ativo', 'green'],
  prospect: ['Em negociação', 'purple'],
  inativo: ['Inativo', 'gray'],
};

const VAZIO = {
  nome: '', documento: '', contato: '', cargo: '', email: '', telefone: '', cidade: '',
  sistema: 'RainERP', status: 'ativo', contrato_fim: '', obs: '',
};

/* Sistemas do cadastro (Configurações → Cadastros), com a lista de sempre como reserva. */
const opSistemas = () => {
  const l = opCadastro('sistema').map((o) => o.value);
  // Marcada com o cadastro: o seletor ganha o "+" (valor = nome do sistema).
  return comNovo(l.length ? [...l, 'RainERP + RainPDV'] : ['RainERP', 'RainPDV', 'RainERP + RainPDV'], 'cadastro:sistema');
};

/* Controle de acesso (docs/regra-cadastro-rapido.md, seção 2). */
const SEM_CRIAR = 'Seu papel não permite cadastrar nem editar clientes (falta a permissão “cliente:criar”). Peça a um administrador em Usuários e permissões.';
const SEM_REMOVER = 'Seu papel não permite apagar clientes (falta a permissão “cliente:remover”). Peça a um administrador em Usuários e permissões.';

function formatarDoc(d) {
  const s = digitos(d);
  if (s.length === 14) return s.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (s.length === 11) return s.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return d;
}

/* Contrato ativo, como o contrato.ativo do RainByte: cliente ativo
   com fim de contrato que ainda não passou. */
const temContrato = (c) => c.status === 'ativo' && Boolean(c.contrato_fim) && (diasAte(c.contrato_fim) ?? -1) >= 0;

function formatarTel(t) {
  const s = digitos(t);
  if (s.length === 11) return s.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  if (s.length === 10) return s.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  return t;
}

export default function Clientes({ nav, onVoltar, onAviso, onIr, canal, param }) {
  const clientes = useCollection('clientes');
  const lancamentos = useCollection('lancamentos');
  const chamados = useCollection('chamados');
  const projetos = useCollection('projetos');
  const tarefas = useCollection('tarefas');
  const contratos = useCollection('contratos');

  const [termo, setTermo] = useState('');
  const [status, setStatus] = useState('');
  const [semContrato, setSemContrato] = useState(false);
  const ehNovo = param === 'novo' || param === 'nova';
  const [selecionado, setSelecionado] = useState((!ehNovo && param) || clientes[0]?.id || null);
  const podeCriar = euPosso('cliente:criar');
  const podeRemover = euPosso('cliente:remover');
  // #/clientes/novo também respeita a permissão: sem ela, explica em vez de abrir.
  const [editando, setEditando] = useState(ehNovo && podeCriar ? 'novo' : null);
  useEffect(() => { if (ehNovo && !podeCriar) onAviso(SEM_CRIAR); }, [ehNovo, podeCriar]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(VAZIO);
  const [tentou, setTentou] = useState(false);
  const [apagar, setApagar] = useState(null);

  const filtrados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return clientes.filter((c) => {
      if (t && !`${c.nome} ${c.cidade} ${c.contato} ${c.email} ${digitos(c.documento)}`.toLowerCase().includes(t)) return false;
      if (status && c.status !== status) return false;
      // Filtro "Contrato: Sem contrato" do AdvancedFilterModal do RainByte.
      if (semContrato && temContrato(c)) return false;
      return true;
    }).sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
  }, [clientes, termo, status, semContrato]);

  const cliente = clientes.find((c) => c.id === selecionado) || null;
  const cobrancas = lancamentos.filter((l) => l.cliente_id === selecionado);
  const emAberto = cobrancas.filter((l) => !l.pago && !l.estornado).reduce((s, l) => s + l.valor, 0);
  const atendimentos = chamados.filter((c) => c.cliente_id === selecionado);
  const seusProjetos = projetos.filter((p) => p.cliente_id === selecionado);
  const seusContratos = contratos.filter((c) => c.cliente_id === selecionado);
  const ativos = clientes.filter((c) => c.status === 'ativo').length;
  const vencendo = clientes.filter((c) => contratoVencendo(c)).length;
  const contratosAtivos = contratos.filter((c) => !['encerrado', 'suspenso'].includes(c.status) && diasAte(c.fim) >= 0).length;
  const contar = (st) => clientes.filter((c) => c.status === st).length;

  // Obrigatórios do RainByte: nome, contato e e-mail.
  const erros = {
    nome: !form.nome.trim() ? 'Escreva o nome do cliente para continuar.' : null,
    contato: !form.contato.trim() ? 'Diga com quem falamos nesse cliente.' : null,
    email: !form.email.trim() ? 'O e-mail é obrigatório — é por ele que o atendimento reconhece o cliente.' : validarEmail(form.email),
    telefone: validarTelefone(form.telefone),
    documento: validarDocumento(form.documento),
  };
  const erro = (k) => (tentou ? erros[k] : null);
  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function exportar() {
    baixarCsv('clientes.csv', [
      { rotulo: 'Nome', valor: 'nome' }, { rotulo: 'CNPJ/CPF', valor: (c) => formatarDoc(c.documento || '') },
      { rotulo: 'Contato', valor: 'contato' }, { rotulo: 'Cargo', valor: 'cargo' }, { rotulo: 'E-mail', valor: 'email' },
      { rotulo: 'Telefone', valor: (c) => formatarTel(c.telefone || '') }, { rotulo: 'Situação', valor: (c) => (STATUS[c.status] || STATUS.ativo)[0] },
      { rotulo: 'Fim do contrato', valor: (c) => c.contrato_fim || '' },
    ], filtrados);
    onAviso(`${filtrados.length} ${qtd(filtrados.length, 'cliente exportado', 'clientes exportados')}.`);
  }

  function abrirNovo() {
    if (!podeCriar) { onAviso(SEM_CRIAR); return; }
    setForm(VAZIO); setTentou(false); setEditando('novo');
  }
  function abrirEdicao() {
    if (!podeCriar) { onAviso(SEM_CRIAR); return; }
    const limpo = Object.fromEntries(Object.entries(cliente).map(([k, v]) => [k, v ?? (k in VAZIO ? VAZIO[k] : v)]));
    setForm({ ...VAZIO, ...limpo, contrato_fim: cliente.contrato_fim || '' });
    setTentou(false);
    setEditando(cliente.id);
  }

  function salvar() {
    if (!podeCriar) { onAviso(SEM_CRIAR); setEditando(null); return; }
    setTentou(true);
    if (Object.values(erros).some(Boolean)) { onAviso('Confira os campos marcados.'); return; }
    const dados = {
      ...form,
      nome: form.nome.trim(),
      contato: form.contato.trim(),
      cargo: form.cargo.trim(),
      email: form.email.trim(),
      obs: form.obs.trim(),
      telefone: digitos(form.telefone),
      documento: digitos(form.documento),
      contrato_fim: form.contrato_fim || null,
    };
    if (editando === 'novo') {
      const criado = store.insert('clientes', dados);
      setSelecionado(criado.id);
      onAviso(`Pronto, ${dados.nome} está no cadastro.`);
    } else {
      store.update('clientes', editando, dados);
      onAviso('Alterações salvas.');
    }
    setEditando(null);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="Clientes"
          subtitle={`${ativos} ativos${vencendo ? ` · ${vencendo} contrato${vencendo === 1 ? '' : 's'} vencendo em 30 dias` : ''}`}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por nome, cidade, contato ou CNPJ" label="Buscar clientes" />
              <div className="nc-chips">
                {Object.entries(STATUS).map(([id, [rotulo]]) => (
                  <NcChip key={id} active={status === id} onClick={() => setStatus(status === id ? '' : id)}>{`${rotulo} (${contar(id)})`}</NcChip>
                ))}
                <NcChip active={semContrato} onClick={() => setSemContrato((v) => !v)}>Sem contrato</NcChip>
              </div>
              <NcSpacer />
              {podeCriar && <BotaoFluxo rota="fluxo-cliente" rotulo="Cadastro guiado" onIr={onIr} />}
              <NcButton size="sm" variant="quiet" Icon={Download} onClick={exportar}>Exportar</NcButton>
            </>
          }
        >
          <div className="nc-pane nc-pane-topo">
            <NcMetrics>
              <NcMetric label="Ativos" value={ativos} hint={`de ${clientes.length} no cadastro`} tone="green" />
              <NcMetric label="Em negociação" value={contar('prospect')} hint="prospects" tone="purple" />
              <NcMetric label="Contratos ativos" value={contratosAtivos} hint="vigentes" tone="blue" />
              <NcMetric label="Vencendo" value={vencendo} hint="contratos em 30 dias" tone={vencendo ? 'orange' : 'green'} />
            </NcMetrics>
          </div>
          <NcSplit wide>
            <div className="nc-pane">
              {filtrados.length === 0 ? (
                <NcEmpty Icon={Users} title="Nenhum cliente com esses filtros">
                  Tente outro nome ou tire o filtro de situação.
                </NcEmpty>
              ) : (
                <NcList>
                  {filtrados.map((c) => (
                    <NcRow key={c.id} selected={selecionado === c.id} onClick={() => setSelecionado(c.id)}>
                      <span className="nc-row-lead"><NcAvatar iniciais={iniciaisDe(c.nome)} size="sm" /></span>
                      <span className="nc-row-main">
                        <strong>{c.nome}</strong>
                        <small>{c.cidade} · {c.sistema}</small>
                      </span>
                      <span className="nc-row-side">
                        {contratoVencendo(c)
                          ? <NcTag tone="orange" dot>Contrato vence {quando(c.contrato_fim)}</NcTag>
                          : <NcTag tone={(STATUS[c.status] || STATUS.ativo)[1]}>{(STATUS[c.status] || STATUS.ativo)[0]}</NcTag>}
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </div>

            <div className="nc-pane">
              {!cliente ? (
                <NcEmpty Icon={Users} title="Escolha um cliente">
                  A ficha abre aqui, com contato, cobranças, atendimentos e projetos.
                </NcEmpty>
              ) : (
                <>
                  {(podeCriar || podeRemover) && (
                    <div className="nc-chips nc-ficha-acoes">
                      {/* Sem a permissão, editar e apagar somem da ficha. */}
                      {podeCriar && <NcButton size="sm" Icon={Pencil} onClick={abrirEdicao}>Editar</NcButton>}
                      {podeRemover && <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(cliente)}>Apagar</NcButton>}
                    </div>
                  )}
                  <NcSection title={cliente.nome}>
                    <NcKv label="Situação">{(STATUS[cliente.status] || STATUS.ativo)[0]}</NcKv>
                    <NcKv label="Sistema">{cliente.sistema}</NcKv>
                    {cliente.documento && <NcKv label="CNPJ / CPF">{formatarDoc(cliente.documento)}</NcKv>}
                    {cliente.contato && <NcKv label="Fala com">{cliente.contato}{cliente.cargo ? ` · ${cliente.cargo}` : ''}</NcKv>}
                    {cliente.email && <NcKv label="E-mail">{cliente.email}</NcKv>}
                    {cliente.telefone && <NcKv label="Telefone">{formatarTel(cliente.telefone)}</NcKv>}
                    <NcKv label="Contrato até">{cliente.contrato_fim ? `${cliente.contrato_fim} · ${quando(cliente.contrato_fim)}` : 'sem contrato'}</NcKv>
                    <NcKv label="Em aberto">{brlCurto(emAberto)}</NcKv>
                    {cliente.obs && <NcKv label="Notas internas">{cliente.obs}</NcKv>}
                  </NcSection>

                  {orcaoneReady && cliente.email && <ContaOrcaoneDoCliente key={cliente.id} email={cliente.email} onAviso={onAviso} />}
                  <NcSection title="Cobranças">
                    {cobrancas.length === 0 ? (
                      <NcEmpty Icon={Receipt} title="Nenhuma cobrança ainda">Quando houver, aparece aqui.</NcEmpty>
                    ) : (
                      <NcList>
                        {cobrancas.map((l) => (
                          <NcRow key={l.id} onClick={() => onIr(`lancamentos/${l.id}`)}>
                            <span className="nc-row-main">
                              <strong>{l.descricao}</strong>
                              <small>vence {l.data} · {l.categoria}</small>
                            </span>
                            <span className="nc-row-side">
                              {l.estornado
                                ? <NcTag tone="gray">Estornado</NcTag>
                                : l.pago
                                ? <NcTag tone="green" dot>Pago</NcTag>
                                : <NcTag tone={lancamentoVencido(l) ? 'coral' : 'orange'} dot>{lancamentoVencido(l) ? 'Vencido' : 'Em aberto'}</NcTag>}
                              <span className="nc-row-value receita">{brlCurto(l.valor)}</span>
                            </span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                  </NcSection>

                  {seusContratos.length > 0 && (
                    <NcSection title="Contratos">
                      <NcList>
                        {seusContratos.map((ct) => {
                          const [txt, tone] = estadoContrato(ct);
                          return (
                            <NcRow key={ct.id} onClick={() => onIr(`contratos/${ct.id}`)}>
                              <span className="nc-row-lead"><FileSignature strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
                              <span className="nc-row-main">
                                <strong>{ct.tipo}</strong>
                                <small>{ct.codigo} · {ct.inicio} a {ct.fim}</small>
                              </span>
                              <span className="nc-row-side"><NcTag tone={tone}>{txt}</NcTag></span>
                            </NcRow>
                          );
                        })}
                      </NcList>
                    </NcSection>
                  )}

                  {seusProjetos.length > 0 && (
                    <NcSection title="Projetos">
                      <NcList>
                        {seusProjetos.map((p) => (
                          <NcRow key={p.id} onClick={() => onIr(`projetos/${p.id}`)}>
                            <span className="nc-row-lead"><FolderKanban strokeWidth={1.8} aria-hidden="true" className="nc-icon green" /></span>
                            <span className="nc-row-main">
                              <strong>{p.nome}</strong>
                              <small>{p.codigo} · {progressoProjeto(p.id, tarefas).pct}% feito</small>
                            </span>
                          </NcRow>
                        ))}
                      </NcList>
                    </NcSection>
                  )}

                  <NcSection title="Atendimentos">
                    {atendimentos.length === 0 ? (
                      <NcEmpty Icon={MessagesSquare} title="Nenhum atendimento">Esse cliente ainda não chamou o suporte.</NcEmpty>
                    ) : (
                      <NcList>
                        {atendimentos.map((c) => (
                          <NcRow key={c.id} onClick={() => onIr(`atendimento/${c.id}`)}>
                            <span className="nc-row-main">
                              <strong>{c.assunto}</strong>
                              <small>{c.codigo} · aberto {c.aberto}</small>
                            </span>
                            <span className="nc-row-side">
                              <NcTag tone={estadoDe(c.status).tone} dot>{estadoDe(c.status).nome}</NcTag>
                            </span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                  </NcSection>
                </>
              )}
            </div>
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: Users,
          title: cliente ? cliente.nome : `${filtrados.length} clientes`,
          subtitle: cliente ? `${(STATUS[cliente.status] || STATUS.ativo)[0]} · ${brlCurto(emAberto)} em aberto` : (termo || status || semContrato ? 'filtrado' : 'todos no cadastro'),
        }}
        action={{ Icon: Plus, title: 'Novo cliente', subtitle: 'Nome, contato e sistema', onClick: abrirNovo }}
      />

      {editando && (
        <NcModal
          title={editando === 'novo' ? 'Quem é o novo cliente?' : `Editar ${cliente?.nome}`}
          description="Nome, contato e e-mail são obrigatórios. O resto você completa quando souber."
          fecharLabel="Cancelar"
          acaoLabel={editando === 'novo' ? 'Cadastrar' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {editando === 'novo' && <SugestaoFluxo rota="fluxo-cliente" texto="Já fechou contrato? Cadastre com contrato, cobrança e implantação" onIr={onIr} />}
          <div className="nc-form-row">
            <NcTexto label="Qual é o nome?" value={form.nome} onChange={muda('nome')} erro={erro('nome')} autoFocus />
            <NcDocumento value={form.documento} onChange={muda('documento')} erro={erro('documento')} opcional />
          </div>
          <div className="nc-form-row">
            <NcTexto label="Com quem falamos?" value={form.contato} onChange={muda('contato')} erro={erro('contato')} placeholder="Ex.: Carlos Alberto" />
            <NcTexto label="Qual é o cargo dele?" value={form.cargo} onChange={muda('cargo')} placeholder="Ex.: Diretor de TI" opcional />
          </div>
          <div className="nc-form-row">
            <NcEmail label="Qual é o e-mail?" value={form.email} onChange={muda('email')} erro={erro('email')} />
            <NcTelefone value={form.telefone} onChange={muda('telefone')} erro={erro('telefone')} opcional />
          </div>
          <NcTexto label="De que cidade?" value={form.cidade} onChange={muda('cidade')} opcional />
          <div className="nc-form-row">
            <NcSelect label="Usa qual sistema?" value={form.sistema} onChange={muda('sistema')} options={opSistemas()} />
            <NcSelect
              label="Em que situação?"
              value={form.status}
              onChange={muda('status')}
              options={Object.entries(STATUS).map(([value, [label]]) => ({ value, label }))}
            />
          </div>
          <NcData label="Contrato vai até" value={form.contrato_fim} onChange={muda('contrato_fim')} opcional />
          <NcTextoLongo label="Notas internas" value={form.obs} onChange={muda('obs')} placeholder="Informações adicionais sobre o cliente" opcional />
        </NcModal>
      )}

      {apagar && (() => {
        /* Regra do RainByte (deleteClient): não exclui cliente com projetos,
           contratos ou atendimentos ligados — nesse caso o caminho é inativar. */
        const vinc = [
          projetos.some((p) => p.cliente_id === apagar.id) && 'projetos',
          contratos.some((c) => c.cliente_id === apagar.id) && 'contratos',
          chamados.some((c) => c.cliente_id === apagar.id) && 'atendimentos',
        ].filter(Boolean);
        if (vinc.length) {
          return (
            <NcModal
              title={`Não dá para apagar ${apagar.nome}`}
              description={`Esse cliente tem ${vinc.join(', ')} ligados a ele. Se ele parou de usar, marque como inativo — o histórico continua inteiro.`}
              fecharLabel="Voltar"
              acaoLabel={apagar.status === 'inativo' ? undefined : 'Marcar como inativo'}
              acao={apagar.status === 'inativo' ? undefined : () => {
                store.update('clientes', apagar.id, { status: 'inativo' });
                setApagar(null);
                onAviso(`${apagar.nome} agora está inativo.`);
              }}
              onClose={() => setApagar(null)}
            />
          );
        }
        return (
          <NcModal
            title={`Apagar ${apagar.nome} do cadastro?`}
            description={
              cobrancas.length
                ? `Ele tem ${cobrancas.length} ${qtd(cobrancas.length, 'cobrança', 'cobranças')}. Elas continuam registradas, mas sem cliente ligado. Isso não volta atrás.`
                : 'Ele sai da lista e dos relatórios. Isso não volta atrás.'
            }
            fecharLabel="Não, manter o cliente"
            acaoLabel="Sim, apagar"
            acao={() => {
              if (!podeRemover) { onAviso(SEM_REMOVER); setApagar(null); return; }
              store.remove('clientes', apagar.id);
              setSelecionado(clientes.find((c) => c.id !== apagar.id)?.id || null);
              setApagar(null);
              onAviso(`${apagar.nome} saiu do cadastro.`);
            }}
            onClose={() => setApagar(null)}
          />
        );
      })()}
    </>
  );
}
