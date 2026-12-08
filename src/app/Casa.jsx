import React, { useState } from 'react';
import {
  Plus, CalendarPlus, UserPlus, MessageSquarePlus, FilePlus2, Settings, FolderPlus, Wallet,
} from 'lucide-react';
import { MenuStage, MenuCard, NcDock, brlCurto } from '../neo';
import { useComposicao } from '../neo/composicao.jsx';
import { DOMINIOS } from './catalogo.js';
import { useResumo, useCollection, situacaoProjeto, contratoVencendo } from '../dados/store.js';
import { diasAte } from '../dados/datas.js';
import { useOrcaone, orcaoneReady } from '../integracoes/orcaone.js';
import { HeartPulse } from 'lucide-react';
import { qtd } from '../dados/texto.js';

/* =========================================================
   CASA DO DOMÍNIO — NÍVEL 2 DA NAVEGAÇÃO
   =========================================================
   O hub do RainByte retrô, na grade da home. Mesmos cards,
   mesmo tamanho, a cor da ÁREA em todos eles. O disco do dock
   é sempre Voltar; o centro do dock diz como o domínio está;
   a direita é a ação mais comum do domínio.

   Mais de 10 seções viram duas páginas — as setas e os pontos
   do cabeçalho funcionam igual à home.
   ========================================================= */

function useContexto(dominio, irPara) {
  const r = useResumo();
  const projetos = useCollection('projetos');
  const reunioes = useCollection('reunioes');
  const leads = useCollection('leads');
  const clientes = useCollection('clientes');
  const colaboradores = useCollection('colaboradores');
  const ausencias = useCollection('ausencias');
  const reembolsos = useCollection('reembolsos');
  const artigos = useCollection('artigos');
  const comunicados = useCollection('comunicados');
  const sprints = useCollection('sprints');
  const oo = useOrcaone();

  switch (dominio) {
    case 'projetos': {
      const ativos = projetos.filter((p) => p.status === 'andamento');
      const sprint = sprints.find((s) => s.status === 'andamento');
      return {
        context: { title: `${ativos.length} projetos em andamento`, subtitle: `${ativos.filter((p) => situacaoProjeto(p).rotulo === 'Atrasado').length} ${qtd(ativos.filter((p) => situacaoProjeto(p).rotulo === 'Atrasado').length, 'atrasado', 'atrasados')}${sprint ? ` · ${sprint.nome}` : ''}` },
        action: { Icon: FolderPlus, title: 'Novo projeto', subtitle: 'Abre o cadastro', onClick: () => irPara('projetos/novo') },
      };
    }
    case 'reunioes': {
      const hoje = reunioes.filter((x) => diasAte(x.data) === 0 && x.status === 'agendada');
      return {
        context: { title: r.proximaReuniao ? `Próxima às ${r.proximaReuniao.hora}` : 'Agenda de hoje', subtitle: `${hoje.length} ${qtd(hoje.length, 'reunião', 'reuniões')} ainda hoje` },
        action: { Icon: CalendarPlus, title: 'Nova reunião', subtitle: 'Quando, onde e com quem', onClick: () => irPara('agenda/nova') },
      };
    }
    case 'comercial': {
      const abertos = leads.filter((l) => !['ganho', 'perdido'].includes(l.etapa));
      return {
        context: { title: `Pipeline — ${brlCurto(abertos.reduce((s, l) => s + l.valor, 0))}`, subtitle: `${abertos.length} oportunidades · ${clientes.filter((c) => contratoVencendo(c)).length} ${qtd(clientes.filter((c) => contratoVencendo(c)).length, 'contrato', 'contratos')} vencendo` },
        action: { Icon: Plus, title: 'Nova oportunidade', subtitle: 'Empresa, contato e valor', onClick: () => irPara('pipeline/novo') },
      };
    }
    case 'suporte':
      return {
        context: { title: `${r.chamadosAbertos} atendimentos abertos`, subtitle: r.aguardando ? `${r.aguardando} esperando resposta` : 'ninguém esperando' },
        action: { Icon: MessageSquarePlus, title: 'Novo atendimento', subtitle: 'Abre a conversa com um cliente', onClick: () => irPara('atendimento/novo') },
      };
    case 'financeiro':
      return {
        context: { title: `Saldo do mês — ${brlCurto(r.saldo)}`, subtitle: `${brlCurto(r.aReceber)} a receber · ${brlCurto(r.aPagar)} a pagar` },
        action: { Icon: Wallet, title: 'Novo lançamento', subtitle: 'Entrou ou saiu', onClick: () => irPara('lancamentos/novo') },
      };
    case 'equipe': {
      const pendentes = ausencias.filter((a) => a.status === 'pendente').length + reembolsos.filter((x) => x.status === 'pendente').length;
      return {
        context: { title: `${colaboradores.filter((c) => c.ativo).length} pessoas`, subtitle: pendentes ? `${pendentes} ${qtd(pendentes, 'pedido', 'pedidos')} esperando aprovação` : 'nenhum pedido pendente' },
        action: { Icon: UserPlus, title: 'Nova pessoa', subtitle: 'Nome, cargo e contato', onClick: () => irPara('pessoas/novo') },
      };
    }
    case 'conhecimento':
      return {
        context: { title: `${artigos.length} artigos`, subtitle: `${comunicados.length} comunicados publicados` },
        action: { Icon: FilePlus2, title: 'Novo artigo', subtitle: 'Ensine algo ao time', onClick: () => irPara('base/novo') },
      };
    case 'orcaone':
      return {
        context: { title: 'OrcaOne', subtitle: !orcaoneReady ? 'não configurado' : oo.conexao === 'open' ? `conectado como ${oo.conta}` : 'entre em Configurações → Integrações' },
        action: { Icon: HeartPulse, title: 'Saúde do sistema', subtitle: 'Está tudo no ar?', onClick: () => irPara('orcaone-saude') },
      };
    default:
      return {
        context: { title: 'Configurações', subtitle: 'parâmetros, cadastros e acessos' },
        action: { Icon: Settings, title: 'Geral', subtitle: 'Empresa e preferências', onClick: () => irPara('cfg-geral') },
      };
  }
}

export default function Casa({ dominio, nav, onAviso, onIr, pagina, onPagina }) {
  const d = DOMINIOS[dominio];
  const paginas = d.paginas;
  const atual = Math.min(pagina || 0, paginas.length - 1);
  const [selecionado, setSelecionado] = useState(paginas[0][0].id);
  const { context, action } = useContexto(dominio, onIr);
  const { compacta } = useComposicao();
  // Compacto: todas as páginas numa grade só, rolável.
  const itens = compacta ? paginas.flat() : paginas[atual];

  const trocar = (passo) => {
    if (paginas.length === 1) { onAviso(`${d.label} tem uma página só`); return; }
    onPagina((atual + passo + paginas.length) % paginas.length);
  };

  return (
    <>
      <MenuStage onPrev={() => trocar(-1)} onNext={() => trocar(1)}>
        {itens.map((s, i) => (
          <MenuCard
            key={s.id}
            label={s.label}
            Icon={s.Icon}
            tone={d.tone}
            delay={i * 30}
            selected={selecionado === s.id}
            onFocus={() => setSelecionado(s.id)}
            onClick={() => { setSelecionado(s.id); onIr(s.id); }}
          />
        ))}
      </MenuStage>

      <NcDock nav={nav} context={{ Icon: d.Icon, ...context }} action={action} />
    </>
  );
}
