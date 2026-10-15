/* =========================================================
   REGISTRO CANÔNICO DE COMPONENTES — NEO CLASSIC
   =========================================================

   Esta é a porta de entrada única da biblioteca. Uma tela importa
   daqui e de mais lugar nenhum:

     import { NcPanel, NcButton, NcDock } from '../neo';

   REGRA DE OURO (CLAUDE.md, seção 4):
   um arquivo em `telas/` decide O QUE aparece.
   COMO aparece vem de `neo/`.
   Nenhuma medida, sombra, raio ou cor é escrita dentro de uma tela.

   Se um componente não está listado abaixo, ele não existe. Antes
   de criar um novo, procure aqui — a duplicação é o que quebra o
   reconhecimento visual do sistema.
   ========================================================= */

/* Moldura: cabeçalho, relógio e formatadores */
export { NeoTopBar, NeoClock, brl, brlCurto } from './NeoShell.jsx';

/* Marca */
export { default as RainByteMark } from './RainByteMark.jsx';
export { default as MarcaApp, NOME_APP } from './MarcaApp.jsx';

/* Palco de cards, dock e cards de canal */
export {
  MenuStage,
  NcCasasPainel,
  NcDock,
  MenuDock,
  SLOTS_POR_PAGINA,
  DOCK_MENU,
  DOCK_VOLTAR,
  useQuickAccessContext,
} from './MenuScreen.jsx';
export { MenuCard, MenuCardEmpty, default as MenuCardDefault } from './MenuCard.jsx';

/* Peças das telas de trabalho */
export {
  NcStage,
  NcScreenTitle,
  NcPanel,
  NcSplit,
  NcTabs,
  NcSearch,
  NcInput,
  NcSelect,
  NcButton,
  NcChip,
  NcTag,
  NcMetric,
  NcMetrics,
  NcRow,
  NcList,
  NcAvatar,
  NcAvatars,
  NcProgress,
  NcEmpty,
  NcSection,
  NcKv,
  NcModal,
  NcSpacer,
} from './NcWork.jsx';

/* Peças complementares e de vitrine */
export { NcNote, NcVitrine, NcCodigo, NcRegras, configuracaoDaTela } from './NcExtras.jsx';

/* Comunicados da plataforma (Fonte 24) — as três superfícies e a
   função que decide qual delas está liberada. */
export {
  NcCapsula,
  NcComunicadoModal,
  NcAcaoObrigatoria,
  recomendarIntensidade,
  useDispensa,
  NIVEL_ICONE,
} from './NcComunicado.jsx';

/* Conversa: grupos, estados de entrega e nota interna (Fonte 16) */
export {
  NcGrupoMensagens,
  NcStatusMensagem,
  NcDivisorNaoLidas,
  ESTADOS_MENSAGEM,
  agrupar,
} from './NcConversa.jsx';

/* Aparência: tema resolvido e cor de destaque (Fontes 36 e 37) */
export {
  NcAppearanceProvider, useAparencia, useAparenciaOpcional,
  NcAmostraTema, NcAmostraCor, NcAmostrasFamilia,
} from './aparencia.jsx';
export { NcTituloProvider, useTitulo } from './titulo.jsx';
export {
  FAMILIAS, VERSAO_MANIFESTO, resolverDestaque, tokensCss, gerarFamilia,
  contraste, conteudoSobre, normalizarHex, familiaMaisProxima, FUNDO_DO_TEMA,
} from './destaques.js';

/* Composição responsiva e PWA (Fonte 38) */
export { NcComposicaoProvider, useComposicao, useMedidaDoShell, useCamadaVoltar } from './composicao.jsx';
export {
  NcMoldura, NcMobileHeader, NcMobileNav, NcMobileAcao, NcListaCard,
  NcGradeModulos, FAIXAS, useComposicaoCompacta,
} from './NcMobile.jsx';

/* Quadro (kanban) no celular: uma etapa por vez, mover sem arrastar (Fonte 18 §53) */
export { NcQuadroMovel, NcCartaoMovel, NcMoverPara } from './NcQuadroMovel.jsx';

/* Gestão do trabalho: fluxo, prazo e capacidade (Fonte 49) */
export {
  NcColunaFluxo, NcItemTrabalho, NcCapacidade, progressoPorEntregas,
} from './NcTrabalho.jsx';

/* Idioma, fuso, moeda e unidades (Fonte 45) */
export {
  PERFIL_PADRAO, IDIOMAS, FUSOS, MOEDAS, TAXONOMIA_TEMPORAL,
  dinheiro, formatarDinheiro, converterParaLeitura,
  formatarInstante, formatarDataCivil, plural, formatarNumero, ordenar,
} from './local.js';

/* Densidade, altura útil e virtualização (Fonte 18) */
export {
  NcDensidade,
  NcVirtual,
  useAlturaUtil,
  useVitals,
  capacidadeDaGrade,
} from './NcDensidade.jsx';

/* Folhas de estilo — importadas uma única vez, na ordem correta:
   tokens → moldura → card → telas de trabalho → vitrine. */
import './tokens.css';
import './temas.css';
import './chrome.css';
import './menu-card.css';
import './work.css';
import './guia.css';
import './app.css';

/* Gráficos SVG (Fonte 25) */
export {
  NcLinha, NcBarras, NcRosca, NcBullet, NcFunil, NcEmpilhadas, NcArea, NcLegenda, TOM_GRAFICO,
} from './NcChart.jsx';

/* Linha do tempo (Cronograma) */
export { NcCronograma } from './NcCronograma.jsx';

/* Tabela, ações em massa e paginação (Fonte 29) */
export { NcTabela, NcAcoesEmMassa, NcPaginacao } from './NcTable.jsx';

export { NcEscala, ESCALAS, rotuloEscala } from './escala.jsx';
