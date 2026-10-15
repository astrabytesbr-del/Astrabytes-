import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { resolverDestaque, tokensCss, gerarFamilia, FUNDO_DO_TEMA } from './destaques.js';
import { definirStatusBar } from '../native/nativeService.js';
import './temas.css';
import { lerEscala, guardarEscala, escalaQueCabe, aplicarNaRaiz, proximaEscala, ESCALAS } from './escala.jsx';

/* =========================================================
   PROVIDER DE APARÊNCIA (Fontes 36 e 37)
   =========================================================

   Um único provider no shell resolve, persiste e anuncia. Não
   existe provider por módulo, por modal ou por microfrontend —
   é isso que impede dois pedaços da tela discordarem sobre qual
   é o tema atual.

   Contrato do DOM (Fonte 36, seção 100):

     <html
       data-nc-theme-preference="system"
       data-nc-theme="dark"
       data-nc-accent="mint"
       style="color-scheme: dark">

   `data-nc-theme` guarda sempre o tema **resolvido**. Nenhum
   componente consulta `matchMedia` por conta própria: quem faz
   isso é este arquivo, uma vez.

   A preferência pertence à pessoa; o tema resolvido pertence ao
   shell em uso.
   ========================================================= */

const Contexto = createContext(null);

const PREFERENCIAS = ['system', 'white', 'dark', 'black'];

/* Modo Expandido (Fonte 18, seção 93): dois estados canônicos, e
   dois só. `dense`, `mini`, `focus` e `super-expanded` não
   existem — inventar um terceiro é o começo de cinco. */
const LAYOUTS = ['comfortable', 'expanded'];

/* Perfis de movimento (Fonte 17, seção 25). */
const MOVIMENTOS = ['completo', 'reduzido', 'sem-deslocamento'];

/** Resolução de `system` (seção 12). Black exige escolha explícita:
    o produto não liga preto OLED só porque o sistema pediu escuro. */
function resolverTema(preferencia) {
  if (preferencia === 'white' || preferencia === 'dark' || preferencia === 'black') return preferencia;
  if (typeof window === 'undefined' || !window.matchMedia) return 'white';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'white';
}

