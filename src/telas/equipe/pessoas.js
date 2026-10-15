import { store } from '../../dados/store.js';
import { opCadastro } from '../../app/opcoes.js';
import { comNovo } from '../../neo/cadastroRapido.js';
import { lerBR } from '../../dados/datas.js';

/* Listas e contas do cadastro de pessoas (NewCollaboratorModal,
   DesligarColaboradorModal e TeamView do RainByte).

   Departamento, cargo e nível vêm de Configurações → Cadastros
   (o ManagedSelect do original). Enquanto o tipo não existir no
   cadastro, vale a lista padrão do RainByte. */

const PADRAO = {
  departamento: ['Desenvolvimento', 'Suporte', 'Comercial', 'Financeiro', 'Design', 'Projetos', 'Administrativo', 'Infraestrutura', 'Diretoria'],
  cargo: ['Tech Lead', 'Full Stack Dev', 'Backend Dev', 'Frontend Dev', 'QA Engineer', 'UX Designer', 'Suporte N2', 'CS Specialist', 'Analista de Sistemas', 'DevOps', 'Product Owner', 'Analista Financeiro'],
  nivel: ['Júnior', 'Pleno', 'Sênior'],
};

/** Opções de um cadastro, garantindo que o valor atual (dado antigo) continue escolhível. */
export function opcoesDe(tipo, atual, vazio) {
  const doCadastro = opCadastro(tipo).map((o) => o.value);
  const base = doCadastro.length ? doCadastro : PADRAO[tipo] || [];
  const lista = atual && !base.includes(atual) ? [atual, ...base] : base;
  // Marcada com o cadastro: o seletor ganha o "+" (valor = nome do item).
  return comNovo([...(vazio ? [{ value: '', label: vazio }] : []), ...lista.map((v) => ({ value: v, label: v }))], `cadastro:${tipo}`);
}

export const CONTRATACOES = ['CLT', 'PJ', 'Estágio', 'Freelancer', 'Temporário'];
export const CARGAS = ['20h por semana', '30h por semana', '40h por semana', '44h por semana'];

export const TIPOS_DESLIGAMENTO = [
  'Pedido de demissão', 'Demissão sem justa causa', 'Demissão por justa causa', 'Rescisão de contrato',
  'Fim de contrato (prazo determinado)', 'Acordo (Lei 13.467/2017)', 'Aposentadoria', 'Outro',
];
export const AVISOS_PREVIOS = ['Não se aplica', 'Trabalhado', 'Indenizado', 'Dispensado'];

/** Usuário de login vinculado a esta pessoa (usuarios.colaborador_id). */
export const usuarioDe = (colabId) => store.list('usuarios').find((u) => u.colaborador_id === colabId) || null;

/** Liga (ou desliga, com '') o usuário de login a esta pessoa — um usuário por pessoa. */
export function vincularUsuario(colabId, usuarioId) {
  store.list('usuarios').forEach((u) => {
    if (u.colaborador_id === colabId && u.id !== usuarioId) store.update('usuarios', u.id, { colaborador_id: null });
  });
  if (usuarioId) store.update('usuarios', usuarioId, { colaborador_id: colabId });
}

/* ---------- perfil de acesso ----------
   No original o "Perfil de acesso" do NewCollaboratorModal era um
   ManagedSelect do tipo `perfil` (e, por engano, ia parar no campo
   nível). No Neo o tipo `perfil` é a própria lista de papéis de
   Usuários e permissões, então o perfil escolhido aqui é o papel do
   login vinculado — e passa a valer de verdade. */

export const opcoesPerfil = () => store.list('papeis').map((p) => ({ value: p.id, label: p.nome }));

/** Troca o papel do login vinculado (exige usuario:gerenciar — quem chama confere). */
export function definirPerfil(usuarioId, papelId) {
  const u = usuarioId && store.get('usuarios', usuarioId);
  if (!u || !papelId || u.papel_id === papelId) return false;
  store.update('usuarios', u.id, { papel_id: papelId });
  return true;
}

/* ---------- foto ----------
   O original tinha "FOTO (OPCIONAL)" (arrastar imagem) e o seletor
   de avatar retrô. Aqui é a foto de verdade: reduzida a 192 px no
   navegador e guardada na ficha (campo `foto`), como em
   Configurações → Você. */

