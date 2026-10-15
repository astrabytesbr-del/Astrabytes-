import React, { useState } from 'react';
import { MessageSquareQuote } from 'lucide-react';
import { NcModal, NcSearch, NcList, NcRow, NcEmpty } from '../../neo';

/* Escolher uma resposta pronta (atalho do chat ou modelo de e-mail).
   Substitui o <select> "Resposta pronta…" que ocupava a linha do
   compositor: agora mora no "+" e abre esta lista, com busca e a
   prévia do texto — dá para saber o que vai entrar antes de tocar. */
export function ModalRespostaPronta({ opcoes, onEscolher, onClose }) {
  const [termo, setTermo] = useState('');
  const t = termo.trim().toLowerCase();
  const lista = opcoes.filter((o) => !t || `${o.nome} ${o.texto || ''}`.toLowerCase().includes(t));
  return (
    <NcModal title="Inserir resposta pronta" description="O texto entra no campo da mensagem; dá para ajustar antes de enviar." fecharLabel="Fechar" onClose={onClose}>
      {opcoes.length > 6 && <NcSearch value={termo} onChange={setTermo} placeholder="Buscar resposta" label="Buscar resposta pronta" />}
      {lista.length === 0 ? <NcEmpty Icon={MessageSquareQuote} title="Nenhuma resposta com esse nome" /> : (
        <NcList>
          {lista.map((o) => (
            <NcRow key={o.id} onClick={() => { onEscolher(o.id); onClose(); }}>
              <span className="nc-row-lead"><MessageSquareQuote strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
              <span className="nc-row-main">
                <strong>{o.nome}</strong>
                {o.texto && <small>{String(o.texto).replace(/\s+/g, ' ')}</small>}
              </span>
            </NcRow>
          ))}
        </NcList>
      )}
    </NcModal>
  );
}
