import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft, Star } from 'lucide-react';
import './campos.css';

/* =========================================================
   BUSCA GLOBAL E PALETA DE COMANDOS (Fonte 28)
   =========================================================

   `Ctrl+K` não abre outra coisa: abre **a mesma** capacidade de
   busca global, com uma camada de iniciadores por cima. Ter uma
   taxonomia na Home, outra no Menu e uma terceira na paleta é
   como o mesmo sistema vira três sistemas.

   Quatro buscas que se confundem e não são a mesma:

     Global    todo o aplicativo e as entidades permitidas
     Local     o conjunto de dados da tela atual
     Paleta    destinos e iniciadores seguros
     Seletor   entidades válidas para um campo

   E a regra que separa uma busca de verdade de um filtro
   disfarçado: **ela não se limita ao que já está no navegador.**
   Buscar entre os 40 registros carregados e chamar isso de busca
   global é prometer o que não se entrega.
   ========================================================= */

/**
 * @param {Array} itens  [{ id, nome, tipo, contexto, estado, caminho, grupo, Icon }]
 */
export function NcPaleta({ aberta, onFechar, itens, onAbrir, favoritos = [], onFavoritar }) {
  const [termo, setTermo] = useState('');
  const [indice, setIndice] = useState(0);
  const campo = useRef(null);

  useEffect(() => {
    if (aberta) { setTermo(''); setIndice(0); setTimeout(() => campo.current?.focus(), 30); }
  }, [aberta]);

  const achados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    if (!t) return itens.filter((i) => i.grupo === 'Destinos').slice(0, 6);
    return itens.filter((i) => `${i.nome} ${i.contexto || ''} ${i.tipo}`.toLowerCase().includes(t));
  }, [itens, termo]);

  /* Os resultados ficam agrupados por tipo — mas o agrupamento
     nunca esconde o melhor resultado atrás de uma seção. */
  const grupos = useMemo(() => {
    const g = {};
    achados.forEach((i) => { (g[i.grupo] ||= []).push(i); });
    return g;
  }, [achados]);

  useEffect(() => {
    if (!aberta) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onFechar(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setIndice((i) => Math.min(i + 1, achados.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
      if (e.key === 'Enter' && achados[indice]) { e.preventDefault(); onAbrir(achados[indice]); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [aberta, achados, indice, onAbrir, onFechar]);

  if (!aberta) return null;

  let n = -1;

  return (
    <div className="nc-overlay" role="dialog" aria-modal="true" aria-label="Buscar no sistema" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="nc-paleta">
        <label className="nc-field grow nc-paleta-campo">
          <Search strokeWidth={1.7} aria-hidden="true" />
          <input
            ref={campo}
            type="search"
            value={termo}
            placeholder="Buscar telas, clientes, documentos…"
            aria-label="Buscar no sistema"
            onChange={(e) => { setTermo(e.target.value); setIndice(0); }}
          />
          <span className="nc-sufixo">Esc para fechar</span>
        </label>

        <div className="nc-paleta-lista" role="listbox" aria-label="Resultados">
          {achados.length === 0 ? (
            <div className="nc-rel-vazio">
              <Search strokeWidth={1.8} aria-hidden="true" />
              <span>
                <strong>Nenhum resultado corresponde à sua busca</strong>
                <small>Verifique o termo ou procure pelo módulo relacionado.</small>
              </span>
            </div>
          ) : (
            Object.entries(grupos).map(([grupo, lista]) => (
              <div key={grupo}>
                <span className="nc-paleta-grupo">{grupo}</span>
                {lista.map((i) => {
                  n += 1;
                  const atual = n;
                  const favorito = favoritos.includes(i.id);
                  return (
                    <div
                      key={i.id}
                      className={`nc-paleta-item${atual === indice ? ' ativo' : ''}`}
                      role="option"
                      aria-selected={atual === indice}
                    >
                      <button type="button" className="nc-paleta-abrir" onClick={() => onAbrir(i)}>
                        {i.Icon && <i.Icon strokeWidth={1.8} aria-hidden="true" />}
                        <span className="nc-paleta-texto">
                          <strong>{i.nome}</strong>
                          {/* Tipo · contexto · estado — sem isso, dois
                              clientes com o mesmo nome são indistinguíveis */}
                          <small>{[i.tipo, i.contexto, i.estado].filter(Boolean).join(' · ')}</small>
                        </span>
                        <span className="nc-paleta-acao">
                          {i.caminho}
                          <CornerDownLeft strokeWidth={1.9} />
                        </span>
                      </button>
                      {onFavoritar && i.grupo === 'Destinos' && (
                        <button
                          type="button"
                          className="nc-btn icon sm quiet"
                          aria-label={favorito ? `Tirar ${i.nome} dos favoritos` : `Favoritar ${i.nome}`}
                          aria-pressed={favorito}
                          onClick={() => onFavoritar(i.id)}
                        >
                          <Star strokeWidth={1.9} className={favorito ? 'nc-icon gold' : ''} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="nc-paleta-rodape">
          <span>↑ ↓ para navegar</span>
          <span>Enter para abrir</span>
          <span>Esc para fechar</span>
        </div>
      </div>
    </div>
  );
}

export default NcPaleta;
