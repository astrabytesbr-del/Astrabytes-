import { empilharCamada } from './camadas.js';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Minus, Plus, Calendar, Clock, ChevronLeft, ChevronRight, Check, Info,
  CircleAlert, TriangleAlert, CircleCheck, Eye, EyeOff, Mail, Phone, IdCard,
  MapPin, Loader, Search,
} from 'lucide-react';
import {
  mascaraCep, mascaraData, mascaraDocumento, mascaraHora, mascaraMoeda,
  mascaraTelefone, digitos, formatarDecimal, lerDecimal, requisitosSenha, forcaSenha,
} from './mascaras.js';
import './campos.css';

/* =========================================================
   CAMPOS — REGISTRO CANÔNICO (Fonte 13)
   =========================================================

   O contrato comum de todo campo, que a fonte exige e que este
   arquivo implementa uma única vez para todos:

     rótulo · valor · ajuda · erro · estado · nome acessível

   O rótulo é uma pergunta ("Quem é o cliente?"), não uma
   instrução. A mensagem de erro diz o que corrigir e dá um
   exemplo — "Inválido" e "Erro 422" são proibidos.

   Erro nunca depende só de cor: a borda muda, o ícone aparece e
   o texto explica. Os três juntos, sempre.
   ========================================================= */

/* ---------------------------------------------------------
   Envelope comum — rótulo em cima, ajuda ou erro embaixo
   --------------------------------------------------------- */
export function NcCampo({ label, opcional, ajuda, erro, aviso, ok, children, htmlFor }) {
  return (
    <div className="nc-campo">
      {label && (
        <div className="nc-campo-topo">
          <label className="nc-label" htmlFor={htmlFor}>{label}</label>
          {opcional && <span className="nc-campo-opcional">opcional</span>}
        </div>
      )}
      {children}
      {erro ? (
        <p className="nc-campo-erro" role="alert"><CircleAlert strokeWidth={1.9} />{erro}</p>
      ) : aviso ? (
        <p className="nc-campo-aviso"><TriangleAlert strokeWidth={1.9} />{aviso}</p>
      ) : ok ? (
        <p className="nc-campo-ok"><CircleCheck strokeWidth={1.9} />{ok}</p>
      ) : ajuda ? (
        <p className="nc-campo-ajuda"><Info strokeWidth={1.9} />{ajuda}</p>
      ) : null}
    </div>
  );
}

/** Classe da cápsula conforme o estado — um lugar só. */
function classeCampo({ erro, aviso, ok, leitura, tabular, extra }) {
  return ['nc-field block', erro && 'erro', aviso && 'aviso', ok && 'ok',
    leitura && 'leitura', tabular && 'tabular', extra].filter(Boolean).join(' ');
}

/* ---------------------------------------------------------
   Texto, texto longo e campos mascarados
   --------------------------------------------------------- */
export function NcTexto({
  label, opcional, value, onChange, placeholder, ajuda, erro, aviso, ok,
  Icon, sufixo, prefixo, mascara, inputMode, leitura, maxLength, autoFocus, type = 'text',
}) {
  const id = useId();
  return (
    <NcCampo label={label} opcional={opcional} ajuda={ajuda} erro={erro} aviso={aviso} ok={ok} htmlFor={id}>
      <label className={classeCampo({ erro, aviso, ok, leitura, tabular: !!inputMode })} htmlFor={id}>
        {Icon && <Icon strokeWidth={1.7} aria-hidden="true" />}
        {prefixo && <span className="nc-prefixo">{prefixo}</span>}
        <input
          id={id}
          type={type}
          value={value ?? ''}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          autoFocus={autoFocus}
          readOnly={leitura}
          aria-label={label}
          aria-invalid={!!erro}
          onChange={(e) => onChange(mascara ? mascara(e.target.value) : e.target.value)}
        />
        {sufixo && <span className="nc-sufixo">{sufixo}</span>}
      </label>
    </NcCampo>
  );
}

