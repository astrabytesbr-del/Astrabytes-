import React, { useState } from 'react';
import { NcRelacionado } from '../../neo/NcRelacionado.jsx';
import { store, useCollection } from '../../dados/store.js';
import { TIPOS_CADASTRO, padraoDoTipo, padraoDe, materializarPadrao } from './Cadastros.jsx';
import { euPosso } from './Usuarios.jsx';

/* =========================================================
   SELETOR DE CADASTRO — o <ManagedSelect> do RainByte
   =========================================================
   Lê a lista mestra (Configurações → Cadastros) e deixa
   cadastrar na hora o que não existe, sem sair do formulário:
   digita o nome, "Cadastrar “X”", o item nasce e já fica
   escolhido. "Gerenciar" leva à lista inteira (só use fora de
   um diálogo, porque sair da tela perde o que não foi salvo).

   O valor guardado é o NOME do item, como no original — os
   registros antigos continuam mostrando o nome se o item sumir.
   ========================================================= */

export default function CadastroSelect({
  tipo, label, value, onChange, opcional = true, ajuda, erro, onAviso, onGerenciar, padrao,
}) {
  const todos = useCollection('cadastros');
  const [criado, setCriado] = useState(null);
  const meta = TIPOS_CADASTRO.find((t) => t.id === tipo);
  const itens = todos.filter((c) => c.tipo === tipo);
  // Lista vazia: as opções padrão da tela continuam valendo (como antes).
  const nomes = itens.length ? itens.map((c) => c.nome) : (padrao || padraoDe(tipo));
  const opcoes = [...new Set([...nomes, ...(value && !nomes.includes(value) ? [value] : [])])]
    .map((nome) => ({
      id: nome,
      nome,
      detalhe: itens.some((c) => c.nome === nome) ? undefined : itens.length ? 'não está mais na lista' : 'opção padrão',
    }));

  // Cadastrar na lista exige a permissão (o "+" ao lado explica quando falta).
  const podeCadastrar = euPosso('cadastro:criar');

  function criar(termo) {
    if (!podeCadastrar) { onAviso?.('Seu papel não permite cadastrar itens nas listas. Peça a um administrador.'); return; }
    const nome = String(termo || '').trim();
    if (!nome) { onAviso?.(`Escreva o nome no campo para cadastrar ${meta?.um || 'o item'}.`); return; }
    const ja = itens.find((c) => c.nome.toLowerCase() === nome.toLowerCase());
    if (ja) { onChange(ja.nome); return; }
    materializarPadrao(tipo, padrao || padraoDe(tipo));
    const existe = store.list('cadastros').find((c) => c.tipo === tipo && c.nome.toLowerCase() === nome.toLowerCase());
    if (!existe) store.insert('cadastros', { tipo, nome, ...padraoDoTipo(tipo) });
    onChange(existe ? existe.nome : nome);
    setCriado(nome);
  }

  return (
    <NcRelacionado
      label={label}
      value={value || ''}
      onChange={(v) => { setCriado(null); onChange(v); }}
      opcoes={opcoes}
      opcional={opcional}
      ajuda={ajuda}
      erro={erro}
      podeCriar={podeCadastrar}
      onCriar={criar}
      novo={`cadastro:${tipo}`}
      onNovo={(nome) => { setCriado(nome); onChange(nome); }}
      podeGerenciar={!!onGerenciar}
      onGerenciar={onGerenciar}
      criadoAgora={criado}
    />
  );
}
