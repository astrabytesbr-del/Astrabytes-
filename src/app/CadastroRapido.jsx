import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { NcModal, NcSelect, NcNote } from '../neo';
import { NcTexto, NcTextoLongo, NcEmail, NcTelefone, NcDinheiro, NcData, NcSegmentado } from '../neo/NcFields.jsx';
import { definirCadastroRapido } from '../neo/cadastroRapido.js';
import { validarEmail, digitos } from '../neo/mascaras.js';
import { store, iniciaisDe, CURRENT_USER } from '../dados/store.js';
import { dataRelativa } from '../dados/datas.js';
import { opColaboradores, opClientes } from './opcoes.js';
import CadastroSelect from '../telas/sistema/CadastroSelect.jsx';
import { TIPOS_CADASTRO, camposDo, padraoDoTipo, materializarPadrao, padraoDe } from '../telas/sistema/Cadastros.jsx';
import { euPosso } from '../telas/sistema/Usuarios.jsx';
import { criarProjeto } from '../telas/projetos/comum.js';

/* =========================================================
   CADASTRO RÁPIDO — o modal que o "+" dos seletores abre
   =========================================================
   Regra completa em docs/regra-cadastro-rapido.md. Resumo:
   • abre POR CIMA do formulário em que a pessoa estava (pilha
     de camadas: o Esc fecha só ele);
   • pede só o essencial para o item existir (o resto se completa
     depois na tela do item);
   • ao salvar, devolve o item novo já escolhido no seletor de
     baixo e fecha — a pessoa continua de onde parou;
   • respeita o papel: sem a permissão, o "+" aparece apagado e
     o modal explica qual permissão falta, sem cadastrar nada.
   ========================================================= */

/* Permissão de cada tipo de cadastro. */
export const PERMISSAO_CADASTRO = {
  colaboradores: 'colaborador:criar',
  clientes: 'cliente:criar',
  projetos: 'projeto:criar',
  releases: 'projeto:editar',
  cadastro: 'cadastro:criar',
};
const permissaoDe = (ent) => PERMISSAO_CADASTRO[ent.startsWith('cadastro:') ? 'cadastro' : ent];
const tipoDe = (ent) => (ent.startsWith('cadastro:') ? TIPOS_CADASTRO.find((t) => t.id === ent.slice(9)) : null);

const NOMES = {
  colaboradores: { um: 'pessoa da equipe', titulo: 'Nova pessoa na equipe', desc: 'Nome, área e cargo bastam para ela já aparecer nos seletores. O resto se completa em Equipe.' },
  clientes: { um: 'cliente', titulo: 'Novo cliente', desc: 'O essencial para atender e faturar. O resto se completa em Clientes.' },
  projetos: { um: 'projeto', titulo: 'Novo projeto', desc: 'Nome, responsável e prazo. Escopo e equipe ficam para a tela de Projetos.' },
  releases: { um: 'versão', titulo: 'Nova versão', desc: 'A versão nasce planejada; o resto se ajusta em Releases.' },
};

function rotuloDe(ent) {
  const t = tipoDe(ent);
  if (t) return t.um;
  return NOMES[ent]?.um || 'item';
}

/* ---------- formulários: campos, validação e criação ---------- */

function formDe(ent, termo) {
  const t = tipoDe(ent);
  if (t) return { nome: termo || '', ...padraoDoTipo(t.id), ...(t.ftipo ? { ftipo: 'despesa' } : {}), ...(t.pai ? { pai: '' } : {}) };
  if (ent === 'colaboradores') return { nome: termo || '', dept: '', cargo: '', email: '' };
  if (ent === 'clientes') return { nome: termo || '', contato: '', email: '', telefone: '', sistema: '' };
  if (ent === 'projetos') return { nome: termo || '', responsavel_id: CURRENT_USER.colaborador_id, prazo: dataRelativa(30), cliente_id: '' };
  if (ent === 'releases') return { versao: termo || '', nome: '', data: dataRelativa(30) };
  return {};
}

