import React from 'react';
import { KeyRound, Users, ShieldCheck, UserX, UserCheck, UserPlus, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcKv, NcSelect } from '../../neo';
import { NcCheckbox } from '../../neo/NcFields.jsx';
import { store, nomeColaborador, iniciaisDe, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { paiDe } from '../../app/catalogo.js';
import { qtd } from '../../dados/texto.js';

/* Usuários e permissões (UsuariosView do RainByte): quem entra
   no sistema e o que cada papel pode fazer.

   Três camadas, como no original:
     1. Papel → lista de permissões (matriz editada na ficha do papel).
     2. Ajuste por usuário → "Permitir" concede além do papel,
        "Bloquear" tira mesmo que o papel tenha (permissoes_extra /
        permissoes_bloq). Bloqueio vence tudo.
     3. Administrador (*) tem tudo e não pode ser restringido,
        editado nem inativado por aqui.

   O convite por e-mail de verdade roda numa Edge Function
   (invite-user) — aqui fica o cadastro. */

export const PERMISSOES = [
  { code: 'projeto:criar', label: 'Criar projetos', area: 'Projetos' },
  { code: 'projeto:editar', label: 'Editar projetos', area: 'Projetos' },
  { code: 'tarefa:mover', label: 'Mover tarefas', area: 'Projetos' },
  { code: 'tarefa:atribuir', label: 'Atribuir tarefas', area: 'Projetos' },
  { code: 'reuniao:criar', label: 'Marcar reuniões', area: 'Reuniões' },
  { code: 'chamado:atender', label: 'Atender chamados', area: 'Suporte' },
  { code: 'chamado:fechar', label: 'Encerrar chamados', area: 'Suporte' },
  { code: 'atendimento:ver_todos', label: 'Ver atendimentos de todos os departamentos', area: 'Suporte' },
  { code: 'atendimento:enviar', label: 'Responder ao cliente', area: 'Suporte' },
  // Códigos que o original checava com iCan() e o Neo também checa.
  { code: 'atendimento:bloquear', label: 'Bloquear contatos', area: 'Suporte' },
  { code: 'whatsapp:conectar', label: 'Conectar o WhatsApp', area: 'Suporte' },
  { code: 'whatsapp:desconectar', label: 'Desconectar o WhatsApp', area: 'Suporte' },
  { code: 'financeiro:lancar', label: 'Lançar no financeiro', area: 'Financeiro' },
  { code: 'financeiro:aprovar', label: 'Aprovar despesas', area: 'Financeiro' },
  // As telas de Equipe checam ausencia:aprovar e reembolso:aprovar (como
  // o iCan do original); aprovacao:decidir não é checado em lugar nenhum.
  { code: 'ausencia:aprovar', label: 'Aprovar ausências e férias', area: 'Equipe' },
  { code: 'reembolso:aprovar', label: 'Aprovar reembolsos', area: 'Equipe' },
  { code: 'colaborador:desligar', label: 'Desligar pessoas da equipe', area: 'Equipe' },
  { code: 'escala:gerenciar', label: 'Mudar a escala de trabalho', area: 'Equipe' },
  { code: 'relatorio:exportar', label: 'Exportar relatórios', area: 'Relatórios' },
  // relatorio:atendimento — a aba Atendimento dos relatórios (no original, filtro das TABS).
  { code: 'relatorio:atendimento', label: 'Ver relatórios de atendimento', area: 'Relatórios' },
  // comunicacao:broadcast do original — publicar no mural do time.
  { code: 'comunicacao:publicar', label: 'Publicar comunicados', area: 'Comunicação' },
  { code: 'cadastro:criar', label: 'Cadastrar e editar itens das listas (Cadastros)', area: 'Cadastros' },
  { code: 'cadastro:remover', label: 'Remover itens das listas (Cadastros)', area: 'Cadastros' },
  { code: 'cliente:criar', label: 'Cadastrar e editar clientes', area: 'Cadastros' },
  { code: 'cliente:remover', label: 'Remover clientes', area: 'Cadastros' },
  { code: 'colaborador:criar', label: 'Cadastrar pessoas na equipe', area: 'Cadastros' },
  { code: 'usuario:gerenciar', label: 'Gerenciar usuários', area: 'Sistema' },
  { code: 'config:editar', label: 'Mudar configurações', area: 'Sistema' },
  { code: 'dados:limpar_log', label: 'Apagar eventos antigos da auditoria', area: 'Sistema' },
  { code: 'sistema:resetar', label: 'Zerar o app para produção', area: 'Sistema' },
  { code: 'dados:exportar', label: 'Baixar cópia de todos os dados', area: 'Sistema' },
];

const AREAS_PERMISSAO = [...new Set(PERMISSOES.map((x) => x.area))];

/* ---------- O que cada papel VÊ (ROLE_VISIBLE / canSeeModule) ----------
   Áreas do Início que dependem do papel. O resto (Meu Dia, Painel,
   Chat, Avisos, Ajuda, Meu perfil) todo mundo vê. O papel pode ter
   a própria lista (`ver`); sem ela, vale o padrão do RainByte. */
export const AREAS_VISIVEIS = [
  { id: 'tarefas', label: 'Tarefas' },
  { id: 'projetos', label: 'Projetos' },
  { id: 'reunioes', label: 'Reuniões' },
  { id: 'comercial', label: 'Comercial' },
  { id: 'suporte', label: 'Suporte' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'equipe', label: 'Equipe' },
  { id: 'conhecimento', label: 'Conhecimento' },
  { id: 'relatorios', label: 'Relatórios' },
  { id: 'metas', label: 'Metas e OKRs' },
  { id: 'orcaone', label: 'OrcaOne' },
  { id: 'configuracoes', label: 'Configurações' },
];
const VISIVEL_PADRAO = {
  GESTOR: ['tarefas', 'projetos', 'reunioes', 'equipe', 'comercial', 'suporte', 'conhecimento', 'relatorios', 'metas'],
  COLABORADOR: ['tarefas', 'projetos', 'reunioes', 'conhecimento', 'equipe'],
  SUPORTE: ['suporte', 'comercial', 'conhecimento'],
  FINANCEIRO: ['financeiro', 'relatorios', 'comercial'],
};
const SOLTAS = new Set(['tarefas', 'relatorios', 'metas']);

/** Áreas que o papel vê (null = todas). */
export function areasDoPapel(p) {
  if (!p || temTudo(p)) return null;
  if (Array.isArray(p.ver)) return p.ver;
  return VISIVEL_PADRAO[p.codigo] || null;
}

/** Área de uma rota: casa/x → x; tela de uma casa → a casa; soltas → elas mesmas. */
export function areaDaRota(id) {
  const base = String(id || '').split('/')[0] === 'casa' ? String(id) : String(id || '').split('/')[0];
  if (base.startsWith('casa/')) return base.slice(5);
  const pai = paiDe(base);
  if (pai) return pai.slice(5);
  return SOLTAS.has(base) ? base : null;
}

/** "Eu vejo esta tela/casa?" — o gate do Início, das casas e das rotas. */
export function possoVer(id, u = usuarioAtual()) {
  if (!u) return true;
  const area = areaDaRota(id);
  if (!area) return true;
  const ver = areasDoPapel(store.get('papeis', u.papel_id));
  return !ver || ver.includes(area);
}

export const STATUS_USUARIO = [
  { value: 'ativo', label: 'Ativo' },
  { value: 'ferias', label: 'De férias' },
  { value: 'inativo', label: 'Inativo' },
];

const papel = (id) => store.get('papeis', id);
const temTudo = (p) => (p?.permissoes || []).includes('*');
/** Situação do usuário — registros antigos só têm `ativo`. */
export const statusDe = (u) => u?.status || (u?.ativo === false ? 'inativo' : 'ativo');
const rotuloStatus = (u) => STATUS_USUARIO.find((s) => s.value === statusDe(u))?.label || 'Ativo';

/** Pode? Papel + ajuste do usuário. Bloqueio vence; admin pode tudo. */
export function usuarioPode(u, code) {
  const p = papel(u?.papel_id);
  if (temTudo(p)) return true;
  if ((u?.permissoes_bloq || []).includes(code)) return false;
  if ((u?.permissoes_extra || []).includes(code)) return true;
  return (p?.permissoes || []).includes(code);
}

/** Usuário logado: pelo colaborador vinculado, depois pelo nome. */
export function usuarioAtual() {
  const lista = store.list('usuarios');
  return lista.find((u) => u.colaborador_id && u.colaborador_id === CURRENT_USER.colaborador_id)
    || lista.find((u) => u.nome === CURRENT_USER.nome) || null;
}

/** "Eu posso?" — sem usuário cadastrado (modo local novo), libera. */
export function euPosso(code) {
  const u = usuarioAtual();
  return u ? usuarioPode(u, code) : true;
}

const SEM_GERENCIAR = 'Seu papel não pode gerenciar usuários e papéis. Peça a um administrador.';
/** Gate das ações desta tela (usuario:gerenciar). */
function gerencia(onAviso) {
  if (euPosso('usuario:gerenciar')) return true;
  onAviso?.(SEM_GERENCIAR);
  return false;
}

/** Vínculo usuário ↔ pessoa da equipe (colaborador.user_id). */
function vincular(u) {
  if (u.colaborador_id && store.get('colaboradores', u.colaborador_id)?.user_id !== u.id) {
    store.update('colaboradores', u.colaborador_id, { user_id: u.id });
  }
}

function AjustePorUsuario({ u, onAviso }) {
  const p = papel(u.papel_id);
  if (temTudo(p)) return <NcSection title="O que pode fazer"><NcKv label="Acesso">Tudo — é administrador e não pode ser restringido.</NcKv></NcSection>;
  const estado = (code) => ((u.permissoes_extra || []).includes(code) ? 'permitir' : (u.permissoes_bloq || []).includes(code) ? 'bloquear' : 'herdar');
  const mudar = (x, v) => {
    if (!gerencia(onAviso)) return;
    const extra = (u.permissoes_extra || []).filter((c) => c !== x.code);
    const bloq = (u.permissoes_bloq || []).filter((c) => c !== x.code);
    if (v === 'permitir') extra.push(x.code);
    if (v === 'bloquear') bloq.push(x.code);
    store.update('usuarios', u.id, { permissoes_extra: extra, permissoes_bloq: bloq });
    onAviso(v === 'herdar' ? `${x.label}: volta a seguir o papel.` : `${u.nome}: ${v === 'permitir' ? 'pode' : 'não pode'} ${x.label.toLowerCase()}.`);
  };
  const doPapel = (code) => (p?.permissoes || []).includes(code);
  return (
    <>
      <NcSection title="O que pode fazer">
        <NcKv label="Resumo">
          {PERMISSOES.filter((x) => usuarioPode(u, x.code)).length} de {PERMISSOES.length} permissões
          {(u.permissoes_extra?.length || u.permissoes_bloq?.length) ? ` · ${u.permissoes_extra?.length || 0} a mais e ${u.permissoes_bloq?.length || 0} bloqueadas neste usuário` : ' · igual ao papel'}
        </NcKv>
        <NcKv label="Como funciona">“Permitir” dá além do papel; “Bloquear” tira mesmo que o papel tenha. Bloqueio vence.</NcKv>
      </NcSection>
      {/* Agrupado por área, como o UserPermsModal do original. */}
      {AREAS_PERMISSAO.map((area) => (
        <NcSection key={area} title={area}>
          {PERMISSOES.filter((x) => x.area === area).map((x) => (
            <NcSelect
              key={x.code}
              label={`${x.label} — o papel ${doPapel(x.code) ? 'permite' : 'não permite'}`}
              value={estado(x.code)}
              onChange={(v) => mudar(x, v)}
              options={[
                { value: 'herdar', label: `Seguir o papel (${doPapel(x.code) ? 'pode' : 'não pode'})` },
                { value: 'permitir', label: 'Permitir para este usuário' },
                { value: 'bloquear', label: 'Bloquear para este usuário' },
              ]}
            />
          ))}
        </NcSection>
      ))}
    </>
  );
}

const usuarios = {
  colecao: 'usuarios',
  depende: ['papeis', 'colaboradores'],
  nomePlural: 'usuários',
  objetivo: (t) => `${t.filter((u) => statusDe(u) !== 'inativo').length} usuários ativos · ${t.filter((u) => statusDe(u) === 'inativo').length} inativos`,
  busca: (u) => `${u.nome} ${u.email} ${papel(u.papel_id)?.nome}`,
  chips: [
    { id: 'ferias', label: 'De férias', filtro: (u) => statusDe(u) === 'ferias' },
    { id: 'inativos', label: 'Inativos', filtro: (u) => statusDe(u) === 'inativo' },
    { id: 'ajustados', label: 'Com ajuste próprio', filtro: (u) => (u.permissoes_extra?.length || 0) + (u.permissoes_bloq?.length || 0) > 0 },
  ],
  ordenar: (a, b) => a.nome.localeCompare(b.nome),
  metricas: (t) => [
    { label: 'Usuários', value: t.length, hint: 'contas de acesso', tone: 'blue' },
    { label: 'Ativos', value: t.filter((u) => statusDe(u) === 'ativo').length, hint: `${t.filter((u) => statusDe(u) === 'ferias').length} de férias`, tone: 'green' },
    { label: 'Papéis', value: store.list('papeis').length, hint: 'definidos', tone: 'purple' },
    { label: 'Com ajuste próprio', value: t.filter((u) => (u.permissoes_extra?.length || 0) + (u.permissoes_bloq?.length || 0) > 0).length, hint: 'além do papel', tone: 'gray' },
  ],
  linha: (u) => ({
    lead: { iniciais: iniciaisDe(u.nome) },
    titulo: u.nome,
    sub: `${u.email} · último acesso ${u.ultimo_acesso || 'nunca entrou'}`,
    tags: [
      { texto: papel(u.papel_id)?.nome || '—', tone: temTudo(papel(u.papel_id)) ? 'purple' : 'blue' },
      statusDe(u) !== 'ativo' && { texto: rotuloStatus(u), tone: statusDe(u) === 'ferias' ? 'gold' : 'gray' },
    ],
  }),
  detalhe: (u) => [
    ['Nome', u.nome], ['E-mail', u.email], ['Papel', papel(u.papel_id)?.nome],
    ['Pessoa da equipe', u.colaborador_id ? nomeColaborador(u.colaborador_id) : 'sem vínculo — usuário sem ficha de RH'],
    ['Situação', statusDe(u) === 'inativo' ? 'Inativo — não consegue entrar' : rotuloStatus(u)],
    ['Último acesso', u.ultimo_acesso || 'nunca entrou'],
  ],
  extra: (u, { onAviso }) => <AjustePorUsuario u={u} onAviso={onAviso} />,
  acoes: (u, { onAviso }) => [
    !temTudo(papel(u.papel_id)) && (statusDe(u) !== 'inativo'
      ? { label: 'Inativar', Icon: UserX, quiet: true, onClick: () => { if (!gerencia(onAviso)) return; store.update('usuarios', u.id, { status: 'inativo', ativo: false }); onAviso(`${u.nome} não consegue mais entrar. Apagar de vez, só no painel do Supabase.`); } }
      : { label: 'Reativar', Icon: UserCheck, onClick: () => { if (!gerencia(onAviso)) return; store.update('usuarios', u.id, { status: 'ativo', ativo: true }); onAviso(`${u.nome} pode entrar de novo.`); } }),
  ],
  // Como no original: o administrador não é editado nem inativado por aqui.
  podeEditar: (u) => !temTudo(papel(u.papel_id)),
  apagar: false,
  campos: [
    { k: 'nome', l: 'Qual é o nome?', t: 'texto', obrigatorio: true, foco: true, meia: true },
    { k: 'email', l: 'E-mail de acesso', t: 'email', obrigatorio: true, meia: true },
    { k: 'papel_id', l: 'Qual papel?', t: 'select', opcoes: () => store.list('papeis').map((p) => ({ value: p.id, label: p.nome })), meia: true },
    { k: 'status', l: 'Qual a situação?', t: 'select', opcoes: STATUS_USUARIO, meia: true },
    { k: 'colaborador_id', l: 'É qual pessoa da equipe?', t: 'select', opcoes: () => opColaboradores('Sem vínculo — usuário sem ficha de RH') },
  ],
  form: {
    titulo: 'Convidar usuário', descricao: 'Com o Supabase ligado, a pessoa recebe um e-mail para criar a senha.', acao: 'Convidar',
    tituloEditar: (f) => `Editar ${f.nome || 'usuário'}`,
    padrao: () => ({ papel_id: store.list('papeis').find((p) => p.codigo === 'COLABORADOR')?.id || 'pa3', colaborador_id: '', status: 'ativo', ativo: true, ultimo_acesso: 'nunca entrou', permissoes_extra: [], permissoes_bloq: [] }),
    validar: (f) => ({
      nome: !euPosso('usuario:gerenciar') ? SEM_GERENCIAR : null,
      email: f.email && store.list('usuarios').some((u) => u.id !== f.id && String(u.email).toLowerCase() === f.email.trim().toLowerCase()) ? 'Já existe um usuário com esse e-mail.' : null,
    }),
    preparar: (d, o) => {
      const status = d.status || statusDe(o);
      return { ...d, email: d.email.toLowerCase(), colaborador_id: d.colaborador_id || null, status, ativo: status !== 'inativo' };
    },
    aoCriar: (u) => vincular(u),
    aoEditar: (u) => vincular(u),
    avisoCriado: (u) => `Convite registrado para ${u.email}.`,
  },
  dock: {
    contexto: (v, sel) => (sel ? { title: sel.nome, subtitle: papel(sel.papel_id)?.nome } : { title: `${v.length} usuários`, subtitle: 'quem entra no sistema' }),
    acao: { Icon: UserPlus, title: 'Convidar usuário', subtitle: 'E-mail e papel' },
  },
};

export const cfgPapeis = {
  colecao: 'papeis',
  depende: ['usuarios'],
  nomePlural: 'papéis',
  objetivo: () => 'Marque o que cada papel pode fazer. Vale na hora para todos com esse papel.',
  busca: (p) => `${p.nome} ${p.descricao}`,
  linha: (p) => ({
    lead: { Icon: ShieldCheck, tone: temTudo(p) ? 'purple' : 'blue' },
    titulo: p.nome,
    sub: `${p.descricao || 'Sem descrição'} · ${store.list('usuarios').filter((u) => u.papel_id === p.id).length} ${qtd(store.list('usuarios').filter((u) => u.papel_id === p.id).length, 'usuário', 'usuários')}`,
    tags: [{ texto: temTudo(p) ? 'Tudo' : `${p.permissoes.length} permissões`, tone: temTudo(p) ? 'purple' : 'gray' }],
  }),
  detalhe: (p) => [['Papel', p.nome], ['Para quem', p.descricao], ['Usuários', store.list('usuarios').filter((u) => u.papel_id === p.id).map((u) => u.nome).join(', ') || 'ninguém ainda']],
  extra: (p, { onAviso }) => (
    <>
      <NcSection title="O que este papel vê no Início">
        {temTudo(p) ? <NcKv label="Telas">Todas.</NcKv> : AREAS_VISIVEIS.map((a) => {
          const ver = areasDoPapel(p) || AREAS_VISIVEIS.map((x) => x.id);
          return (
            <NcCheckbox
              key={a.id}
              label={a.label}
              checked={ver.includes(a.id)}
              onChange={(m) => {
                if (!gerencia(onAviso)) return;
                store.update('papeis', p.id, { ver: m ? [...ver, a.id] : ver.filter((x) => x !== a.id) });
                onAviso(`${p.nome}: ${m ? 'passa a ver' : 'deixa de ver'} ${a.label}.`);
              }}
            />
          );
        })}
      </NcSection>
      <NcSection title="Permissões">
        {temTudo(p) ? <NcKv label="Acesso">O administrador tem tudo e não pode ser restringido.</NcKv> : PERMISSOES.map((x) => (
          <NcCheckbox
            key={x.code}
            label={x.label}
            descricao={x.area}
            checked={p.permissoes.includes(x.code)}
            onChange={(m) => {
              if (!gerencia(onAviso)) return;
              store.update('papeis', p.id, { permissoes: m ? [...p.permissoes, x.code] : p.permissoes.filter((c) => c !== x.code) });
              onAviso(`${p.nome}: ${m ? 'pode' : 'não pode mais'} ${x.label.toLowerCase()}.`);
            }}
          />
        ))}
      </NcSection>
    </>
  ),
  podeEditar: (p) => !temTudo(p),
  podeApagar: (p) => !temTudo(p) && !store.list('usuarios').some((u) => u.papel_id === p.id),
  campos: [
    { k: 'nome', l: 'Nome do papel', t: 'texto', obrigatorio: true, foco: true },
    { k: 'descricao', l: 'Para quem é?', t: 'texto' },
  ],
  form: {
    titulo: 'Novo papel', descricao: 'Começa sem permissões e vendo o mesmo que um colaborador; ajuste na ficha.', acao: 'Criar papel',
    padrao: () => ({ permissoes: [], ver: [...VISIVEL_PADRAO.COLABORADOR] }),
    validar: (f) => ({
      nome: !euPosso('usuario:gerenciar') ? SEM_GERENCIAR
        : f.nome && store.list('papeis').some((p) => p.id !== f.id && p.nome.toLowerCase() === f.nome.trim().toLowerCase()) ? 'Já existe um papel com esse nome.' : null,
    }),
    preparar: (d, o) => ({ ...d, ...(o ? {} : { codigo: d.nome.toUpperCase().replace(/\s+/g, '_') }) }),
  },
  apagar: { descricao: () => 'Só papéis sem usuários podem ser apagados.' },
  dock: { contexto: (v) => ({ title: `${v.length} papéis`, subtitle: `${PERMISSOES.length} permissões no catálogo` }), acao: { Icon: Plus, title: 'Novo papel', subtitle: 'Nome e descrição' } },
};

const cfg = {
  secoes: [
    { id: 'usuarios', label: 'Usuários', Icon: Users, cfg: usuarios },
    { id: 'papeis', label: 'Papéis e permissões', Icon: KeyRound, cfg: cfgPapeis },
  ],
};

export default function Usuarios(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
