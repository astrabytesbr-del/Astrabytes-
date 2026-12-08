import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { NcModal, NcSelect, NcButton, NcTabela, NcEmpty, NcNote, NcMetrics, NcMetric, NcSection, NcBarras } from '../../neo';
import { NcData } from '../../neo/NcFields.jsx';
import { useCollection, registrar } from '../../dados/store.js';
import { euPosso } from '../sistema/Usuarios.jsx';
import { baixarCsv } from '../../app/exportar.js';
import { gerarPdfNeo, valorDaCelula } from '../../app/pdfNeo.js';
import { PERIODOS, intervaloDoPeriodo, dentroDoPeriodo, diaArquivo } from './relatoriosCentral.js';
import { qtd } from '../../dados/texto.js';

/* Gerar relatório (ReportPeriodModal do RainByte): primeiro os
   filtros — período (com datas próprias), área e pessoa, quando
   o relatório tem esses dados, e o filtro próprio do relatório
   (ex.: qual assinante) —, depois a prévia com o total de linhas,
   os números do resumo, o gráfico (quando o relatório declara
   `grafico`) e as cem primeiras linhas; por fim o download em
   planilha ou PDF (estilo Neo Classic, o mesmo para todos os
   relatórios: src/app/pdfNeo.js). O nome do arquivo leva o
   período: atendimentos-2026-10-01-a-2026-10-31.csv.

   Dois tipos de relatório no catálogo:
     • do AstraBytes: linhas(ctx) / base()+agregar(lista, ctx) — lidos do store;
     • ao vivo (OrcaOne): carregar({ ini, fim, extra }) → Promise
       de linhas, já filtradas por período no servidor quando dá.
   ctx = { extra, ini, fim }. Ambos podem declarar resumo(linhas)
   → [{ rotulo, valor, dica }] (até 4 números) e grafico(linhas)
   → { titulo, rotulos, valores } (barras). */

const PREVIA = 100;

