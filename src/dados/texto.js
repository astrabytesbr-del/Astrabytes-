/* Concordância de número em texto de interface.
   "2 tarefa(s) atrasada(s)" obriga a pessoa a ler duas frases ao
   mesmo tempo. A tela escreve o número e escolhe a forma certa:

     `${n} ${qtd(n, 'tarefa atrasada', 'tarefas atrasadas')}`

   Só português (o app é pt-BR); para outros idiomas existe
   `plural()` em src/neo/local.js. */
export const qtd = (n, um, varios) => (Math.abs(Number(n)) === 1 ? um : varios);
