# Colheita e Gastronomia

O comparativo visual usa a base `09fa5ae5` e a implementação integrada à `main` do PR #278 (`ee46e809`). As imagens contêm exclusivamente registros de validação. O navegador executou as páginas, os componentes e as consultas do projeto em loopback.

## Cronograma de Eventos

A conclusão usa a RPC existente com a versão do registro. O card informa “Salvando conclusão…” durante a escrita. Depois da confirmação, o histórico e a contagem usam o evento persistido. O card de origem tem até 900 ms para sair da linha do tempo. Com movimento reduzido, a remoção é imediata. A confirmação oferece acesso ao histórico.

[Comparação no desktop e no celular](colheita.jpg) · [Conflito de gravação](estados.jpg)

- Chrome a 1440 px e WebKit a 390 px. No PostgreSQL 17 local, o papel autenticado passou pela permissão da Agenda e por `cronograma_save_event` da migração institucional. O adaptador local transportou as respostas entre o navegador e o banco.
- Um conflito real de versão manteve a ficha aberta, os dados originais e o estado planejado no banco. Na tentativa seguinte, um clique duplo despachou uma única gravação. A contagem e o histórico estavam disponíveis antes do fim da transição.
- O histórico abriu durante a transição e apresentou o evento após recarga. Uma segunda escrita autorizada reabriu o evento durante a saída. Ao voltar, o card estava interativo, com a contagem atualizada. O WebKit também percorreu o fluxo com movimento reduzido.

## Gastronomia

[Antes e depois do painel](painel.jpg) · [Antes e depois da ficha do ponto](ficha-do-ponto.jpg) · [Pendências e apuração parcial](estados.jpg)

- Os quatro atalhos abriram seus formulários reais com o dia selecionado. Dia, Intervalo e Edição atualizaram o período. Cinco aliases mantiveram parâmetros, histórico e destino. No WebKit móvel, o menu abriu Relatórios diretamente.
- A busca abriu a ficha por teclado. O acesso à operação levou ponto e operador juntos. Voltar à ficha e à lista recuperou o texto da busca e o foco. O cenário com dois operadores reproduziu duas posições separadas e impediu a gravação para um vínculo incompatível. O guard real foi exercitado também com acesso revogado.
- O banco local executou as migrações financeiras da Gastronomia. Os cenários distinguiram período vazio, tarifa ausente, dois vales sem origem identificada, dia sem leitura, período parcialmente apurado e isenção aprovada de R$ 0,00. Uma falha de consulta apresentou nova tentativa no próprio bloco.
- A entrega, a devolução, o recebimento, a energia, a conciliação, a conferência e o fechamento produziram o mesmo demonstrativo de versão 2 e o PDF em ambas as interfaces. As seções de conciliação, acerto por ponto/operador e saldos do relatório gerencial tiveram linhas e valores idênticos para 01/05/2028.

| Apuração do cenário | Antes | Depois |
| --- | ---: | ---: |
| Vales entregues menos devolvidos | 10 − 2 = 8 | 10 − 2 = 8 |
| Crédito por oito vales de R$ 10,55 | R$ 84,40 | R$ 84,40 |
| Consumo medido | 5,5 kWh | 5,5 kWh |
| Energia deduzida a R$ 1,40/kWh | R$ 7,70 | R$ 7,70 |
| Saldo apurado | R$ 76,70 | R$ 76,70 |

## Checks locais

Build de produção e checagem de tipos aprovados. Passaram 30 testes focados de Colheita, cadastro, energia, vales, bebidas, origem dos valores, mapa e permissões. Na suíte completa, a base do PR apresentou 4623 aprovações e 86 falhas. A candidata apresentou 4627 aprovações e 84 falhas, todas já presentes na base. Os dois testes do detalhe do evento que falhavam antes passaram com o contexto de consulta necessário.