function errosDe(ent, f) {
  const e = {};
  const t = tipoDe(ent);
  if (t) {
    if (!String(f.nome || '').trim()) e.nome = 'Escreva o nome.';
    else if (store.list('cadastros').some((c) => c.tipo === t.id && c.nome.toLowerCase() === f.nome.trim().toLowerCase())) e.nome = 'Já existe um item com esse nome.';
    if (t.corpo && !String(f.texto || '').trim()) e.texto = 'Escreva o texto do modelo.';
    return e;
  }
  if (ent === 'colaboradores') {
    if (!f.nome.trim()) e.nome = 'Escreva o nome.';
    if (!f.dept) e.dept = 'Escolha a área.';
    if (!f.cargo) e.cargo = 'Escolha o cargo.';
    if (f.email && validarEmail(f.email)) e.email = validarEmail(f.email); // validarEmail devolve a mensagem de erro (null = ok)
  }
  if (ent === 'clientes') {
    if (!f.nome.trim()) e.nome = 'Escreva o nome.';
    if (!f.contato.trim()) e.contato = 'Diga com quem falamos nesse cliente.';
    if (!f.email.trim()) e.email = 'O e-mail é obrigatório — é por ele que o atendimento reconhece o cliente.';
    else if (validarEmail(f.email)) e.email = validarEmail(f.email);
    if (f.nome.trim() && store.list('clientes').some((c) => c.nome.toLowerCase() === f.nome.trim().toLowerCase())) e.nome = 'Já existe um cliente com esse nome.';
  }
  if (ent === 'projetos') {
    if (!f.nome.trim()) e.nome = 'Escreva o nome do projeto.';
    if (!f.responsavel_id) e.responsavel_id = 'Escolha quem responde pelo projeto.';
  }
  if (ent === 'releases') {
    if (!f.versao.trim()) e.versao = 'Escreva a versão (ex.: v5.2.0).';
    else if (store.list('releases').some((r) => r.versao.toLowerCase() === f.versao.trim().toLowerCase())) e.versao = 'Essa versão já existe.';
  }
  return e;
}

/** Cria e devolve o VALOR que o seletor guarda (id, ou o nome nos cadastros). */
function criar(ent, f) {
  const t = tipoDe(ent);
  if (t) {
    materializarPadrao(t.id, padraoDe(t.id));
    const d = { tipo: t.id, nome: f.nome.trim() };
    if (t.ftipo) d.ftipo = f.ftipo || '';
    if (t.saldo) d.saldo = Number(String(f.saldo ?? 0).replace(',', '.')) || 0;
    if (t.cor) d.cor = f.cor || 'blue';
    if (t.pai) d.pai = f.pai || '';
    if (t.corpo || t.longo) d.texto = f.texto || '';
    const ja = store.list('cadastros').find((c) => c.tipo === t.id && c.nome.toLowerCase() === d.nome.toLowerCase());
    if (!ja) store.insert('cadastros', d);
    return d.nome;
  }
  if (ent === 'colaboradores') {
    const n = f.nome.trim();
    return store.insert('colaboradores', { nome: n, iniciais: iniciaisDe(n), dept: f.dept, cargo: f.cargo, email: f.email.trim(), nivel: 'Pleno', ativo: true, online: false }).id;
  }
  if (ent === 'clientes') {
    return store.insert('clientes', {
      nome: f.nome.trim(), contato: f.contato.trim(), email: f.email.trim(), telefone: digitos(f.telefone),
      sistema: f.sistema || '', status: 'ativo', documento: '', cidade: '', contrato_fim: null,
    }).id;
  }
  if (ent === 'projetos') return criarProjeto({ nome: f.nome.trim(), responsavel_id: f.responsavel_id, prazo: f.prazo, cliente_id: f.cliente_id || null }).id;
  if (ent === 'releases') return store.insert('releases', { versao: f.versao.trim(), nome: f.nome.trim(), data: f.data, status: 'planejada', ambiente: 'Produção', notas: '' }).id;
  return null;
}

/* ---------- campos ---------- */

