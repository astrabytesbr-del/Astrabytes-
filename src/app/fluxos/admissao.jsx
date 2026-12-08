import React from 'react';
import { UserRoundPlus, KeyRound, Link2, CircleSlash, DoorOpen } from 'lucide-react';
import { NcSelect } from '../../neo';
import { NcEscolhaCard, NcEscolhaCards } from '../../neo/NcFlow.jsx';
import { NcTexto, NcEmail, NcTelefone, NcData, NcSwitch } from '../../neo/NcFields.jsx';
import { validarEmail, validarTelefone, digitos } from '../../neo/mascaras.js';
import { store, registrar, iniciaisDe, nomeColaborador } from '../../dados/store.js';
import { hojeBR, lerBR, paraBR } from '../../dados/datas.js';
import { opColaboradores } from '../opcoes.js';
import { euPosso } from '../../telas/sistema/Usuarios.jsx';
import { opcoesDe, CONTRATACOES, CARGAS, vincularUsuario, opcoesPerfil, definirPerfil } from '../../telas/equipe/pessoas.js';
import { abrirProcesso, passos } from '../../telas/equipe/Onboarding.jsx';
import { criarTarefa, avisarPessoa } from '../../telas/tarefas/regras.js';
import { erroData, rotuloDe } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   ADMISSÃO GUIADA — pessoa, função, acesso e chegada
   =========================================================
   Por que é fluxo (Fonte 26 §11): uso pouco frequente, grupos
   relacionados e uma consequência de SEGURANÇA no meio — dar
   acesso ao sistema com um papel. A etapa de acesso só oferece
   convidar/vincular a quem tem “usuario:gerenciar”; para os
   outros, as alternativas aparecem travadas, dizendo por quê.

   No fim: a ficha da pessoa, o login (convite) com o papel
   certo, a lista de entrada com o padrinho como condutor e a
   primeira tarefa já no quadro dela.
   ========================================================= */

const NIVEIS = () => opcoesDe('nivel');
const papelPadrao = () => store.list('papeis').find((p) => p.codigo === 'COLABORADOR')?.id || store.list('papeis')[0]?.id || '';
const loginsLivres = () => store.list('usuarios').filter((u) => !u.colaborador_id);
const emailEmUso = (email) => {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return null;
  return store.list('colaboradores').find((c) => String(c.email || '').toLowerCase() === e) || null;
};
const loginComEmail = (email) => {
  const e = String(email || '').trim().toLowerCase();
  return e ? store.list('usuarios').find((u) => String(u.email || '').toLowerCase() === e) || null : null;
};
const ACESSOS = {
  sem: 'Sem acesso ao sistema',
  convidar: 'Convidar para o AstraBytes',
  vincular: 'Ligar a um login que já existe',
};
const umaSemanaDepois = (br) => { const d = lerBR(br) || new Date(); return paraBR(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)); };

