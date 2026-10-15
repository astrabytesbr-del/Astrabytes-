import React from 'react';

/* =========================================================
   LINHA DO TEMPO (Gantt simplificado) — Cronograma do RainByte
   =========================================================
   Uma linha por item: rótulo à esquerda, barra na trilha.
   A barra se posiciona pela data — a geometria é calculada
   AQUI, para que nenhuma tela escreva medida. A linha de hoje
   atravessa todas as trilhas. Cor da barra = tom semântico, e
   o estado também vai em texto (nunca só cor).
   ========================================================= */

const DIA = 86400000;

export function NcCronograma({ itens, inicio, fim, hoje = new Date(), marcas = [] }) {
  const ini = inicio.getTime();
  const total = Math.max(DIA, fim.getTime() - ini);
  const pos = (d) => Math.max(0, Math.min(100, ((d.getTime() - ini) / total) * 100));
  const pHoje = pos(hoje);

  return (
    <div className="nc-gantt" role="table" aria-label="Linha do tempo">
      <div className="nc-gantt-linha nc-gantt-eixo" role="row">
        <span role="columnheader" className="nc-gantt-rotulo">Item</span>
        <span role="columnheader" className="nc-gantt-trilha">
          {marcas.map((m) => (
            <em key={m.rotulo} style={{ left: `${pos(m.data)}%` }}>{m.rotulo}</em>
          ))}
        </span>
      </div>
      {itens.map((it) => {
        const a = pos(it.inicio);
        const b = pos(it.fim);
        return (
          <div className="nc-gantt-linha" role="row" key={it.id}>
            <span role="cell" className="nc-gantt-rotulo">
              <strong>{it.rotulo}</strong>
              {it.sub && <small>{it.sub}</small>}
            </span>
            <span role="cell" className="nc-gantt-trilha">
              <i className="nc-gantt-hoje" style={{ left: `${pHoje}%` }} aria-hidden="true" />
              <b
                className={`nc-gantt-barra ${it.tone || 'blue'}`}
                style={{ left: `${a}%`, width: `${Math.max(1.5, b - a)}%` }}
                title={`${it.rotulo}: ${it.periodo || ''}`}
              >
                {it.pct != null && <i style={{ width: `${it.pct}%` }} aria-hidden="true" />}
                <span>{it.estado}</span>
              </b>
            </span>
          </div>
        );
      })}
    </div>
  );
}
