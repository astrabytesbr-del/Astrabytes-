import React, { useId } from 'react';
import './campos.css';

/* =========================================================
   GRÁFICOS (Fonte 25)
   =========================================================

   A pergunta vem antes do componente. Cada relação entre dados
   tem um gráfico que a responde melhor:

     evolução no tempo      → linha
     comparação entre itens  → barras
     composição de um todo   → rosca, e só com poucas fatias
     progresso rumo a meta   → bullet
     etapas que estreitam    → funil

   Gráfico não é enfeite de tela. Se a resposta cabe em um
   número, ela deve ser um número — `NcMetric`, não um gráfico
   de uma barra só.

   Estes são SVG puros, sem biblioteca: o guia precisa abrir em
   qualquer lugar, e a fonte pede indicador, não painel técnico
   com zoom e legenda interativa.
   ========================================================= */

const CORES = ['#2a92e8', '#4fae23', '#8b5deb', '#e5ac16', '#1fb6b8', '#ef5b52'];

/** Cor de série pelo NOME da área — as telas nunca escrevem hexadecimal. */
export const TOM_GRAFICO = {
  blue: CORES[0], green: CORES[1], purple: CORES[2], gold: CORES[3], teal: CORES[4], coral: CORES[5],
};

function eixoY(valores, altura, topo = 8) {
  const max = Math.max(...valores, 1);
  return (v) => topo + (altura - topo) * (1 - v / max);
}

/** Evolução no tempo. Uma linha por série, no máximo três. */
export function NcLinha({ dados, series, altura = 190, titulo }) {
  const id = useId();
  const largura = 640;
  const pad = { e: 46, d: 12, t: 10, b: 26 };
  const alturaUtil = altura - pad.t - pad.b;
  const todos = series.flatMap((s) => dados.map((d) => d[s.id]));
  const y = eixoY(todos, alturaUtil);
  const passo = (largura - pad.e - pad.d) / Math.max(1, dados.length - 1);
  const max = Math.max(...todos, 1);

  return (
    <>
      <svg
        className="nc-grafico"
        viewBox={`0 0 ${largura} ${altura}`}
        role="img"
        aria-label={titulo || 'Evolução no tempo'}
        aria-describedby={id}
      >
        {[0, 0.5, 1].map((f) => (
          <line
            key={f} className="grade"
            x1={pad.e} x2={largura - pad.d}
            y1={pad.t + alturaUtil * f} y2={pad.t + alturaUtil * f}
          />
        ))}
        {[max, max / 2, 0].map((v, i) => (
          <text key={v} className="rotulo" x={pad.e - 8} y={pad.t + alturaUtil * (i / 2) + 4} textAnchor="end">
            {Math.round(v)}
          </text>
        ))}
        {series.map((s, si) => (
          <polyline
            key={s.id}
            fill="none"
            stroke={s.cor || CORES[si]}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={dados.map((d, i) => `${pad.e + i * passo},${pad.t + y(d[s.id])}`).join(' ')}
          />
        ))}
        {series.map((s, si) => dados.map((d, i) => (
          <circle
            key={`${s.id}-${d.rotulo}`}
            cx={pad.e + i * passo} cy={pad.t + y(d[s.id])} r="4"
            fill="#fff" stroke={s.cor || CORES[si]} strokeWidth="2.5"
          />
        )))}
        {dados.map((d, i) => (
          <text key={d.rotulo} className="rotulo" x={pad.e + i * passo} y={altura - 6} textAnchor="middle">
            {d.rotulo}
          </text>
        ))}
      </svg>
      <NcLegenda id={id} series={series} />
    </>
  );
}

