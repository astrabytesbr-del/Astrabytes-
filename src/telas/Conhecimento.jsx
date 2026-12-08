import React, { useMemo, useState } from 'react';
import {
  BookOpen, Plus, Pencil, Trash2, Pin, PinOff, FileText, Link2, ExternalLink, Send, RotateCcw, Archive, Tags,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcButton, NcTabs,
  NcList, NcRow, NcTag, NcKv, NcEmpty, NcSection, NcDock, NcModal, NcSelect,
} from '../neo';
import { NcTexto, NcTextoLongo, NcSegmentado } from '../neo/NcFields.jsx';
import { NcDropzone, NcAnexo } from '../neo/NcFiles.jsx';
import { useCollection, store, nomeColaborador, CURRENT_USER } from '../dados/store.js';
import { guardarArquivo, temArquivo, verArquivo, guardaArquivos, LIMITE_LOCAL } from '../dados/arquivos.js';
import { hojeBR, quando, chaveBR } from '../dados/datas.js';
import { nomesDoCadastro } from './sistema/Cadastros.jsx';
import CadastroSelect from './sistema/CadastroSelect.jsx';
import { qtd } from '../dados/texto.js';

/* Base de conhecimento (KnowledgeView do RainByte): o que o time
   já aprendeu, escrito uma vez. Abas por recorte (populares,
   recentes, meus, rascunhos, lixeira), categorias com contagem,
   ordenação, e cada artigo com links e anexos. Apagar manda para
   a lixeira; de lá dá para restaurar ou apagar de vez. */

// Categorias: Cadastros → Categorias de artigo (vazio, vale o padrão).
const TIPOS = ['Procedimento', 'Tutorial', 'Política', 'Dúvidas frequentes', 'Referência'];
const ORDENS = ['Mais recentes', 'Mais lidos', 'Ordem alfabética', 'Mais antigos'];
const ABAS = [
  { id: 'todos', label: 'Todos' },
  { id: 'populares', label: 'Populares' },
  { id: 'recentes', label: 'Recentes' },
  { id: 'meus', label: 'Meus artigos' },
  { id: 'rascunhos', label: 'Rascunhos' },
  { id: 'lixeira', label: 'Lixeira' },
];
const SITUACAO = { publicado: ['Publicado', 'green'], rascunho: ['Rascunho', 'orange'], lixeira: ['Na lixeira', 'gray'] };

const situacao = (a) => a.status || 'publicado';
const VAZIO = { titulo: '', categoria: 'Geral', tipo: 'Procedimento', conteudo: '', links: [], anexos: [], status: 'publicado' };