export const fluxoAdmissao = {
  id: 'admissao',
  versao: 1,
  titulo: 'Admissão guiada',
  subtitulo: 'Quem chega, o que vai fazer, o que pode acessar e como é recebido.',
  Icon: UserRoundPlus,
  tone: 'skyblue',

  bloqueio: () => (euPosso('colaborador:criar') ? null
    : 'Seu papel não permite cadastrar pessoas na equipe (falta a permissão “colaborador:criar”). Peça a um administrador em Usuários e permissões.'),

  inicial: () => ({
    nome: '', email: '', telefone: '', nascimento: '',
    dept: '', cargo: '', nivel: 'Pleno', contratacao: 'CLT', carga: '40h por semana', admissao: hojeBR(),
    acesso: '', papel_id: papelPadrao(), usuario_id: '',
    boasVindas: true, padrinho_id: '', primeira_tarefa: '',
  }),

  descrever: (d) => [d.nome, d.cargo].filter(Boolean).join(' · ') || 'pessoa sem nome ainda',

  etapas: (d) => [
    {
      id: 'pessoa',
      nome: 'Quem é',
      pergunta: 'Quem está chegando?',
      validar: (x) => ({
        nome: !x.nome.trim() ? 'Escreva o nome.' : null,
        email: !x.email.trim() ? 'Escreva o e-mail de trabalho.' : validarEmail(x.email)
          || (emailEmUso(x.email) ? `Esse e-mail já é de ${emailEmUso(x.email).nome}.` : null),
        telefone: validarTelefone(x.telefone),
        nascimento: x.nascimento ? erroData(x.nascimento, 'o nascimento', 'past-only') : null,
      }),
      resumo: (x) => [['Nome', x.nome], ['E-mail', x.email], ['Telefone', x.telefone || '—'], ['Nascimento', x.nascimento || '—']],
      render: ({ dados, muda, erro }) => (
        <>
          <NcTexto label="Qual é o nome completo?" value={dados.nome} onChange={muda('nome')} erro={erro('nome')} />
          <div className="nc-form-row">
            <NcEmail label="E-mail de trabalho" value={dados.email} onChange={muda('email')} erro={erro('email')} />
            <NcTelefone value={dados.telefone} onChange={muda('telefone')} erro={erro('telefone')} opcional />
          </div>
          <NcData label="Data de nascimento" value={dados.nascimento} onChange={muda('nascimento')} erro={erro('nascimento')} opcional politica="past-only" />
        </>
      ),
    },
    {
      id: 'funcao',
      nome: 'Função',
      pergunta: 'O que vai fazer, e desde quando?',
      validar: (x) => ({
        dept: !x.dept ? 'Escolha a área.' : null,
        cargo: !x.cargo ? 'Escolha o cargo.' : null,
        admissao: erroData(x.admissao, 'a data de admissão'),
      }),
      resumo: (x) => [['Área', x.dept], ['Cargo', `${x.cargo} · ${x.nivel}`], ['Contratação', `${x.contratacao} · ${x.carga}`], ['Admissão', x.admissao]],
      render: ({ dados, muda, erro }) => (
        <>
          <div className="nc-form-row">
            <NcSelect label="Em que área?" value={dados.dept} onChange={muda('dept')} options={opcoesDe('departamento', dados.dept, 'Escolha a área')} />
            <NcSelect label="Qual cargo?" value={dados.cargo} onChange={muda('cargo')} options={opcoesDe('cargo', dados.cargo, 'Escolha o cargo')} />
          </div>
          {(erro('dept') || erro('cargo')) && <p className="nc-note">{erro('dept') || erro('cargo')}</p>}
          <div className="nc-form-row">
            <NcSelect label="Qual nível?" value={dados.nivel} onChange={muda('nivel')} options={NIVEIS()} />
            <NcSelect label="Contratação" value={dados.contratacao} onChange={muda('contratacao')} options={CONTRATACOES.map((v) => ({ value: v, label: v }))} />
          </div>
          <div className="nc-form-row">
            <NcSelect label="Carga horária" value={dados.carga} onChange={muda('carga')} options={CARGAS.map((v) => ({ value: v, label: v }))} />
            <NcData label="Admissão" value={dados.admissao} onChange={muda('admissao')} erro={erro('admissao')} />
          </div>
        </>
      ),
    },
    {
      id: 'acesso',
      nome: 'Acesso',
      pergunta: 'O que pode acessar no sistema?',
      ajuda: 'O papel decide o que a pessoa vê e faz. Dá para ajustar depois, item por item, em Usuários e permissões.',
      validar: (x) => ({
        acesso: !x.acesso ? 'Escolha como fica o acesso.' : null,
        papel_id: x.acesso !== 'sem' && x.acesso && !x.papel_id ? 'Escolha o papel.' : null,
        usuario_id: x.acesso === 'vincular' && !x.usuario_id ? 'Escolha o login.' : null,
        email: x.acesso === 'convidar' && loginComEmail(x.email) ? `Já existe um login com ${x.email} — use “Ligar a um login que já existe”.` : null,
      }),
      resumo: (x) => [
        ['Acesso', ACESSOS[x.acesso]],
        x.acesso === 'vincular' && ['Login', store.get('usuarios', x.usuario_id)?.email],
        x.acesso !== 'sem' && ['Papel', rotuloDe(opcoesPerfil(), x.papel_id)],
      ],
      render: ({ dados, set, muda, erro }) => {
        const gerencia = euPosso('usuario:gerenciar');
        const motivo = 'Seu papel não tem “usuario:gerenciar”.';
        return (
          <>
            <NcEscolhaCards>
              <NcEscolhaCard Icon={CircleSlash} tone="gray" titulo={ACESSOS.sem} descricao="Só a ficha de RH. O acesso pode ser dado depois." selecionado={dados.acesso === 'sem'} onClick={() => set('acesso', 'sem')} />
              <NcEscolhaCard Icon={KeyRound} tone="blue" titulo={ACESSOS.convidar} descricao={`Cria o login com ${dados.email || 'o e-mail de trabalho'}; ela define a senha pelo convite.`} selecionado={dados.acesso === 'convidar'} onClick={() => set('acesso', 'convidar')} desabilitado={!gerencia} motivo={motivo} />
              <NcEscolhaCard Icon={Link2} tone="purple" titulo={ACESSOS.vincular} descricao={`${loginsLivres().length} ${qtd(loginsLivres().length, 'login', 'logins')} sem pessoa ligada.`} selecionado={dados.acesso === 'vincular'} onClick={() => set('acesso', 'vincular')} desabilitado={!gerencia || !loginsLivres().length} motivo={!gerencia ? motivo : 'Não há login livre.'} />
            </NcEscolhaCards>
            {dados.acesso && dados.acesso !== 'sem' && (
              <div className="nc-form-row">
                {dados.acesso === 'vincular' && (
                  <NcSelect label="Qual login?" value={dados.usuario_id} onChange={muda('usuario_id')} options={[{ value: '', label: 'Escolha o login' }, ...loginsLivres().map((u) => ({ value: u.id, label: `${u.nome} · ${u.email}` }))]} />
                )}
                <NcSelect label="Com qual papel?" value={dados.papel_id} onChange={muda('papel_id')} options={opcoesPerfil()} />
              </div>
            )}
            {(erro('email') || erro('usuario_id')) && <p className="nc-note">{erro('email') || erro('usuario_id')}</p>}
          </>
        );
      },
    },
    {
      id: 'chegada',
      nome: 'Chegada',
      pergunta: 'Como ela vai ser recebida?',
      resumo: (x) => [
        ['Lista de entrada', x.boasVindas ? `${passos('entrada').length} passos` : 'Não abrir'],
        ['Padrinho', x.padrinho_id ? nomeColaborador(x.padrinho_id) : '—'],
        ['Primeira tarefa', x.primeira_tarefa || '—'],
      ],
      render: ({ dados, muda }) => (
        <>
          <NcSwitch
            label="Abrir a lista de entrada"
            descricao={`Em Equipe → Entrada e saída: ${passos('entrada').join(' · ')}.`}
            checked={dados.boasVindas} onChange={muda('boasVindas')}
          />
          <div className="nc-form-row">
            <NcSelect label="Quem é o padrinho?" value={dados.padrinho_id} onChange={muda('padrinho_id')} options={opColaboradores('Sem padrinho por enquanto')} />
            <NcTexto label="Primeira tarefa" value={dados.primeira_tarefa} onChange={muda('primeira_tarefa')} placeholder="Ex.: Configurar o ambiente de desenvolvimento" opcional />
          </div>
          <p className="nc-note">O padrinho conduz a lista de entrada e recebe um aviso. A primeira tarefa entra em “A fazer”, com prazo de uma semana depois da admissão.</p>
        </>
      ),
    },
  ],

  avisos: (d) => [
    d.acesso === 'sem' && 'Sem login: ela não entra no sistema até alguém dar acesso em Usuários e permissões.',
    d.acesso === 'convidar' && 'Com o Supabase ligado, o convite vai por e-mail; sem ele, o login fica registrado esperando o primeiro acesso.',
  ].filter(Boolean),

  sensivel: (d) => (d.acesso && d.acesso !== 'sem'
    ? `${d.nome || 'Esta pessoa'} vai entrar no sistema com o papel “${rotuloDe(opcoesPerfil(), d.papel_id)}” e ver o que esse papel permite.`
    : null),

  acao: { rotulo: 'Admitir pessoa', sub: 'Cria ficha, acesso, lista de entrada e tarefa', Icon: DoorOpen },

  executar: (d) => {
    const nome = d.nome.trim();
    const colab = store.insert('colaboradores', {
      nome, iniciais: iniciaisDe(nome), email: d.email.trim().toLowerCase(), telefone: digitos(d.telefone), nascimento: d.nascimento,
      dept: d.dept, cargo: d.cargo, nivel: d.nivel, contratacao: d.contratacao, carga: d.carga, admissao: d.admissao,
      padrinho_id: d.padrinho_id || null, projetos: [], ativo: true, online: false,
    });
    let login = null;
    const gerencia = euPosso('usuario:gerenciar');
    if (gerencia && d.acesso === 'convidar') {
      login = store.insert('usuarios', {
        nome, email: d.email.trim().toLowerCase(), papel_id: d.papel_id, colaborador_id: colab.id,
        status: 'ativo', ativo: true, ultimo_acesso: 'nunca entrou', permissoes_extra: [], permissoes_bloq: [],
      });
      store.update('colaboradores', colab.id, { user_id: login.id });
    }
    if (gerencia && d.acesso === 'vincular' && d.usuario_id) {
      vincularUsuario(colab.id, d.usuario_id);
      definirPerfil(d.usuario_id, d.papel_id);
      store.update('colaboradores', colab.id, { user_id: d.usuario_id });
      login = store.get('usuarios', d.usuario_id);
    }
    let processo = null;
    if (d.boasVindas) {
      processo = abrirProcesso(colab, 'entrada', d.admissao);
      if (d.padrinho_id) {
        const checklist = processo.checklist.map((c) => (/padrinho/i.test(c.item) ? { ...c, ok: true } : c));
        store.update('onboardings', processo.id, { responsavel_id: d.padrinho_id, checklist });
      }
    }
    if (d.padrinho_id) {
      avisarPessoa({ para: d.padrinho_id, tipo: 'equipe', titulo: `Você é padrinho(a) de ${nome}`, detalhe: `Chega em ${d.admissao} como ${d.cargo}.`, rota: 'onboarding' });
    }
    let tarefa = null;
    if (d.primeira_tarefa.trim()) {
      tarefa = criarTarefa({
        titulo: d.primeira_tarefa.trim(), responsavel_id: colab.id, prioridade: 'media', prazo: umaSemanaDepois(d.admissao),
        coluna_id: 'todo', projeto_id: null, sprint_id: null, release_id: null, pontos: null, tags: [],
      });
    }
    registrar({ categoria: 'dados', acao: 'fluxo', colecao: 'colaboradores', texto: `admitiu ${nome} (${d.cargo}, ${d.dept}) pelo fluxo guiado${login ? ` com acesso ${rotuloDe(opcoesPerfil(), d.papel_id)}` : ''}` });
    return { colab, login, processo, tarefa };
  },

  resultado: (r, d) => ({
    titulo: `Boas-vindas, ${r.colab.nome.split(' ')[0]}!`,
    subtitulo: `${d.cargo} · ${d.dept} · desde ${d.admissao}`,
    comprovante: [
      ['Pessoa', r.colab.nome],
      ['Função', `${d.cargo} · ${d.nivel} · ${d.contratacao}`],
      ['Acesso', r.login ? `${r.login.email} · ${rotuloDe(opcoesPerfil(), d.papel_id)}` : 'Sem login'],
      r.processo && ['Lista de entrada', `${r.processo.checklist.length} passos${d.padrinho_id ? ` · conduz ${nomeColaborador(d.padrinho_id)}` : ''}`],
      r.tarefa && ['Primeira tarefa', `${r.tarefa.codigo} · ${r.tarefa.titulo}`],
    ],
    links: [
      { titulo: 'Ficha na equipe', sub: 'Equipe → Pessoas', rota: `pessoas/${r.colab.id}` },
      r.processo && { titulo: 'Lista de entrada', sub: 'Equipe → Entrada e saída', rota: `onboarding/${r.processo.id}` },
      r.login && { titulo: 'Login e permissões', sub: 'Configurações → Usuários e permissões', rota: 'usuarios' },
      r.tarefa && { titulo: `Tarefa ${r.tarefa.codigo}`, sub: 'Tarefas', rota: `tarefas/${r.tarefa.id}` },
    ].filter(Boolean),
  }),
};