const FOTO_LADO = 192;
export function reduzirFoto(arquivo) {
  return new Promise((ok, falhou) => {
    if (!arquivo || !/^image\//.test(arquivo.type)) { falhou(new Error('escolha uma imagem (PNG, JPG ou WEBP)')); return; }
    if (arquivo.size > 5 * 1024 * 1024) { falhou(new Error('foto muito grande — até 5 MB')); return; }
    const leitor = new FileReader();
    leitor.onerror = () => falhou(new Error('não deu para ler o arquivo'));
    leitor.onload = () => {
      const img = new Image();
      img.onerror = () => falhou(new Error('o arquivo não é uma imagem'));
      img.onload = () => {
        const lado = Math.min(img.width, img.height);
        const tela = document.createElement('canvas');
        tela.width = FOTO_LADO; tela.height = FOTO_LADO;
        tela.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, FOTO_LADO, FOTO_LADO);
        ok(tela.toDataURL('image/jpeg', 0.85));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

/** Aniversariantes do mês corrente, por dia. */
export function aniversariantes(colaboradores, hoje = new Date()) {
  return colaboradores
    .filter((c) => c.ativo && lerBR(c.nascimento)?.getMonth() === hoje.getMonth())
    .map((c) => ({ c, dia: lerBR(c.nascimento).getDate() }))
    .sort((a, b) => a.dia - b.dia);
}

/* ---------- banco de horas ----------
   O original deixava o card "Banco de horas" vazio ("requer
   apontamento"). Aqui ele é derivado — nunca digitado:

     esperado  = dias de trabalho da escala, do dia 1 até ontem,
                 sem os dias de ausência aprovada × horas por dia
     apontado  = soma das horas registradas no mês (Horas)
     saldo     = apontado − esperado

   Horas por dia: carga semanal da ficha ÷ dias da escala; sem
   carga, Configurações → Pessoas → "Horas por dia" (padrão 8). */

const ESCALA_DIAS_PADRAO = [1, 2, 3, 4, 5];

export function horasPorDia(c) {
  const dias = (c.escala?.dias || ESCALA_DIAS_PADRAO).length || 5;
  const semanal = Number(/(\d+)/.exec(String(c.carga || ''))?.[1]);
  if (semanal) return semanal / dias;
  return Number(store.settings().pessoas?.jornada) || 8;
}

const mesmoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Banco de horas do mês corrente de uma pessoa, em horas. */
export function bancoDeHoras(c, horas, ausencias, hoje = new Date()) {
  const dias = c.escala?.dias || ESCALA_DIAS_PADRAO;
  const fora = ausencias.filter((a) => a.colaborador_id === c.id && a.status === 'aprovada')
    .map((a) => [lerBR(a.inicio), lerBR(a.fim || a.inicio)]).filter(([i, f]) => i && f);
  const admitido = lerBR(c.admissao);
  let diasDevidos = 0;
  for (let d = new Date(hoje.getFullYear(), hoje.getMonth(), 1); d < hoje && !mesmoDia(d, hoje); d.setDate(d.getDate() + 1)) {
    if (!dias.includes(d.getDay())) continue;
    if (admitido && d < admitido) continue;
    if (fora.some(([i, f]) => d >= i && d <= f)) continue;
    diasDevidos += 1;
  }
  const esperado = Math.round(diasDevidos * horasPorDia(c) * 10) / 10;
  const apontado = horas.filter((h) => h.colaborador_id === c.id)
    .filter((h) => { const d = lerBR(h.data); return d && d.getMonth() === hoje.getMonth() && d.getFullYear() === hoje.getFullYear(); })
    .reduce((s, h) => s + (Number(h.horas) || 0), 0);
  return { esperado, apontado: Math.round(apontado * 10) / 10, saldo: Math.round((apontado - esperado) * 10) / 10 };
}

/** 12.5 → "+12h30"; -3 → "−3h00". */
export function rotuloSaldo(h) {
  const v = Math.abs(Math.round(h * 60));
  return `${h < 0 ? '−' : '+'}${Math.floor(v / 60)}h${String(v % 60).padStart(2, '0')}`;
}
