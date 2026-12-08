# OrcaOne no AstraBytes — margem por plano e uso de recursos

Dois painéis novos, só com números agregados por plano (nenhum assinante
identificado, nada de dado pessoal guardado no AstraBytes).

| Onde | O que mostra |
|---|---|
| OrcaOne → **Receita e pagamentos → Margem por plano** | Receita recebida, custo de WhatsApp, e-mail e infraestrutura, custo por conta e margem de cada plano (30 dias, 90 dias, 12 meses). |
| OrcaOne → **Crescimento → Uso por plano** | % das contas de cada plano que usaram cada recurso e quantos registros criaram, mais os sinais "pouco uso", "base do Grátis" e "diferencial do pago". |
| Relatórios → OrcaOne → Dinheiro → **Margem por plano** | O mesmo, em planilha/PDF. |
| Relatórios → OrcaOne → Uso e atividade → **Uso de recursos por plano** | O mesmo, em planilha/PDF. |

## Passo obrigatório no OrcaOne

As duas leituras dependem de duas funções novas no banco do OrcaOne.
Aplique **`docs/orcaone-sql/20261014000001_astrabytes_economia_e_uso.sql`**
como migração do OrcaOne (copie para `supabase/migrations/` e rode
`supabase db push`, ou cole no SQL Editor). Enquanto não aplicar, as telas
mostram "Essa função ainda não existe no banco do OrcaOne… Aplique
docs/orcaone-sql/…".

- `admin_economia_por_plano(p_dias)` — área **financeiro**.
- `admin_uso_de_recursos(p_dias)` — área **financeiro ou crescimento**.
- Ambas `SECURITY DEFINER` com a guarda de área do OrcaOne, só leitura,
  devolvem só contagens e somas por plano. Testadas num Postgres local
  com tabelas de exemplo (inclusive metadata de e-mail com user_id inválido).

## Como a margem é calculada

- **Receita:** faturas pagas (`saas_invoices`, status `paid`) no período, pelo
  plano gravado na fatura.
- **WhatsApp:** mensagens enviadas/entregues/lidas (falha e "wa.me" não custam).
  Custo = o que o OrcaOne registrou (`cost_cents`) + mensagens sem custo ×
  "custo por mensagem" + mensalidade do provedor rateada pela parte das
  mensagens de cada plano.
- **E-mail:** enviados × "custo por 1.000 e-mails". Só e-mails com dono
  (`metadata.user_id`); os do sistema ficam na linha "Sistema (sem dono)".
- **Infraestrutura:** valor mensal rateado pelo número de contas de cada plano.
- Fixos são proporcionais ao período (90 dias = 3 meses de mensalidade).
- **Custos de referência** (botão na própria aba) ficam no AstraBytes
  (`settings.orcaoneCustos`). Zerados, a tela avisa que só o custo registrado
  pelo OrcaOne está contando.

Plano efetivo da conta: Pro/Premium com assinatura ativa, em teste ou com
pagamento atrasado; o resto conta como Grátis.

## Recursos medidos

Orçamentos, ordens de serviço, agenda, pedidos, estoque, calculadora, recibos,
clientes cadastrados, biblioteca de itens, vitrine/link na bio, promoções da
loja, pedidos de orçamento pela vitrine, WhatsApp e equipe (contas com 2+
pessoas ativas — não depende do período).

## Uso e custo do Resend (OrcaOne → E-mails → Uso e custo)

Mostra a cota do mês do Resend (usados, limite, % e previsão até o fim do mês),
o gasto previsto em US$/R$ e o custo por 1.000 e-mails. Avisa no sino ao passar
de 80% e de 100% (uma vez por mês). No plano Free, passar do limite **para os
envios**; nos pagos, cobra o excedente por 1.000.

- O número vem da função **`admin-resend-uso`** do OrcaOne
  (`supabase/functions/admin-resend-uso`), que lê `GET /usage` do Resend com a chave
  que só existe lá e devolve só contagens. Só admin com área financeiro ou manutenção.
- O preço não vem da API: o plano e a cotação do dólar ficam em
  `settings.orcaoneResend` (botão "Plano e cotação"). Tabela de preços conferida em out/2026
  (`src/telas/orcaone/resendDados.js`).
- "Usar … na Margem por plano" grava o custo real por 1.000 nos custos de referência.
- **Conferência:** Resend × `email_send_log`. A diferença são e-mails que saíram sem
  passar pelo `_shared/enviarEmail.ts` (hoje: admin-send-user-email, scheduled-notifications,
  send-contact-email).

### Passos no OrcaOne

1. `supabase functions deploy admin-resend-uso` (na pasta do OrcaOne, logado na conta dele).
2. Se a `RESEND_API_KEY` for só de envio ("Sending access"), crie no Resend uma chave
   **Full access** e grave como segredo `RESEND_USAGE_API_KEY`. A tela avisa quando falta.
3. Segredo `ALLOWED_ORIGIN` das funções do OrcaOne deve incluir
   `https://painel.astrabytes.com.br` — sem isso o navegador bloqueia as funções de admin
   chamadas do painel publicado (no `localhost` já funciona).
