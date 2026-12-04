# Vencimentos mensais no Modo Vendas

Na simulação de R$ 6.919,00, a troca do primeiro vencimento para 01/01/2027 atualiza os 16 vencimentos seguintes e mantém as 17 parcelas de R$ 407,00. A Revisão mostra a mesma sequência até 01/05/2028.

| Tela | Desktop | Celular |
| --- | --- | --- |
| Pagamento | [Antes, fornecido na solicitação](antes-pagamento.jpg) · [Depois](desktop-pagamento.png) | [Depois](mobile-pagamento.png) |
| Revisão | [17 vencimentos](desktop-revisao.png) | [17 vencimentos](mobile-revisao.png) |

As capturas novas usam os componentes reais do checkout em Chromium, com viewport desktop de 1440 × 1000 e viewport móvel de 390 × 844. A sessão, o lote e o preço vieram de uma preparação local do Mapa Comercial com rede externa bloqueada. O roteiro abriu Vendas e Finalizar venda, conferiu foco e rolagem em uma única área, voltou da Revisão e verificou o bloqueio por conflito de datas. A validação do payload e do reenvio usou uma mutação simulada. Nenhum pedido, boleto ou cadastro foi gravado.
