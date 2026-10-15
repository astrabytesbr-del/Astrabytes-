import { empilharCamada } from './camadas.js';
import React, { useEffect, useRef, useState } from 'react';
import { X, Info, TriangleAlert, ShieldAlert, Megaphone, CircleCheck } from 'lucide-react';
import { NcButton } from './NcWork.jsx';
import './campos.css';

/* =========================================================
   COMUNICADOS DA PLATAFORMA — Fonte 24
   =========================================================

   Comunicado é o que a PLATAFORMA diz para o tenant: manutenção,
   feriado do suporte, reajuste, mudança contratual, incidente.
   Não confundir com notificação transacional (Fonte 30), que é
   sobre o trabalho da própria pessoa.

   As duas caixas são separadas na origem:
     sino     → o que aconteceu no SEU trabalho;
     envelope → o que a plataforma anunciou para a organização.

   As superfícies desta fonte são apenas três, e nesta ordem de
   escalada — nenhuma tela inventa uma quarta:

     cápsula  (estado temporário, dispensável)
     modal    (compreensão imediata reduz risco real)
     página   (a pessoa precisa FAZER algo para continuar)

   A escolha não é livre: quem publica informa objetivo,
   consequência, prazo e necessidade de ação, e o sistema
   recomenda o nível e LIMITA as superfícies permitidas
   (seção 19). Marketing não vira crítico para ganhar modal.
   ========================================================= */

/** Ícone semântico por nível — cor vem do token, nunca do valor bruto. */
export const NIVEL_ICONE = {
  1: Info,
  2: Info,
  3: Megaphone,
  4: TriangleAlert,
  5: ShieldAlert,
  6: ShieldAlert,
};

/**
 * Cápsula informativa superior (seções 26 a 29).
 *
 * Fica ABAIXO do cabeçalho, dentro da área reservada da tela.
 * Uma linha principal, no máximo UMA ação, dispensa quando
 * permitida, altura estável.
 *
 * O que ela não é: espaço de propaganda, ticker, repetição do
 * badge, substituto de erro de campo, pilha de vários avisos.
 * Por isso o componente aceita UM comunicado — não uma lista.
 */
