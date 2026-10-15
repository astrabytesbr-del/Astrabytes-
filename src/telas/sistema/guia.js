/* =========================================================
   GUIA — conteúdo do AjudaView do RainByte
   =========================================================
   Os conceitos ágeis (AJUDA_CONCEITOS), o passo a passo do
   fluxo real (AJUDA_PASSOS) e o guia por tela (AJUDA_TELAS),
   com os nomes e as rotas do Neo. É texto de referência, não
   dado da empresa — por isso mora aqui e não no store. As
   perguntas frequentes, que o time edita, ficam na coleção
   `ajuda`.
   ========================================================= */

export const CONCEITOS = [
  {
    id: "agil",
    titulo: "Metodologia Ágil",
    tom: "purple",
    resumo: "Trabalhar em ciclos curtos que entregam valor aos poucos, aceitando mudanças e melhorando a cada iteração.",
    noApp: "Toda a casa Projetos e o quadro de Tarefas seguem essa lógica.",
    texto: [
      "Ágil vem do Manifesto Ágil (2001): entregar valor em ciclos curtos, colaborar de perto, responder a mudanças e melhorar continuamente. Em vez de planejar tudo no início e entregar só no fim, você entrega pedaços funcionais com frequência e ajusta o rumo com o que aprende.",
      "Kanban e Scrum são duas formas de aplicar o Ágil. O AstraBytes usa os dois juntos: o Kanban para o fluxo contínuo do dia a dia e o Scrum (sprints) para organizar entregas com meta e ritmo."
    ],
    passos: [
      "Todo trabalho de produto nasce no Backlog e flui pelo Kanban.",
      "As entregas são organizadas em Sprints, acompanhadas por burndown e métricas de fluxo.",
      "O Roadmap dá a visão de longo prazo e as Releases marcam o que foi entregue."
    ],
    liga: [
      "kanban",
      "scrum",
      "backlog",
      "sprint"
    ],
    tela: {
      rotulo: "Abrir Sprints",
      rota: "sprints"
    }
  },
  {
    id: "kanban",
    titulo: "Kanban",
    tom: "blue",
    resumo: "Método visual de fluxo: cartões passam por colunas e o time puxa o trabalho, limitando o WIP.",
    noApp: "Tela Tarefas — quadros por departamento, com limite de WIP por etapa.",
    texto: [
      "Kanban é gestão visual de fluxo. O trabalho vira cartões que atravessam colunas de estado (ex.: A Fazer, Fazendo, Concluído). A regra central é PUXAR: você só começa algo novo quando tem capacidade, em vez de empurrar tarefas para quem já está ocupado.",
      "Para o fluxo não entupir, cada coluna pode ter um limite de WIP. Isso força o time a terminar o que começou antes de pegar mais — reduzindo o tempo de entrega."
    ],
    passos: [
      "Em Tarefas, arraste os cards entre as etapas conforme o trabalho avança.",
      "Se uma etapa atinge o limite de WIP, ela não aceita mais tarefas até alguém concluir uma.",
      "Tarefas paradas há muitos dias ficam marcadas, e cada movimento vai para a Auditoria."
    ],
    liga: [
      "wip",
      "leadcycle",
      "throughput",
      "dod"
    ],
    tela: {
      rotulo: "Abrir Tarefas",
      rota: "tarefas"
    }
  },
  {
    id: "scrum",
    titulo: "Scrum",
    tom: "green",
    resumo: "Framework ágil que organiza o trabalho em Sprints com meta, papéis, cerimônias e artefatos.",
    noApp: "Casa Projetos: Sprint atual, Backlog, Fluxo de entrega e Rastreabilidade.",
    texto: [
      "Scrum organiza o trabalho em Sprints — ciclos fixos (1 a 4 semanas) com uma meta. Tem três papéis: Product Owner (cuida do backlog e das prioridades), Scrum Master (facilita o processo) e o Time (constrói).",
      "Os artefatos são o Product Backlog (tudo que pode ser feito), o Sprint Backlog (o que entra na sprint) e o Incremento (o que fica pronto). As cerimônias dão o ritmo: Planning, Daily, Review e Retrospective."
    ],
    passos: [
      "Priorize o Product Backlog na aba Backlog.",
      "Crie uma Sprint com meta e período e puxe itens até a capacidade (velocity).",
      "Acompanhe pelo Sprint Atual (burndown) e feche entregando um incremento — que vira Release."
    ],
    liga: [
      "sprint",
      "backlog",
      "cerimonias",
      "velocity"
    ],
    tela: {
      rotulo: "Abrir Sprints",
      rota: "sprints"
    }
  },
  {
    id: "backlog",
    titulo: "Product Backlog",
    tom: "gold",
    resumo: "Lista única e priorizada de tudo que pode ser feito. O topo vira trabalho primeiro.",
    noApp: "Tela Backlog — priorizada por impacto/esforço e MoSCoW, alimentada pelos chamados.",
    texto: [
      "O Product Backlog é a lista única e priorizada de tudo que o produto pode receber: novas funcionalidades, bugs, melhorias e dívidas técnicas. O topo é o mais importante e é o próximo a virar trabalho.",
      "No AstraBytes o backlog é priorizado por MoSCoW (Must/Should/Could/Won't) somado ao score Impacto ÷ Esforço. Ele também é alimentado pelos chamados de suporte, ligando a voz do cliente ao que o time constrói."
    ],
    passos: [
      "Abra o Backlog, na casa Projetos.",
      "Crie itens (ou importe chamados abertos) e defina impacto, esforço e MoSCoW — o score e a ordem saem automáticos.",
      "Promova um item: ele vira um cartão no Kanban, já com sprint e story points."
    ],
    liga: [
      "prioriz",
      "sprint",
      "kanban",
      "scrum"
    ],
    tela: {
      rotulo: "Abrir Backlog",
      rota: "backlog"
    }
  },
  {
    id: "sprint",
    titulo: "Sprint",
    tom: "green",
    resumo: "Ciclo fixo de trabalho com uma meta; entrega um incremento pronto ao fim.",
    noApp: "Telas Sprints e Sprint atual.",
    texto: [
      "Uma Sprint é um ciclo fixo de trabalho com uma meta clara. No começo (Planning) o time escolhe itens do backlog que cabem na sua capacidade; ao fim, entrega um incremento pronto e reflete sobre o processo (Retrospective).",
      "O tamanho da sprint é constante (ex.: 2 semanas), o que cria ritmo e previsibilidade. Comparar o planejado com o entregue, sprint após sprint, revela a velocity do time."
    ],
    passos: [
      "Crie a sprint com nome, meta, período e (opcional) release alvo.",
      "Vincule tarefas do Kanban à sprint (campo Sprint da tarefa).",
      "Acompanhe no Sprint Atual: comprometido, concluído, restante e burndown."
    ],
    liga: [
      "scrum",
      "velocity",
      "burndown",
      "backlog"
    ],
    tela: {
      rotulo: "Abrir Sprint Atual",
      rota: "sprint-atual"
    }
  },
  {
    id: "points",
    titulo: "Story Points",
    tom: "purple",
    resumo: "Estimativa relativa de esforço/complexidade — não é hora do relógio.",
    noApp: "Campo de pontos da tarefa (em \"Campos de engenharia\").",
    texto: [
      "Story Points são uma estimativa RELATIVA de esforço/complexidade. O time compara tarefas entre si (esta é o dobro daquela) usando uma escala, comumente Fibonacci (1, 2, 3, 5, 8...).",
      "Estimar em pontos foge da falsa precisão das horas e foca no tamanho relativo, que é mais estável entre pessoas e tarefas diferentes."
    ],
    passos: [
      "Na tarefa, ligue \"Campos de engenharia\" e informe os pontos.",
      "A soma dos pontos da sprint é o 'comprometido'; a soma dos concluídos alimenta a velocity.",
      "No Sprint Atual você vê pontos concluídos / totais e o restante."
    ],
    liga: [
      "velocity",
      "sprint",
      "burndown"
    ],
    tela: {
      rotulo: "Abrir Tarefas",
      rota: "tarefas"
    }
  },
  {
    id: "velocity",
    titulo: "Velocity",
    tom: "blue",
    resumo: "Média de pontos concluídos por sprint — a capacidade histórica do time.",
    noApp: "KPI 'Capacidade sugerida' no Sprint Atual.",
    texto: [
      "Velocity é a média de story points que o time conclui por sprint. É a capacidade histórica — não uma meta a ser espremida. Serve para planejar quanto puxar na próxima sprint de forma realista.",
      "Ela só faz sentido com o tempo: algumas sprints fecham mais, outras menos; a média suaviza isso. Comparar velocity entre times diferentes não faz sentido (pontos são relativos a cada time)."
    ],
    passos: [
      "Conclua sprints normalmente — o app calcula a média dos pontos concluídos.",
      "No Sprint Atual, o KPI 'Capacidade sugerida' mostra essa velocity média.",
      "Use esse número como teto ao escolher itens do backlog no planejamento."
    ],
    liga: [
      "points",
      "sprint",
      "burndown"
    ],
    tela: {
      rotulo: "Abrir Sprint Atual",
      rota: "sprint-atual"
    }
  },
  {
    id: "wip",
    titulo: "WIP — trabalho em andamento",
    tom: "coral",
    resumo: "Quantidade em progresso ao mesmo tempo; limitar acelera a entrega.",
    noApp: "Limite de WIP por etapa no quadro de Tarefas.",
    texto: [
      "WIP (Work In Progress) é quanta coisa está em andamento ao mesmo tempo. Contraintuitivamente, quanto mais tarefas abertas em paralelo, mais devagar tudo termina — troca de contexto, dependências e retrabalho aumentam.",
      "Limitar o WIP por coluna força o time a terminar antes de começar. É o coração do Kanban: menos início, mais conclusão, entregas mais rápidas e previsíveis."
    ],
    passos: [
      "Em Tarefas, defina quantas tarefas cabem em cada etapa (o limite de WIP) nas opções da etapa.",
      "Ao mover uma tarefa para uma etapa cheia, o app avisa que ela está no limite.",
      "Acompanhe o WIP atual e a idade média dele na aba Fluxo."
    ],
    liga: [
      "kanban",
      "leadcycle",
      "throughput"
    ],
    tela: {
      rotulo: "Abrir Tarefas",
      rota: "tarefas"
    }
  },
  {
    id: "leadcycle",
    titulo: "Lead time / Cycle time",
    tom: "teal",
    resumo: "Lead = criação até a entrega. Cycle = início do trabalho até a entrega.",
    noApp: "KPI 'Lead time médio' em Fluxo de entrega.",
    texto: [
      "Lead time mede o tempo da CRIAÇÃO do item até a entrega (a espera total). Cycle time mede do INÍCIO efetivo do trabalho até a entrega (o tempo do time trabalhando). Lead inclui o tempo parado na fila; cycle, não.",
      "Times previsíveis têm esses tempos baixos e estáveis. Se o lead time cresce, geralmente há WIP demais ou gargalo numa coluna — é sinal para agir."
    ],
    passos: [
      "Cada criação e movimento de cartão é registrado no histórico do Kanban.",
      "A aba Fluxo calcula o 'Lead time médio' (criação → conclusão) a partir desse histórico.",
      "O envelhecimento do WIP mostra onde os cartões estão parando."
    ],
    liga: [
      "throughput",
      "wip",
      "kanban"
    ],
    tela: {
      rotulo: "Abrir Fluxo",
      rota: "fluxo-entrega"
    }
  },
  {
    id: "throughput",
    titulo: "Throughput",
    tom: "green",
    resumo: "Quantidade de itens entregues por período — a vazão real do time.",
    noApp: "Gráfico 'Throughput semanal' em Fluxo de entrega.",
    texto: [
      "Throughput é quantos itens o time ENTREGA por período (ex.: por semana). Enquanto a velocity fala em pontos por sprint, o throughput fala em itens por semana no fluxo contínuo.",
      "Acompanhar o throughput ao longo do tempo mostra tendência e estabilidade — e ajuda a prever quanto o time entrega, sem depender de estimativas."
    ],
    passos: [
      "Sempre que um cartão chega a uma coluna 'Concluído', ele conta no throughput.",
      "A aba Fluxo mostra o gráfico de throughput das últimas 8 semanas.",
      "Compare com o WIP e o lead time para entender a saúde do fluxo."
    ],
    liga: [
      "leadcycle",
      "wip",
      "velocity"
    ],
    tela: {
      rotulo: "Abrir Fluxo",
      rota: "fluxo-entrega"
    }
  },
  {
    id: "burndown",
    titulo: "Burndown",
    tom: "blue",
    resumo: "Gráfico do trabalho restante ao longo da sprint: linha ideal x real.",
    noApp: "Gráfico na tela Sprint atual.",
    texto: [
      "O burndown mostra, dia a dia, quanto trabalho ainda FALTA na sprint. A linha ideal desce reta do total até zero; a real mostra o que de fato foi concluído. A distância entre elas diz se a sprint está adiantada ou atrasada.",
      "No AstraBytes o burndown é reconstruído a partir da data em que cada cartão entrou em 'Concluído', então já funciona com os dados que você tem, sem anotação manual."
    ],
    passos: [
      "Defina início e fim na sprint e vincule cartões com story points.",
      "No Sprint Atual, o gráfico desenha a linha ideal e a real automaticamente.",
      "Linha real acima da ideal = falta ritmo; abaixo = adiantado."
    ],
    liga: [
      "sprint",
      "velocity",
      "points"
    ],
    tela: {
      rotulo: "Abrir Sprint Atual",
      rota: "sprint-atual"
    }
  },
  {
    id: "prioriz",
    titulo: "Priorização (MoSCoW / Impacto x Esforço)",
    tom: "gold",
    resumo: "Decidir o que fazer primeiro: MoSCoW + score impacto ÷ esforço.",
    noApp: "Campos do item de Backlog (nota calculada sozinha).",
    texto: [
      "Priorizar é decidir o que fazer PRIMEIRO. MoSCoW classifica cada item em Must (essencial), Should (importante), Could (desejável) e Won't (agora não). É simples e alinha expectativas.",
      "O score Impacto ÷ Esforço complementa: alto impacto e baixo esforço rende mais valor por unidade de trabalho — vai primeiro. Juntos, MoSCoW e o score ordenam o backlog de forma objetiva."
    ],
    passos: [
      "No item de Backlog, escolha o MoSCoW e dê notas de Impacto e Esforço (1 a 5).",
      "O app calcula o score (impacto/esforço) e ordena: Must primeiro, depois por score.",
      "Os itens do topo são os próximos a virar tarefa na sprint."
    ],
    liga: [
      "backlog",
      "sprint",
      "scrum"
    ],
    tela: {
      rotulo: "Abrir Backlog",
      rota: "backlog"
    }
  },
  {
    id: "roadmap",
    titulo: "Roadmap",
    tom: "purple",
    resumo: "Visão de médio e longo prazo do produto, organizada por versões.",
    noApp: "Tela Roadmap (as versões vêm das Releases).",
    texto: [
      "O Roadmap é a visão estratégica de médio e longo prazo, organizada por versões. Responde 'para onde vamos': próximas versões, recursos planejados, correções críticas e módulos futuros.",
      "Diferente do backlog (detalhado e de curto prazo), o roadmap é estratégico. No AstraBytes as versões do roadmap vêm das Releases, mantendo plano e entrega alinhados."
    ],
    passos: [
      "Na tela Roadmap, cadastre recursos, correções e módulos, cada um com sua versão alvo.",
      "As colunas de versão derivam das Releases (progresso calculado das tarefas).",
      "Veja a ligação plano → execução → entrega na aba Rastreabilidade."
    ],
    liga: [
      "release",
      "backlog",
      "sprint"
    ],
    tela: {
      rotulo: "Abrir Roadmap",
      rota: "roadmap"
    }
  },
  {
    id: "release",
    titulo: "Release & Changelog",
    tom: "green",
    resumo: "Versão entregue; o changelog lista o que mudou (features e correções).",
    noApp: "Tela Releases.",
    texto: [
      "Uma Release é uma versão do produto entregue (ex.: v1.2.0). O changelog é a lista do que mudou — normalmente separado em novas funcionalidades e correções.",
      "No AstraBytes o changelog é AUTOMÁTICO: as tarefas concluídas ligadas àquela versão viram o changelog, separadas por features e bugs. A entrega documenta a si mesma."
    ],
    passos: [
      "Crie a release (versão, nome, ambiente, status) na tela Releases.",
      "Vincule cartões do Kanban à versão (campo Release da tarefa).",
      "O changelog e a rastreabilidade se montam sozinhos a partir desses cartões."
    ],
    liga: [
      "roadmap",
      "sprint",
      "dod"
    ],
    tela: {
      rotulo: "Abrir Releases",
      rota: "releases"
    }
  },
  {
    id: "dod",
    titulo: "Definition of Done",
    tom: "gray",
    resumo: "O combinado do time sobre o que significa 'pronto'.",
    noApp: "Etapas de conclusão do quadro de Tarefas.",
    texto: [
      "Definition of Done (Definição de Pronto) é o combinado do time sobre o que significa 'terminado': por exemplo, código revisado, testado, documentado e em produção. Sem DoD, 'pronto' vira opinião.",
      "Ter uma DoD clara evita retrabalho e surpresas: um cartão só entra em 'Concluído' quando cumpre todos os critérios acordados."
    ],
    passos: [
      "Combine com o time os critérios de 'pronto'.",
      "No Kanban, as colunas de 'Concluído' representam itens que passaram na DoD.",
      "Só o que está realmente pronto conta no burndown, throughput e changelog."
    ],
    liga: [
      "kanban",
      "cerimonias",
      "release"
    ],
    tela: {
      rotulo: "Abrir Tarefas",
      rota: "tarefas"
    }
  },
  {
    id: "cerimonias",
    titulo: "Cerimônias do Scrum",
    tom: "blue",
    resumo: "Planning, Daily, Review e Retrospective — o ritmo da sprint.",
    noApp: "Agenda — modelos de Daily, Planejamento e Retrospectiva.",
    texto: [
      "As cerimônias dão ritmo à sprint. Planning: o time planeja o que fará e por quê. Daily: alinhamento diário curto (o que fiz, o que farei, impedimentos). Review: mostra o incremento aos interessados. Retrospective: o time melhora o próprio processo.",
      "Elas não são burocracia: cada uma tem um propósito claro — planejar, sincronizar, inspecionar o produto e adaptar o processo."
    ],
    passos: [
      "Use os templates de reunião (Daily, Planejamento, Retrospectiva) na Agenda.",
      "Ligue a Daily ao acompanhamento do Sprint Atual (burndown).",
      "Registre decisões e melhorias para a próxima sprint."
    ],
    liga: [
      "scrum",
      "sprint",
      "burndown"
    ],
    tela: {
      rotulo: "Abrir Agenda",
      rota: "agenda"
    }
  }
];