/** Comparação entre itens. Barras horizontais quando o rótulo é longo. */
export function NcBarras({ dados, altura = 190, titulo, tone = 0, horizontal = false }) {
  const id = useId();
  const largura = 640;
  const max = Math.max(...dados.map((d) => d.valor), 1);

  if (horizontal) {
    const linha = 40;
    return (
      <svg
        className="nc-grafico"
        viewBox={`0 0 ${largura} ${dados.length * linha + 10}`}
        role="img"
        aria-label={titulo || 'Comparação entre itens'}
      >
        {dados.map((d, i) => (
          <g key={d.rotulo}>
            <text className="rotulo" x="0" y={i * linha + 22}>{d.rotulo}</text>
            <rect
              x="160" y={i * linha + 8} rx="8"
              width={(largura - 260) * (d.valor / max)} height="22"
              fill={d.cor || CORES[tone]}
            />
            {/* O número fica logo depois da barra — nunca em cima dela. */}
            <text className="valor" x={160 + (largura - 260) * (d.valor / max) + 10} y={i * linha + 24} textAnchor="start">
              {typeof d.valor === 'number' ? d.valor.toLocaleString('pt-BR') : d.valor}
            </text>
          </g>
        ))}
      </svg>
    );
  }

  const pad = { e: 46, d: 12, t: 10, b: 26 };
  const alturaUtil = altura - pad.t - pad.b;
  const larguraBarra = Math.min(52, (largura - pad.e - pad.d) / dados.length - 14);
  const passo = (largura - pad.e - pad.d) / dados.length;

  return (
    <svg className="nc-grafico" viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={titulo || 'Comparação entre itens'} aria-describedby={id}>
      {[0, 0.5, 1].map((f) => (
        <line key={f} className="grade" x1={pad.e} x2={largura - pad.d} y1={pad.t + alturaUtil * f} y2={pad.t + alturaUtil * f} />
      ))}
      {dados.map((d, i) => {
        const h = alturaUtil * (d.valor / max);
        return (
          <g key={d.rotulo}>
            <rect
              x={pad.e + i * passo + (passo - larguraBarra) / 2}
              y={pad.t + alturaUtil - h}
              width={larguraBarra} height={h} rx="8"
              fill={d.cor || CORES[tone]}
            />
            <text className="rotulo" x={pad.e + i * passo + passo / 2} y={altura - 6} textAnchor="middle">{d.rotulo}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Composição de um todo. Poucas fatias — acima de 5, use barras. */
export function NcRosca({ dados, titulo, tamanho = 190 }) {
  const total = dados.reduce((s, d) => s + d.valor, 0) || 1;
  const raio = 70;
  const espessura = 26;
  const circ = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="guia-palco coluna">
      <svg className="nc-grafico rosca" viewBox="0 0 200 200" role="img" aria-label={titulo || 'Composição'} height={tamanho} style={{ '--nc-rosca': `${tamanho}px` }}>
        <g transform="translate(100,100) rotate(-90)">
          {dados.map((d, i) => {
            const fatia = (d.valor / total) * circ;
            const el = (
              <circle
                key={d.rotulo}
                r={raio} fill="none"
                stroke={d.cor || CORES[i]} strokeWidth={espessura}
                strokeDasharray={`${fatia} ${circ - fatia}`}
                strokeDashoffset={-acumulado}
                strokeLinecap="butt"
              />
            );
            acumulado += fatia;
            return el;
          })}
        </g>
        <text x="100" y="96" textAnchor="middle" className="valor" fontSize="26">{total}</text>
        <text x="100" y="118" textAnchor="middle" className="rotulo">no total</text>
      </svg>
      <NcLegenda series={dados.map((d, i) => ({ id: d.rotulo, label: `${d.rotulo} — ${d.valor}`, cor: d.cor || CORES[i] }))} />
    </div>
  );
}

/**
 * Bullet — o valor de hoje contra a meta.
 * Responde "estou perto?" melhor que qualquer gráfico de barras.
 */
export function NcBullet({ valor, meta, rotulo, formatar = (v) => v }) {
  const pct = Math.min(100, Math.round((valor / meta) * 100));
  const bateu = valor >= meta;
  return (
    <div className="nc-section">
      <div className="nc-kv">
        <span>{rotulo}</span>
        <strong>{formatar(valor)} de {formatar(meta)} · {pct}%</strong>
      </div>
      <div
        className={`nc-progress ${bateu ? '' : 'blue'}`}
        role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
        aria-label={`${rotulo}: ${pct}% da meta`}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      <p className="nc-note">
        {bateu ? 'Meta batida.' : `Faltam ${formatar(meta - valor)} para a meta.`}
      </p>
    </div>
  );
}

/** Funil — etapas que estreitam. Cada queda tem um motivo. */
export function NcFunil({ etapas }) {
  const maior = Math.max(...etapas.map((e) => e.valor), 1);
  return (
    <div className="nc-list">
      {etapas.map((e, i) => {
        const pct = Math.round((e.valor / maior) * 100);
        const anterior = i > 0 ? etapas[i - 1].valor : null;
        const queda = anterior ? Math.round(((anterior - e.valor) / anterior) * 100) : null;
        return (
          <div className="nc-row static" key={e.rotulo}>
            <span className="nc-row-main">
              <strong>{e.rotulo}</strong>
              <small>
                {e.valor} · {pct}% do topo
                {queda !== null && queda > 0 ? ` · caiu ${queda}% na etapa anterior` : ''}
              </small>
              <div className="nc-progress blue" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={e.rotulo}>
                <i style={{ width: `${pct}%` }} />
              </div>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Barras empilhadas — só quando o total E a composição importam
 * juntos. Se a comparação entre os segmentos do meio ficar
 * difícil, a fonte manda usar pequenos múltiplos ou tabela.
 */
export function NcEmpilhadas({ dados, series, altura = 200, titulo }) {
  const id = useId();
  const largura = 640;
  const pad = { e: 46, d: 12, t: 10, b: 26 };
  const alturaUtil = altura - pad.t - pad.b;
  const totais = dados.map((d) => series.reduce((s, x) => s + (d[x.id] || 0), 0));
  const max = Math.max(...totais, 1);
  const passo = (largura - pad.e - pad.d) / dados.length;
  const larguraBarra = Math.min(56, passo - 16);

  return (
    <>
      <svg className="nc-grafico" viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={titulo} aria-describedby={id}>
        {[0, 0.5, 1].map((f) => (
          <line key={f} className="grade" x1={pad.e} x2={largura - pad.d} y1={pad.t + alturaUtil * f} y2={pad.t + alturaUtil * f} />
        ))}
        {dados.map((d, i) => {
          let base = 0;
          const x = pad.e + i * passo + (passo - larguraBarra) / 2;
          return (
            <g key={d.rotulo}>
              {series.map((s, si) => {
                const v = d[s.id] || 0;
                const h = (alturaUtil * v) / max;
                const y = pad.t + alturaUtil - base - h;
                base += h;
                return (
                  <rect
                    key={s.id} x={x} y={y} width={larguraBarra} height={Math.max(0, h)}
                    fill={s.cor || CORES[si]}
                    rx={si === series.length - 1 ? 6 : 0}
                  />
                );
              })}
              {/* Valor absoluto E o rótulo: percentual sozinho
                  esconde que 60% de 5 é diferente de 60% de 5.000 */}
              <text className="valor" x={x + larguraBarra / 2} y={pad.t + alturaUtil - base - 6} textAnchor="middle">
                {totais[i]}
              </text>
              <text className="rotulo" x={x + larguraBarra / 2} y={altura - 6} textAnchor="middle">{d.rotulo}</text>
            </g>
          );
        })}
      </svg>
      <NcLegenda id={id} series={series} />
    </>
  );
}

/**
 * Área — volume acumulado ao longo do tempo. Uma série só: área
 * empilhada torna impossível comparar valores, e transparência
 * como decoração é o começo do gráfico ilegível.
 */
export function NcArea({ dados, chave = 'valor', altura = 180, cor = '#2a92e8', titulo }) {
  const largura = 640;
  const pad = { e: 46, d: 12, t: 10, b: 26 };
  const alturaUtil = altura - pad.t - pad.b;
  const max = Math.max(...dados.map((d) => d[chave]), 1);
  const passo = (largura - pad.e - pad.d) / Math.max(1, dados.length - 1);
  const pontos = dados.map((d, i) => [pad.e + i * passo, pad.t + alturaUtil * (1 - d[chave] / max)]);
  const linha = pontos.map((p) => p.join(',')).join(' ');
  const area = `${pad.e},${pad.t + alturaUtil} ${linha} ${largura - pad.d},${pad.t + alturaUtil}`;

  return (
    <svg className="nc-grafico" viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={titulo}>
      <defs>
        <linearGradient id="nc-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={cor} stopOpacity=".34" />
          <stop offset="1" stopColor={cor} stopOpacity=".04" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#nc-area)" />
      <polyline points={linha} fill="none" stroke={cor} strokeWidth="3" strokeLinejoin="round" />
      {dados.map((d, i) => (
        <text key={d.rotulo} className="rotulo" x={pad.e + i * passo} y={altura - 6} textAnchor="middle">{d.rotulo}</text>
      ))}
    </svg>
  );
}

/**
 * Dispersão — relação entre duas medidas. A fonte é dura aqui:
 * ela não vai em dashboard leigo sem explicação, e **relação
 * visual não prova causalidade**. Amostra, eixos, unidades e
 * período aparecem obrigatoriamente.
 */
export function NcDispersao({ pontos, eixoX, eixoY, altura = 220, titulo }) {
  const largura = 640;
  const pad = { e: 52, d: 16, t: 12, b: 34 };
  const maxX = Math.max(...pontos.map((p) => p.x), 1);
  const maxY = Math.max(...pontos.map((p) => p.y), 1);
  const px = (v) => pad.e + ((largura - pad.e - pad.d) * v) / maxX;
  const py = (v) => altura - pad.b - ((altura - pad.t - pad.b) * v) / maxY;

  return (
    <svg className="nc-grafico" viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={titulo}>
      <line className="eixo" x1={pad.e} y1={pad.t} x2={pad.e} y2={altura - pad.b} />
      <line className="eixo" x1={pad.e} y1={altura - pad.b} x2={largura - pad.d} y2={altura - pad.b} />
      {pontos.map((p) => (
        <circle key={p.rotulo} cx={px(p.x)} cy={py(p.y)} r="6" fill="#2a92e8" fillOpacity=".55" stroke="#1479d8" strokeWidth="1.5" />
      ))}
      <text className="rotulo" x={largura / 2} y={altura - 6} textAnchor="middle">{eixoX}</text>
      <text className="rotulo" x={-altura / 2} y={14} textAnchor="middle" transform="rotate(-90)">{eixoY}</text>
    </svg>
  );
}

/**
 * Histograma — distribuição de valores contínuos. Não é o mesmo
 * que barras categóricas: aqui as barras se tocam porque as
 * faixas são contínuas, e a largura da faixa precisa ser
 * coerente e dita em algum lugar.
 */
export function NcHistograma({ faixas, altura = 190, titulo, unidade = '' }) {
  const largura = 640;
  const pad = { e: 46, d: 12, t: 10, b: 30 };
  const alturaUtil = altura - pad.t - pad.b;
  const max = Math.max(...faixas.map((f) => f.qtd), 1);
  const larguraBarra = (largura - pad.e - pad.d) / faixas.length;

  return (
    <svg className="nc-grafico" viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={titulo}>
      {faixas.map((f, i) => {
        const h = (alturaUtil * f.qtd) / max;
        return (
          <g key={f.de}>
            <rect
              x={pad.e + i * larguraBarra} y={pad.t + alturaUtil - h}
              width={larguraBarra - 1} height={h}
              fill="#8b5deb" fillOpacity={.28 + (0.6 * f.qtd) / max}
              stroke="#7248cc" strokeWidth="1"
            />
            <text className="rotulo" x={pad.e + i * larguraBarra + larguraBarra / 2} y={altura - 16} textAnchor="middle">
              {f.de}–{f.ate}
            </text>
          </g>
        );
      })}
      <text className="rotulo" x={largura / 2} y={altura - 2} textAnchor="middle">{unidade}</text>
    </svg>
  );
}

export function NcLegenda({ id, series }) {
  return (
    <div className="nc-legenda" id={id}>
      {series.map((s, i) => (
        <span key={s.id}>
          <i style={{ background: s.cor || CORES[i] }} aria-hidden="true" />
          {s.label}
        </span>
      ))}
    </div>
  );
}
