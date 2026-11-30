# Fechamento do dia no painel da Gastronomia

A rota `/comissoes/gastronomia/dashboard` foi exercitada no Chromium a partir do código desta entrega. O teste de fechamento consultou as gravações da equipe de validação no PostgreSQL local. O primeiro dia contém as entregas e a devolução de vales, a prestação do ponto e a energia. O segundo contém as saídas e o retorno de bebidas. Essa separação permite verificar se o calendário, os gráficos, as listas e o PDF respeitam o período.

## Conferência da apuração

| Gráfico | Tabela no intervalo de 1º a 2 de maio de 2028 | Filtro e destino conferidos |
|---|---|---|
| Fornecedores | Uma empresa opera no ponto | Completude → cadastros a completar |
| Locações | Um ponto contratado na Alameda de validação | Valores comerciais → R$ 789,51 atribuídos ao item da estrutura |
| Locais | Um ponto com âncora da estrutura | Vínculo com operador → ponto vinculado na estrutura |
| Energia | 5,5 kWh medidos | Cobrança em reais → ponto e operador da cobrança de R$ 7,70 |
| Gastos por ponto | R$ 84,40 de crédito bruto, R$ 7,70 de energia e R$ 76,70 a pagar | A pagar → prestação do ponto |
| Consumo | Dez vales entregues, dois devolvidos e oito utilizados | Por dia → 01/05/2028 com oito utilizados |
| Distribuição de bebidas | O Auditório recebeu 36 unidades líquidas de água, com retorno de 12 | Litros → 40 L de chope no mesmo destino |

Em cada um dos sete gráficos, Enter alternou entre gráfico e tabela. O link da linha abriu o menu com o filtro da seleção. Atualizar preservou a rota e Voltar recuperou o filtro do painel. No gráfico de Consumo, o ponteiro revelou as quantidades na barra e o clique selecionou a comissão.

O calendário abriu e fechou por teclado e devolveu o foco ao controle de período. A comparação de 01/05 com 02/05 mostrou os quatro gráficos de movimento em dois cortes. Os três gráficos de cadastro e carteira apresentaram uma única posição comercial com sua fonte. Ao abrir a linha do Auditório no segundo corte, o menu recebeu 02/05 como início e fim. O PDF de 02/05 trouxe 36 un e 40 L. A cobrança de energia de 01/05 apareceu no PDF do intervalo. O PDF dos dois períodos reproduziu também a tabela da comparação.

O PDF gerencial do intervalo tem oito páginas em A4 horizontal. O texto de todas as páginas ficou entre 40 e 802 pontos na horizontal e entre 35 e 580 na vertical, dentro dos 842 × 595 pontos da página. A última página identifica a origem e as unidades da distribuição física. [PDF gerencial sintético](gerencial-fechamento-sintetico.pdf)

## Rastreabilidade das três jornadas

- **Entregar e devolver.** A Gastronomia entregou dez vales, recebeu dois de volta e consultou o lote pelo indicador dos oito utilizados. A lista mostrou dia, autor e quantidades. [Entrega em 1440 px](vales-entrega-1440.jpg)
- **Fechar um ponto.** A ficha levou à energia do ponto. No acerto, oito vales a R$ 10,55 geraram R$ 84,40 de crédito. O indicador de energia abriu a leitura de 5,5 kWh e a cobrança aprovada de R$ 7,70. O saldo do ponto e o PDF da versão fechada registraram R$ 76,70. Voltar retornou ao controle que abriu o detalhe. [Energia deduzida em 1440 px](energia-deduzida-origem-1440.jpg) · [Origem do saldo em 360 px](saldo-origens-360.jpg) · [PDF da versão fechada](acerto-sintetico-fechado-v2.pdf)
- **Distribuir bebidas.** Duas expedições multibebidas e um retorno vinculado à saída original confirmaram no mesmo destino 48 unidades de água expedidas, 12 devolvidas, 36 líquidas e 40 litros líquidos de chope. [Relato e evidências da distribuição](bebidas.md)

## Evidência visual e fontes

As capturas de abertura mostram o painel com a sessão de teste, o período de dois dias e as opções de lançamento. A passagem pelo painel e pelos sete menus foi repetida a 360, 768 e 1440 px. As 24 combinações abriram sem erro de consulta nem rolagem horizontal. [Painel a 1440 × 900](depois-painel-1440.jpg) · [Painel a 360 × 800](depois-painel-360.jpg) · [Larguras verificadas](larguras.json) · [Calendário no celular](painel-calendario-360.jpg)

O card do mapa exibiu a maquete tridimensional do portal com os 32 pontos de alimentação e uma leitura autorizada de 392 entidades físicas da edição. Os 277 lotes e as 21 quadras compõem a cobertura de terreno junto com as 94 estruturas e superfícies do parque. A câmera fixa mostra onde ficam os pontos. O seletor e os marcadores identificam a operação. O link para o Mapa Comercial e a ficha conservaram o UUID selecionado. A Agenda mostrou eventos sintéticos em ordem de horário e os links da unidade e de cada evento. A inspeção conferiu seus endereços de destino. O servidor local de revisão renderiza as prévias dentro do painel. [Mapa em 1440 px](mapa-aereo-1440.jpg) · [Agenda em 1440 px](agenda-1440.jpg) · [Mapa em 360 px](mapa-aereo-360.jpg) · [Agenda em 360 px](agenda-360.jpg)

Uma segunda janela de teste exibiu duas faixas de três dias, três comissões com nomes longos, três pontos e três destinos com água, refrigerante e chope. As respostas sintéticas ficaram nessa janela. As quantidades de milhares de vales e os valores monetários desse cenário servem para avaliar leitura, agrupamento e comparação de séries. A 360 × 800, o gráfico mantém os seletores em largura integral e as datas do eixo usam dia e mês. Para registrar o card com os dois períodos por inteiro, a captura preservou a largura de 360 px e ampliou a altura da janela para 1200 px. A apuração e o PDF descritos acima usam as gravações originais de 01/05 e 02/05. [Séries comparadas em 1440 px](painel-series-multiplas-1440.jpg) · [Séries comparadas em 360 px](painel-series-multiplas-360.jpg)

Os roteiros reproduzíveis estão em `scripts/gastronomia-operacao/dashboard-charts-qa.cjs`, `fechamento-browser-qa.cjs` e `finance-origins-qa.cjs`. Eles leem o PostgreSQL de teste no servidor local da porta 4188 após as jornadas de finanças e bebidas. O teste de PDF usa `pdftotext` ou um interpretador Python com `pypdf` indicado por `PDF_PYTHON`. O teste `map-browser-qa.cjs` mede a geometria renderizada no WebGL, o enquadramento, as posições dos pins após redimensionar e a liberação do contexto. O roteiro `scene-comparison-qa.cjs` confronta a maquete com uma instância independente do componente comercial oficial. [Comparação sob a mesma câmera e iluminação](maquete-comercial-e-gastronomia.jpg) · [Medidas de vegetação, terreno, vias e edifícios](maquete-comparacao.json) `GASTRO_MAP_SNAPSHOT` recebe a leitura autorizada dos pontos e `GASTRO_SCENE_SNAPSHOT` recebe as entidades físicas da maquete.