export default function GerarRelatorio({ relatorio, onClose, onAviso, pessoaInicial = '' }) {
  const colaboradores = useCollection('colaboradores');
  const [etapa, setEtapa] = useState('filtros');
  const [periodo, setPeriodo] = useState(relatorio.periodoPadrao || 'Este mês');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [area, setArea] = useState('');
  const [pessoa, setPessoa] = useState(relatorio.pessoa ? pessoaInicial : '');
  const [extra, setExtra] = useState('');
  const [opcoesExtra, setOpcoesExtra] = useState(null);
  const [vivo, setVivo] = useState({ carregando: false, erro: '', linhas: null });

  const aoVivo = typeof relatorio.carregar === 'function';
  const temData = !!relatorio.data || (aoVivo && relatorio.porPeriodo !== false);
  const temPessoa = !!relatorio.pessoa;
  const areaDe = (id) => colaboradores.find((c) => c.id === id)?.dept || '';
  const areas = [...new Set(colaboradores.map((c) => c.dept).filter(Boolean))].sort();
  const pessoas = colaboradores.filter((c) => !area || c.dept === area).sort((a, b) => a.nome.localeCompare(b.nome));
  const faixa = temData ? intervaloDoPeriodo(periodo, de, ate) : [null, null];

  /* Filtro próprio do relatório (ex.: escolher o assinante). */
  useEffect(() => {
    if (!relatorio.extra) return undefined;
    let ok = true;
    Promise.resolve()
      .then(() => relatorio.extra.opcoes())
      .then((o) => ok && setOpcoesExtra(o || []))
      .catch((e) => ok && setOpcoesExtra({ erro: e.message }));
    return () => { ok = false; };
  }, [relatorio]);

  /* Ao vivo: lê quando entra na prévia (e de novo se mudar filtro). */
  useEffect(() => {
    if (!aoVivo || etapa !== 'previa') return undefined;
    let ok = true;
    setVivo({ carregando: true, erro: '', linhas: null });
    Promise.resolve()
      .then(() => relatorio.carregar({ ini: faixa[0], fim: faixa[1], extra }))
      .then((l) => ok && setVivo({ carregando: false, erro: '', linhas: l || [] }))
      .catch((e) => ok && setVivo({ carregando: false, erro: e.message, linhas: [] }));
    return () => { ok = false; };
  }, [etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  /* As linhas filtradas. Um relatório com defeito não derruba a tela:
     o erro aparece na prévia. */
  const { linhas, erroLocal } = useMemo(() => {
    if (etapa !== 'previa') return { linhas: [], erroLocal: '' };
    try {
      if (aoVivo) {
        const l = vivo.linhas || [];
        // Se o relatório também diz a data da linha, garante o período aqui.
        return { linhas: relatorio.data ? l.filter((r) => dentroDoPeriodo(relatorio.data(r), faixa)) : l, erroLocal: '' };
      }
      const idsDe = (r) => [].concat(relatorio.pessoa(r) || []);
      const passa = (r) => (!temData || dentroDoPeriodo(relatorio.data(r), faixa))
        && (!pessoa || idsDe(r).includes(pessoa))
        && (!area || idsDe(r).some((id) => areaDe(id) === area));
      const ctx = { extra, ini: faixa[0], fim: faixa[1] };
      const l = relatorio.agregar ? relatorio.agregar(relatorio.base(ctx).filter(passa), ctx) : relatorio.linhas(ctx).filter(passa);
      return { linhas: l || [], erroLocal: '' };
    } catch (e) {
      console.warn('[relatório]', relatorio.chave, e);
      return { linhas: [], erroLocal: e?.message || String(e) };
    }
  }, [relatorio, etapa, periodo, de, ate, area, pessoa, extra, colaboradores, vivo]); // eslint-disable-line react-hooks/exhaustive-deps

  const seguro = (fn, padrao) => { try { return fn(); } catch (e) { console.warn('[relatório]', relatorio.chave, e); return padrao; } };
  const resumo = relatorio.resumo && linhas.length ? seguro(() => relatorio.resumo(linhas).slice(0, 4), []) : [];
  const grafico = relatorio.grafico && linhas.length ? seguro(() => relatorio.grafico(linhas), null) : null;
  const barras = grafico?.rotulos?.length
    ? grafico.rotulos.map((r, i) => ({ rotulo: String(r), valor: Number(grafico.valores[i]) || 0 })).filter((d, i, a) => d.valor > 0 && a.findIndex((x) => x.rotulo === d.rotulo) === i).slice(0, 12)
    : [];

  const nomeExtra = relatorio.extra && Array.isArray(opcoesExtra) ? opcoesExtra.find((o) => o.value === extra)?.label : '';
  const nomePessoa = colaboradores.find((c) => c.id === pessoa)?.nome;
  const descricaoFiltros = [
    !temData ? 'Todos os registros' : periodo === 'Personalizado' ? `De ${de || '…'} até ${ate || '…'}` : `Período: ${periodo}`,
    nomeExtra && `${relatorio.extra.label.replace(/\?$/, '')}: ${nomeExtra}`,
    temPessoa && area && `Área: ${area}`,
    temPessoa && nomePessoa,
  ].filter(Boolean).join(' · ');

  /* Nome do arquivo com o período: atendimentos-2026-10-01-a-2026-10-31.csv */
  const hoje = diaArquivo(new Date());
  const pedacoPessoa = nomePessoa ? `-${nomePessoa.split(' ')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}` : '';
  const pedacoPeriodo = faixa[0] && faixa[1] ? `-${diaArquivo(faixa[0])}-a-${diaArquivo(faixa[1])}` : `-ate-${hoje}`;
  const nomeArquivo = `${relatorio.arquivo || relatorio.chave}${pedacoPessoa}${pedacoPeriodo}`;

  const faltaExtra = relatorio.extra?.obrigatorio && !extra;
  const faltaData = temData && periodo === 'Personalizado' && (!de || !ate);
  const faltaPessoa = relatorio.pessoaObrigatoria && !pessoa;

  /* Baixar exige relatorio:exportar (a prévia, não). Cada download
     vira linha na Auditoria, com os filtros usados. */
  function podeBaixar() {
    if (euPosso('relatorio:exportar')) return true;
    onAviso('Seu papel não exporta relatórios. Peça a permissão "Exportar relatórios" a um administrador.');
    return false;
  }
  const auditar = (formato) => registrar({
    categoria: 'exportacao', acao: 'exportou',
    texto: `baixou o relatório ${relatorio.nome} (${formato}, ${linhas.length} ${qtd(linhas.length, 'linha', 'linhas')})`,
    meta: { relatorio: relatorio.chave, filtros: descricaoFiltros, formato, arquivo: `${nomeArquivo}.${formato === 'PDF' ? 'pdf' : 'csv'}` },
  });

  if (etapa === 'filtros') {
    const temFiltro = temData || temPessoa || relatorio.extra;
    return (
      <NcModal
        title={`Gerar relatório: ${relatorio.nome}`}
        description={relatorio.pessoaObrigatoria ? 'Escolha a pessoa e o período, depois veja a prévia.' : temFiltro ? 'Escolha os filtros e veja a prévia antes de baixar.' : 'Este relatório não tem filtros: sai com todos os registros.'}
        fecharLabel="Cancelar"
        acaoLabel="Ver prévia"
        acaoDisabled={faltaExtra || faltaData || faltaPessoa}
        acao={() => setEtapa('previa')}
        onClose={onClose}
      >
        {relatorio.extra && (
          Array.isArray(opcoesExtra)
            ? <NcSelect label={relatorio.extra.label} value={extra} onChange={setExtra} options={[{ value: '', label: relatorio.extra.obrigatorio ? 'Escolha…' : 'Todos' }, ...opcoesExtra]} />
            : <NcNote>{opcoesExtra?.erro ? `Não deu para listar: ${opcoesExtra.erro}` : 'Carregando opções…'}</NcNote>
        )}
        {temData && <NcSelect label="De qual período?" value={periodo} onChange={setPeriodo} options={PERIODOS} />}
        {temData && periodo === 'Personalizado' && (
          <div className="nc-form-row">
            <NcData label="A partir de quando?" value={de} onChange={setDe} />
            <NcData label="Até quando?" value={ate} onChange={setAte} />
          </div>
        )}
        {temPessoa && (
          <div className="nc-form-row">
            <NcSelect label="De qual área?" value={area} onChange={(v) => { setArea(v); setPessoa(''); }} options={[{ value: '', label: 'Todas' }, ...areas.map((a) => ({ value: a, label: a }))]} />
            <NcSelect label="De quem?" value={pessoa} onChange={setPessoa} options={[{ value: '', label: relatorio.pessoaObrigatoria ? 'Escolha a pessoa…' : 'Todo mundo' }, ...pessoas.map((c) => ({ value: c.id, label: c.nome }))]} />
          </div>
        )}
        {relatorio.aviso && <NcNote>{relatorio.aviso}</NcNote>}
      </NcModal>
    );
  }

  const carregando = aoVivo && vivo.carregando;
  const erro = vivo.erro || erroLocal;
  const total = linhas.length;
  return (
    <NcModal
      amplo
      title={`Prévia: ${relatorio.nome}`}
      description={carregando ? `${descricaoFiltros} · lendo…` : `${descricaoFiltros} · ${total} ${total === 1 ? 'linha' : 'linhas'} no total`}
      fecharLabel="Fechar"
      acaoLabel="Baixar planilha (CSV)"
      acaoDisabled={carregando || !total}
      acao={() => {
        if (!podeBaixar()) return;
        baixarCsv(`${nomeArquivo}.csv`, relatorio.colunas, linhas);
        auditar('CSV');
        onAviso(`Planilha ${nomeArquivo}.csv baixada (${total} linhas). Abre direto no Excel.`);
      }}
      onClose={onClose}
    >
      <div className="nc-chips">
        <NcButton size="sm" variant="quiet" Icon={ArrowLeft} onClick={() => setEtapa('filtros')}>Mudar filtros</NcButton>
        <NcButton
          size="sm"
          Icon={Printer}
          disabled={carregando || !total}
          onClick={() => {
            if (!podeBaixar()) return;
            const ok = gerarPdfNeo({
              titulo: relatorio.nome, arquivo: nomeArquivo, subtitulo: relatorio.desc,
              filtros: `${descricaoFiltros} · ${total} ${total === 1 ? 'linha' : 'linhas'}`,
              resumo, grafico, colunas: relatorio.colunas, linhas, nota: relatorio.notaPdf,
            });
            if (!ok) { onAviso('O navegador bloqueou a janela do PDF. Libere pop-ups para este site.'); return; }
            auditar('PDF');
          }}
        >
          Baixar PDF
        </NcButton>
      </div>
      {resumo.length > 0 && !carregando && (
        <NcMetrics>{resumo.map((m) => <NcMetric key={m.rotulo} label={m.rotulo} value={m.valor} hint={m.dica} tone={m.tom} />)}</NcMetrics>
      )}
      {carregando ? (
        <NcEmpty title="Lendo…">Buscando os dados ao vivo.</NcEmpty>
      ) : erro ? (
        <NcEmpty title="Não deu para montar o relatório">{erro}</NcEmpty>
      ) : total === 0 ? (
        <NcEmpty title="Nada neste período">Tente um período maior ou tire um filtro.</NcEmpty>
      ) : (
        <>
          {barras.length > 1 && (
            <NcSection title={grafico.titulo || 'Gráfico'}><NcBarras dados={barras} horizontal titulo={grafico.titulo} /></NcSection>
          )}
          <NcTabela
            chave="_n"
            colunas={relatorio.colunas.map((c, i) => ({ id: `c${i}`, label: c.rotulo, ordenavel: false, formatar: (r) => valorDaCelula(c, r) }))}
            linhas={linhas.slice(0, PREVIA).map((r, i) => ({ ...r, _n: i }))}
          />
          <NcNote>
            {total > PREVIA
              ? `Mostrando ${PREVIA} de ${total} linhas. A planilha e o PDF levam todas.`
              : `${total} ${total === 1 ? 'linha' : 'linhas'} — a planilha e o PDF levam exatamente isto.`}
          </NcNote>
        </>
      )}
    </NcModal>
  );
}
