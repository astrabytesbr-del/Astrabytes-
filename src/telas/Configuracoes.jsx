import React, { useState } from 'react';
import {
  Settings, Palette, Save, RotateCcw, LogOut, Sun, Moon, Circle, Monitor, Download, Upload, Sunrise, Plane,
  UserPen, KeyRound, Eraser, Camera, ImageOff,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSection, NcEscala, NcKv, NcButton, NcChip, NcTag, NcAvatar, NcSelect,
  NcDock, NcModal, useAparencia, NcAmostraCor, FAMILIAS,
} from '../neo';
import {
  NcTexto, NcEmail, NcTelefone, NcDocumento, NcSegmentado, NcSwitch, NcCep, NcSenha,
} from '../neo/NcFields.jsx';
import { validarEmail, validarTelefone, validarDocumento, digitos } from '../neo/mascaras.js';
import { useSettings, useCollection, store, registrar, CURRENT_USER, colaborador, cargaDe } from '../dados/store.js';
import { supabase } from '../dados/supabase.js';
import { diasDe } from './equipe/Ausencias.jsx';
import { PERMISSOES, usuarioAtual, usuarioPode, statusDe, STATUS_USUARIO, euPosso } from './sistema/Usuarios.jsx';
import { qtd } from '../dados/texto.js';

/* Quatro telas da casa Configurações (e o Meu perfil, pelo
   cabeçalho) que compartilham estado de aparência e empresa.
   Cada uma é uma tela própria — a rota decide qual seção.

   Paridade com o SettingsView/MeuPerfilView do RainByte:
     empresa   → INFORMAÇÕES DA EMPRESA + localização + PREFERÊNCIAS
     voce      → MEU PERFIL (dados, papel, situação, permissões, senha)
     aparencia → tema e cor (o "modo escuro" do original)
     dados     → DADOS & BACKUP (cópia, restauração, backup/LGPD e a
                 zona de perigo "zerar para produção") */

