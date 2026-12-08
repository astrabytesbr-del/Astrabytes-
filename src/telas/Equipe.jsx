import React, { useEffect, useMemo, useState } from 'react';
import {
  UsersRound, UserPlus, Pencil, UserX, UserCheck, SquareCheckBig, Network, Download, Activity, MessageSquareText, LayoutGrid, Clock4, Camera, ImageOff, FileSpreadsheet,
} from 'lucide-react';
import { possoVerAcessos } from './conhecimento/relatoriosAcessos.js';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcButton, NcMetrics, NcMetric,
  NcList, NcRow, NcAvatar, NcTag, NcKv, NcEmpty, NcSection, NcProgress,
  NcDock, NcModal, NcSelect,
} from '../neo';
import { NcTexto, NcEmail, NcTelefone, NcData, NcCheckbox, NcSwitch } from '../neo/NcFields.jsx';
import { validarEmail, validarTelefone, digitos } from '../neo/mascaras.js';
import {
  useCollection, store, cargaDe, ehAtrasada, concluida, nomeProjeto, iniciaisDe, registrar, CURRENT_USER,
} from '../dados/store.js';
import { quando, diasAte, cmpData, hojeBR } from '../dados/datas.js';
import { baixarCsv } from '../app/exportar.js';
import { dmId } from '../dados/chat.js';
import { pode, semPermissao } from './equipe/regras.js';
import {
  opcoesDe, CONTRATACOES, CARGAS, usuarioDe, vincularUsuario, aniversariantes,
  bancoDeHoras, rotuloSaldo, horasPorDia, opcoesPerfil, definirPerfil, reduzirFoto,
} from './equipe/pessoas.js';
import Pessoa360 from './equipe/Pessoa360.jsx';
import { abrirProcesso } from './equipe/Onboarding.jsx';
import BotaoFluxo, { SugestaoFluxo } from '../app/fluxos/BotaoFluxo.jsx';
import { qtd } from '../dados/texto.js';

/* Pessoas (TeamView do RainByte): quem é quem, quanto cada um
   carrega e o que muda na equipe.

   • A carga não é um campo: são as tarefas abertas no quadro.
   • Departamento, cargo e nível vêm de Configurações → Cadastros.
   • Desligar abre o FLUXO GUIADO de desligamento (tipo, data,
     aviso prévio, motivo, com quem fica o trabalho, acesso); a
     pessoa fica inativa (dá para reativar). Exige colaborador:desligar.
   • Admissão completa (acesso + padrinho + primeira tarefa) é o
     fluxo guiado de admissão; o modal "Nova pessoa" segue para o rápido.
     Junto, pode abrir a lista de saída (Entrada e saída) e
     bloquear o login dela; reativar devolve o login bloqueado.
   • Cadastrar alguém pode abrir as boas-vindas (a lista de
     entrada) — o "e-mail de boas-vindas" do original.
   • Foto e perfil de acesso (papel do login vinculado) entram na
     ficha, como a FOTO e o "Perfil de acesso" do original; trocar
     o perfil exige usuario:gerenciar.
   • Banco de horas é derivado: horas apontadas no mês contra as
     esperadas pela escala (ver pessoas.js).
   • Sem ninguém escolhido, o painel da direita mostra a visão da
     equipe: próximas férias, aniversariantes, áreas e o que mudou. */

const VAZIO = {
  nome: '', cargo: '', dept: '', nivel: 'Pleno', email: '', telefone: '', nascimento: '',
  contratacao: '', admissao: '', carga: '', projetos: [], usuario_id: '', papel_id: '', foto: '', boasVindas: true,
};

const SEM_CRIAR_PESSOA = 'Seu papel não permite cadastrar pessoas na equipe (falta a permissão “colaborador:criar”). Peça a um administrador em Usuários e permissões.';

