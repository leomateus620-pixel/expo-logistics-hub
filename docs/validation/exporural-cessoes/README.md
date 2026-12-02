# Exporural · cessões e marcadores

O conector Lovable conferiu o cadastro da edição 2028 e aplicou a migração `20261202050000` pela rotina de cessão de espaços. A conferência utilizou os UUIDs do projeto, dos lotes e das entidades, o segmento e a quadra vigentes. Os quatro lotes estavam disponíveis e sem vínculos comerciais incompatíveis. A operação com três lotes e a operação individual conservam IDs distintos em reexecuções.

| Quadra S | Destinação | Beneficiário | Categoria |
| --- | --- | --- | --- |
| 18, 19 e 20 | Encerramento da Colheita Nacional da Soja | Fenasoja | Cedido · Uso Fenasoja |
| 24 | QG da Exporural | Fenasoja | Cedido · Uso Fenasoja |

| Indicador conferido na Gestão | Antes | Depois |
| --- | ---: | ---: |
| Lotes disponíveis | 482 | 478 |
| Lotes cedidos | 11 | 15 |
| Operações de cessão | 2 | 4 |
| Eventos de cessão por lote | 11 | 15 |
| Pedidos de venda | 248 | 248 |
| Vendidos | 912 | 912 |
| Vendas em aberto | 104 | 104 |

As quatro cessões publicam o marcador de uso da feira. As fichas públicas exibem os campos permitidos pelo escopo. A Gestão mantém as destinações, a consulta do instrumento e o histórico na operação original. A aba **Espaços cedidos** abre pela entrada **Vendas e contratos** da Dashboard Comercial.

## Conferência visual

A camada de status usa a geometria existente do selo de vendido. As marcas de uso da feira e os símbolos das cessões a instituições ficam orientados para a tela. A projeção de profundidade acompanha o piso e preserva a oclusão por edificações. O diâmetro da marca institucional é comum em pixels CSS naquela vista, limitado pelo espaço útil dos lotes visíveis. A projeção compensa a profundidade das duas fileiras na vista inclinada.

As capturas confrontam a versão publicada anterior com o build candidato, usando o mesmo navegador, a mesma geometria e as mesmas poses. O celular foi emulado em 390 × 844 e o desktop em 1280 × 760. A verificação percorreu três distâncias, vistas aérea e inclinada, e as fileiras R29–39, R69–72, S18–20, S24 e S25–26. A comparação inclui um enquadramento simultâneo das quadras R e S.

| Referência | Desktop | Celular |
| --- | --- | --- |
| Palco Semear · R69–72 | [Vista inclinada](desktop-r69.jpg) | [Vista inclinada](celular-r69.jpg) |
| Colheita · S18–20 | [Vista aérea](desktop-s18.jpg) | [Vista aérea](celular-s18.jpg) |
| Emater Ascar · S25–26 | [Vista inclinada](desktop-s25.jpg) | [Vista inclinada](celular-s25.jpg) |

A ficha foi aberta com clique e toque sobre S18 e R35. S18 apresentou o selo azul de uso da feira e R35 manteve a empresa autorizada na ficha. O carregamento da cena e os gestos usaram somente as leituras públicas da publicação. A leitura em massa de marcas saiu do mapa. A matriz de escopos, o roteiro de revogação e a comparação original de desempenho do Parque Completo encontram-se no [registro da publicação](../public-park/README.md).

Para reverter a interface, publique pelo Lovable a revisão anterior do frontend. Os vínculos de cessão e seus eventos de auditoria permanecem no cadastro. Qualquer alteração posterior de destinação deve passar pela Gestão.

## Visibilidade no zoom distante

O piso comercial usa um deslocamento de profundidade proporcional à inclinação da superfície. A marca da Fenasoja e o símbolo de cessão institucional usam o mesmo fator do piso, com uma diferença de duas unidades de profundidade para o desenho ficar completo. A geometria das edificações continua participando da oclusão.

No link dedicado, somente a sinalização dos lotes autorizados conserva seu material de cor e profundidade. O entorno decorativo recebe o perfil cinza. O roteiro de navegador confere os dois tipos de cessão e o contexto cinza na mesma cena.

Com Chrome e Playwright disponíveis, execute `node scripts/public-park/cession-depth.cjs`. O ensaio lê os pixels do WebGL em duas resoluções, três distâncias e duas inclinações. Compara o desenho da marca no lote com a referência integral e verifica que uma edificação opaca cobre a marca. `PLAYWRIGHT_MODULE` aceita o caminho de uma instalação existente.