function Campos({ ent, f, muda, erros, onAviso }) {
  const t = tipoDe(ent);
  if (t) {
    return camposDo(t).filter((c) => c.k !== 'descricao').map((c) => {
      const comum = { key: c.k, label: c.l, ajuda: c.ajuda, opcional: !c.obrigatorio, erro: erros[c.k] };
      if (c.t === 'longo') return <NcTextoLongo {...comum} value={f[c.k] || ''} onChange={muda(c.k)} />;
      if (c.t === 'segmentado') return <NcSegmentado key={c.k} label={c.l} ajuda={c.ajuda} value={f[c.k] ?? ''} onChange={muda(c.k)} options={c.opcoes} />;
      if (c.t === 'dinheiro') return <NcDinheiro {...comum} value={f[c.k]} onChange={muda(c.k)} />;
      if (c.t === 'select') return <NcSelect key={c.k} label={c.l} value={f[c.k] ?? ''} onChange={muda(c.k)} options={typeof c.opcoes === 'function' ? c.opcoes(f) : c.opcoes} novo={false} />;
      return <NcTexto {...comum} value={f[c.k] || ''} onChange={muda(c.k)} autoFocus={c.foco} />;
    });
  }
  if (ent === 'colaboradores') {
    return (
      <>
        <NcTexto label="Qual é o nome?" value={f.nome} onChange={muda('nome')} erro={erros.nome} autoFocus />
        <NcEmail label="E-mail de trabalho" opcional value={f.email} onChange={muda('email')} erro={erros.email} />
        <div className="nc-form-row">
          <CadastroSelect tipo="departamento" label="Em que área?" value={f.dept} onChange={muda('dept')} opcional={false} erro={erros.dept} onAviso={onAviso} />
          <CadastroSelect tipo="cargo" label="Qual é o cargo?" value={f.cargo} onChange={muda('cargo')} opcional={false} erro={erros.cargo} onAviso={onAviso} />
        </div>
      </>
    );
  }
  if (ent === 'clientes') {
    return (
      <>
        <NcTexto label="Qual é o nome?" value={f.nome} onChange={muda('nome')} erro={erros.nome} autoFocus />
        <NcTexto label="Com quem falamos?" value={f.contato} onChange={muda('contato')} erro={erros.contato} placeholder="Ex.: Carlos Alberto" />
        <div className="nc-form-row">
          <NcEmail label="Qual é o e-mail?" value={f.email} onChange={muda('email')} erro={erros.email} />
          <NcTelefone label="Qual é o telefone?" opcional value={f.telefone} onChange={muda('telefone')} />
        </div>
        <CadastroSelect tipo="sistema" label="Usa qual sistema?" value={f.sistema} onChange={muda('sistema')} onAviso={onAviso} />
      </>
    );
  }
  if (ent === 'projetos') {
    return (
      <>
        <NcTexto label="Como se chama o projeto?" value={f.nome} onChange={muda('nome')} erro={erros.nome} autoFocus />
        <div className="nc-form-row">
          <NcSelect label="Quem é o responsável?" value={f.responsavel_id} onChange={muda('responsavel_id')} options={opColaboradores('Escolha o responsável')} />
          <NcData label="Para quando?" value={f.prazo} onChange={muda('prazo')} />
        </div>
        <NcSelect label="Para qual cliente?" value={f.cliente_id} onChange={muda('cliente_id')} options={opClientes('Interno')} />
        {erros.responsavel_id && <NcNote>{erros.responsavel_id}</NcNote>}
      </>
    );
  }
  if (ent === 'releases') {
    return (
      <>
        <div className="nc-form-row">
          <NcTexto label="Qual é a versão?" value={f.versao} onChange={muda('versao')} erro={erros.versao} placeholder="Ex.: v5.2.0" autoFocus />
          <NcData label="Lançamento previsto" value={f.data} onChange={muda('data')} />
        </div>
        <NcTexto label="Nome da versão" opcional value={f.nome} onChange={muda('nome')} placeholder="Ex.: Integrações" />
      </>
    );
  }
  return null;
}

function ModalCadastro({ item, onFechar, onAviso }) {
  const { entidade: ent, aoCriar, termo } = item;
  const perm = permissaoDe(ent);
  const pode = euPosso(perm);
  const [f, setF] = useState(() => formDe(ent, termo));
  const [tentou, setTentou] = useState(false);
  const erros = tentou ? errosDe(ent, f) : {};
  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const t = tipoDe(ent);
  const nomes = t ? { titulo: `Novo item em ${t.label}`, desc: 'Já fica escolhido no formulário de onde você veio.' } : NOMES[ent];

  if (!pode) {
    return (
      <NcModal title={`Cadastrar ${rotuloDe(ent)}`} description="Seu papel não permite cadastrar isto. Peça a um administrador — ele libera em Usuários e permissões." fecharLabel="Entendi" onClose={onFechar}>
        <NcNote><Lock strokeWidth={1.8} aria-hidden="true" /> Falta a permissão “{perm}”.</NcNote>
      </NcModal>
    );
  }

  function salvar() {
    setTentou(true);
    if (Object.values(errosDe(ent, f)).some(Boolean)) return;
    const valor = criar(ent, f);
    onAviso?.(`${t ? f.nome.trim() : (f.nome || f.versao || '').trim()} cadastrado e escolhido.`);
    aoCriar?.(valor);
    onFechar();
  }

  return (
    <NcModal title={nomes.titulo} description={nomes.desc} fecharLabel="Cancelar" acaoLabel="Cadastrar e escolher" acao={salvar} onClose={onFechar}>
      <Campos ent={ent} f={f} muda={muda} erros={erros} onAviso={onAviso} />
    </NcModal>
  );
}

/* ---------- host: pilha de cadastros abertos ---------- */

let abrirNaPilha = null;
let seq = 0;

definirCadastroRapido({
  info: (ent) => {
    if (!ent || !(ent.startsWith('cadastro:') ? tipoDe(ent) : NOMES[ent])) return null;
    const perm = permissaoDe(ent);
    const pode = euPosso(perm);
    return { rotulo: rotuloDe(ent), pode, motivo: pode ? '' : `Seu papel não permite cadastrar ${rotuloDe(ent)} (${perm}).` };
  },
  abrir: (entidade, aoCriar, { termo } = {}) => abrirNaPilha?.({ id: ++seq, entidade, aoCriar, termo }),
});

/** Montado uma vez na moldura (main.jsx), depois das telas: fica por cima. */
export default function CadastroRapidoHost({ onAviso }) {
  const [pilha, setPilha] = useState([]);
  useEffect(() => {
    abrirNaPilha = (item) => setPilha((p) => [...p, item]);
    return () => { abrirNaPilha = null; };
  }, []);
  return pilha.map((item) => (
    <ModalCadastro key={item.id} item={item} onAviso={onAviso} onFechar={() => setPilha((p) => p.filter((x) => x.id !== item.id))} />
  ));
}
