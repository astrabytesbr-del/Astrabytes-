import React from 'react';

/**
 * MARCA ASTRABYTES
 * ================
 * O escudo com o "A" e as quatro estrelas (LOGO.png da raiz do
 * projeto, recortado em public/icones/logo.png). Ocupa a mesma
 * caixa da marca anterior no cabeçalho, para não mexer na
 * geometria da moldura. Trocar a marca = trocar o arquivo.
 */
export const NOME_APP = 'AstraBytes';

export default function MarcaApp({ title = NOME_APP }) {
  return <img className="marca-app" src="./icones/logo.png" alt={title} draggable="false" />;
}
