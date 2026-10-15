import React from 'react';
import { UserRoundMinus, ArrowRightLeft, CircleSlash, LogOut } from 'lucide-react';
import { NcSelect, NcKv } from '../../neo';
import { NcEscolhaCard, NcEscolhaCards } from '../../neo/NcFlow.jsx';
import { NcData, NcSwitch, NcTextoLongo } from '../../neo/NcFields.jsx';
import { store, registrar, concluida, nomeColaborador, nomeCliente, CURRENT_USER } from '../../dados/store.js';
import { hojeBR, lerBR } from '../../dados/datas.js';
import { opColaboradores } from '../opcoes.js';
import { pode, semPermissao } from '../../telas/equipe/regras.js';
import { TIPOS_DESLIGAMENTO, AVISOS_PREVIOS, usuarioDe } from '../../telas/equipe/pessoas.js';
import { abrirProcesso, passos } from '../../telas/equipe/Onboarding.jsx';
import { avisarPessoa } from '../../telas/tarefas/regras.js';
import { fechado } from '../../telas/suporte/chamado.js';
import { erroData } from './comum.js';

/* =========================================================
   DESLIGAMENTO GUIADO — quem sai, como, o que fica com quem
   =========================================================
   Por que é fluxo (Fonte 26 §11 e §109): consequência séria e
   difícil de desfazer (o login some, o trabalho muda de dono) e
   correção orientada — a etapa "O que fica com quem" só existe
   se a pessoa tem algo nas mãos, e mostra o quê.

   Substitui o modal de desligar da ficha. As mesmas regras do
   RainByte (tipo, data não antes da admissão, aviso prévio,
   motivo; lista de saída; login bloqueado e devolvido ao
   reativar) e mais: repassar tarefas, projetos, contratos e
   atendimentos para alguém, com aviso a quem recebe.
   ========================================================= */

const ativa = (c) => c && c.ativo;

/** O que a pessoa carrega hoje. */
function cargaDe(id) {
  if (!id) return { tarefas: [], projetos: [], contratos: [], chamados: [] };
  return {
    tarefas: store.list('tarefas').filter((t) => t.responsavel_id === id && !concluida(t) && !t.arquivada_em),
    projetos: store.list('projetos').filter((p) => p.responsavel_id === id && !['concluido', 'arquivado'].includes(p.status)),
    contratos: store.list('contratos').filter((c) => c.responsavel_id === id && !['encerrado'].includes(c.status)),
    chamados: store.list('chamados').filter((c) => c.responsavel_id === id && !fechado(c)),
  };
}
const totalCarga = (c) => c.tarefas.length + c.projetos.length + c.contratos.length + c.chamados.length;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const descreverCarga = (c) => [
  c.tarefas.length && plural(c.tarefas.length, 'tarefa aberta', 'tarefas abertas'),
  c.projetos.length && plural(c.projetos.length, 'projeto', 'projetos'),
  c.contratos.length && plural(c.contratos.length, 'contrato', 'contratos'),
  c.chamados.length && plural(c.chamados.length, 'atendimento', 'atendimentos'),
].filter(Boolean).join(', ') || 'nada nas mãos';