export const PASSOS = [
  {
    n: 1,
    titulo: "Chega um pedido ou ideia",
    resumo: "Um cliente abre um chamado, ou surge um bug/ideia interna. É a matéria-prima do trabalho.",
    texto: [
      "Tudo começa com uma demanda: um cliente abre um chamado no Suporte (WhatsApp ou e-mail), ou alguém do time registra um bug/ideia. Essa é a matéria-prima do trabalho de produto.",
      "O importante aqui é CAPTURAR, não perder a demanda. Ela ainda não é uma tarefa: é uma entrada que será avaliada e priorizada antes de virar trabalho."
    ],
    dicas: [
      "Registre com um título claro e o contexto do cliente.",
      "Nem toda demanda vira tarefa na hora — ela passa pelo backlog primeiro.",
      "Chamados recorrentes indicam um problema de produto, não só de atendimento."
    ],
    metodo: "No Scrumban, a captura alimenta o Product Backlog. Evita-se pular direto para o quadro, o que geraria trabalho sem priorização.",
    tela: {
      rotulo: "Abrir Chamados",
      rota: "chamados"
    }
  },
  {
    n: 2,
    titulo: "Vira item no Backlog",
    resumo: "Registre no backlog e priorize por impacto x esforço e MoSCoW. Dá para importar chamados abertos.",
    texto: [
      "A demanda é registrada no Product Backlog e priorizada. Você define impacto, esforço e a classificação MoSCoW; o app calcula um score e ordena a lista automaticamente.",
      "Também dá para importar chamados abertos direto para o backlog, ligando a voz do cliente ao planejamento."
    ],
    dicas: [
      "Priorize por valor: alto impacto e baixo esforço vão para o topo.",
      "Use MoSCoW para alinhar expectativas (Must vs Could).",
      "Reavalie o backlog com frequência — prioridades mudam."
    ],
    metodo: "O backlog é o artefato central do Scrum. O Kanban entra depois, quando o item promovido flui pelo quadro.",
    tela: {
      rotulo: "Abrir Backlog",
      rota: "backlog"
    }
  },
  {
    n: 3,
    titulo: "Planejamento da Sprint",
    resumo: "Crie a sprint com meta e período; puxe itens do topo do backlog até a capacidade (velocity).",
    texto: [
      "No planejamento, o time cria a sprint (meta + período) e puxa os itens do topo do backlog que cabem na capacidade — a velocity média das sprints anteriores.",
      "A meta da sprint dá foco: tudo que entra deve ajudar a alcançá-la."
    ],
    dicas: [
      "Não puxe mais pontos do que a velocity histórica.",
      "Uma meta clara vale mais que muitos itens soltos.",
      "Deixe folga para imprevistos e correções."
    ],
    metodo: "É a cadência do Scrum. Combinada com o limite de WIP do Kanban, evita sobrecarregar o time.",
    tela: {
      rotulo: "Abrir Sprints",
      rota: "sprints"
    }
  },
  {
    n: 4,
    titulo: "Item vira tarefa no Kanban",
    resumo: "Ao promover um item do backlog, ele nasce como cartão em 'A Fazer', já com sprint e story points.",
    texto: [
      "Ao PROMOVER um item do backlog, ele nasce como cartão na coluna 'A Fazer', já com sprint e story points. A partir daqui ele é trabalho visível no quadro.",
      "Uma tarefa tem responsável, prazo, projeto, cliente e etiquetas — o que não existe dá para cadastrar na hora, no próprio campo."
    ],
    dicas: [
      "Quebre itens grandes em cartões menores (fluem melhor).",
      "Preencha os story points para alimentar o burndown e a velocity.",
      "Vincule o cartão à sprint e, se aplicável, à release."
    ],
    metodo: "É a ponte Scrum → Kanban: o item planejado vira fluxo visual no quadro.",
    tela: {
      rotulo: "Abrir Tarefas",
      rota: "tarefas"
    }
  },
  {
    n: 5,
    titulo: "O time executa puxando o trabalho",
    resumo: "Mova A Fazer -> Fazendo -> Concluído respeitando o limite de WIP. Cada movimento fica registrado.",
    texto: [
      "O time move os cartões A Fazer → Fazendo → Concluído. A regra de ouro do Kanban é PUXAR: só comece algo novo quando tiver capacidade, respeitando o limite de WIP da coluna.",
      "Cada movimento é registrado (auditoria e histórico), o que alimenta as métricas de fluxo."
    ],
    dicas: [
      "Terminar vale mais que começar: reduza o WIP.",
      "Se uma coluna vive cheia, ela é o gargalo — foque nela.",
      "Tarefas paradas há muitos dias pedem atenção."
    ],
    metodo: "É o coração do Kanban (WIP + pull). O burndown do Scrum acompanha o quanto ainda falta.",
    tela: {
      rotulo: "Abrir Tarefas",
      rota: "tarefas"
    }
  },
  {
    n: 6,
    titulo: "Acompanhe a sprint",
    resumo: "No Sprint Atual veja o burndown; na aba Fluxo veja throughput, WIP e lead time.",
    texto: [
      "Durante a sprint, use o Sprint Atual para ver o burndown (quanto falta vs o ideal) e a aba Fluxo para throughput, WIP e lead time.",
      "Esses números mostram, sem achismo, se a sprint vai fechar e onde o fluxo trava."
    ],
    dicas: [
      "Burndown acima da linha ideal = falta ritmo; aja cedo.",
      "Lead time subindo costuma ser WIP demais.",
      "Use a Daily para reagir a esses sinais."
    ],
    metodo: "É a inspeção e adaptação do Scrum, apoiada nas métricas de fluxo do Kanban.",
    tela: {
      rotulo: "Abrir Sprint Atual",
      rota: "sprint-atual"
    }
  },
  {
    n: 7,
    titulo: "A entrega vira Release",
    resumo: "Tarefas concluídas ligadas a uma versão montam o changelog automático (features x correções).",
    texto: [
      "As tarefas concluídas ligadas a uma versão montam automaticamente o changelog da release, separado em features e correções.",
      "A release marca o incremento entregue — o resultado concreto da sprint."
    ],
    dicas: [
      "Vincule os cartões à versão para o changelog sair pronto.",
      "Só conte como entregue o que passou na Definition of Done.",
      "Uma release pode reunir o trabalho de mais de uma sprint."
    ],
    metodo: "É o Incremento do Scrum, documentado automaticamente pelo app.",
    tela: {
      rotulo: "Abrir Releases",
      rota: "releases"
    }
  },
  {
    n: 8,
    titulo: "Rastreabilidade ponta a ponta",
    resumo: "Veja a cadeia Roadmap -> Sprint -> Release: do planejado ao entregue, tudo ligado.",
    texto: [
      "Na Rastreabilidade você vê a cadeia Roadmap → Sprint → Release por versão: o que foi planejado, quais sprints contribuíram e quais cartões foram entregues.",
      "É a visão que liga estratégia (roadmap) à execução (kanban/sprint) e à entrega (release)."
    ],
    dicas: [
      "Use para prestar contas do que saiu em cada versão.",
      "Itens de roadmap sem cartões indicam plano ainda não iniciado.",
      "Ligue a sprint a uma release alvo para reforçar a cadeia."
    ],
    metodo: "Fecha o ciclo do produto: uma visão de ponta a ponta do plano à entrega.",
    tela: {
      rotulo: "Abrir Rastreabilidade",
      rota: "rastreabilidade"
    }
  }
];

