import { empilharCamada } from './camadas.js';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EllipsisVertical } from 'lucide-react';
import './campos.css';

/* =========================================================
   MENU DE TRÊS PONTOS (Fonte 29, seção 39)
   =========================================================

   O componente mais fácil de fazer errado no teclado. As regras
   que a fonte cobra, e o porquê de cada uma:

     nome acessível específico  "Mais ações da NF-e 000123" —
                                doze botões chamados "Mais ações"
                                numa tabela não ajudam ninguém
     a linha continua identificada  quem abriu precisa saber de
                                    qual registro é o menu
     o menu recebe foco         senão o teclado fica preso atrás
     Esc fecha                  e devolve o foco ao botão
     a posição não salta        conteúdo diferente por linha não
                                pode mover o menu sob o cursor
     ação proibida não aparece  revelar o que não se pode fazer
                                é ensinar o que a pessoa perdeu
     indisponível pode explicar diferente de proibida: aqui o
                                motivo ajuda
   ========================================================= */

/* Variações (opcionais):
     Icone / nomeBotao  outro gatilho — ex.: o "+" do compositor, com
                        nome próprio ("Mais opções da mensagem")
     acima              o menu abre para CIMA (gatilho no pé da tela,
                        como o compositor) e alinhado à esquerda
     grande             gatilho do tamanho dos botões do compositor */
/* "Ações de a conversa" → "Ações da conversa": o rótulo vem com o
   artigo ("a conversa", "os e-mails marcados"), e a preposição se
   contrai com ele. Sem artigo, fica "de". */
const contrairDe = (rotulo) => {
  const t = String(rotulo || '').trim();
  const m = /^(a|as|o|os)\s+(.*)$/i.exec(t);
  return m ? `d${m[1].toLowerCase()} ${m[2]}` : `de ${t}`;
};

export function NcMore({ rotulo, acoes, Icone = EllipsisVertical, nomeBotao, acima = false, grande = false }) {
  const [aberto, setAberto] = useState(false);
  const [virar, setVirar] = useState(false);   // sem espaço embaixo: abre para cima
  const [teto, setTeto] = useState(null);      // altura máxima (rola por dentro se não couber)
  const [esq, setEsq] = useState(false);       // sem espaço à esquerda do botão: alinha pela esquerda
  const caixa = useRef(null);
  const botao = useRef(null);
  const menu = useRef(null);

  /* Perto do pé da área que rola (ex.: última bolha da conversa) o menu
     seria cortado: mede antes de pintar e, se não cabe, abre para cima. */
  useLayoutEffect(() => {
    if (!aberto || !menu.current || !botao.current) { setVirar(false); setTeto(null); setEsq(false); return; }
    let area = botao.current.parentElement;
    while (area && area !== document.body && !/(auto|scroll|hidden)/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
    const caixaArea = area && area !== document.body ? area.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const topo = Math.max(0, caixaArea.top);
    const fundo = Math.min(window.innerHeight, caixaArea.bottom);
    const b = botao.current.getBoundingClientRect();
    const alto = menu.current.scrollHeight;
    const embaixo = fundo - b.bottom - 10;
    const emCima = b.top - topo - 10;
    const paraCima = acima || (alto > embaixo && emCima > embaixo);
    setVirar(paraCima && !acima);
    const espaco = paraCima ? emCima : embaixo;
    setTeto(alto > espaco ? Math.max(120, espaco) : null);
    /* Botão perto da borda esquerda (ex.: ⋮ no começo da barra do
       celular): o menu alinhado pela direita sairia da tela. */
    const largura = menu.current.offsetWidth;
    setEsq(!acima && b.right - largura < 8);
  }, [aberto, acima]);

  useEffect(() => {
    if (!aberto) return undefined;
    menu.current?.querySelector('button:not(:disabled)')?.focus();

    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    const tirar = empilharCamada({ aoEsc: () => { setAberto(false); botao.current?.focus(); } });   // o foco volta de onde saiu
    document.addEventListener('mousedown', fora);
    return () => {
      document.removeEventListener('mousedown', fora);
      tirar();
    };
  }, [aberto]);

  /* Ação proibida nem entra na lista. Indisponível entra
     desabilitada, com o motivo — são coisas diferentes. */
  const visiveis = acoes.filter((a) => !a.proibida);

  return (
    <span className={`nc-more${acima ? ' acima' : ''}${virar ? ' virado' : ''}${esq ? ' esq' : ''}`} ref={caixa}>
      <button
        ref={botao}
        type="button"
        className={grande ? 'nc-btn icon quiet' : 'nc-btn icon sm quiet'}
        aria-label={nomeBotao || `Mais ações ${contrairDe(rotulo)}`}
        aria-expanded={aberto}
        aria-haspopup="menu"
        /* No compositor (grande) o toque não tira o foco do campo: com o
           teclado aberto a barra de baixo está escondida, e o campo perder o
           foco a traria de volta no meio do toque — o clique cairia fora. */
        onMouseDown={grande ? (e) => e.preventDefault() : undefined}
        onClick={() => setAberto((v) => !v)}
      >
        <Icone strokeWidth={2} />
      </button>

      {aberto && (
        <div className="nc-more-menu" role="menu" ref={menu} aria-label={`Ações ${contrairDe(rotulo)}`} style={teto ? { maxHeight: teto, overflowY: 'auto' } : undefined}>
          <span className="nc-more-titulo">Ações {contrairDe(rotulo)}</span>
          {visiveis.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              className={`nc-more-item${a.perigosa ? ' perigosa' : ''}`}
              disabled={!!a.indisponivel}
              onClick={() => { setAberto(false); a.onClick?.(); }}
            >
              {a.Icon && <a.Icon strokeWidth={1.9} />}
              <span>
                <strong>{a.nome}</strong>
                {a.indisponivel && <small>{a.indisponivel}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

export default NcMore;
