import React, { useRef, useState } from 'react';
import {
  UploadCloud, FileText, Image as ImageIcon, FileSpreadsheet, X, Download,
  RotateCcw, Pause, Play, CircleCheck, CircleAlert, ShieldAlert,
} from 'lucide-react';
import './campos.css';

/* =========================================================
   ARQUIVOS — SELEÇÃO, ENVIO, ANEXO E DOWNLOAD (Fonte 16)
   =========================================================

   Os seis estados canônicos de transferência, e o que cada um
   precisa mostrar:

     selecionado  nome, tamanho e a chance de desistir
     enviando     progresso real e o botão de pausar
     pausado      quanto já foi, e como retomar
     verificando  o arquivo chegou, ainda não está liberado
     pronto       o que fazer com ele agora
     falhou       o que aconteceu, em português, e como repetir

   O que nunca acontece: a barra chegar a 100% e o arquivo
   sumir. Se a verificação reprovar, isso tem estado próprio.
   ========================================================= */

const ICONES = {
  pdf: FileText, doc: FileText, txt: FileText,
  png: ImageIcon, jpg: ImageIcon, jpeg: ImageIcon, webp: ImageIcon,
  xlsx: FileSpreadsheet, csv: FileSpreadsheet,
};

function iconeDe(nome) {
  const ext = String(nome).split('.').pop().toLowerCase();
  return ICONES[ext] || FileText;
}

export function tamanhoLegivel(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  /* Acima de um giga a casa decimal em MB vira ruído: "4712,6 MB"
     é mais difícil de ler do que "4,6 GB". */
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1).replace('.', ',')} GB`;
}

/**
 * Área de soltar arquivos.
 *
 * Clicável e focável por teclado: arrastar não pode ser a única
 * forma de enviar, porque nem todo mundo arrasta.
 */
export function NcDropzone({
  label = 'Solte os arquivos aqui',
  ajuda = 'ou clique para escolher no computador',
  aceita = 'PDF, imagem ou planilha, até 10 MB',
  onArquivos,
}) {
  const [sobre, setSobre] = useState(false);
  const input = useRef(null);

  function receber(lista) {
    const arquivos = Array.from(lista || []);
    if (arquivos.length) onArquivos?.(arquivos);
  }

  return (
    <>
      <button
        type="button"
        className={`nc-dropzone${sobre ? ' sobre' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); receber(e.dataTransfer.files); }}
        aria-label={`${label}. ${ajuda}`}
      >
        <UploadCloud strokeWidth={1.5} aria-hidden="true" />
        <strong>{label}</strong>
        <small>{ajuda}</small>
        <small>{aceita}</small>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        className="nc-visualmente-oculto"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => receber(e.target.files)}
      />
    </>
  );
}

/**
 * Cartão de anexo. `estado` governa tudo o que aparece à direita —
 * o cartão nunca mostra duas ações concorrentes.
 */