export function NcAppearanceProvider({ children, aparencia, aoMudar }) {
  const preferencia = PREFERENCIAS.includes(aparencia?.tema) ? aparencia.tema : 'system';
  const destaque = aparencia?.destaque || { kind: 'default' };
  const corEmpresa = aparencia?.corEmpresa || null;
  const layout = LAYOUTS.includes(aparencia?.layout) ? aparencia.layout : 'comfortable';
  const movimento = MOVIMENTOS.includes(aparencia?.movimento) ? aparencia.movimento : 'completo';

  const [temaResolvido, setTemaResolvido] = useState(() => resolverTema(preferencia));

  /* Escala da interface (regra em escala.jsx): da pessoa neste
     aparelho, por isso no navegador e não no cadastro. */
  const [escala, setEscala] = useState(lerEscala);
  const [escalaAplicada, setEscalaAplicada] = useState(() => escalaQueCabe(lerEscala()));
  useEffect(() => {
    const aplicar = () => {
      const z = escalaQueCabe(escala);
      setEscalaAplicada(z);
      if (Number(document.documentElement.dataset.ncEscala) !== z) {
        aplicarNaRaiz(z);
        // A composição mede o espaço útil dividido pela escala: avisa.
        window.dispatchEvent(new Event('resize'));
      }
    };
    aplicar();
    guardarEscala(escala);
    window.addEventListener('resize', aplicar);
    return () => window.removeEventListener('resize', aplicar);
  }, [escala]);

  /* Atalhos: Ctrl+Alt+= aumenta, Ctrl+Alt+- diminui, Ctrl+Alt+0 volta
     a 100%. Não usa Ctrl+= sozinho, que é o zoom do navegador. */
  useEffect(() => {
    const tecla = (e) => {
      if (!e.ctrlKey || !e.altKey || e.metaKey) return;
      const alvo = e.target;
      if (alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))) return;
      if (e.key === '=' || e.key === '+') { e.preventDefault(); setEscala((z) => proximaEscala(z, 1)); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); setEscala((z) => proximaEscala(z, -1)); }
      else if (e.key === '0') { e.preventDefault(); setEscala(1); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  /* Mudança do tema do sistema (Fonte 37, seção 54): quem está em
     `system` acompanha; quem escolheu um tema fixo não é movido. */
  useEffect(() => {
    setTemaResolvido(resolverTema(preferencia));
    if (preferencia !== 'system' || typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const ouvir = () => setTemaResolvido(mq.matches ? 'dark' : 'white');
    mq.addEventListener('change', ouvir);
    return () => mq.removeEventListener('change', ouvir);
  }, [preferencia]);

  const familiaCustom = useMemo(
    () => (corEmpresa ? gerarFamilia(corEmpresa.hex, corEmpresa.nome) : null),
    [corEmpresa],
  );

  const destaqueResolvido = useMemo(
    () => resolverDestaque({ tema: temaResolvido, preferencia: destaque, familiaCustom }),
    [temaResolvido, destaque, familiaCustom],
  );

  /* Escreve o contrato no elemento raiz. Trocar tema não recarrega
     rota, não remonta view e não move o foco (seção 94) — só troca
     atributos e deixa o CSS resolver. */
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.setAttribute('data-nc-theme-preference', preferencia);
    raiz.setAttribute('data-nc-theme', temaResolvido);
    raiz.setAttribute('data-nc-accent', destaqueResolvido.id);
    raiz.style.colorScheme = temaResolvido === 'white' ? 'light' : 'dark';

    const vars = tokensCss(destaqueResolvido.tokens);
    for (const [k, v] of Object.entries(vars)) raiz.style.setProperty(k, v);

    /* A status bar nativa é mais uma superfície do tema — segue o
       mesmo `data-nc-theme` resolvido aqui, sem lógica própria
       (seção 10 do pedido: "cores do sistema" acompanham o tema). */
    definirStatusBar(temaResolvido, FUNDO_DO_TEMA[temaResolvido]);
  }, [preferencia, temaResolvido, destaqueResolvido]);

  /* O perfil de movimento vive na raiz porque vale para overlays e
     portais também. O Modo Expandido vive no shell, porque é a
     geometria DELE que muda (Fonte 18, seção 101). */
  useEffect(() => {
    document.documentElement.setAttribute('data-nc-motion', movimento);
  }, [movimento]);

  const valor = useMemo(() => ({
    preferencia,
    temaResolvido,
    layout,
    expandido: layout === 'expanded',
    movimento,
    destaque,
    destaqueResolvido,
    familiaCustom,
    definirTema: (novo) => aoMudar?.({ tema: PREFERENCIAS.includes(novo) ? novo : 'system' }),
    definirDestaque: (nova) => aoMudar?.({ destaque: nova }),
    definirCorEmpresa: (cor) => aoMudar?.({ corEmpresa: cor }),
    /* Alternar é visual: não recarrega rota, não remonta view, não
       dispara consulta nem salvamento de domínio (seção 99). */
    definirLayout: (novo) => aoMudar?.({ layout: LAYOUTS.includes(novo) ? novo : 'comfortable' }),
    alternarLayout: () => aoMudar?.({ layout: layout === 'expanded' ? 'comfortable' : 'expanded' }),
    definirMovimento: (novo) => aoMudar?.({ movimento: MOVIMENTOS.includes(novo) ? novo : 'completo' }),
    /* Restaurar padrão (Fonte 37, seção 46): volta para Azul Oceano,
       NÃO altera tema, NÃO altera layout, NÃO altera marca. */
    restaurarPadrao: () => aoMudar?.({ destaque: { kind: 'default' }, corEmpresa: null }),
    escala,
    escalaAplicada,
    escalas: ESCALAS,
    definirEscala: (z) => setEscala(ESCALAS.includes(z) ? z : 1),
    aumentarEscala: () => setEscala((z) => proximaEscala(z, 1)),
    diminuirEscala: () => setEscala((z) => proximaEscala(z, -1)),
    restaurarEscala: () => setEscala(1),
  }), [preferencia, temaResolvido, layout, movimento, destaque, destaqueResolvido, familiaCustom, aoMudar, escala, escalaAplicada]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAparencia() {
  const v = useContext(Contexto);
  if (!v) throw new Error('useAparencia precisa estar dentro de NcAppearanceProvider.');
  return v;
}

/* Versão que não explode fora do provider: peças da biblioteca
   podem ser renderizadas isoladas em teste ou vitrine, e nesse
   caso o padrão é o confortável. */
const PADRAO_APARENCIA = { preferencia: 'system', temaResolvido: 'white', layout: 'comfortable', expandido: false, movimento: 'completo', escala: 1, escalaAplicada: 1 };

export function useAparenciaOpcional() {
  return useContext(Contexto) || PADRAO_APARENCIA;
}

/**
 * Amostra de um tema qualquer, isolada do tema em uso.
 *
 * Serve para a prévia obrigatória (Fonte 37, seção 44): as três
 * amostras White, Dark e Black aparecem lado a lado sem que a
 * pessoa precise trocar o tema do produto para ver o resultado.
 */
/**
 * Amostra de uma cor resolvida.
 *
 * A cor vem do manifesto, nunca de um valor escrito na tela — é
 * por isso que este componente existe: a regra de ouro proíbe
 * `style={{ background: '#087ac1' }}` dentro de `telas/`, e uma
 * amostra de cor é o único caso em que o valor É o conteúdo.
 * Aqui ele passa por um componente da biblioteca.
 */
export function NcAmostraCor({ cor, rotulo, tamanho = 'md' }) {
  return (
    <span
      className={`nc-amostra-cor ${tamanho}`.trim()}
      style={{ '--nc-amostra': cor }}
      role={rotulo ? 'img' : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : 'true'}
      title={rotulo}
    />
  );
}

/** As três amostras de uma família: sólido, hover e suave. */
export function NcAmostrasFamilia({ tokens }) {
  return (
    <span className="nc-familia-amostras">
      <NcAmostraCor cor={tokens.solid} rotulo="cor sólida" />
      <NcAmostraCor cor={tokens.hover} rotulo="hover" />
      <NcAmostraCor cor={tokens.soft} rotulo="superfície suave" />
    </span>
  );
}

export function NcAmostraTema({ tema, destaque, children, className = '' }) {
  const tokens = destaque?.temas?.[tema] || null;
  const estilo = tokens ? tokensCss(tokens) : {};
  return (
    <div className={`nc-amostra ${className}`.trim()} data-nc-theme={tema} style={estilo}>
      {children}
    </div>
  );
}
