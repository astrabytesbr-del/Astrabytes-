import React from 'react';

/**
 * MARCA RAINBYTE
 * ==============
 *
 * Nuvem de chuva desenhada em pixels — "rain" + "byte".
 * Ocupa exatamente a mesma caixa que a marca ocupava no cabeçalho
 * de referência, para não alterar a geometria da moldura.
 *
 * Plástico polido (guia, seção 5.3): volume aparente, brilho suave,
 * mesma direção de luz de todos os ícones do sistema.
 */
export default function RainByteMark({ title = 'RainByte' }) {
  // Silhueta da nuvem em células de 5px — convexa, reconhecível de longe.
  const nuvem = [
    [17, 7], [22, 7], [27, 7],
    [12, 12], [17, 12], [22, 12], [27, 12], [32, 12], [37, 12],
    [7, 17], [12, 17], [17, 17], [22, 17], [27, 17], [32, 17], [37, 17],
    [7, 22], [12, 22], [17, 22], [22, 22], [27, 22], [32, 22], [37, 22],
  ];

  // Chuva de bytes — pingos que vão se dissipando.
  const chuva = [
    [12, 29, 1], [22, 29, .88], [32, 29, .76],
    [17, 35, .58], [27, 35, .44],
    [22, 41, .3],
  ];

  return (
    <svg viewBox="0 0 48 48" role="img" aria-label={title} focusable="false">
      <defs>
        <linearGradient id="rb-cloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fd3ff" />
          <stop offset="1" stopColor="#1479d8" />
        </linearGradient>
        <linearGradient id="rb-drop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5cc4fb" />
          <stop offset="1" stopColor="#1d8fe0" />
        </linearGradient>
      </defs>

      <g fill="url(#rb-cloud)">
        {nuvem.map(([x, y]) => (
          <rect key={`n${x}-${y}`} x={x} y={y} width="4.4" height="4.4" rx="1.3" />
        ))}
      </g>

      <g fill="url(#rb-drop)">
        {chuva.map(([x, y, o]) => (
          <rect key={`c${x}-${y}`} x={x} y={y} width="4" height="4" rx="1.2" opacity={o} />
        ))}
      </g>

      {/* Reflexo — a luz vem sempre do canto superior esquerdo */}
      <rect x="18" y="8" width="7.5" height="1.9" rx=".95" fill="#ffffff" opacity=".6" />
      <rect x="13" y="13" width="5" height="1.9" rx=".95" fill="#ffffff" opacity=".35" />
    </svg>
  );
}
