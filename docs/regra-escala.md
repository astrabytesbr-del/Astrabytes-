# Regra: tamanho do texto e dos componentes (escala da interface)

## Onde a regra vem do Neo Classic
O Neo Classic não tinha um controle de aumentar e diminuir. Ele tinha só as exigências que o controle precisa cumprir:
- **Fonte 31, §49 (ampliação de texto):** suportar texto a 200% sem cortar, sobrepor, esconder ação nem quebrar campo, e sem exigir que a pessoa refaça a preferência a cada sessão.
- **Fonte 31, §50 e §51 (zoom e reflow):** com zoom, o conteúdo reflui e rola numa direção só.
- **Fonte 31, §104 (preferências do sistema):** uma preferência interna pode complementar a do sistema, nunca ignorá-la.
- **Fonte 31, §105:** nunca bloquear o zoom por gesto.
- **Fonte 18 (capacidade é altura útil):** a moldura decide pela área útil, não pelo aparelho.
- **RainByte original:** tinha o `FontControl` (A− / A+, de 85% a 140%, guardado no navegador), que mudava só a fonte da raiz.

## A regra deste projeto
1. **Uma preferência só, `escala`.** Ela muda o texto e os componentes juntos: botão, campo, card, dock e cabeçalho. Não existe "só a fonte", porque letra maior em botão do mesmo tamanho corta o rótulo.
2. **Passos fixos:** 80, 90, 100, 110, 125, 150, 175 e 200%. Não há valor livre.
3. **Quem aplica é o provider de aparência, uma vez, na raiz:** `--nc-escala` mais `zoom` no `<html>`.
   - Assim vale também para modais, folhas e avisos.
   - Nenhuma tela muda `font-size` para isso, usa `transform: scale()` ou mexe em `zoom`.
4. **É reflow, não lupa.** A composição mede o espaço útil dividido pela escala.
   - Ampliado, se a moldura de mesa não cabe (menos de 680 px úteis de altura ou de 1100 px de largura), o app passa para a composição de tablet ou celular em vez de cortar.
5. **Área mínima de 320 × 480 px.** Se o aparelho não comporta o passo escolhido, o app aplica o maior que cabe e mostra isso: "aplicado 110% — é o que cabe nesta tela".
6. **É da pessoa neste aparelho.** Fica guardada no navegador (`rbneo_escala`), não no cadastro, porque 125% no notebook não é 125% na TV.
7. **Soma com o zoom do navegador e o texto ampliado do sistema.** Não os substitui.
8. **CSS novo de tamanho de caixa:** usar `calc(NNvw / var(--nc-escala))` em vez de `100vw`, `100vh` ou `NNvw` direto. Sem isso, a caixa estoura quando a escala passa de 100%.

## Como a pessoa usa
- **Configurações → Aparência → "Tamanho do texto e dos componentes":** botões Diminuir, Aumentar e 100% (componente `NcEscala`).
- **Atalhos:**
  - Ctrl+Alt+= aumenta;
  - Ctrl+Alt+− diminui;
  - Ctrl+Alt+0 volta a 100%.
  - Ctrl+= sozinho continua sendo o zoom do navegador.
- **"Voltar ao padrão" da Aparência:** também volta a escala para 100%.

## Arquivos
- `src/neo/escala.jsx`: regra, passos, cálculo do que cabe e o controle `NcEscala`.
- `src/neo/aparencia.jsx`: estado, persistência, aplicação na raiz e atalhos.
- `src/neo/composicao.jsx`: mede o espaço útil considerando a escala.
- `src/neo/tokens.css`: `--nc-escala`, `zoom` na raiz e moldura compensada.
- `src/neo/*.css`: caixas em vw/vh divididas pela escala.