function baixarJson(nome, dados) {
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Foto de perfil (ENVIAR FOTO do MeuPerfilView): reduzida a 192 px
   no navegador e guardada como imagem pequena na ficha da pessoa e
   no usuário — sem depender do Storage. */
const FOTO_LADO = 192;
function reduzirFoto(arquivo) {
  return new Promise((ok, falhou) => {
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

const TEMAS = [
  { value: 'system', label: 'Igual ao sistema', Icon: Monitor },
  { value: 'white', label: 'Claro', Icon: Sun },
  { value: 'dark', label: 'Escuro', Icon: Moon },
  { value: 'black', label: 'Preto', Icon: Circle },
];

/* Opções de localização (os valores do original, como seleção). */
const FUSOS = ['(UTC-03:00) Brasília', '(UTC-04:00) Manaus', '(UTC-05:00) Rio Branco', '(UTC-02:00) Fernando de Noronha'];
const FORMATOS_DATA = ['DD/MM/AAAA', 'AAAA-MM-DD'];
const MOEDAS = ['R$ — Real'];
const IDIOMAS = ['Português (Brasil)'];

/* Preferências do sistema (painel PREFERÊNCIAS DO SISTEMA). */
const PREFS = [
  { k: 'dicas', l: 'Mostrar dicas do sistema', d: 'Explicações curtas ao passar sobre os campos.', def: true },
  { k: 'confirmExcluir', l: 'Confirmar antes de apagar', d: 'Pergunta antes de remover qualquer registro.', def: true },
  { k: 'somNotif', l: 'Som nos avisos', d: 'Um toque curto quando chega aviso novo.', def: false },
  { k: 'autoUpdate', l: 'Atualizar sozinho', d: 'Instala a versão nova do app ao abrir.', def: true },
  { k: 'compactar', l: 'Compactar arquivos enviados', d: 'Imagens e anexos grandes ficam menores.', def: true },
];

/* Dados e backup (seção DADOS do CFG_SCHEMA). Salva ao escolher. */
const FREQ_BACKUP = ['Diário', 'Semanal', 'Mensal'];
const RET_BACKUP = [7, 15, 30, 60, 90].map((n) => ({ value: String(n), label: `${n} dias` }));
const RET_LGPD = [12, 24, 36, 60].map((n) => ({ value: String(n), label: `${n} meses` }));

/* Zerar para produção: o que fica (como no zerarAppProducao do
   original — configuração base, papéis, cadastros, colunas vazias).
   Aqui também ficam usuários, módulos e a ajuda, que são estrutura. */
const MANTER_AO_ZERAR = new Set(['settings', 'cadastros', 'papeis', 'usuarios', 'modulos', 'ajuda', 'colunas']);

const OBJETIVO = {
  voce: 'Seus dados, seu papel e o que você pode fazer.',
  empresa: 'Os dados da RainByte que aparecem em faturas e e-mails, e as preferências do sistema.',
  aparencia: 'Tema, cor de destaque, tamanho, espaço e movimento — só para você.',
  dados: 'Onde os dados moram, cópia de segurança, retenção e restauração.',
};

const opcoes = (lista) => lista.map((v) => ({ value: v, label: v }));

export default function Configuracoes({ nav, onAviso, onIr, canal, sessao, secao = 'empresa' }) {
  const [cfg, salvarCfg] = useSettings();
  const ap = useAparencia();
  const aba = secao;
  const [empresa, setEmpresa] = useState(() => ({
    fuso: FUSOS[0], formatoData: FORMATOS_DATA[0], moeda: MOEDAS[0], idioma: IDIOMAS[0], ...cfg.empresa,
  }));
  const [prefs, setPrefs] = useState(() => ({ ...Object.fromEntries(PREFS.map((p) => [p.k, p.def])), ...(cfg.prefs || {}) }));
  const [cep, setCep] = useState('parado');
  const [tentou, setTentou] = useState(false);
  const [restaurar, setRestaurar] = useState(false);
  const [zerar, setZerar] = useState(false);
  const [importando, setImportando] = useState(null);
  const [editarPerfil, setEditarPerfil] = useState(null);
  const [senha, setSenha] = useState(null);
  const tarefas = useCollection('tarefas');
  const ausencias = useCollection('ausencias');
  useCollection('usuarios');
  useCollection('papeis');
  useCollection('colaboradores');
  const eu = colaborador(CURRENT_USER.colaborador_id);
  const meuUsuario = usuarioAtual();
  const meuPapel = meuUsuario ? store.get('papeis', meuUsuario.papel_id) : store.list('papeis').find((p) => p.nome === CURRENT_USER.papel);
  const minhasPerms = meuUsuario
    ? PERMISSOES.filter((x) => usuarioPode(meuUsuario, x.code))
    : PERMISSOES.filter((x) => (meuPapel?.permissoes || []).some((c) => c === '*' || c === x.code));
  const minhaCarga = cargaDe(CURRENT_USER.colaborador_id, tarefas);
  const feriasUsadas = ausencias.filter((a) => a.colaborador_id === CURRENT_USER.colaborador_id && a.tipo === 'Férias' && a.status === 'aprovada').reduce((x, a) => x + diasDe(a), 0);
  const modo = store.modo();
  const dadosCfg = { bkpFreq: 'Diário', bkpRet: 30, bkpAuto: true, lgpdRet: 24, lgpdAnon: true, ...(cfg.dados || {}) };
  const seg = cfg.seguranca || {};

  const erros = {
    nome: !empresa.nome?.trim() ? 'Escreva o nome da empresa.' : null,
    email: validarEmail(empresa.email || ''),
    telefone: validarTelefone(empresa.telefone || ''),
    documento: validarDocumento(empresa.documento || ''),
    cep: empresa.cep && digitos(empresa.cep).length !== 8 ? 'O CEP tem 8 dígitos.' : null,
  };
  const erro = (k) => (tentou ? erros[k] : null);
  const muda = (k) => (v) => setEmpresa((e) => ({ ...e, [k]: v }));
  const mudouEmpresa = JSON.stringify(empresa) !== JSON.stringify({ fuso: FUSOS[0], formatoData: FORMATOS_DATA[0], moeda: MOEDAS[0], idioma: IDIOMAS[0], ...cfg.empresa })
    || JSON.stringify(prefs) !== JSON.stringify({ ...Object.fromEntries(PREFS.map((p) => [p.k, p.def])), ...(cfg.prefs || {}) });

  function salvarEmpresa() {
    if (!euPosso('config:editar')) { onAviso('Seu papel não pode mudar configurações.'); return; }
    setTentou(true);
    if (Object.values(erros).some(Boolean)) { onAviso('Confira os campos marcados.'); return; }
    salvarCfg('empresa', { ...empresa, telefone: digitos(empresa.telefone), documento: digitos(empresa.documento), cep: digitos(empresa.cep || '') });
    salvarCfg('prefs', prefs);
    onAviso('Dados da empresa e preferências salvos.');
  }

  /* CEP → endereço (ViaCEP). Falhou? O que foi digitado fica. */
  async function buscarCep(v) {
    setCep('buscando');
    try {
      const r = await fetch(`https://viacep.com.br/ws/${digitos(v)}/json/`);
      const j = await r.json();
      if (j.erro) { setCep('naoachou'); return; }
      setEmpresa((e) => ({
        ...e,
        endereco: [j.logradouro, j.bairro].filter(Boolean).join(' — ') || e.endereco,
        cidade: j.localidade ? `${j.localidade} — ${j.uf}` : e.cidade,
      }));
      setCep('achou');
    } catch {
      setCep('falhou');
    }
  }

  function salvarDado(k, v, aviso) {
    if (!euPosso('config:editar')) { onAviso('Seu papel não pode mudar configurações.'); return; }
    salvarCfg('dados', { ...dadosCfg, [k]: v });
    onAviso(aviso);
  }

  const minhaFoto = eu?.foto || meuUsuario?.foto || '';
  function gravarFoto(foto) {
    if (eu) store.update('colaboradores', eu.id, { foto });
    if (meuUsuario) store.update('usuarios', meuUsuario.id, { foto });
  }
  async function enviarFoto(arq) {
    if (!arq) return;
    if (!/^image\//.test(arq.type)) { onAviso('Escolha uma imagem (PNG, JPG ou WEBP).'); return; }
    if (arq.size > 5 * 1024 * 1024) { onAviso('Foto muito grande — até 5 MB.'); return; }
    try { gravarFoto(await reduzirFoto(arq)); onAviso('Foto de perfil atualizada.'); }
    catch (e) { onAviso(`Não deu para usar essa foto: ${e.message}.`); }
  }

  /* Meus dados: nome e e-mail de exibição — no usuário e na ficha
     da pessoa. O e-mail de login é da conta (Supabase Auth). */
  function salvarPerfil() {
    const nome = editarPerfil.nome.trim();
    const email = editarPerfil.email.trim();
    if (!nome || validarEmail(email)) { onAviso('Confira o nome e o e-mail.'); return; }
    if (meuUsuario) store.update('usuarios', meuUsuario.id, { nome, email });
    if (eu) store.update('colaboradores', eu.id, { nome, email });
    CURRENT_USER.nome = nome;
    // Como o salvarDados do MeuPerfilView: vira evento na Auditoria.
    registrar({ categoria: 'dados', acao: 'editar', colecao: 'perfil', texto: 'editou os próprios dados do perfil', depois: { nome, email } });
    setEditarPerfil(null);
    onAviso('Perfil atualizado.');
  }

  const min = Number(seg.senhaMin) || 8;
  const errosSenha = (s) => {
    if (!s) return null;
    if (s.nova.length < min) return `A senha precisa de pelo menos ${min} caracteres.`;
    if (seg.senhaForte !== false && !(/\d/.test(s.nova) && /[^A-Za-z0-9]/.test(s.nova))) return 'Use pelo menos um número e um símbolo.';
    if (s.nova !== s.confirmar) return 'As duas senhas não são iguais.';
    return null;
  };
  async function trocarSenha() {
    const e = errosSenha(senha);
    if (e) { setSenha((s) => ({ ...s, tentou: true })); onAviso(e); return; }
    try {
      const { error } = await supabase.auth.updateUser({ password: senha.nova });
      if (error) throw error;
      registrar({ categoria: 'seguranca', acao: 'trocou_senha', texto: 'trocou a própria senha' });
      setSenha(null);
      onAviso('Senha trocada. Use a nova na próxima entrada.');
    } catch (err) {
      onAviso(`Não deu para trocar a senha: ${err?.message || 'tente de novo.'}`);
    }
  }

  function zerarParaProducao() {
    if (!euPosso('sistema:resetar')) { onAviso('Seu papel não pode zerar o app.'); setZerar(false); return; }
    const atual = store.exportar();
    const copia = {};
    Object.keys(atual).forEach((c) => {
      if (MANTER_AO_ZERAR.has(c)) copia[c] = atual[c];
      // Quem está usando continua com a própria ficha.
      else if (c === 'colaboradores') copia[c] = (atual[c] || []).filter((x) => x.id === CURRENT_USER.colaborador_id);
      else if (Array.isArray(atual[c])) copia[c] = [];
    });
    const n = Object.keys(copia).filter((c) => !MANTER_AO_ZERAR.has(c)).length;
    store.importar(copia);
    registrar({ categoria: 'sistema', acao: 'zerar_app', texto: `zerou o app para produção (${n} coleções esvaziadas)` });
    setZerar(false);
    onAviso('App zerado para produção — os dados de demonstração saíram.');
  }

  const acoes = {
    voce: sessao?.modo === 'remoto'
      ? { Icon: LogOut, title: 'Sair da conta', subtitle: 'Volta para a tela de entrada', onClick: () => sessao.sair() }
      : { Icon: UserPen, title: 'Editar meus dados', subtitle: 'Nome e e-mail', onClick: () => setEditarPerfil({ nome: meuUsuario?.nome || CURRENT_USER.nome, email: meuUsuario?.email || eu?.email || '' }) },
    empresa: { Icon: Save, title: 'Salvar alterações', subtitle: mudouEmpresa ? 'Há mudanças não salvas' : 'Nada mudou ainda', onClick: salvarEmpresa },
    aparencia: {
      Icon: RotateCcw,
      title: 'Voltar ao padrão',
      subtitle: 'Tema do sistema, azul oceano e 100%',
      onClick: () => {
        ap.definirTema('system');
        ap.definirDestaque({ kind: 'default' });
        ap.definirLayout('comfortable');
        ap.definirMovimento('completo');
        ap.restaurarEscala();
        onAviso('Aparência de volta ao padrão.');
      },
    },
    dados: {
      Icon: Download, title: 'Baixar cópia de segurança', subtitle: 'Todas as coleções em um arquivo',
      onClick: () => {
        // Cópia de tudo = dados:exportar (ExportModal do original).
        if (!euPosso('dados:exportar')) { onAviso('Seu papel não baixa cópia de todos os dados. Peça a um administrador.'); return; }
        baixarJson(`rainbyte-neo-${new Date().toISOString().slice(0, 10)}.json`, store.exportar());
        registrar({ categoria: 'exportacao', acao: 'backup', texto: 'baixou uma cópia de segurança de todos os dados' });
        onAviso('Cópia baixada. Guarde em lugar seguro.');
      },
    },
  };

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title={canal.label} subtitle={OBJETIVO[aba]} />

        <NcPanel>
          {aba === 'voce' && (
            <>
              <NcSection title={meuUsuario?.nome || CURRENT_USER.nome}>
                <NcAvatar iniciais={eu?.iniciais || '··'} foto={minhaFoto} online />
                <NcKv label="Papel">{meuPapel?.nome || CURRENT_USER.papel}</NcKv>
                <NcKv label="Situação">{STATUS_USUARIO.find((s) => s.value === statusDe(meuUsuario))?.label || 'Ativo'}</NcKv>
                {eu && <NcKv label="Cargo">{eu.cargo} · {eu.dept} · {eu.nivel}</NcKv>}
                {(meuUsuario?.email || eu?.email) && <NcKv label="E-mail">{meuUsuario?.email || eu?.email}</NcKv>}
                {eu?.escala && <NcKv label="Seu turno">{eu.escala.ini} às {eu.escala.fim}{eu.escala.plantao ? ' · com plantão' : ''}</NcKv>}
                <NcKv label="Conta">{sessao?.modo === 'remoto' ? `Conectada ao Supabase${sessao.email ? ` · ${sessao.email}` : ''}` : 'Só neste computador'}</NcKv>
                <div className="nc-chips">
                  <label className="nc-btn sm">
                    <Camera strokeWidth={1.8} aria-hidden="true" />
                    {minhaFoto ? 'Trocar minha foto' : 'Enviar uma foto'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="nc-visualmente-oculto" onChange={(e) => { enviarFoto(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  {minhaFoto && (
                    <NcButton size="sm" variant="quiet" Icon={ImageOff} onClick={() => { gravarFoto(''); onAviso('Foto removida — voltam as iniciais.'); }}>Tirar a foto</NcButton>
                  )}
                  {sessao?.modo === 'remoto' && (
                    <NcButton size="sm" Icon={UserPen} onClick={() => setEditarPerfil({ nome: meuUsuario?.nome || CURRENT_USER.nome, email: meuUsuario?.email || eu?.email || '' })}>Editar meus dados</NcButton>
                  )}
                  {sessao?.modo === 'remoto' && supabase && (
                    <NcButton size="sm" variant="quiet" Icon={KeyRound} onClick={() => setSenha({ nova: '', confirmar: '' })}>Trocar minha senha</NcButton>
                  )}
                </div>
              </NcSection>
              <NcSection title="O que você pode fazer">
                <NcKv label="Permissões">
                  {(meuPapel?.permissoes || []).includes('*') ? 'Todas — você é administrador' : `${minhasPerms.length} de ${PERMISSOES.length}`}
                </NcKv>
                <div className="nc-chips">
                  {minhasPerms.map((x) => <NcTag key={x.code} tone="blue">{x.label}</NcTag>)}
                </div>
              </NcSection>
              <NcSection title="Seu momento">
                <NcKv label="Tarefas abertas">{minhaCarga.abertas}{minhaCarga.atrasadas ? ` · ${minhaCarga.atrasadas} ${qtd(minhaCarga.atrasadas, 'atrasada', 'atrasadas')}` : ''}</NcKv>
                <NcKv label="Férias">{(Number(cfg.pessoas?.feriasAno) || 30) - feriasUsadas} dias disponíveis no ano</NcKv>
                <div className="nc-chips">
                  <NcButton size="sm" Icon={Sunrise} onClick={() => onIr('meu-dia')}>Abrir meu dia</NcButton>
                  <NcButton size="sm" Icon={Plane} onClick={() => onIr('ausencias/novo')}>Pedir férias</NcButton>
                  <NcButton size="sm" variant="quiet" Icon={Palette} onClick={() => onIr('aparencia')}>Aparência</NcButton>
                </div>
              </NcSection>
            </>
          )}

          {aba === 'empresa' && (
            <>
              <NcSection title="Dados da empresa">
                <div className="nc-form-row">
                  <NcTexto label="Nome da empresa" value={empresa.nome} onChange={muda('nome')} erro={erro('nome')} />
                  <NcDocumento label="CNPJ" value={empresa.documento} onChange={muda('documento')} erro={erro('documento')} opcional />
                </div>
                <div className="nc-form-row">
                  <NcEmail label="E-mail de contato" value={empresa.email} onChange={muda('email')} erro={erro('email')} opcional />
                  <NcTelefone value={empresa.telefone} onChange={muda('telefone')} erro={erro('telefone')} opcional />
                </div>
                <div className="nc-form-row">
                  <NcCep value={empresa.cep} onChange={(v) => { muda('cep')(v); setCep('parado'); }} onBuscar={buscarCep} estado={cep} erro={erro('cep')} opcional />
                  <NcTexto label="Cidade e estado" value={empresa.cidade} onChange={muda('cidade')} opcional />
                </div>
                <NcTexto label="Endereço" value={empresa.endereco} onChange={muda('endereco')} opcional placeholder="Rua, número e bairro" />
              </NcSection>
              <NcSection title="Localização">
                <div className="nc-form-row">
                  <NcSelect label="Fuso horário" value={empresa.fuso} onChange={muda('fuso')} options={opcoes(FUSOS)} />
                  <NcSelect label="Formato de data" value={empresa.formatoData} onChange={muda('formatoData')} options={opcoes(FORMATOS_DATA)} />
                </div>
                <div className="nc-form-row">
                  <NcSelect label="Moeda padrão" value={empresa.moeda} onChange={muda('moeda')} options={opcoes(MOEDAS)} />
                  <NcSelect label="Idioma" value={empresa.idioma} onChange={muda('idioma')} options={opcoes(IDIOMAS)} />
                </div>
              </NcSection>
              <NcSection title="Preferências do sistema">
                {PREFS.map((p) => (
                  <NcSwitch key={p.k} label={p.l} descricao={p.d} checked={!!prefs[p.k]} onChange={(v) => setPrefs((x) => ({ ...x, [p.k]: v }))} />
                ))}
              </NcSection>
              <NcSection title="Sobre o sistema">
                <NcKv label="Ambiente">{import.meta.env.PROD ? 'Produção' : 'Desenvolvimento'}</NcKv>
                <NcKv label="Banco de dados">{modo === 'remoto' ? 'Supabase (Postgres)' : 'Este navegador'}</NcKv>
                <NcKv label="Coleções">{Object.keys(store.exportar()).length}</NcKv>
              </NcSection>
            </>
          )}

          {aba === 'aparencia' && (
            <>
              <NcSection title="Tema">
                <NcSegmentado label="Como você prefere a tela?" value={ap.preferencia} onChange={ap.definirTema} options={TEMAS} />
              </NcSection>
              <NcSection title="Cor de destaque">
                <div className="nc-chips">
                  {FAMILIAS.map((f) => {
                    const ativa = f.padrao ? ap.destaque?.kind === 'default' : (ap.destaque?.kind === 'official' && ap.destaque.accentId === f.id);
                    return (
                      <NcChip key={f.id} active={ativa} onClick={() => ap.definirDestaque(f.padrao ? { kind: 'default' } : { kind: 'official', accentId: f.id })}>
                        <NcAmostraCor cor={f.temas[ap.temaResolvido]?.solid || f.temas.white.solid} tamanho="sm" />
                        {f.nome}
                      </NcChip>
                    );
                  })}
                </div>
              </NcSection>
              <NcSection title="Tamanho do texto e dos componentes">
                <NcEscala ap={ap} />
              </NcSection>
              <NcSection title="Espaço e movimento">
                <NcSwitch
                  label="Área de trabalho expandida"
                  descricao="Cabeçalho e rodapé mais baixos, mais espaço para listas."
                  checked={ap.expandido}
                  onChange={(v) => ap.definirLayout(v ? 'expanded' : 'comfortable')}
                />
                <NcSwitch
                  label="Reduzir movimento"
                  descricao="Sem deslizamentos — as telas só aparecem."
                  checked={ap.movimento !== 'completo'}
                  onChange={(v) => ap.definirMovimento(v ? 'reduzido' : 'completo')}
                />
              </NcSection>
            </>
          )}

          {aba === 'dados' && (
            <>
              <NcSection title="Onde seus dados moram">
                <NcKv label="Agora">
                  {modo === 'remoto'
                    ? <NcTag tone="green" dot>No Supabase, sincronizado</NcTag>
                    : <NcTag tone="blue" dot>Só neste navegador</NcTag>}
                </NcKv>
                <NcKv label="Como funciona">
                  {modo === 'remoto'
                    ? 'Cada mudança vai para o mesmo banco do RainByte, em coleções separadas (prefixo neo:). Quem estiver com o app aberto vê na hora.'
                    : 'Tudo fica guardado neste navegador. Para usar o banco do RainByte, coloque as chaves do Supabase no arquivo .env.local e entre com sua conta.'}
                </NcKv>
                <NcKv label="Coleções">{Object.keys(store.exportar()).length} — de tarefas a auditoria</NcKv>
              </NcSection>
              <NcSection title="Backup">
                <NcSwitch
                  label="Backup automático"
                  descricao="Cópia agendada pelo servidor. Sem servidor, use o botão do rodapé."
                  checked={!!dadosCfg.bkpAuto}
                  onChange={(v) => salvarDado('bkpAuto', v, v ? 'Backup automático ligado.' : 'Backup automático desligado.')}
                />
                <div className="nc-form-row">
                  <NcSelect label="Com que frequência?" value={dadosCfg.bkpFreq} onChange={(v) => salvarDado('bkpFreq', v, `Backup ${v.toLowerCase()}.`)} options={opcoes(FREQ_BACKUP)} />
                  <NcSelect label="Guardar as cópias por" value={String(dadosCfg.bkpRet)} onChange={(v) => salvarDado('bkpRet', Number(v), `Cópias guardadas por ${v} dias.`)} options={RET_BACKUP} />
                </div>
              </NcSection>
              <NcSection title="Dados e LGPD">
                <NcSelect label="Guardar dados pessoais por" value={String(dadosCfg.lgpdRet)} onChange={(v) => salvarDado('lgpdRet', Number(v), `Retenção de ${v} meses.`)} options={RET_LGPD} />
                <NcSwitch
                  label="Anonimizar ao apagar"
                  descricao="Ao apagar uma pessoa ou cliente, nome e contato viram anônimos no histórico."
                  checked={!!dadosCfg.lgpdAnon}
                  onChange={(v) => salvarDado('lgpdAnon', v, v ? 'Anonimização ligada.' : 'Anonimização desligada.')}
                />
              </NcSection>
              <NcSection title="Cópia e restauração">
                <div className="nc-chips">
                  <label className="nc-btn sm">
                    <Upload strokeWidth={1.8} aria-hidden="true" />
                    Restaurar de uma cópia
                    <input
                      type="file"
                      accept="application/json"
                      className="nc-visualmente-oculto"
                      onChange={(e) => {
                        const arq = e.target.files?.[0];
                        if (!arq) return;
                        arq.text().then((t) => { try { setImportando(JSON.parse(t)); } catch { onAviso('Esse arquivo não é uma cópia do AstraBytes.'); } });
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <NcButton size="sm" variant="quiet" Icon={RotateCcw} onClick={() => setRestaurar(true)}>Voltar aos dados de exemplo</NcButton>
                </div>
              </NcSection>
              <NcSection title="Zona de perigo">
                <NcKv label="Zerar para produção">
                  Apaga todos os dados de demonstração. Ficam configurações, cadastros, papéis, usuários e as colunas do quadro.
                </NcKv>
                <div className="nc-chips">
                  <NcButton size="sm" variant="quiet" Icon={Eraser} onClick={() => (euPosso('sistema:resetar') ? setZerar(true) : onAviso('Seu papel não pode zerar o app.'))}>Zerar o app para produção</NcButton>
                </div>
              </NcSection>
            </>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: Settings,
          title: canal.label,
          subtitle: modo === 'remoto' ? 'dados no Supabase' : 'dados neste navegador',
        }}
        action={acoes[aba]}
      />

      {importando && (
        <NcModal
          title="Restaurar esta cópia?"
          description="Os dados atuais são trocados pelos da cópia. Baixe uma cópia de agora antes, se quiser voltar."
          fecharLabel="Não, manter os atuais"
          acaoLabel="Sim, restaurar"
          acao={() => {
            if (!euPosso('sistema:resetar')) { setImportando(null); onAviso('Seu papel não pode restaurar cópias. Peça a um administrador.'); return; }
            const n = store.importar(importando); setImportando(null); onAviso(`${n} coleções restauradas.`);
          }}
          onClose={() => setImportando(null)}
        />
      )}

      {restaurar && (
        <NcModal
          title="Voltar aos dados de exemplo?"
          description={modo === 'remoto'
            ? 'Tudo que foi cadastrado neste app some do Supabase e volta à semente — para todo mundo da sua organização. O RainByte retrô não é afetado.'
            : 'Tudo que você cadastrou neste navegador some e volta à semente. Isso não volta atrás.'}
          fecharLabel="Não, manter meus dados"
          acaoLabel="Sim, restaurar"
          acao={() => {
            if (!euPosso('sistema:resetar')) { setRestaurar(false); onAviso('Seu papel não pode voltar aos dados de exemplo.'); return; }
            store.reset(); registrar({ categoria: 'sistema', acao: 'restaurar_exemplo', texto: 'voltou aos dados de exemplo' });
            setRestaurar(false); onAviso('Dados de exemplo restaurados.');
          }}
          onClose={() => setRestaurar(false)}
        />
      )}

      {zerar && (
        <NcModal
          title="Zerar o app para produção?"
          description="Projetos, tarefas, equipe, clientes, atendimentos, conhecimento, financeiro, roadmap, código, apps, avisos e históricos saem. Ficam configurações, cadastros, papéis, usuários e as colunas do quadro. Isso não volta atrás — baixe uma cópia antes."
          fecharLabel="Não, manter os dados"
          acaoLabel="Sim, zerar tudo"
          acao={zerarParaProducao}
          onClose={() => setZerar(false)}
        />
      )}

      {editarPerfil && (
        <NcModal
          title="Editar meus dados"
          description="O e-mail aqui é o de exibição. O e-mail de entrada é da conta e não muda por aqui."
          fecharLabel="Cancelar"
          acaoLabel="Salvar"
          acao={salvarPerfil}
          onClose={() => setEditarPerfil(null)}
        >
          <NcTexto label="Qual é o seu nome?" value={editarPerfil.nome} onChange={(v) => setEditarPerfil((p) => ({ ...p, nome: v }))} erro={!editarPerfil.nome.trim() ? 'Escreva seu nome.' : null} autoFocus />
          <NcEmail label="Qual é o seu e-mail?" value={editarPerfil.email} onChange={(v) => setEditarPerfil((p) => ({ ...p, email: v }))} erro={editarPerfil.email ? validarEmail(editarPerfil.email) : null} opcional />
        </NcModal>
      )}

      {senha && (
        <NcModal
          title="Trocar minha senha"
          description={`Pelo menos ${min} caracteres${seg.senhaForte !== false ? ', com número e símbolo' : ''}.`}
          fecharLabel="Cancelar"
          acaoLabel="Trocar senha"
          acao={trocarSenha}
          onClose={() => setSenha(null)}
        >
          <NcSenha label="Nova senha" value={senha.nova} onChange={(v) => setSenha((s) => ({ ...s, nova: v }))} erro={senha.tentou ? errosSenha(senha) : null} />
          <NcSenha label="Repita a nova senha" value={senha.confirmar} onChange={(v) => setSenha((s) => ({ ...s, confirmar: v }))} requisitos={false} />
        </NcModal>
      )}
    </>
  );
}