export default function Equipe({ nav, onAviso, onIr, canal, param }) {
  const colaboradores = useCollection('colaboradores');
  const tarefas = useCollection('tarefas');
  const ausencias = useCollection('ausencias');
  const projetos = useCollection('projetos');
  const usuarios = useCollection('usuarios');
  const auditoria = useCollection('auditoria');
  const horas = useCollection('horas');
  useCollection('cadastros');
  useCollection('onboardings');
  useCollection('papeis');
  // Tarefas abertas a partir das quais a pessoa está "com a mão cheia" (Configurações → Operação).
  const LIMITE = Number(store.settings().operacao?.wip) || 6;

  const [termo, setTermo] = useState('');
  const [dept, setDept] = useState('');
  const [nivel, setNivel] = useState('');
  const [verDesligados, setVerDesligados] = useState(false);
  const [soFerias, setSoFerias] = useState(false);
  const ehNovo = param === 'novo' || param === 'nova';
  const [selecionado, setSelecionado] = useState((!ehNovo && param) || null);
  // Cadastrar pessoa exige 'colaborador:criar' (também pelo atalho #/equipe/novo).
  const podeCriar = pode('colaborador:criar');
  const [editando, setEditando] = useState(ehNovo && podeCriar ? 'novo' : null);
  useEffect(() => { if (ehNovo && !podeCriar) onAviso(SEM_CRIAR_PESSOA); }, [ehNovo, podeCriar]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(VAZIO);
  const [tentou, setTentou] = useState(false);
  const [organograma, setOrganograma] = useState(false);
  const [visao360, setVisao360] = useState(null);

  const filtrados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return colaboradores.filter((c) => {
      if (!verDesligados && !c.ativo) return false;
      if (dept && c.dept !== dept) return false;
      if (nivel && c.nivel !== nivel) return false;
      if (soFerias && !ausencias.some((a) => a.colaborador_id === c.id && a.tipo === 'Férias' && a.status === 'aprovada'
        && diasAte(a.inicio) <= 0 && diasAte(a.fim || a.inicio) >= 0)) return false;
      if (t && !`${c.nome} ${c.cargo} ${c.dept} ${c.email}`.toLowerCase().includes(t)) return false;
      return true;
    });
  }, [colaboradores, ausencias, termo, dept, nivel, verDesligados, soFerias]);

  const pessoa = colaboradores.find((c) => c.id === selecionado) || null;
  const dela = pessoa ? tarefas.filter((t) => t.responsavel_id === pessoa.id && !concluida(t)) : [];
  const carga = pessoa ? cargaDe(pessoa.id, tarefas) : null;
  const ativos = colaboradores.filter((c) => c.ativo);
  const cheios = ativos.filter((c) => cargaDe(c.id, tarefas).abertas >= LIMITE).length;

  // Visão da equipe (barra lateral do original).
  const porArea = Object.entries(ativos.reduce((m, c) => ({ ...m, [c.dept || 'Sem área']: (m[c.dept || 'Sem área'] || 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1]);
  const deptsEmUso = [...new Set(colaboradores.map((c) => c.dept).filter(Boolean))].sort();
  const ferias = ausencias.filter((a) => a.tipo === 'Férias' && a.status === 'aprovada');
  const deFerias = ferias.filter((a) => diasAte(a.inicio) <= 0 && diasAte(a.fim || a.inicio) >= 0);
  const proximasFerias = ferias.filter((a) => diasAte(a.inicio) > 0).sort(cmpData('inicio', false)).slice(0, 6);
  const niver = aniversariantes(colaboradores);
  const mes = new Date().toLocaleDateString('pt-BR', { month: 'long' });
  const niveisEmUso = [...new Set(colaboradores.map((c) => c.nivel).filter(Boolean))];

  // Carga média e banco de horas da equipe (painéis "Carga de trabalho" e "Banco de horas" do original).
  const cargaMedia = ativos.length ? ativos.reduce((s, c) => s + cargaDe(c.id, tarefas).abertas, 0) / ativos.length : 0;
  const bancos = ativos.map((c) => bancoDeHoras(c, horas, ausencias).saldo);
  const banco = pessoa ? bancoDeHoras(pessoa, horas, ausencias) : null;
  const somaDe = (l) => l.reduce((a, b) => a + b, 0);

  const erros = {
    nome: !form.nome.trim() ? 'Escreva o nome.' : null,
    dept: !form.dept ? 'Escolha a área.' : null,
    cargo: !form.cargo ? 'Escolha o cargo.' : null,
    email: validarEmail(form.email),
    telefone: validarTelefone(form.telefone),
  };
  const erro = (k) => (tentou ? erros[k] : null);
  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function abrirNovo() {
    if (!podeCriar) { onAviso(SEM_CRIAR_PESSOA); return; }
    setForm(VAZIO); setTentou(false); setEditando('novo');
  }
  function abrirEdicao(p) {
    const login = usuarioDe(p.id);
    setForm({ ...VAZIO, ...p, foto: p.foto || '', projetos: p.projetos || [], usuario_id: login?.id || '', papel_id: login?.papel_id || '' });
    setTentou(false);
    setEditando(p.id);
  }

  function escolherLogin(id) {
    setForm((f) => ({ ...f, usuario_id: id, papel_id: (id && store.get('usuarios', id)?.papel_id) || '' }));
  }

  async function enviarFoto(arq) {
    if (!arq) return;
    try { const foto = await reduzirFoto(arq); setForm((f) => ({ ...f, foto })); }
    catch (e) { onAviso(`Não deu para usar essa foto: ${e.message}.`); }
  }

  function salvar() {
    setTentou(true);
    if (Object.values(erros).some(Boolean)) { onAviso('Confira os campos marcados.'); return; }
    const { usuario_id: usuarioId, papel_id: papelId, boasVindas, ...resto } = form;
    const dados = { ...resto, nome: form.nome.trim(), iniciais: iniciaisDe(form.nome), telefone: digitos(form.telefone) };
    let id = editando;
    if (editando === 'novo') {
      if (!podeCriar) { onAviso(SEM_CRIAR_PESSOA); setEditando(null); return; }
      const criado = store.insert('colaboradores', { ...dados, ativo: true, online: false });
      id = criado.id;
      setSelecionado(criado.id);
      if (boasVindas) abrirProcesso(criado, 'entrada', dados.admissao || hojeBR());
      onAviso(boasVindas
        ? `Boas-vindas, ${dados.nome.split(' ')[0]}! A lista de entrada já está aberta.`
        : `Boas-vindas, ${dados.nome.split(' ')[0]}!`);
    } else {
      store.update('colaboradores', editando, dados);
      onAviso('Alterações salvas.');
    }
    if ((usuarioDe(id)?.id || '') !== usuarioId) vincularUsuario(id, usuarioId);
    const papelAtual = usuarioId ? store.get('usuarios', usuarioId)?.papel_id : null;
    if (usuarioId && papelId && papelId !== papelAtual) {
      if (pode('usuario:gerenciar')) definirPerfil(usuarioId, papelId);
      else onAviso(`O perfil de acesso não mudou: ${semPermissao('usuario:gerenciar')}`);
    }
    setEditando(null);
  }

  /* Desligar é um fluxo guiado (docs/regra-fluxo-guiado.md): quem
     sai, como, com quem fica o trabalho, o acesso — e revisão com
     "estou ciente" antes de gravar. */
  function abrirDesligamento(p) {
    if (!pode('colaborador:desligar')) { onAviso(semPermissao('colaborador:desligar')); return; }
    onIr(`fluxo-desligamento/${p.id}`);
  }

  function reativar(p) {
    if (!pode('colaborador:desligar')) { onAviso(semPermissao('colaborador:desligar')); return; }
    store.update('colaboradores', p.id, { ativo: true });
    // Devolve o login que o desligamento bloqueou (bloqueio manual em Usuários continua valendo).
    const login = usuarioDe(p.id);
    if (login?.bloqueado_no_desligamento) store.update('usuarios', login.id, { ativo: true, bloqueado_no_desligamento: false });
    registrar({ categoria: 'dados', acao: 'reativou', colecao: 'colaboradores', texto: `reativou ${p.nome}` });
    onAviso(`${p.nome} voltou para a equipe.${login?.bloqueado_no_desligamento ? ' O acesso ao sistema foi devolvido.' : ''}`);
  }

  function exportar() {
    if (!pode('dados:exportar')) { onAviso(semPermissao('dados:exportar')); return; }
    baixarCsv('equipe.csv', [
      { rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Cargo', valor: 'cargo' }, { rotulo: 'Nível', valor: 'nivel' },
      { rotulo: 'Área', valor: 'dept' }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Telefone', valor: 'telefone' },
      { rotulo: 'Contratação', valor: 'contratacao' }, { rotulo: 'Admissão', valor: 'admissao' },
      { rotulo: 'Situação', valor: (c) => (c.ativo ? 'Ativo' : 'Desligado') },
    ], filtrados);
    onAviso(`${filtrados.length} ${qtd(filtrados.length, 'pessoa exportada', 'pessoas exportadas')}.`);
  }

  const projetosDela = (p) => (p.projetos || []).map(nomeProjeto).join(', ');

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={canal.label}
          subtitle={`${ativos.length} pessoas${cheios ? ` · ${cheios} com a mão cheia` : ' · carga equilibrada'}`}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por nome, cargo ou área" label="Buscar na equipe" />
              <NcSelect compacto label="Filtrar por área" value={dept} onChange={setDept} options={[{ value: '', label: 'Todas as áreas' }, ...deptsEmUso]} />
              <NcSelect compacto label="Filtrar por nível" value={nivel} onChange={setNivel} options={[{ value: '', label: 'Todos os níveis' }, ...niveisEmUso]} />
              <NcChip active={soFerias} onClick={() => setSoFerias((v) => !v)}>De férias agora</NcChip>
              <NcChip active={verDesligados} onClick={() => setVerDesligados((v) => !v)}>Mostrar desligados</NcChip>
              <NcSpacer />
              {pessoa && <NcButton size="sm" variant="quiet" Icon={LayoutGrid} onClick={() => setSelecionado(null)}>Visão da equipe</NcButton>}
              {podeCriar && <BotaoFluxo rota="fluxo-admissao" rotulo="Admissão guiada" onIr={onIr} />}
              <NcButton size="sm" variant="quiet" Icon={Network} onClick={() => setOrganograma(true)}>Organograma</NcButton>
              <NcButton size="sm" variant="quiet" Icon={Download} onClick={exportar}>Exportar</NcButton>
            </>
          }
        >
          <div className="nc-pane nc-pane-topo">
            <NcMetrics>
              <NcMetric label="Pessoas" value={ativos.length} hint={`${colaboradores.length - ativos.length} ${qtd(colaboradores.length - ativos.length, 'desligada', 'desligadas')}`} tone="blue" />
              <NcMetric label="Áreas" value={porArea.length} hint="com gente ativa" tone="purple" />
              <NcMetric label="De férias agora" value={deFerias.length} hint={`${proximasFerias.length} ${qtd(proximasFerias.length, 'saída marcada', 'saídas marcadas')}`} tone="orange" />
              <NcMetric label={`Aniversários em ${mes}`} value={niver.length} hint="neste mês" tone="green" />
            </NcMetrics>
          </div>
          <NcSplit wide>
            <div className="nc-pane">
              {filtrados.length === 0 ? (
                <NcEmpty Icon={UsersRound} title="Ninguém com esses filtros">Tente outro nome ou outra área.</NcEmpty>
              ) : (
                <NcList>
                  {filtrados.map((c) => {
                    const cg = cargaDe(c.id, tarefas);
                    return (
                      <NcRow key={c.id} selected={selecionado === c.id} onClick={() => setSelecionado(c.id)}>
                        <span className="nc-row-lead"><NcAvatar iniciais={c.iniciais} foto={c.foto} online={c.online && c.ativo} size="sm" /></span>
                        <span className="nc-row-main">
                          <strong>{c.nome}</strong>
                          <small>{c.cargo} · {c.nivel} · {c.dept}</small>
                        </span>
                        <span className="nc-row-side">
                          {!c.ativo
                            ? <NcTag tone="gray">Desligado</NcTag>
                            : <NcTag tone={cg.abertas >= LIMITE ? 'coral' : cg.abertas >= LIMITE - 2 ? 'orange' : 'green'}>{cg.abertas} {qtd(cg.abertas, 'aberta', 'abertas')}</NcTag>}
                        </span>
                      </NcRow>
                    );
                  })}
                </NcList>
              )}
            </div>

            <div className="nc-pane">
              {!pessoa ? (
                <>
                  <NcSection title="Próximas férias">
                    {proximasFerias.length === 0 ? <NcEmpty title="Nenhuma férias marcada" /> : (
                      <NcList>
                        {proximasFerias.map((a) => (
                          <NcRow key={a.id} onClick={() => onIr(`ausencias/${a.id}`)}>
                            <span className="nc-row-lead"><NcAvatar iniciais={store.get('colaboradores', a.colaborador_id)?.iniciais || '··'} size="sm" /></span>
                            <span className="nc-row-main"><strong>{store.get('colaboradores', a.colaborador_id)?.nome || '—'}</strong><small>{a.inicio} a {a.fim} · {quando(a.inicio)}</small></span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                  </NcSection>
                  <NcSection title={`Aniversários em ${mes}`}>
                    {niver.length === 0 ? <NcEmpty title="Ninguém faz aniversário neste mês">Cadastre a data de nascimento na ficha da pessoa.</NcEmpty> : (
                      <NcList>
                        {niver.map(({ c, dia }) => (
                          <NcRow key={c.id} onClick={() => setSelecionado(c.id)}>
                            <span className="nc-row-lead"><NcAvatar iniciais={c.iniciais} size="sm" /></span>
                            <span className="nc-row-main"><strong>{c.nome}</strong><small>dia {dia}</small></span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                  </NcSection>
                  <NcSection title="Carga e horas da equipe">
                    <NcProgress value={Math.min(100, Math.round((cargaMedia / LIMITE) * 100))} tone={cargaMedia >= LIMITE ? 'coral' : 'green'} />
                    <NcKv label="Carga média">{String(Math.round(cargaMedia * 10) / 10).replace('.', ',')} {qtd(String(Math.round(cargaMedia * 10) / 10).replace('.', ','), 'tarefa aberta', 'tarefas abertas')} por pessoa · cabem {LIMITE}</NcKv>
                    <NcKv label="Banco positivo">{bancos.filter((v) => v > 0).length} {qtd(bancos.filter((v) => v > 0).length, 'pessoa', 'pessoas')} · {rotuloSaldo(somaDe(bancos.filter((v) => v > 0)))}</NcKv>
                    <NcKv label="Banco zerado">{bancos.filter((v) => v === 0).length} {qtd(bancos.filter((v) => v === 0).length, 'pessoa', 'pessoas')}</NcKv>
                    <NcKv label="Banco negativo">{bancos.filter((v) => v < 0).length} {qtd(bancos.filter((v) => v < 0).length, 'pessoa', 'pessoas')} · {rotuloSaldo(somaDe(bancos.filter((v) => v < 0)))}</NcKv>
                    <NcKv label="Saldo do time">{rotuloSaldo(somaDe(bancos))} no mês, pelas horas apontadas</NcKv>
                  </NcSection>
                  <NcSection title="Pessoas por área">
                    {porArea.map(([area, n]) => (
                      <NcKv key={area} label={area}>{n} pessoa{n === 1 ? '' : 's'}</NcKv>
                    ))}
                  </NcSection>
                  <NcSection title="O que mudou por último">
                    {auditoria.length === 0 ? <NcEmpty title="Sem atividades registradas" /> : (
                      <NcList>
                        {auditoria.slice(0, 6).map((e) => (
                          <NcRow key={e.id} statica>
                            <span className="nc-row-main"><strong>{e.quem} {e.texto}</strong><small>{new Date(e.em).toLocaleString('pt-BR')}</small></span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                  </NcSection>
                </>
              ) : (
                <>
                  <div className="nc-ficha-acoes">
                    <NcButton size="sm" Icon={Pencil} onClick={() => abrirEdicao(pessoa)}>Editar</NcButton>
                    <NcButton size="sm" variant="quiet" Icon={Activity} onClick={() => setVisao360(pessoa)}>Atividade 360</NcButton>
                    {possoVerAcessos() && (
                      <NcButton size="sm" variant="quiet" Icon={FileSpreadsheet} onClick={() => onIr(`relatorios/linha-do-tempo+${pessoa.id}`)}>Linha do tempo de acessos</NcButton>
                    )}
                    {pessoa.ativo && pessoa.id !== CURRENT_USER.colaborador_id && (
                      <NcButton size="sm" variant="quiet" Icon={MessageSquareText} onClick={() => onIr(`chat/${dmId(CURRENT_USER.colaborador_id, pessoa.id)}`)}>Mensagem</NcButton>
                    )}
                    {pessoa.ativo
                      ? <NcButton size="sm" variant="quiet" Icon={UserX} onClick={() => abrirDesligamento(pessoa)}>Desligar</NcButton>
                      : <NcButton size="sm" Icon={UserCheck} onClick={() => reativar(pessoa)}>Reativar</NcButton>}
                  </div>

                  <NcSection title={pessoa.nome}>
                    <NcAvatar iniciais={pessoa.iniciais} foto={pessoa.foto} online={pessoa.online && pessoa.ativo} />
                    <NcKv label="Cargo">{pessoa.cargo} · {pessoa.nivel}</NcKv>
                    <NcKv label="Área">{pessoa.dept}</NcKv>
                    <NcKv label="E-mail">{pessoa.email || '—'}</NcKv>
                    {pessoa.telefone && <NcKv label="Telefone">{pessoa.telefone}</NcKv>}
                    {pessoa.nascimento && <NcKv label="Nascimento">{pessoa.nascimento}</NcKv>}
                    {pessoa.contratacao && <NcKv label="Contratação">{pessoa.contratacao}</NcKv>}
                    {pessoa.admissao && <NcKv label="Admissão">{pessoa.admissao} · {quando(pessoa.admissao)}</NcKv>}
                    {pessoa.carga && <NcKv label="Carga horária">{pessoa.carga}</NcKv>}
                    {(pessoa.projetos || []).length > 0 && <NcKv label="Projetos">{projetosDela(pessoa)}</NcKv>}
                    <NcKv label="Usuário do sistema">{usuarioDe(pessoa.id) ? `${usuarioDe(pessoa.id).nome} (${usuarioDe(pessoa.id).email})` : 'sem acesso ao sistema'}</NcKv>
                    {usuarioDe(pessoa.id) && <NcKv label="Perfil de acesso">{store.get('papeis', usuarioDe(pessoa.id).papel_id)?.nome || '—'}</NcKv>}
                    <NcKv label="Agora">{pessoa.ativo ? (pessoa.online ? 'Conectado' : 'Fora do sistema') : 'Desligado'}</NcKv>
                  </NcSection>

                  {!pessoa.ativo && pessoa.desligamento && (
                    <NcSection title="Desligamento">
                      <NcKv label="Tipo">{pessoa.desligamento.tipo}</NcKv>
                      <NcKv label="Data">{pessoa.desligamento.data}</NcKv>
                      <NcKv label="Aviso prévio">{pessoa.desligamento.aviso || '—'}</NcKv>
                      <NcKv label="Motivo">{pessoa.desligamento.motivo || '—'}</NcKv>
                      {pessoa.desligamento.acesso_bloqueado && <NcKv label="Acesso">login bloqueado no desligamento</NcKv>}
                      <NcKv label="Registrado por">{pessoa.desligamento.por} · {pessoa.desligamento.em}</NcKv>
                    </NcSection>
                  )}

                  <NcSection title="Carga de trabalho">
                    <NcProgress value={Math.min(100, Math.round((carga.abertas / LIMITE) * 100))} tone={carga.abertas >= LIMITE ? 'coral' : 'green'} />
                    <NcKv label="Tarefas abertas">{carga.abertas} de {LIMITE} que cabem bem</NcKv>
                    <NcKv label="Atrasadas">{carga.atrasadas}</NcKv>
                  </NcSection>

                  {pessoa.ativo && (
                    <NcSection title="Banco de horas do mês">
                      <NcKv label="Saldo">{rotuloSaldo(banco.saldo)}</NcKv>
                      <NcKv label="Apontadas">{String(banco.apontado).replace('.', ',')} h</NcKv>
                      <NcKv label="Esperadas até ontem">{String(banco.esperado).replace('.', ',')} h · {String(Math.round(horasPorDia(pessoa) * 10) / 10).replace('.', ',')} h por dia de escala</NcKv>
                      <NcButton size="sm" variant="quiet" Icon={Clock4} onClick={() => onIr('horas')}>Ver horas apontadas</NcButton>
                    </NcSection>
                  )}

                  <NcSection title="Fazendo agora">
                    {dela.length === 0 ? (
                      <NcEmpty Icon={SquareCheckBig} title="Nada aberto">Essa pessoa está livre para pegar algo novo.</NcEmpty>
                    ) : (
                      <NcList>
                        {dela.map((t) => (
                          <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)}>
                            <span className="nc-row-main">
                              <strong>{t.titulo}</strong>
                              <small>{t.codigo} · {nomeProjeto(t.projeto_id)} · {quando(t.prazo)}</small>
                            </span>
                            <span className="nc-row-side">
                              {ehAtrasada(t) && <NcTag tone="coral" dot>Atrasada</NcTag>}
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
          Icon: UsersRound,
          title: pessoa ? `${pessoa.nome} — ${carga.abertas} ${qtd(carga.abertas, 'aberta', 'abertas')}` : `${ativos.length} pessoas na equipe`,
          subtitle: pessoa ? `${pessoa.cargo} · ${carga.atrasadas} atrasada${carga.atrasadas === 1 ? '' : 's'}` : `${ativos.filter((c) => c.online).length} conectadas agora`,
        }}
        action={{ Icon: UserPlus, title: 'Nova pessoa', subtitle: 'Nome, cargo e contato', onClick: abrirNovo }}
      />

      {editando && (
        <NcModal
          title={editando === 'novo' ? 'Quem está chegando?' : `Editar ${form.nome || 'pessoa'}`}
          description="Com nome, área e cargo a pessoa já pode receber tarefas. O resto pode vir depois."
          fecharLabel="Cancelar"
          acaoLabel={editando === 'novo' ? 'Incluir na equipe' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {editando === 'novo' && <SugestaoFluxo rota="fluxo-admissao" texto="Admissão completa, com acesso, padrinho e primeira tarefa?" onIr={onIr} />}
          <NcSection title="Dados pessoais">
            <NcTexto label="Qual é o nome completo?" value={form.nome} onChange={muda('nome')} erro={erro('nome')} autoFocus />
            <div className="nc-chips">
              <NcAvatar iniciais={iniciaisDe(form.nome) || '··'} foto={form.foto} />
              <label className="nc-btn sm">
                <Camera strokeWidth={1.8} aria-hidden="true" />
                {form.foto ? 'Trocar a foto' : 'Enviar uma foto (opcional)'}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="nc-visualmente-oculto" onChange={(e) => { enviarFoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {form.foto && <NcButton size="sm" variant="quiet" Icon={ImageOff} onClick={() => setForm((f) => ({ ...f, foto: '' }))}>Tirar a foto</NcButton>}
            </div>
            <div className="nc-form-row">
              <NcEmail label="E-mail de trabalho" value={form.email} onChange={muda('email')} erro={erro('email')} opcional />
              <NcTelefone value={form.telefone} onChange={muda('telefone')} erro={erro('telefone')} opcional />
            </div>
            <div className="nc-form-row">
              <NcData label="Quando nasceu?" value={form.nascimento} onChange={muda('nascimento')} opcional />
              <NcSelect
                label="Usuário do sistema (login)"
                value={form.usuario_id}
                onChange={escolherLogin}
                options={[{ value: '', label: 'Sem acesso ao sistema' }, ...usuarios.map((u) => ({ value: u.id, label: `${u.nome} (${u.email || 'sem e-mail'})` }))]}
              />
            </div>
            {form.usuario_id && (
              <NcSelect
                label="Perfil de acesso"
                value={form.papel_id}
                onChange={muda('papel_id')}
                options={opcoesPerfil()}
              />
            )}
          </NcSection>
          <NcSection title="Dados profissionais">
            <div className="nc-form-row">
              <NcSelect label="Em que área?" value={form.dept} onChange={muda('dept')} options={opcoesDe('departamento', form.dept, 'Escolha a área')} />
              <NcSelect label="Qual é o cargo?" value={form.cargo} onChange={muda('cargo')} options={opcoesDe('cargo', form.cargo, 'Escolha o cargo')} />
            </div>
            {(erro('dept') || erro('cargo')) && <span className="nc-label">{erro('dept') || erro('cargo')}</span>}
            <div className="nc-form-row">
              <NcSelect label="Qual o nível?" value={form.nivel} onChange={muda('nivel')} options={opcoesDe('nivel', form.nivel)} />
              <NcSelect label="Como foi contratada?" value={form.contratacao} onChange={muda('contratacao')} options={[{ value: '', label: 'Ainda não sei' }, ...CONTRATACOES]} />
            </div>
            <div className="nc-form-row">
              <NcData label="Quando foi admitida?" value={form.admissao} onChange={muda('admissao')} opcional />
              <NcSelect label="Carga horária" value={form.carga} onChange={muda('carga')} options={[{ value: '', label: 'Não definida' }, ...CARGAS]} />
            </div>
            <span className="nc-label">Em quais projetos?</span>
            <div className="nc-opcoes">
              {projetos.map((p) => (
                <NcCheckbox
                  key={p.id}
                  label={p.nome}
                  checked={form.projetos.includes(p.id)}
                  onChange={(m) => setForm((f) => ({ ...f, projetos: m ? [...f.projetos, p.id] : f.projetos.filter((x) => x !== p.id) }))}
                />
              ))}
            </div>
          </NcSection>
          {editando === 'novo' && (
            <NcSwitch
              label="Começar as boas-vindas"
              descricao="Abre a lista de entrada (notebook, acessos, padrinho…) em Entrada e saída."
              checked={form.boasVindas}
              onChange={muda('boasVindas')}
            />
          )}
        </NcModal>
      )}

      {organograma && (
        <NcModal title="Organograma" description="Quem está em cada área, hoje." fecharLabel="Fechar" onClose={() => setOrganograma(false)}>
          {porArea.map(([area]) => (
            <NcSection key={area} title={area}>
              <NcList>
                {ativos.filter((c) => (c.dept || 'Sem área') === area).map((c) => (
                  <NcRow key={c.id} onClick={() => { setOrganograma(false); setSelecionado(c.id); }}>
                    <span className="nc-row-lead"><NcAvatar iniciais={c.iniciais} foto={c.foto} online={c.online} size="sm" /></span>
                    <span className="nc-row-main"><strong>{c.nome}</strong><small>{c.cargo} · {c.nivel}</small></span>
                  </NcRow>
                ))}
              </NcList>
            </NcSection>
          ))}
        </NcModal>
      )}

      {visao360 && <Pessoa360 pessoa={visao360} onFechar={() => setVisao360(null)} onIr={onIr} />}
    </>
  );
}