export const GUIA_TELAS = [
  {
    titulo: "Tarefas (quadro Kanban)",
    resumo: "Quadro visual de tarefas por coluna, com limite de WIP, aging, filtros e múltiplos responsáveis.",
    texto: [
      "Quadro visual onde as tarefas fluem por colunas até a conclusão. É onde o trabalho do dia a dia acontece e onde o time enxerga tudo que está em andamento."
    ],
    comoUsar: [
      "Arraste cartões entre colunas conforme avançam.",
      "Crie tarefas pelo botão do rodapé.",
      "Ajuste o nome e o limite de WIP de cada etapa nas opções dela."
    ],
    metodo: "Kanban puro: fluxo visual, pull e limite de WIP. Também mostra story points e sprint, integrando com o Scrum.",
    rota: "tarefas"
  },
  {
    titulo: "Sprints",
    resumo: "Reúne Sprint Atual, Fluxo, Backlog, Rastreabilidade, Sprints e Templates.",
    texto: [
      "É o centro do Scrum no app. Reúne, em abas, tudo que organiza as entregas por ciclo, do planejamento ao acompanhamento."
    ],
    comoUsar: [
      "Sprint Atual: veja burndown, comprometido e restante.",
      "Backlog: priorize e promova itens.",
      "Fluxo: throughput, WIP e lead time. Rastreabilidade: a cadeia por versão."
    ],
    metodo: "Scrum (sprints, backlog, velocity, burndown) somado às métricas de fluxo do Kanban — ou seja, Scrumban.",
    rota: "sprints"
  },
  {
    titulo: "Roadmap",
    resumo: "Planejamento por versão: próximas versões, recursos, correções e módulos futuros.",
    texto: [
      "Visão estratégica por versão: para onde o produto vai no médio e longo prazo. Diferente do backlog (curto prazo e detalhado), o roadmap é de direção."
    ],
    comoUsar: [
      "Cadastre recursos, correções e módulos com a versão alvo.",
      "As colunas de versão vêm das Releases.",
      "Abra um item para editar ou apagar."
    ],
    metodo: "Planejamento de produto — alimenta e é alimentado por Sprints e Releases.",
    rota: "roadmap"
  },
  {
    titulo: "Releases",
    resumo: "Versões do produto com changelog automático a partir das tarefas concluídas.",
    texto: [
      "As versões entregues do produto, cada uma com seu changelog gerado automaticamente das tarefas concluídas ligadas àquela versão."
    ],
    comoUsar: [
      "Crie a release (versão, nome, ambiente, status).",
      "Vincule cartões do Kanban à versão.",
      "O changelog se monta sozinho, em features x correções."
    ],
    metodo: "É o Incremento do Scrum e a base da Rastreabilidade.",
    rota: "releases"
  },
  {
    titulo: "Projetos",
    resumo: "Projetos com progresso calculado das tarefas do Kanban vinculadas.",
    texto: [
      "Agrupa o trabalho numa visão de entrega maior. O progresso não é digitado: é calculado das tarefas do Kanban vinculadas ao projeto."
    ],
    comoUsar: [
      "Crie o projeto e vincule tarefas a ele.",
      "O progresso e a contagem são derivados do quadro.",
      "Abra o projeto para ver suas tarefas e a coluna atual de cada uma."
    ],
    metodo: "Agrega o fluxo do Kanban numa unidade de entrega gerenciável.",
    rota: "projetos"
  },
  {
    titulo: "Suporte & Chamados",
    resumo: "Atendimento (WhatsApp/e-mail) e fila de chamados; um chamado pode virar tarefa ou backlog.",
    texto: [
      "O atendimento ao cliente e a fila de chamados. É a porta de entrada das demandas que podem virar trabalho de produto."
    ],
    comoUsar: [
      "Responda no chat do chamado.",
      "Converta um chamado em tarefa (→ Kanban) ou em item de backlog.",
      "Acompanhe status e SLA."
    ],
    metodo: "É a entrada do fluxo: transforma a demanda do cliente em trabalho priorizável.",
    rota: "chamados"
  },
  {
    titulo: "Financeiro",
    resumo: "Caixa, lançamentos, contas a pagar/receber, contas bancárias e conciliação (OFX).",
    texto: [
      "A gestão financeira da empresa: fluxo de caixa, contas a pagar e receber, contas bancárias e conciliação por extrato OFX."
    ],
    comoUsar: [
      "Lance receitas/despesas e dê baixa nos títulos.",
      "Cadastre contas bancárias e categorias.",
      "Importe o extrato OFX para conciliar."
    ],
    metodo: "Fora do fluxo ágil, mas essencial à operação — sustenta o time que entrega o produto.",
    rota: "visao-financeira"
  },
  {
    titulo: "Relatórios",
    resumo: "Relatórios por período e setor, incluindo métricas de engenharia.",
    texto: [
      "Consolida indicadores por período e setor, com exportação. Inclui a aba Entregas com as métricas do produto."
    ],
    comoUsar: [
      "Escolha o período e o setor.",
      "Exporte em planilha (CSV).",
      "Veja a aba Entregas para throughput, WIP e velocity."
    ],
    metodo: "Consolida os indicadores — inclusive os ágeis — para decisão e prestação de contas.",
    rota: "relatorios"
  },
  {
    titulo: "Metas / OKRs",
    resumo: "Objetivos da empresa e seus resultados-chave.",
    texto: [
      "Os objetivos da empresa e seus resultados-chave (OKRs). Dão a direção estratégica que deve orientar o que o time prioriza."
    ],
    comoUsar: [
      "Cadastre objetivos e resultados-chave.",
      "Acompanhe o progresso de cada KR.",
      "Use as metas para orientar a priorização do backlog."
    ],
    metodo: "Dá o 'porquê' estratégico que conecta as metas ao backlog e às sprints.",
    rota: "metas"
  }
];