export const fluxoDesligamento = {
  id: 'desligamento',
  versao: 1,
  titulo: 'Desligamento guiado',
  subtitulo: 'Quem sai, como, com quem fica o trabalho e o que acontece com o acesso.',
  Icon: UserRoundMinus,
  tone: 'skyblue',

  bloqueio: () => (pode('colaborador:desligar') ? null : semPermissao('colaborador:desligar')),

  inicial: (param) => ({
    pessoa_id: param && ativa(store.get('colaboradores', param)) ? param : '',
    tipo: TIPOS_DESLIGAMENTO[0], data: hojeBR(), aviso: AVISOS_PREVIOS[0], motivo: '',
    destino: '', para_id: '',
    bloquear: true, abrirSaida: true,
  }),

  descrever: (d) => (d.pessoa_id ? nomeColaborador(d.pessoa_id) : 'ninguém escolhido ainda'),

  etapas: (d) => {
    const carga = cargaDe(d.pessoa_id);
    const login = d.pessoa_id ? usuarioDe(d.pessoa_id) : null;
    return [
      {
        id: 'quem',
        nome: 'Quem sai',
        pergunta: 'Quem está deixando a equipe?',
        validar: (x) => ({
          pessoa_id: !x.pessoa_id ? 'Escolha a pessoa.'
            : x.pessoa_id === CURRENT_USER.colaborador_id ? 'Você não pode desligar a si mesmo. Peça a outro administrador.' : null,
        }),
        resumo: (x) => [['Pessoa', nomeColaborador(x.pessoa_id)], ['Cargo', store.get('colaboradores', x.pessoa_id)?.cargo], ['Tem nas mãos', descreverCarga(cargaDe(x.pessoa_id))]],
        render: ({ dados, muda, erro }) => {
          const p = dados.pessoa_id && store.get('colaboradores', dados.pessoa_id);
          return (
            <>
              <NcSelect label="Quem?" value={dados.pessoa_id} onChange={muda('pessoa_id')} options={[{ value: '', label: 'Escolha a pessoa' }, ...opColaboradores().filter((o) => o.value)]} />
              {erro('pessoa_id') && <p className="nc-note">{erro('pessoa_id')}</p>}
              {p && (
                <>
                  <NcKv label="Cargo">{[p.cargo, p.dept].filter(Boolean).join(' · ') || '—'}</NcKv>
                  <NcKv label="Admissão">{p.admissao || '—'}</NcKv>
                  <NcKv label="Tem nas mãos">{descreverCarga(carga)}</NcKv>
                  <NcKv label="Login">{login ? `${login.email}${login.ativo === false ? ' (já bloqueado)' : ''}` : 'Não tem'}</NcKv>
                </>
              )}
            </>
          );
        },
      },
      {
        id: 'como',
        nome: 'Como e quando',
        pergunta: 'Como e quando é o desligamento?',
        validar: (x) => {
          const adm = lerBR(store.get('colaboradores', x.pessoa_id)?.admissao);
          return {
            data: erroData(x.data, 'a data do desligamento')
              || (adm && lerBR(x.data) < adm ? `É antes da admissão (${store.get('colaboradores', x.pessoa_id).admissao}).` : null),
          };
        },
        resumo: (x) => [['Tipo', x.tipo], ['Data', x.data], ['Aviso prévio', x.aviso], ['Motivo', x.motivo || '—']],
        render: ({ dados, muda, erro }) => (
          <>
            <div className="nc-form-row">
              <NcSelect label="Que tipo de desligamento?" value={dados.tipo} onChange={muda('tipo')} options={TIPOS_DESLIGAMENTO.map((v) => ({ value: v, label: v }))} />
              <NcData label="Em que data?" value={dados.data} onChange={muda('data')} erro={erro('data')} />
            </div>
            <NcSelect label="Aviso prévio" value={dados.aviso} onChange={muda('aviso')} options={AVISOS_PREVIOS.map((v) => ({ value: v, label: v }))} />
            <NcTextoLongo label="Motivo" value={dados.motivo} onChange={muda('motivo')} placeholder="Fica só no histórico interno da equipe" opcional />
          </>
        ),
      },
      ...(totalCarga(carga) ? [{
        id: 'trabalho',
        nome: 'O que fica com quem',
        pergunta: `${nomeColaborador(d.pessoa_id).split(' ')[0]} tem ${descreverCarga(carga)}. Com quem fica?`,
        ajuda: 'Nada some: o que não for repassado fica sem responsável e aparece nos filtros “sem responsável”.',
        validar: (x) => ({
          destino: !x.destino ? 'Escolha repassar ou deixar sem responsável.' : null,
          para_id: x.destino === 'repassar' && !x.para_id ? 'Escolha quem recebe.'
            : x.destino === 'repassar' && x.para_id === x.pessoa_id ? 'Escolha outra pessoa — é quem está saindo.' : null,
        }),
        resumo: (x) => [['Trabalho', x.destino === 'repassar' ? `Repassado para ${nomeColaborador(x.para_id)}` : 'Fica sem responsável'], ['O quê', descreverCarga(cargaDe(x.pessoa_id))]],
        render: ({ dados, set, muda, erro }) => (
          <>
            <NcEscolhaCards>
              <NcEscolhaCard Icon={ArrowRightLeft} tone="blue" titulo="Repassar para alguém" descricao="Tudo passa para uma pessoa, que recebe um aviso." selecionado={dados.destino === 'repassar'} onClick={() => set('destino', 'repassar')} />
              <NcEscolhaCard Icon={CircleSlash} tone="gray" titulo="Deixar sem responsável" descricao="O gestor redistribui depois, item por item." selecionado={dados.destino === 'soltar'} onClick={() => set('destino', 'soltar')} />
            </NcEscolhaCards>
            {dados.destino === 'repassar' && (
              <NcSelect label="Para quem?" value={dados.para_id} onChange={muda('para_id')} options={[{ value: '', label: 'Escolha quem recebe' }, ...opColaboradores().filter((o) => o.value && o.value !== dados.pessoa_id)]} />
            )}
            {erro('para_id') && <p className="nc-note">{erro('para_id')}</p>}
            <section className="nc-section">
              {carga.tarefas.slice(0, 4).map((t) => <NcKv key={t.id} label={`Tarefa ${t.codigo || ''}`}>{t.titulo}</NcKv>)}
              {carga.tarefas.length > 4 && <NcKv label="Tarefas">e mais {carga.tarefas.length - 4}</NcKv>}
              {carga.projetos.map((p) => <NcKv key={p.id} label={`Projeto ${p.codigo || ''}`}>{p.nome}</NcKv>)}
              {carga.contratos.map((c) => <NcKv key={c.id} label={`Contrato ${c.codigo}`}>{nomeCliente(c.cliente_id)}</NcKv>)}
              {carga.chamados.map((c) => <NcKv key={c.id} label={`Atendimento ${c.codigo}`}>{c.assunto}</NcKv>)}
            </section>
          </>
        ),
      }] : []),
      {
        id: 'acesso',
        nome: 'Acesso e saída',
        pergunta: 'E o acesso, e a lista de saída?',
        resumo: (x) => [['Login', !usuarioDe(x.pessoa_id) ? 'Não tem' : x.bloquear ? 'Bloquear agora' : 'Continua liberado'], ['Lista de saída', x.abrirSaida ? `${passos('saida').length} passos` : 'Não abrir']],
        render: ({ dados, muda }) => (
          <>
            <NcSwitch
              label="Bloquear o login agora"
              descricao={login ? `${login.email} deixa de entrar. Se a pessoa for reativada, o acesso volta sozinho.` : 'Esta pessoa não tem login — nada a bloquear.'}
              checked={Boolean(login) && dados.bloquear} disabled={!login} onChange={muda('bloquear')}
            />
            <NcSwitch
              label="Abrir a lista de saída"
              descricao={`Em Equipe → Entrada e saída: ${passos('saida').join(' · ')}.`}
              checked={dados.abrirSaida} onChange={muda('abrirSaida')}
            />
          </>
        ),
      },
    ];
  },

  avisos: (d) => {
    const login = d.pessoa_id && usuarioDe(d.pessoa_id);
    return [
      login && !d.bloquear && `O login ${login.email} continua liberado depois do desligamento.`,
    ].filter(Boolean);
  },

  sensivel: (d) => `${nomeColaborador(d.pessoa_id)} sai da equipe em ${d.data}${d.bloquear && usuarioDe(d.pessoa_id) ? ' e perde o acesso ao sistema agora' : ''}. Dá para reativar depois, mas o registro do desligamento fica no histórico.`,

  acao: { rotulo: 'Desligar pessoa', sub: 'Registra, repassa e bloqueia', Icon: LogOut },

  executar: (d) => {
    if (!pode('colaborador:desligar')) throw new Error(semPermissao('colaborador:desligar'));
    const p = store.get('colaboradores', d.pessoa_id);
    if (!ativa(p)) throw new Error('Essa pessoa já foi desligada.');
    const carga = cargaDe(p.id);
    const para = d.destino === 'repassar' ? d.para_id : null;
    carga.tarefas.forEach((t) => store.update('tarefas', t.id, { responsavel_id: para }));
    carga.projetos.forEach((x) => store.update('projetos', x.id, { responsavel_id: para }));
    carga.contratos.forEach((x) => store.update('contratos', x.id, { responsavel_id: para }));
    carga.chamados.forEach((x) => store.update('chamados', x.id, { responsavel_id: para }));
    if (para && totalCarga(carga)) {
      avisarPessoa({ para, tipo: 'equipe', titulo: `Você recebeu o trabalho de ${p.nome}`, detalhe: descreverCarga(carga), rota: 'tarefas' });
    }
    const login = usuarioDe(p.id);
    const bloquear = d.bloquear && login && login.ativo !== false;
    if (bloquear) store.update('usuarios', login.id, { ativo: false, bloqueado_no_desligamento: true });
    store.update('colaboradores', p.id, {
      ativo: false, online: false,
      desligamento: {
        tipo: d.tipo, data: d.data, aviso: d.aviso, motivo: d.motivo.trim(),
        por: CURRENT_USER.nome, em: new Date().toLocaleString('pt-BR'), acesso_bloqueado: Boolean(bloquear),
        repassado_para: para, itens_repassados: totalCarga(carga),
      },
    });
    const processo = d.abrirSaida ? abrirProcesso(p, 'saida', d.data) : null;
    registrar({ categoria: 'dados', acao: 'desligou', colecao: 'colaboradores', texto: `desligou ${p.nome} (${d.tipo}, ${d.data}) pelo fluxo guiado${totalCarga(carga) ? ` · ${descreverCarga(carga)} ${para ? `para ${nomeColaborador(para)}` : 'sem responsável'}` : ''}` });
    return { pessoa: p, carga, para, bloqueou: Boolean(bloquear), processo };
  },

  resultado: (r, d) => ({
    titulo: `${r.pessoa.nome} foi desligado(a)`,
    subtitulo: `${d.tipo} · ${d.data}`,
    comprovante: [
      ['Pessoa', r.pessoa.nome],
      ['Tipo', `${d.tipo} · aviso ${d.aviso.toLowerCase()}`],
      ['Trabalho', totalCarga(r.carga) ? `${descreverCarga(r.carga)} → ${r.para ? nomeColaborador(r.para) : 'sem responsável'}` : 'Não tinha nada aberto'],
      ['Acesso', r.bloqueou ? 'Login bloqueado' : 'Sem mudança'],
      r.processo && ['Lista de saída', `${r.processo.checklist.length} passos abertos`],
    ],
    links: [
      { titulo: 'Ficha da pessoa', sub: 'Equipe → Pessoas (mostrar desligados)', rota: `pessoas/${r.pessoa.id}` },
      r.processo && { titulo: 'Lista de saída', sub: 'Equipe → Entrada e saída', rota: `onboarding/${r.processo.id}` },
      r.para && { titulo: `Quadro de ${nomeColaborador(r.para)}`, sub: 'Tarefas', rota: 'tarefas' },
    ].filter(Boolean),
    nota: 'Reativar na ficha devolve o login que este desligamento bloqueou.',
  }),
};