export function NcCapsula({ tone = 'blue', Icon = Info, texto, acaoLabel, onAcao, onDispensar }) {
  if (!texto) return null;
  return (
    <div className={`nc-capsula ${tone}`.trim()} role="status">
      <Icon strokeWidth={1.7} aria-hidden="true" />
      <p>{texto}</p>
      {acaoLabel && (
        <button type="button" className="nc-capsula-acao" onClick={onAcao}>
          {acaoLabel}
        </button>
      )}
      {onDispensar && (
        <button
          type="button"
          className="nc-capsula-dispensa"
          onClick={onDispensar}
          aria-label="Dispensar este aviso. Ele continua na Central."
          title="Dispensar. Continua na Central."
        >
          <X strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Modal de comunicado (seções 30 a 34).
 *
 * A ordem dos blocos é canônica e não pode ser reorganizada por
 * tela: origem e categoria · título · consequência · prazo ·
 * ação necessária · detalhes e ajuda · botão de ciência.
 *
 * `Entendi` registra CIÊNCIA da versão apresentada. O componente
 * não aceita rótulo que sugira aceite jurídico — quando aceite
 * for mesmo necessário, o instrumento vem da fonte jurídica e a
 * confirmação vem da Fonte 10.
 */
export function NcComunicadoModal({ comunicado, onFechar, onDetalhes }) {
  const ref = useRef(null);
  const anterior = useRef(null);
  // Mesma regra do NcModal: o efeito não depende do callback (ver lá).
  const fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;

  useEffect(() => {
    anterior.current = document.activeElement;
    const tirar = empilharCamada({
      aoEsc: () => fecharRef.current?.(),
      aoTab: (e) => {
        if (!ref.current) return;
        const focaveis = ref.current.querySelectorAll('button, [href]');
        if (!focaveis.length) return;
        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      },
    });
    return () => {
      tirar();
      anterior.current?.focus?.();
    };
  }, []);

  if (!comunicado) return null;
  const Icon = NIVEL_ICONE[comunicado.nivel] || Info;

  return (
    <div
      className="nc-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={comunicado.titulo}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}
    >
      <div className="nc-dialog nc-comunicado" ref={ref}>
        {/* 1. origem e categoria — a pessoa precisa saber quem fala */}
        <p className="nc-comunicado-origem">
          <Icon strokeWidth={1.7} aria-hidden="true" />
          RainByte · {comunicado.categoria}
        </p>

        {/* 2. título que descreve a mudança */}
        <h3>{comunicado.titulo}</h3>

        {/* 3. consequência principal */}
        <p>{comunicado.consequencia}</p>

        {/* 4. data ou prazo */}
        {comunicado.prazo && (
          <p className="nc-comunicado-prazo"><strong>Quando:</strong> {comunicado.prazo}</p>
        )}

        {/* 5. ação necessária, quando houver */}
        {comunicado.acao && (
          <p className="nc-comunicado-prazo"><strong>O que fazer:</strong> {comunicado.acao}</p>
        )}

        <div className="nc-dialog-actions">
          {/* 6. detalhes e ajuda */}
          {onDetalhes && (
            <NcButton variant="quiet" onClick={onDetalhes}>Ver detalhes</NcButton>
          )}
          {/* 7. ciência — não é aceite */}
          <NcButton variant="solid" onClick={onFechar} autoFocus>Entendi</NcButton>
        </div>
      </div>
    </div>
  );
}

/**
 * Página de ação obrigatória (seção 35).
 *
 * Substitui o modal quando a pessoa precisa revisar conteúdo
 * extenso, preencher dados, escolher, atualizar credencial ou
 * concluir várias etapas.
 *
 * O bloqueio termina assim que a condição canônica for
 * satisfeita — nunca por tempo, nunca por insistência.
 */
export function NcAcaoObrigatoria({ categoria, titulo, consequencia, children, resolvido, resolvidoTexto }) {
  return (
    <section className={`nc-bloqueio ${resolvido ? 'resolvido' : ''}`.trim()}>
      <p className="nc-comunicado-origem">
        {resolvido
          ? <CircleCheck strokeWidth={1.7} aria-hidden="true" />
          : <ShieldAlert strokeWidth={1.7} aria-hidden="true" />}
        RainByte · {categoria}
      </p>
      <h3>{resolvido ? resolvidoTexto : titulo}</h3>
      {!resolvido && <p>{consequencia}</p>}
      {!resolvido && <div className="nc-bloqueio-corpo">{children}</div>}
    </section>
  );
}

/**
 * Recomendador de intensidade (seções 18 a 20).
 *
 * Recebe o que o operador declara e devolve o nível e as
 * superfícies permitidas. É a mesma função dos dois lados: a
 * tela não pode elevar o que o servidor limitaria.
 */
export function recomendarIntensidade({ tipo, precisaAcao, impedeUso, prazoCurto }) {
  const comercial = tipo === 'marketing' || tipo === 'education';

  if (precisaAcao && impedeUso) {
    return { nivel: 6, nome: 'Ação obrigatória', superficies: ['central', 'pagina'], teto: 'pagina' };
  }
  if (precisaAcao) {
    return { nivel: 5, nome: 'Crítico', superficies: ['central', 'modal', 'email'], teto: 'modal' };
  }
  if (tipo === 'pricing_change' || tipo === 'terms_change' || tipo === 'security_notice') {
    return { nivel: 5, nome: 'Crítico', superficies: ['central', 'modal', 'email'], teto: 'modal' };
  }
  if (tipo === 'incident') {
    return { nivel: 4, nome: 'Importante', superficies: ['central', 'capsula'], teto: 'capsula' };
  }
  if (prazoCurto && !comercial) {
    return { nivel: 3, nome: 'Operacional', superficies: ['central', 'capsula'], teto: 'capsula' };
  }
  if (comercial) {
    // Marketing não sobe. Nem com prazo, nem com consequência inflada.
    return { nivel: 1, nome: 'Informativo', superficies: ['central'], teto: 'central' };
  }
  return { nivel: 2, nome: 'Relevante', superficies: ['central', 'dock'], teto: 'dock' };
}

/**
 * Estado de dispensa por sessão (seção 29).
 *
 * Dispensar remove a chamada daquela sessão. O comunicado
 * continua na Central. Se a situação mudar materialmente, uma
 * nova VERSÃO reaparece — mudar um caractere para burlar a
 * dispensa é proibido, e por isso a chave é `id@versao`.
 */
export function useDispensa() {
  const [dispensados, setDispensados] = useState(() => new Set());
  return {
    dispensado: (c) => dispensados.has(`${c.id}@${c.versao}`),
    dispensar: (c) => setDispensados((s) => new Set(s).add(`${c.id}@${c.versao}`)),
    limpar: () => setDispensados(new Set()),
    quantos: dispensados.size,
  };
}
