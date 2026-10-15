import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/* =========================================================
   TÍTULO DA TELA — ONDE ELE MORA EM CADA MODO
   =========================================================
   Fonte 18, seção 103.1 (Modo Expandido)

   No modo confortável o título de página fica ABAIXO do
   cabeçalho, no palco, como sempre esteve. Essa regra não muda.

   No Modo Expandido ele **sobe para o cabeçalho**, ao lado da
   marca, separado por uma divisória vertical. O motivo é
   aritmético: o bloco de título ocupa cerca de 64 px de altura
   no palco, e o cabeçalho compacto tem espaço horizontal
   sobrando justamente porque o subtítulo da marca e o papel do
   perfil dissolveram. Mover o título troca 64 px de altura por
   espaço que já estava vazio.

   O que continua igual nos dois modos:

   - o título é UM só e continua sendo o mesmo texto;
   - a ordem de leitura não muda: marca, depois onde você está;
   - o cabeçalho continua sendo um só para todo o sistema — a
     tela não o redesenha, ela só **publica** o próprio título
     aqui e o shell decide onde desenhar.

   É por isso que existe um contexto em vez de a tela escrever
   dentro do cabeçalho: nenhuma tela alcança a moldura.
   ========================================================= */

const Contexto = createContext(null);

export function NcTituloProvider({ children }) {
  const [titulo, setTitulo] = useState(null);

  const publicar = useCallback((valor) => setTitulo(valor), []);
  const valor = useMemo(() => ({ titulo, publicar }), [titulo, publicar]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Fora do provider o guia continua funcionando — só não publica. */
export function useTitulo() {
  return useContext(Contexto) || { titulo: null, publicar: () => {} };
}

/**
 * Publica o título da tela atual.
 *
 * Chamado por `NcScreenTitle`. Limpa ao sair, para o cabeçalho
 * nunca mostrar o nome de uma tela que já foi fechada.
 */
export function usePublicarTitulo({ Icon, tone, title, subtitle }) {
  const { publicar } = useTitulo();
  useEffect(() => {
    publicar({ Icon, tone, title, subtitle });
    return () => publicar(null);
  }, [publicar, Icon, tone, title, subtitle]);
}