export function NcTextoLongo({ label, opcional, value, onChange, placeholder, ajuda, erro, maxLength }) {
  const id = useId();
  const restam = maxLength ? maxLength - (value?.length || 0) : null;
  return (
    <NcCampo
      label={label}
      opcional={opcional}
      ajuda={restam !== null ? `${restam} caracteres restantes` : ajuda}
      erro={erro}
      htmlFor={id}
    >
      <label className={`nc-field tall block${erro ? ' erro' : ''}`} htmlFor={id}>
        <textarea
          id={id}
          value={value ?? ''}
          placeholder={placeholder}
          maxLength={maxLength}
          aria-label={label}
          aria-invalid={!!erro}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   E-mail — normaliza espaços, valida estrutura, preserva o
   que a pessoa digitou quando a verificação remota falha.
   --------------------------------------------------------- */
export function NcEmail(props) {
  return (
    <NcTexto
      {...props}
      type="email"
      Icon={Mail}
      inputMode="email"
      placeholder={props.placeholder || 'nome@empresa.com.br'}
      ajuda={props.ajuda || 'Validar a escrita não prova que a caixa existe.'}
    />
  );
}

/* ---------------------------------------------------------
   Telefone — país, DDD e número. Celular e fixo têm estruturas
   diferentes: nada de obrigar todo número a começar com 9.
   --------------------------------------------------------- */
export function NcTelefone({ label = 'Qual é o telefone?', value, onChange, erro, ajuda, opcional }) {
  const id = useId();
  return (
    <NcCampo
      label={label}
      opcional={opcional}
      erro={erro}
      ajuda={ajuda || 'Celular ou fixo, com DDD. Ramal em campo próprio.'}
      htmlFor={id}
    >
      <label className={classeCampo({ erro, tabular: true })} htmlFor={id}>
        <Phone strokeWidth={1.7} aria-hidden="true" />
        <span className="nc-prefixo">+55</span>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          value={value ?? ''}
          placeholder="(35) 99999-9999"
          aria-label={label}
          aria-invalid={!!erro}
          onChange={(e) => onChange(mascaraTelefone(e.target.value))}
        />
      </label>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   Documento — CPF ou CNPJ pelo comprimento. É TEXTO: preserva
   zeros à esquerda e nunca vira quantidade.
   --------------------------------------------------------- */
export function NcDocumento({ label = 'Qual é o CPF ou CNPJ?', value, onChange, erro, ok, opcional }) {
  const qtd = digitos(value).length;
  return (
    <NcTexto
      label={label}
      opcional={opcional}
      value={value}
      onChange={onChange}
      mascara={mascaraDocumento}
      inputMode="numeric"
      Icon={IdCard}
      placeholder="000.000.000-00"
      erro={erro}
      ok={ok}
      ajuda={qtd > 11 ? 'CNPJ — 14 dígitos' : 'CPF — 11 dígitos. Passa de 11 e vira CNPJ.'}
    />
  );
}

/* ---------------------------------------------------------
   CEP — sugere o endereço, não o congela. Se o serviço cair, o
   preenchimento manual continua valendo.
   --------------------------------------------------------- */
export function NcCep({ label = 'Qual é o CEP?', value, onChange, onBuscar, estado = 'parado', erro, opcional }) {
  const ajuda = {
    parado: 'Digite os 8 dígitos e buscamos o endereço.',
    buscando: 'Procurando o endereço…',
    achou: 'Endereço preenchido. Você pode corrigir o que quiser.',
    naoachou: 'Não encontramos este CEP. Preencha o endereço à mão.',
    falhou: 'Não foi possível consultar o CEP agora. O que você já digitou foi mantido.',
  }[estado];

  return (
    <NcCampo
      label={label}
      opcional={opcional}
      erro={erro}
      aviso={estado === 'falhou' || estado === 'naoachou' ? ajuda : null}
      ok={estado === 'achou' ? ajuda : null}
      ajuda={estado === 'parado' || estado === 'buscando' ? ajuda : null}
    >
      <label className={classeCampo({ erro, tabular: true })}>
        {estado === 'buscando' ? <Loader strokeWidth={1.7} /> : <MapPin strokeWidth={1.7} />}
        <input
          type="text"
          inputMode="numeric"
          value={value ?? ''}
          placeholder="00000-000"
          aria-label={label}
          aria-invalid={!!erro}
          onChange={(e) => {
            const v = mascaraCep(e.target.value);
            onChange(v);
            if (digitos(v).length === 8) onBuscar?.(v);
          }}
        />
      </label>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   Números
   --------------------------------------------------------- */
export function NcNumero({
  label, value, onChange, casas = 0, sufixo, prefixo, erro, ajuda, opcional, placeholder,
}) {
  return (
    <NcTexto
      label={label}
      opcional={opcional}
      value={value}
      onChange={(v) => onChange(casas ? v.replace(/[^\d,.-]/g, '') : v.replace(/[^\d-]/g, ''))}
      inputMode={casas ? 'decimal' : 'numeric'}
      placeholder={placeholder || (casas ? formatarDecimal(0, casas) : '0')}
      sufixo={sufixo}
      prefixo={prefixo}
      erro={erro}
      ajuda={ajuda || (casas ? `Aceita até ${casas} casas decimais.` : 'Somente números inteiros.')}
    />
  );
}

export function NcDinheiro({ label = 'Qual é o valor?', value, onChange, erro, ajuda, opcional }) {
  return (
    <NcTexto
      label={label}
      opcional={opcional}
      value={value}
      onChange={(v) => onChange(mascaraMoeda(v))}
      inputMode="numeric"
      prefixo="R$"
      erro={erro}
      ajuda={ajuda || 'Digite só os números: 12345 vira 123,45.'}
    />
  );
}

export function NcPercentual({ label = 'Qual é o percentual?', value, onChange, erro, ajuda, opcional }) {
  return (
    <NcTexto
      label={label}
      opcional={opcional}
      value={value}
      onChange={(v) => onChange(v.replace(/[^\d,]/g, ''))}
      inputMode="decimal"
      sufixo="%"
      erro={erro}
      ajuda={ajuda || 'De 0 a 100, com até duas casas.'}
    />
  );
}

/**
 * Stepper — [ − ]  3  [ + ]
 *
 * Para valores pequenos que a pessoa ajusta com frequência.
 * Não serve como entrada única de dinheiro alto, documento,
 * telefone ou código: para isso o campo é de texto.
 */
export function NcStepper({
  label, value = 0, onChange, min = 0, max = 99, passo = 1, sufixo, ajuda, erro, opcional,
}) {
  const id = useId();
  const noMinimo = value <= min;
  const noMaximo = value >= max;

  function mudar(delta) {
    const novo = Math.min(max, Math.max(min, value + delta));
    if (novo !== value) onChange(novo);
  }

  return (
    <NcCampo label={label} opcional={opcional} ajuda={ajuda || `De ${min} a ${max}.`} erro={erro} htmlFor={id}>
      <div className="nc-stepper">
        <button
          type="button" className="nc-stepper-btn" onClick={() => mudar(-passo)}
          disabled={noMinimo} aria-label={`Diminuir ${label || 'valor'}`}
        >
          <Minus strokeWidth={2.2} />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={value}
          aria-label={label}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          onChange={(e) => {
            const n = Number(digitos(e.target.value));
            onChange(Math.min(max, Math.max(min, Number.isNaN(n) ? min : n)));
          }}
        />
        {sufixo && <span className="nc-sufixo">{sufixo}</span>}
        <button
          type="button" className="nc-stepper-btn" onClick={() => mudar(passo)}
          disabled={noMaximo} aria-label={`Aumentar ${label || 'valor'}`}
        >
          <Plus strokeWidth={2.2} />
        </button>
      </div>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   Data — sempre o mesmo calendário, com digitação preservada
   --------------------------------------------------------- */
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

function partesDeData(txt) {
  const d = digitos(txt);
  if (d.length !== 8) return null;
  return { dia: Number(d.slice(0, 2)), mes: Number(d.slice(2, 4)), ano: Number(d.slice(4)) };
}

export function NcData({
  label = 'Qual é a data?', value, onChange, erro, ajuda, opcional, politica = 'any',
}) {
  const [aberto, setAberto] = useState(false);
  const [mesVisivel, setMesVisivel] = useState(() => {
    const p = partesDeData(value);
    return p ? new Date(p.ano, p.mes - 1, 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  });
  const caixa = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    const tirar = empilharCamada({ aoEsc: () => setAberto(false) });   // Esc fecha só o calendário/lista
    document.addEventListener('mousedown', fora);
    return () => {
      document.removeEventListener('mousedown', fora);
      tirar();
    };
  }, [aberto]);

  const dias = useMemo(() => {
    const ano = mesVisivel.getFullYear();
    const mes = mesVisivel.getMonth();
    const primeiro = new Date(ano, mes, 1);
    const inicio = new Date(ano, mes, 1 - primeiro.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      return d;
    });
  }, [mesVisivel]);

  const hoje = new Date();
  const escolhida = partesDeData(value);

  function indisponivel(d) {
    const semHora = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const hj = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    if (politica === 'past-only') return semHora >= hj;
    if (politica === 'today-or-future') return semHora < hj;
    if (politica === 'future-only') return semHora <= hj;
    return false;
  }

  function escolher(d) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    onChange(`${dd}/${mm}/${d.getFullYear()}`);
    setAberto(false);
  }

  return (
    <NcCampo
      label={label}
      opcional={opcional}
      erro={erro}
      ajuda={ajuda || 'Dia/mês/ano. Você pode digitar ou escolher no calendário.'}
      htmlFor={id}
    >
      <div className="nc-popover" ref={caixa}>
        <label className={classeCampo({ erro, tabular: true })} htmlFor={id}>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            value={value ?? ''}
            placeholder="07/08/2026"
            aria-label={label}
            aria-invalid={!!erro}
            onChange={(e) => onChange(mascaraData(e.target.value))}
          />
          <button
            type="button"
            className="nc-btn icon sm"
            aria-label={aberto ? 'Fechar calendário' : 'Abrir calendário'}
            aria-expanded={aberto}
            onClick={() => setAberto((v) => !v)}
          >
            <Calendar strokeWidth={1.8} />
          </button>
        </label>

        {aberto && (
          <div className="nc-popover-painel" role="dialog" aria-label="Escolha uma data">
            <div className="nc-cal-topo">
              <button
                type="button" className="nc-cal-nav" aria-label="Mês anterior"
                onClick={() => setMesVisivel(new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() - 1, 1))}
              >
                <ChevronLeft strokeWidth={1.9} />
              </button>
              <strong>
                {mesVisivel.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
              </strong>
              <button
                type="button" className="nc-cal-nav" aria-label="Próximo mês"
                onClick={() => setMesVisivel(new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + 1, 1))}
              >
                <ChevronRight strokeWidth={1.9} />
              </button>
            </div>

            <div className="nc-cal-grade">
              {DIAS_SEMANA.map((d) => <span key={d} className="nc-cal-dia-semana">{d}</span>)}
              {dias.map((d) => {
                const foraDoMes = d.getMonth() !== mesVisivel.getMonth();
                const ehHoje = d.toDateString() === hoje.toDateString();
                const sel = escolhida
                  && escolhida.dia === d.getDate()
                  && escolhida.mes === d.getMonth() + 1
                  && escolhida.ano === d.getFullYear();
                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    className={`nc-cal-dia${foraDoMes ? ' fora' : ''}${ehHoje ? ' hoje' : ''}`}
                    aria-selected={!!sel}
                    disabled={indisponivel(d)}
                    onClick={() => escolher(d)}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>

            <div className="nc-cal-rodape">
              <button type="button" className="nc-btn sm quiet" onClick={() => setMesVisivel(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>
                Ir para hoje
              </button>
              <span className="nc-spacer" />
              <button type="button" className="nc-btn sm quiet" onClick={() => { onChange(''); setAberto(false); }}>
                Limpar
              </button>
            </div>
          </div>
        )}
      </div>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   Hora — 24 h, com intervalo configurável.
   Horário não é duração: 02:30 pode ser as duas coisas, e o
   tipo do campo é o que impede a ambiguidade.
   --------------------------------------------------------- */
export function NcHora({ label = 'Que horas?', value, onChange, erro, ajuda, intervalo = 30, opcional }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    const tirar = empilharCamada({ aoEsc: () => setAberto(false) });   // Esc fecha só o calendário/lista
    document.addEventListener('mousedown', fora);
    return () => {
      document.removeEventListener('mousedown', fora);
      tirar();
    };
  }, [aberto]);

  const horarios = useMemo(() => {
    const lista = [];
    for (let m = 0; m < 24 * 60; m += intervalo) {
      lista.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
    return lista;
  }, [intervalo]);

  return (
    <NcCampo label={label} opcional={opcional} erro={erro} ajuda={ajuda || 'Formato de 24 horas.'} htmlFor={id}>
      <div className="nc-popover" ref={caixa}>
        <label className={classeCampo({ erro, tabular: true })} htmlFor={id}>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            value={value ?? ''}
            placeholder="15:30"
            aria-label={label}
            aria-invalid={!!erro}
            onChange={(e) => onChange(mascaraHora(e.target.value))}
          />
          <button
            type="button" className="nc-btn icon sm" aria-expanded={aberto}
            aria-label={aberto ? 'Fechar horários' : 'Abrir horários'}
            onClick={() => setAberto((v) => !v)}
          >
            <Clock strokeWidth={1.8} />
          </button>
        </label>

        {aberto && (
          <div className="nc-popover-painel" role="dialog" aria-label="Escolha um horário">
            <div className="nc-horas">
              {horarios.map((h) => (
                <button
                  key={h}
                  type="button"
                  className="nc-hora"
                  aria-selected={value === h}
                  onClick={() => { onChange(h); setAberto(false); }}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </NcCampo>
  );
}

/** Duração — unidade explícita, para nunca virar horário. */
export function NcDuracao({ label = 'Quanto tempo?', horas = 0, minutos = 0, onChange, ajuda, erro }) {
  return (
    <NcCampo label={label} erro={erro} ajuda={ajuda || 'Duração, não horário do dia.'}>
      <div className="nc-form-row">
        <NcStepper label="Horas" value={horas} min={0} max={99} onChange={(h) => onChange(h, minutos)} ajuda=" " />
        <NcStepper label="Minutos" value={minutos} min={0} max={45} passo={15} onChange={(m) => onChange(horas, m)} ajuda=" " />
      </div>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   Escolhas booleanas e enumeradas
   ---------------------------------------------------------
   Checkbox: escolhas independentes.
   Switch:   mudança imediata e reversível — nunca ação sensível.
   Segmentado: uma entre poucas, todas visíveis.
   --------------------------------------------------------- */
export function NcCheckbox({ label, descricao, checked, onChange, disabled, radio = false }) {
  return (
    <label className={`nc-check${radio ? ' radio' : ''}`}>
      <input
        type={radio ? 'radio' : 'checkbox'}
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="nc-check-caixa" aria-hidden="true">
        <Check strokeWidth={3} />
      </span>
      <span className="nc-check-texto">
        <strong>{label}</strong>
        {descricao && <small>{descricao}</small>}
      </span>
    </label>
  );
}

export function NcSwitch({ label, descricao, checked, onChange, disabled }) {
  return (
    <label className="nc-switch">
      <input
        type="checkbox"
        role="switch"
        checked={!!checked}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="nc-switch-trilho" aria-hidden="true">
        <span className="nc-switch-botao" />
      </span>
      <span className="nc-switch-texto">
        <strong>{label}</strong>
        {descricao && <small>{descricao}</small>}
      </span>
    </label>
  );
}

export function NcSegmentado({ label, options, value, onChange, ajuda }) {
  return (
    <NcCampo label={label} ajuda={ajuda}>
      <div className="nc-segmentado" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            className="nc-segmento"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.Icon && <o.Icon strokeWidth={1.8} />}
            {o.label}
          </button>
        ))}
      </div>
    </NcCampo>
  );
}

export function NcRadios({ label, options, value, onChange, ajuda }) {
  return (
    <NcCampo label={label} ajuda={ajuda}>
      <div className="nc-escolhas" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <NcCheckbox
            key={o.value}
            radio
            label={o.label}
            descricao={o.descricao}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
        ))}
      </div>
    </NcCampo>
  );
}

/* ---------------------------------------------------------
   Senha e código de acesso
   ---------------------------------------------------------
   Requisitos aparecem ANTES do envio, não como erro depois.
   Revelar é consciente, e o valor nunca vira placeholder falso.
   --------------------------------------------------------- */
export function NcSenha({ label = 'Crie uma senha', value, onChange, erro, requisitos = true, opcional }) {
  const [visivel, setVisivel] = useState(false);
  const id = useId();
  const lista = requisitosSenha(value);
  const forca = forcaSenha(value);

  return (
    <NcCampo label={label} opcional={opcional} erro={erro} htmlFor={id}>
      <label className={classeCampo({ erro })} htmlFor={id}>
        <input
          id={id}
          type={visivel ? 'text' : 'password'}
          value={value ?? ''}
          placeholder="••••••••••"
          aria-label={label}
          aria-invalid={!!erro}
          autoComplete="new-password"
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="nc-btn icon sm"
          aria-label={visivel ? 'Ocultar a senha' : 'Mostrar a senha'}
          aria-pressed={visivel}
          onClick={() => setVisivel((v) => !v)}
        >
          {visivel ? <EyeOff strokeWidth={1.8} /> : <Eye strokeWidth={1.8} />}
        </button>
      </label>

      {requisitos && (
        <>
          <ul className="nc-requisitos">
            {lista.map((r) => (
              <li key={r.texto} className={`nc-requisito${r.ok ? ' ok' : ''}`}>
                <i aria-hidden="true">{r.ok ? '✓' : '·'}</i>
                {r.texto}
              </li>
            ))}
          </ul>
          <p className="nc-campo-ajuda">Força: {forca.rotulo}</p>
        </>
      )}
    </NcCampo>
  );
}

/** Código de acesso — dígitos separados, colagem funciona. */
export function NcCodigo({ label = 'Digite o código que enviamos', digitosQtd = 6, value = '', onChange, erro, ajuda }) {
  const refs = useRef([]);

  function alterar(i, char) {
    const limpo = digitos(char).slice(-1);
    const arr = value.padEnd(digitosQtd, ' ').split('');
    arr[i] = limpo || ' ';
    onChange(arr.join('').trimEnd());
    if (limpo && i < digitosQtd - 1) refs.current[i + 1]?.focus();
  }

  function colar(e) {
    const texto = digitos(e.clipboardData.getData('text')).slice(0, digitosQtd);
    if (!texto) return;
    e.preventDefault();
    onChange(texto);
    refs.current[Math.min(texto.length, digitosQtd - 1)]?.focus();
  }

  return (
    <NcCampo label={label} erro={erro} ajuda={ajuda || 'O código expira em 10 minutos.'}>
      <div className="nc-otp" onPaste={colar}>
        {Array.from({ length: digitosQtd }).map((_, i) => (
          <input
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={(value[i] || '').trim()}
            aria-label={`Dígito ${i + 1} de ${digitosQtd}`}
            onChange={(e) => alterar(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus();
              if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
              if (e.key === 'ArrowRight' && i < digitosQtd - 1) refs.current[i + 1]?.focus();
            }}
          />
        ))}
      </div>
    </NcCampo>
  );
}

export { lerDecimal, formatarDecimal };

/* =========================================================
   BUSCA INCREMENTAL E SELEÇÃO (Fonte 13, seção 8)
   =========================================================

   A regra que mais quebra sistema em produção está na 8.3:
   **busca não é seleção válida.** O texto digitado num combobox
   relacionado não pode virar entidade por acidente. O formulário
   só persiste uma opção efetivamente escolhida — por isso o
   componente guarda `selecionado` (um objeto com id) separado do
   `consulta` (o texto).

   E a que mais quebra em rede ruim está na 8.1: resposta antiga
   nunca substitui a mais recente. Cada busca leva um número de
   sequência; a que chega fora de ordem é descartada.
   ========================================================= */

export function NcCombobox({
  label, ajuda, erro, opcional,
  selecionado, onSelecionar,
  buscar,                    // (termo) => Promise<[{id, nome, detalhe, inativo}]>
  placeholder = 'Digite para procurar',
  criar,                     // (termo) => void — criação contextual, quando permitida
  criarLabel = 'Cadastrar',
  debounce = 250,
}) {
  const id = useId();
  const [consulta, setConsulta] = useState('');
  const [aberto, setAberto] = useState(false);
  const [estado, setEstado] = useState('inicial'); // inicial · buscando · resultados · vazio · falha
  const [itens, setItens] = useState([]);
  const [ativo, setAtivo] = useState(0);
  const sequencia = useRef(0);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function digitar(texto) {
    setConsulta(texto);
    setAberto(true);
    clearTimeout(timer.current);

    if (!texto.trim()) { setEstado('inicial'); setItens([]); return; }

    setEstado('buscando');
    const meu = ++sequencia.current;
    timer.current = setTimeout(async () => {
      try {
        const achados = await buscar(texto);
        /* Chegou depois de uma busca mais nova: descarta. */
        if (meu !== sequencia.current) return;
        setItens(achados);
        setEstado(achados.length ? 'resultados' : 'vazio');
        setAtivo(0);
      } catch {
        if (meu !== sequencia.current) return;
        /* A consulta PERMANECE após o erro — quem digitou não
           precisa digitar de novo para tentar outra vez. */
        setEstado('falha');
      }
    }, debounce);
  }

  function escolher(item) {
    if (item.inativo) return;
    onSelecionar(item);
    setConsulta('');
    setAberto(false);
    setEstado('inicial');
  }

  function tecla(e) {
    if (!aberto) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((i) => Math.min(itens.length - 1, i + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((i) => Math.max(0, i - 1)); }
    if (e.key === 'Enter' && itens[ativo]) { e.preventDefault(); escolher(itens[ativo]); }
    if (e.key === 'Escape') { e.stopPropagation(); setAberto(false); }
  }

  return (
    <NcCampo label={label} ajuda={ajuda} erro={erro} opcional={opcional} htmlFor={id}>
      {selecionado ? (
        <div className="nc-combo-escolhido">
          <span className="nc-row-main">
            <strong>{selecionado.nome}</strong>
            {selecionado.detalhe && <small>{selecionado.detalhe}</small>}
          </span>
          <button
            type="button"
            className="nc-btn sm quiet"
            onClick={() => { onSelecionar(null); setConsulta(''); }}
          >
            Trocar
          </button>
        </div>
      ) : (
        <div className="nc-combo">
          <label className={classeCampo({ erro })} htmlFor={id}>
            <Search strokeWidth={1.7} aria-hidden="true" />
            <input
              id={id}
              type="text"
              role="combobox"
              autoComplete="off"
              aria-expanded={aberto}
              aria-controls={`${id}-lista`}
              aria-autocomplete="list"
              value={consulta}
              placeholder={placeholder}
              onChange={(e) => digitar(e.target.value)}
              onKeyDown={tecla}
              onFocus={() => setAberto(true)}
            />
          </label>

          {aberto && (
            <div className="nc-combo-lista" id={`${id}-lista`} role="listbox" aria-label={label}>
              {estado === 'inicial' && (
                <p className="nc-combo-nota">Digite pelo menos duas letras para procurar.</p>
              )}
              {estado === 'buscando' && (
                <p className="nc-combo-nota" aria-live="polite">Procurando…</p>
              )}
              {estado === 'falha' && (
                <p className="nc-combo-nota erro">
                  A busca não respondeu. O que você digitou continua aqui.
                  <button type="button" className="nc-btn sm" onClick={() => digitar(consulta)}>Tentar de novo</button>
                </p>
              )}
              {estado === 'vazio' && (
                <p className="nc-combo-nota">
                  Nada encontrado para “{consulta}”.
                  {criar && (
                    <button type="button" className="nc-btn sm" onClick={() => criar(consulta)}>
                      {criarLabel} “{consulta}”
                    </button>
                  )}
                </p>
              )}
              {estado === 'resultados' && (
                <>
                  <p className="nc-combo-conta" aria-live="polite">
                    {itens.length} {itens.length === 1 ? 'resultado' : 'resultados'}
                  </p>
                  {itens.map((item, i) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={i === ativo}
                      aria-disabled={item.inativo || undefined}
                      className={`nc-combo-item${i === ativo ? ' ativo' : ''}${item.inativo ? ' inativo' : ''}`}
                      onMouseEnter={() => setAtivo(i)}
                      onClick={() => escolher(item)}
                    >
                      <span className="nc-row-main">
                        <strong>{item.nome}</strong>
                        <small>{item.inativo ? 'Inativo — não pode ser escolhido' : item.detalhe}</small>
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </NcCampo>
  );
}

/**
 * Seletor dependente (Fonte 13, seção 18).
 *
 * O `NcSelect` de `NcWork.jsx` continua sendo o seletor comum.
 * Este existe para o caso do campo-filho: ele fica **bloqueado
 * enquanto o pai está ausente**, e a razão do bloqueio aparece
 * escrita no próprio campo — não escondida num tooltip.
 */
export function NcSelectDependente({ label, value, onChange, options, disabled, ajuda, erro, opcional }) {
  const id = useId();
  return (
    <NcCampo label={label} ajuda={ajuda} erro={erro} opcional={opcional} htmlFor={id}>
      <label className={classeCampo({ erro, leitura: disabled })} htmlFor={id}>
        <select
          id={id}
          value={value}
          disabled={disabled}
          aria-label={label}
          aria-disabled={disabled || undefined}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    </NcCampo>
  );
}