export default function Conhecimento({ nav, onAviso, onIr, canal, param }) {
  const artigos = useCollection('artigos');
  useCollection('cadastros');

  const [aba, setAba] = useState('todos');
  const [termo, setTermo] = useState('');
  const [categoria, setCategoria] = useState('');
  const [ordem, setOrdem] = useState('Mais recentes');
  const ehNovo = param === 'novo' || param === 'nova';
  const [aberto, setAberto] = useState(ehNovo ? null : (param || null));
  const [editando, setEditando] = useState(ehNovo ? 'novo' : null);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [apagar, setApagar] = useState(null);

  const publicados = artigos.filter((a) => situacao(a) === 'publicado');
  const categorias = [...new Set([...nomesDoCadastro('categoria_artigo'), ...artigos.map((a) => a.categoria).filter(Boolean)])];
  const contagem = (c) => publicados.filter((a) => a.categoria === c).length;

  const lista = useMemo(() => {
    const t = termo.trim().toLowerCase();
    const recorte = artigos.filter((a) => {
      if (aba === 'rascunhos') return situacao(a) === 'rascunho';
      if (aba === 'lixeira') return situacao(a) === 'lixeira';
      if (situacao(a) !== 'publicado') return false;
      if (aba === 'meus') return a.autor_id === CURRENT_USER.colaborador_id;
      return true;
    }).filter((a) => (!categoria || a.categoria === categoria)
      && (!t || `${a.codigo} ${a.titulo} ${a.categoria} ${nomeColaborador(a.autor_id)} ${a.conteudo}`.toLowerCase().includes(t)));

    const porData = (x, y) => chaveBR(y.data).localeCompare(chaveBR(x.data));
    // Como o KnowledgeView: "Populares" ordena por leituras e "Recentes"
    // pela data, sempre com a lista inteira (não só as 5 do painel lateral).
    const criterio = aba === 'populares' || ordem === 'Mais lidos' ? (x, y) => (y.visualizacoes || 0) - (x.visualizacoes || 0)
      : aba === 'recentes' ? porData
        : ordem === 'Ordem alfabética' ? (x, y) => String(x.titulo).localeCompare(String(y.titulo), 'pt-BR')
          : ordem === 'Mais antigos' ? (x, y) => -porData(x, y)
            : porData;
    return [...recorte].sort((x, y) => (Number(!!y.fixado) - Number(!!x.fixado)) || criterio(x, y));
  }, [artigos, termo, categoria, ordem, aba]);

  const artigo = artigos.find((a) => a.id === aberto) || null;
  const fixados = publicados.filter((a) => a.fixado).length;
  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function abrir(a) {
    setAberto(a.id);
    if (situacao(a) === 'publicado') store.update('artigos', a.id, { visualizacoes: (a.visualizacoes || 0) + 1 });
  }

  function novo() { setForm(VAZIO); setTentou(false); setEditando('novo'); }

  const linksValidos = (form.links || []).filter((l) => (l.url || '').trim());

  // Como no original, só o título é obrigatório (o texto pode vir depois).
  async function salvar() {
    setTentou(true);
    if (!form.titulo.trim() || salvando) return;
    // Anexo novo: o arquivo vai para o Storage antes de o artigo ser gravado.
    let anexos;
    try {
      setSalvando(true);
      anexos = await Promise.all((form.anexos || []).map((ax) => (ax._arquivo ? guardarArquivo('conhecimento', ax._arquivo) : ax)));
    } catch (e) {
      onAviso(e.message);
      return;
    } finally {
      setSalvando(false);
    }
    const dados = {
      titulo: form.titulo.trim(),
      categoria: form.categoria || 'Geral',
      tipo: form.tipo,
      conteudo: form.conteudo,
      links: linksValidos.map((l) => ({ titulo: (l.titulo || '').trim(), url: /^https?:\/\//i.test(l.url.trim()) ? l.url.trim() : `https://${l.url.trim()}` })),
      anexos,
      status: form.status,
    };
    if (editando === 'novo') {
      const criado = store.insert('artigos', {
        ...dados,
        codigo: store.proximoCodigo('artigos', 'KB', 3),
        autor_id: CURRENT_USER.colaborador_id,
        data: hojeBR(),
        visualizacoes: 0,
        fixado: false,
      });
      setAberto(criado.id);
      setAba(dados.status === 'rascunho' ? 'rascunhos' : 'todos');
      onAviso(dados.status === 'rascunho' ? `${criado.codigo} guardado como rascunho.` : `${criado.codigo} publicado. O time já pode ler.`);
    } else {
      store.update('artigos', editando, { ...dados, data: hojeBR() });
      onAviso('Artigo atualizado.');
    }
    setEditando(null);
  }

  function mudarSituacao(a, status, aviso) {
    store.update('artigos', a.id, { status });
    onAviso(aviso);
  }

  const acoes = artigo && (situacao(artigo) === 'lixeira' ? (
    <>
      <NcButton size="sm" Icon={RotateCcw} onClick={() => mudarSituacao(artigo, 'publicado', 'Artigo restaurado.')}>Restaurar</NcButton>
      <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(artigo)}>Apagar de vez</NcButton>
    </>
  ) : (
    <>
      {situacao(artigo) === 'rascunho' && <NcButton size="sm" Icon={Send} onClick={() => mudarSituacao(artigo, 'publicado', 'Publicado. O time já pode ler.')}>Publicar</NcButton>}
      {situacao(artigo) === 'publicado' && (
        <NcButton size="sm" Icon={artigo.fixado ? PinOff : Pin} onClick={() => { store.update('artigos', artigo.id, { fixado: !artigo.fixado }); onAviso(artigo.fixado ? 'Desafixado.' : 'Fixado no topo.'); }}>
          {artigo.fixado ? 'Desafixar' : 'Fixar'}
        </NcButton>
      )}
      <NcButton size="sm" Icon={Pencil} onClick={() => { setForm({ ...VAZIO, ...artigo, status: situacao(artigo), links: artigo.links || [], anexos: artigo.anexos || [] }); setTentou(false); setEditando(artigo.id); }}>Editar</NcButton>
      <NcButton size="sm" variant="quiet" Icon={Archive} onClick={() => { mudarSituacao(artigo, 'lixeira', 'Foi para a lixeira. Dá para restaurar de lá.'); setAberto(null); }}>Mandar para a lixeira</NcButton>
    </>
  ));

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={canal.label}
          subtitle={`${publicados.length} artigos publicados · ${fixados} fixados para todo mundo ler`}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={(v) => { setAba(v); setAberto(null); }} label="Recorte dos artigos" />
              <NcSearch value={termo} onChange={setTermo} placeholder="Título, categoria, autor ou texto" label="Buscar artigos" />
              <NcSelect compacto label="Em que ordem?" value={ordem} onChange={setOrdem} options={ORDENS} />
              <div className="nc-chips">
                {categorias.filter((c) => contagem(c) > 0).map((c) => (
                  <NcChip key={c} active={categoria === c} onClick={() => setCategoria(categoria === c ? '' : c)}>{c} · {contagem(c)}</NcChip>
                ))}
              </div>
              <NcSpacer />
              {/* CategoryManagerModal do original: a lista mestra das categorias. */}
              <NcButton size="sm" variant="quiet" Icon={Tags} onClick={() => onIr?.('cadastros/categoria_artigo')}>Categorias</NcButton>
            </>
          }
        >
          <NcSplit wide>
            <div className="nc-pane">
              {lista.length === 0 ? (
                <NcEmpty Icon={BookOpen} title={aba === 'lixeira' ? 'A lixeira está vazia' : aba === 'rascunhos' ? 'Nenhum rascunho' : 'Nada encontrado'}>
                  {aba === 'lixeira' || aba === 'rascunhos' ? 'Quando houver, aparece aqui.' : 'Ninguém escreveu sobre isso ainda. Que tal ser a primeira pessoa?'}
                </NcEmpty>
              ) : (
                <NcList>
                  {lista.map((a) => (
                    <NcRow key={a.id} selected={aberto === a.id} onClick={() => abrir(a)}>
                      <span className="nc-row-lead">
                        {a.fixado
                          ? <Pin strokeWidth={1.8} aria-label="Fixado" className="nc-icon purple" />
                          : <FileText strokeWidth={1.8} aria-hidden="true" className="nc-icon gray" />}
                      </span>
                      <span className="nc-row-main">
                        <strong>{a.titulo}</strong>
                        <small>
                          {a.codigo} · {a.tipo} · {nomeColaborador(a.autor_id)} · {a.visualizacoes || 0} leituras
                          {(a.links || []).length ? ` · ${a.links.length} ${qtd(a.links.length, 'link', 'links')}` : ''}
                          {(a.anexos || []).length ? ` · ${a.anexos.length} ${qtd(a.anexos.length, 'anexo', 'anexos')}` : ''}
                        </small>
                      </span>
                      <span className="nc-row-side">
                        {situacao(a) !== 'publicado' && <NcTag tone={SITUACAO[situacao(a)][1]}>{SITUACAO[situacao(a)][0]}</NcTag>}
                        <NcTag tone="purple">{a.categoria || 'Geral'}</NcTag>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </div>

            <div className="nc-pane">
              {!artigo ? (
                <NcEmpty Icon={BookOpen} title="Escolha um artigo">O texto abre aqui, para ler sem sair da lista.</NcEmpty>
              ) : (
                <>
                  <div className="nc-chips nc-ficha-acoes">{acoes}</div>
                  <NcSection title={artigo.titulo}>
                    <NcKv label="Tipo">{artigo.tipo} · {artigo.categoria || 'Geral'}</NcKv>
                    <NcKv label="Escrito por">{nomeColaborador(artigo.autor_id)} · {quando(artigo.data)}</NcKv>
                    <NcKv label="Leituras">{artigo.visualizacoes || 0}</NcKv>
                    <NcKv label="Situação">{SITUACAO[situacao(artigo)][0]}</NcKv>
                  </NcSection>
                  <NcSection>
                    <p className="nc-leitura">{artigo.conteudo || 'Este artigo não tem texto — veja os links e anexos.'}</p>
                  </NcSection>
                  {(artigo.links || []).length > 0 && (
                    <NcSection title="Links">
                      <NcList>
                        {artigo.links.map((l) => (
                          <NcRow key={l.url} onClick={() => window.open(l.url, '_blank', 'noopener,noreferrer')}>
                            <span className="nc-row-lead"><ExternalLink strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
                            <span className="nc-row-main"><strong>{l.titulo || l.url}</strong><small>{l.url}</small></span>
                          </NcRow>
                        ))}
                      </NcList>
                    </NcSection>
                  )}
                  {(artigo.anexos || []).length > 0 && (
                    <NcSection title="Anexos">
                      {artigo.anexos.map((ax) => (
                        <NcAnexo
                          key={ax.nome}
                          nome={ax.nome}
                          tamanho={ax.tamanho}
                          onBaixar={temArquivo(ax) ? () => verArquivo(ax).catch((e) => onAviso(e.message)) : undefined}
                        />
                      ))}
                    </NcSection>
                  )}
                </>
              )}
            </div>
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: BookOpen,
          title: artigo ? artigo.titulo : `${lista.length} artigos na tela`,
          subtitle: artigo ? `${artigo.visualizacoes || 0} leituras · ${artigo.categoria || 'Geral'}` : (categoria || ABAS.find((a) => a.id === aba).label),
        }}
        action={{ Icon: Plus, title: 'Novo artigo', subtitle: 'Ensine algo ao time', onClick: novo }}
      />

      {editando && (
        <NcModal
          title={editando === 'novo' ? 'O que você quer ensinar?' : 'Editar artigo'}
          description="Escreva como explicaria para alguém que chegou ontem."
          fecharLabel="Cancelar"
          acaoLabel={salvando ? 'Guardando os anexos…' : editando !== 'novo' ? 'Salvar alterações' : form.status === 'rascunho' ? 'Guardar rascunho' : 'Publicar'}
          acao={salvar}
          acaoDisabled={salvando}
          onClose={() => setEditando(null)}
        >
          <NcTexto label="Qual é o título?" value={form.titulo} onChange={muda('titulo')} erro={tentou && !form.titulo.trim() ? 'Dê um título.' : null} autoFocus />
          <div className="nc-form-row">
            <CadastroSelect tipo="categoria_artigo" label="Sobre qual assunto?" value={form.categoria} onChange={muda('categoria')} onAviso={onAviso} ajuda="Não achou? Digite e cadastre na hora." />
            <NcSelect label="Que tipo de texto?" value={form.tipo} onChange={muda('tipo')} options={TIPOS} />
          </div>
          <NcTextoLongo
            label="O texto"
            opcional
            value={form.conteudo}
            onChange={muda('conteudo')}
            ajuda="Passos numerados ajudam quem está com pressa."
          />

          <span className="nc-label">Links (vídeos, PDFs, documentos)</span>
          {(form.links || []).map((l, i) => (
            <div className="nc-form-row" key={`lk${i}`}>
              <NcTexto label={`Nome do link ${i + 1}`} opcional placeholder="Vídeo tutorial" value={l.titulo} onChange={(v) => setForm((f) => ({ ...f, links: f.links.map((x, j) => (j === i ? { ...x, titulo: v } : x)) }))} />
              <NcTexto label={`Endereço do link ${i + 1}`} placeholder="https://..." value={l.url} onChange={(v) => setForm((f) => ({ ...f, links: f.links.map((x, j) => (j === i ? { ...x, url: v } : x)) }))} />
              <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setForm((f) => ({ ...f, links: f.links.filter((_, j) => j !== i) }))}>Tirar</NcButton>
            </div>
          ))}
          <div className="nc-chips">
            <NcButton size="sm" Icon={Link2} onClick={() => setForm((f) => ({ ...f, links: [...(f.links || []), { titulo: '', url: '' }] }))}>Adicionar link</NcButton>
          </div>

          <span className="nc-label">Anexos (PDF, vídeo ou imagem, até 50 MB)</span>
          <NcDropzone
            label="Solte os arquivos aqui"
            aceita="PDF, vídeo ou imagem, até 50 MB"
            onArquivos={(arquivos) => {
              const grandes = arquivos.filter((f) => f.size > 50 * 1024 * 1024);
              if (grandes.length) onAviso(`${grandes.map((f) => f.name).join(', ')} passa de 50 MB.`);
              const limite = guardaArquivos() ? 50 * 1024 * 1024 : LIMITE_LOCAL;
              const cabem = arquivos.filter((f) => f.size <= 50 * 1024 * 1024);
              if (cabem.some((f) => f.size > limite)) onAviso('Sem o banco conectado, só cabem arquivos de até 2 MB.');
              const ok = cabem.filter((f) => f.size <= limite).map((f) => ({ nome: f.name, tamanho: f.size, tipo: f.type, _arquivo: f }));
              setForm((f) => ({ ...f, anexos: [...(f.anexos || []), ...ok] }));
            }}
          />
          {(form.anexos || []).map((ax, i) => (
            <NcAnexo key={`${ax.nome}${i}`} nome={ax.nome} tamanho={ax.tamanho} estado="selecionado" onRemover={() => setForm((f) => ({ ...f, anexos: f.anexos.filter((_, j) => j !== i) }))} />
          ))}
          {(form.anexos || []).some((ax) => !ax._arquivo && !temArquivo(ax)) && (
            <span className="nc-label">Anexo registrado sem o arquivo (de antes do armazenamento): tire e anexe de novo para poder enviar pelos Atalhos do atendimento.</span>
          )}

          <NcSegmentado
            label="Como guardar?"
            value={form.status === 'lixeira' ? 'publicado' : form.status}
            onChange={muda('status')}
            options={[{ value: 'publicado', label: 'Publicar agora' }, { value: 'rascunho', label: 'Rascunho' }]}
          />
        </NcModal>
      )}

      {apagar && (
        <NcModal
          title={`Apagar “${apagar.titulo}” de vez?`}
          description="O artigo some da lixeira e o time deixa de encontrá-lo. Isso não volta atrás."
          fecharLabel="Não, manter na lixeira"
          acaoLabel="Sim, apagar de vez"
          acao={() => { store.remove('artigos', apagar.id); setApagar(null); setAberto(null); onAviso('Artigo apagado.'); }}
          onClose={() => setApagar(null)}
        />
      )}
    </>
  );
}