export function NcAnexo({
  nome, tamanho, estado = 'pronto', progresso = 0, erro,
  onRemover, onPausar, onRetomar, onRepetir, onBaixar,
}) {
  const Icone = iconeDe(nome);
  const legenda = {
    selecionado: 'Pronto para enviar',
    enviando: `Enviando · ${progresso}%`,
    pausado: `Pausado em ${progresso}%`,
    verificando: 'Verificando o arquivo…',
    pronto: tamanho ? tamanhoLegivel(tamanho) : 'Enviado',
    falhou: erro || 'Não conseguimos enviar este arquivo.',
    bloqueado: 'Reprovado na verificação de segurança.',
  }[estado];

  return (
    <div className={`nc-anexo${estado === 'falhou' || estado === 'bloqueado' ? ' erro' : ''}`}>
      <span className="nc-anexo-icone" aria-hidden="true">
        {estado === 'bloqueado' ? <ShieldAlert strokeWidth={1.8} /> : <Icone strokeWidth={1.8} />}
      </span>

      <span className="nc-anexo-main">
        <strong>{nome}</strong>
        <small>{legenda}</small>
        {(estado === 'enviando' || estado === 'pausado') && (
          <div className="nc-progress blue" role="progressbar" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${progresso}%` }} />
          </div>
        )}
      </span>

      <span className="nc-anexo-lado">
        {estado === 'pronto' && (
          <>
            <CircleCheck strokeWidth={1.8} aria-hidden="true" className="nc-icon green" />
            {onBaixar && (
              <button type="button" className="nc-btn icon sm" aria-label={`Baixar ${nome}`} onClick={onBaixar}>
                <Download strokeWidth={1.8} />
              </button>
            )}
          </>
        )}
        {estado === 'enviando' && onPausar && (
          <button type="button" className="nc-btn icon sm" aria-label={`Pausar o envio de ${nome}`} onClick={onPausar}>
            <Pause strokeWidth={1.8} />
          </button>
        )}
        {estado === 'pausado' && onRetomar && (
          <button type="button" className="nc-btn icon sm" aria-label={`Retomar o envio de ${nome}`} onClick={onRetomar}>
            <Play strokeWidth={1.8} />
          </button>
        )}
        {estado === 'falhou' && onRepetir && (
          <button type="button" className="nc-btn sm" onClick={onRepetir}>
            <RotateCcw strokeWidth={1.8} />
            Tentar de novo
          </button>
        )}
        {estado === 'bloqueado' && <CircleAlert strokeWidth={1.8} aria-hidden="true" className="nc-icon coral" />}
        {onRemover && (
          <button type="button" className="nc-btn icon sm quiet" aria-label={`Remover ${nome}`} onClick={onRemover}>
            <X strokeWidth={1.9} />
          </button>
        )}
      </span>
    </div>
  );
}

/* =========================================================
   O ARQUIVO DEPOIS DE ENVIADO (Fonte 16, seções 21 a 27)
   =========================================================

   O `NcAnexo` acima cobre a TRANSFERÊNCIA. Daqui para baixo é o
   arquivo já guardado: como ele se apresenta, como se abre, como
   se baixa e como se compartilha.

   A regra que evita o card poluído: uma ação provável fica
   visível; todas as outras vão para o menu. Um card com cinco
   ícones sem rótulo — abrir, baixar, copiar, compartilhar,
   excluir — é exatamente o que a fonte proíbe.
   ========================================================= */

/** Trunca no meio preservando a extensão: `contrato-lon…-v3.pdf`. */
export function nomeCurto(nome, limite = 34) {
  if (nome.length <= limite) return nome;
  const ponto = nome.lastIndexOf('.');
  const ext = ponto > 0 ? nome.slice(ponto) : '';
  const base = ponto > 0 ? nome.slice(0, ponto) : nome;
  const sobra = limite - ext.length - 1;
  return `${base.slice(0, Math.ceil(sobra / 2))}…${base.slice(-Math.floor(sobra / 2))}${ext}`;
}

/**
 * Card do arquivo guardado.
 *
 * `acao` é a ação mais provável e aparece com rótulo em texto.
 * `menu` recebe um `NcMore` — o resto mora lá dentro.
 */
export function NcArquivoCard({ arquivo, miniatura, acaoLabel, onAcao, menu, meta = [], estado }) {
  const Icone = iconeDe(arquivo.nome);
  return (
    <div className="nc-arquivo">
      <span className="nc-arquivo-mini" aria-hidden="true">
        {miniatura
          ? <span className="nc-arquivo-thumb" style={{ background: miniatura }} />
          : <Icone strokeWidth={1.6} />}
      </span>

      <span className="nc-arquivo-main">
        <strong title={arquivo.nome}>{nomeCurto(arquivo.nome)}</strong>
        <small>
          {arquivo.tipo} · {tamanhoLegivel(arquivo.tamanho)}
          {meta.length ? ` · ${meta.join(' · ')}` : ''}
        </small>
        {estado}
      </span>

      <span className="nc-arquivo-lado">
        {acaoLabel && (
          <button type="button" className="nc-btn sm" onClick={onAcao}>{acaoLabel}</button>
        )}
        {menu}
      </span>
    </div>
  );
}

/**
 * Prévia do arquivo (seção 22).
 *
 * Página, zoom e download são controles SEPARADOS — ver não é
 * baixar, e as duas ações têm auditoria distinta. Formato sem
 * suporte não vira erro: mostra nome, tipo, tamanho e o botão
 * de baixar, porque falha de prévia não significa arquivo
 * perdido.
 */
export function NcPreview({ arquivo, paginas = 1, suportado = true, onFechar, onBaixar }) {
  const [pagina, setPagina] = useState(1);
  const [zoom, setZoom] = useState(100);
  const Icone = iconeDe(arquivo.nome);

  return (
    <div
      className="nc-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Prévia de ${arquivo.nome}`}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}
    >
      <div className="nc-dialog nc-preview">
        <header className="nc-preview-topo">
          <span className="nc-row-main">
            <strong>{nomeCurto(arquivo.nome, 44)}</strong>
            <small>{arquivo.tipo} · {tamanhoLegivel(arquivo.tamanho)}{paginas > 1 ? ` · ${paginas} páginas` : ''}</small>
          </span>
          <button type="button" className="nc-btn icon sm quiet" aria-label="Fechar a prévia" onClick={onFechar}>
            <X strokeWidth={1.9} />
          </button>
        </header>

        <div className="nc-preview-palco">
          {suportado ? (
            <div className="nc-preview-folha" style={{ transform: `scale(${zoom / 100})` }}>
              <Icone strokeWidth={1.2} aria-hidden="true" />
              <p>Página {pagina} de {paginas}</p>
            </div>
          ) : (
            <div className="nc-preview-sem">
              <Icone strokeWidth={1.3} aria-hidden="true" />
              <strong>Não temos como mostrar este formato aqui</strong>
              <p>O arquivo está guardado e íntegro — só a prévia não abre.</p>
            </div>
          )}
        </div>

        <footer className="nc-preview-barra">
          {suportado && paginas > 1 && (
            <span className="nc-preview-grupo">
              <button type="button" className="nc-btn sm" disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)}>Anterior</button>
              <span className="nc-preview-pagina">{pagina} / {paginas}</span>
              <button type="button" className="nc-btn sm" disabled={pagina === paginas} onClick={() => setPagina((p) => p + 1)}>Próxima</button>
            </span>
          )}
          {suportado && (
            <span className="nc-preview-grupo">
              <button type="button" className="nc-btn sm" aria-label="Diminuir o zoom" onClick={() => setZoom((z) => Math.max(50, z - 25))}>−</button>
              <span className="nc-preview-pagina">{zoom}%</span>
              <button type="button" className="nc-btn sm" aria-label="Aumentar o zoom" onClick={() => setZoom((z) => Math.min(200, z + 25))}>+</button>
            </span>
          )}
          {/* Baixar é outra ação, com outro evento de auditoria. */}
          <button type="button" className="nc-btn" onClick={onBaixar}>
            <Download strokeWidth={1.8} /> Baixar arquivo
          </button>
        </footer>
      </div>
    </div>
  );
}
