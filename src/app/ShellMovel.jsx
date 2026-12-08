import React, { useMemo, useState } from 'react';
import {
  Home, MessagesSquare, LayoutGrid, KanbanSquare, Bell, Search, X, ChevronRight, CalendarClock, Inbox,
} from 'lucide-react';
import { MenuStage, MenuCard, NcMobileNav, NcEmpty } from '../neo';
import { useCamadaVoltar } from '../neo/composicao.jsx';
import { PAGINAS_HOME, DOMINIOS } from './catalogo.js';
import { CURRENT_USER } from '../dados/store.js';
import { saudacao } from '../dados/datas.js';
import { qtd } from '../dados/texto.js';

/* =========================================================
   SHELL MÓVEL — celular e tablet em pé (Fonte 38)
   =========================================================
   O mesmo app, outra composição:

     cabeçalho compacto · Voltar, título e duas utilidades
     palco              · a tela de sempre, sem o dock
     botão flutuante    · a AÇÃO do dock (uma só)
     barra inferior     · Início · Conversas · Menu · Tarefas · Avisos

   O Menu do centro abre a Casa de Navegação completa: todas as
   telas, por área, com busca — o caminho mais curto para
   qualquer lugar sem passar por duas grades.
   ========================================================= */

const ROTAS_CONVERSA = new Set(['atendimento', 'whatsapp', 'emails', 'chamados']);

export function destinoAtual(rota) {
  if (rota.tipo === 'inicio') return 'inicio';
  if (rota.tipo === 'tela' && ROTAS_CONVERSA.has(rota.id)) return 'atendimento';
  if (rota.tipo === 'tela' && rota.id === 'tarefas') return 'tarefas';
  if (rota.tipo === 'tela' && rota.id === 'avisos') return 'avisos';
  return null;
}

export function NavInferior({ rota, resumo, onIr, onMenu }) {
  const destinos = [
    { id: 'inicio', rotulo: 'Início', Icon: Home },
    { id: 'atendimento', rotulo: 'Conversas', Icon: MessagesSquare, badge: resumo.mensagens },
    { id: 'menu', rotulo: 'Menu', Icon: LayoutGrid, central: true },
    { id: 'tarefas', rotulo: 'Tarefas', Icon: KanbanSquare, badge: resumo.atrasadas },
    { id: 'avisos', rotulo: 'Avisos', Icon: Bell, badge: resumo.avisosNaoLidos },
  ];
  return (
    <NcMobileNav
      destinos={destinos}
      atual={destinoAtual(rota)}
      onIr={(id) => (id === 'menu' ? onMenu() : onIr(id))}
    />
  );
}

/** A ação do dock, como botão flutuante acima da barra inferior. */
export function BotaoFlutuante({ acao }) {
  if (!acao) return null;
  const Icone = acao.Icon || LayoutGrid;
  /* Âncora de altura zero logo acima da barra inferior: o botão
     sobe a partir da borda de cima da barra, então nunca a cobre,
     tenha a barra a altura que tiver (rótulo, área segura, botão central). */
  return (
    <div className="nc-fab-ancora">
      <button type="button" className="nc-fab" onClick={acao.onClick} aria-label={acao.title}>
        <Icone strokeWidth={2} aria-hidden="true" />
        <span>{acao.title}</span>
        {acao.badge > 0 && <i className="nc-fab-badge">{acao.badge}</i>}
      </button>
    </div>
  );
}

