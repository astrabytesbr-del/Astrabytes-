/* Modelos de reunião e recorrência — os presets do RainByte
   (MEETING_TEMPLATES / RECUR_OPTS). São configuração da tela,
   não registros: escolher um só preenche o formulário. */

export const RECORRENCIAS = [
  { value: 'nao', label: 'Não se repete', passo: null },
  { value: 'diaria', label: 'Todo dia', passo: { dias: 1 } },
  { value: 'semanal', label: 'Toda semana', passo: { dias: 7 } },
  { value: 'quinzenal', label: 'A cada 15 dias', passo: { dias: 14 } },
  { value: 'mensal', label: 'Todo mês', passo: { meses: 1 } },
];

export const rotuloRecorrencia = (v) => RECORRENCIAS.find((r) => r.value === v)?.label || 'Não se repete';

/** Quantas ocorrências uma reunião recorrente gera de uma vez (o original gerava 8). */
export const OCORRENCIAS = 8;

export const MODELOS = [
  { value: 'daily', label: 'Daily', inicio: '09:00', fim: '09:15', recorrencia: 'diaria', online: true, pauta: ['Status do dia', 'Bloqueios', 'Prioridades'] },
  { value: 'planejamento', label: 'Planejamento semanal', inicio: '10:00', fim: '11:00', recorrencia: 'semanal', online: true, pauta: ['Revisão da semana', 'Metas da próxima semana', 'Riscos'] },
  { value: 'retro', label: 'Retrospectiva', inicio: '16:00', fim: '17:00', recorrencia: 'quinzenal', online: true, pauta: ['O que foi bem', 'O que melhorar', 'Ações'] },
  { value: 'umaum', label: 'Conversa 1:1', inicio: '14:00', fim: '14:30', recorrencia: 'semanal', online: true, pauta: ['Como você está', 'Feedback', 'Desenvolvimento'] },
  { value: 'cliente', label: 'Reunião com cliente', inicio: '15:00', fim: '16:00', recorrencia: 'nao', online: true, pauta: ['Apresentação', 'Dúvidas', 'Próximos passos'] },
  { value: 'resultados', label: 'Resultados do mês', inicio: '09:00', fim: '10:30', recorrencia: 'mensal', online: false, pauta: ['Resultados do mês', 'Indicadores', 'Plano do próximo mês'] },
];