/** Início compacto: saudação com o dia em números e a grade de ícones. */
export function InicioCompacto({ resumo, onIr }) {
  const itens = PAGINAS_HOME.flat();
  const atalhos = [
    { id: 'tarefas', rotulo: 'tarefas abertas', valor: resumo.abertas, alerta: resumo.atrasadas ? `${resumo.atrasadas} ${qtd(resumo.atrasadas, 'atrasada', 'atrasadas')}` : null, Icon: KanbanSquare },
    { id: 'atendimento', rotulo: 'conversas', valor: resumo.chamadosAbertos, alerta: resumo.mensagens ? `${resumo.mensagens} ${qtd(resumo.mensagens, 'nova', 'novas')}` : null, Icon: Inbox },
    { id: resumo.proximaReuniao ? `agenda/${resumo.proximaReuniao.id}` : 'agenda', rotulo: resumo.proximaReuniao ? `próxima reunião` : 'reuniões hoje', valor: resumo.proximaReuniao ? resumo.proximaReuniao.hora : '—', alerta: resumo.proximaReuniao?.assunto || null, Icon: CalendarClock },
  ];
  return (
    <section className="work-stage nc-screen inicio-compacto">
      <div className="nc-saudacao">
        <p>{saudacao()},</p>
        <h1>{CURRENT_USER.nome.split(' ')[0]}</h1>
      </div>
      <div className="nc-resumo-dia" role="list">
        {atalhos.map((a) => (
          <button key={a.rotulo} type="button" role="listitem" className="nc-resumo-item" onClick={() => onIr(a.id)}>
            <a.Icon strokeWidth={1.8} aria-hidden="true" />
            <strong>{a.valor}</strong>
            <span>{a.rotulo}</span>
            {a.alerta && <small>{a.alerta}</small>}
          </button>
        ))}
      </div>
      <MenuStage>
        {itens.map((item) => (
          <MenuCard key={item.id} label={item.label} Icon={item.Icon} tone={item.tone} onClick={() => onIr(item.id)} />
        ))}
      </MenuStage>
    </section>
  );
}

/** Casa de Navegação completa: tudo, por área, com busca. */
export function MenuFolha({ onFechar }) {
  const [termo, setTermo] = useState('');
  useCamadaVoltar(true, onFechar);

  const grupos = useMemo(() => {
    const t = termo.trim().toLowerCase();
    const casa = (x) => !t || x.label.toLowerCase().includes(t);
    const base = [{
      id: 'geral', label: 'Geral', tone: 'blue', Icon: Home,
      itens: PAGINAS_HOME.flat().filter((x) => !x.casa).map((x) => ({ ...x })),
    }];
    Object.entries(DOMINIOS).forEach(([id, d]) => {
      base.push({ id, label: d.label, tone: d.tone, Icon: d.Icon, casa: `casa/${id}`, itens: d.paginas.flat().map((x) => ({ ...x, tone: d.tone })) });
    });
    return base
      .map((g) => ({ ...g, itens: g.itens.filter((x) => casa(x) || (t && g.label.toLowerCase().includes(t))) }))
      .filter((g) => g.itens.length);
  }, [termo]);

  // Troca a entrada do menu pela rota nova: Voltar depois volta para
  // onde a pessoa estava, não para o menu.
  const ir = (id) => { window.location.replace(`#/${id}`); onFechar(); };

  return (
    <div className="nc-overlay nc-folha-fundo" role="dialog" aria-modal="true" aria-label="Menu" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="nc-folha">
        <span className="nc-folha-alca" aria-hidden="true" />
        <div className="nc-folha-topo">
          <label className="nc-field grow nc-folha-busca">
            <Search strokeWidth={1.8} aria-hidden="true" />
            <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Ir para… (ex.: faturas, sprint, presença)" aria-label="Buscar tela" type="search" />
          </label>
          <button type="button" className="nc-mh-util" aria-label="Fechar o menu" onClick={onFechar}><X strokeWidth={1.9} /></button>
        </div>
        <div className="nc-folha-corpo">
          {grupos.length === 0 && <NcEmpty Icon={Search} title="Nenhuma tela com esse nome">Tente outra palavra.</NcEmpty>}
          {grupos.map((g) => (
            <section key={g.id} className="nc-folha-grupo">
              <header>
                <span className={`nc-icon ${g.tone}`} aria-hidden="true"><g.Icon strokeWidth={1.8} /></span>
                <h2>{g.label}</h2>
                {g.casa && <button type="button" className="nc-link" onClick={() => ir(g.casa)}>Ver a casa</button>}
              </header>
              <ul>
                {g.itens.map((x) => (
                  <li key={x.id}>
                    <button type="button" className="nc-folha-item" onClick={() => ir(x.id)}>
                      <span className={`nc-icon ${x.tone || g.tone}`} aria-hidden="true"><x.Icon strokeWidth={1.8} /></span>
                      <span>{x.label}</span>
                      <ChevronRight strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
