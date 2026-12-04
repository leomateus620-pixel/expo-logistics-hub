# Dashboard Comercial das presidências · Fenasoja 2028

Conferência de 4 de dezembro de 2026 no projeto Fenasoja Log. As consultas de cadastro, os testes de autorização, a ativação das atribuições e as migrações passaram pelo conector Lovable do projeto. Os identificadores abaixo estão mascarados. As capturas usam perfis de teste, a distribuição do inventário conferido e preços individuais fictícios. Nenhuma credencial pessoal foi usada para navegar.

## Atribuições e inventário

| Comissão | Conta confirmada | Atribuição | Total de espaços | Disponíveis | Em andamento | Vendidos | Cedidos | Base comercial |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Indústria, Comércio e Serviços | 6dde1d… | Ativa | 1.307 | 324 | 85 | 898 | 0 | 1.307 |
| Exporural | b43145… | Ativa | 108 | 51 | 9 | 38 | 10 | 98 |
| Espaço do Automóvel | 308e4b… | Ativa | 52 | 32 | 12 | 8 | 0 | 52 |
| Gastronomia | 742319… | Ativa | 30 | 21 | 1 | 8 | 0 | 30 |

Cada atribuição foi conciliada com um único responsável principal ativo na comissão oficial, a pessoa institucional, a conta confirmada, a organização e o projeto da edição. O servidor revalida esses vínculos a cada chamada. Na sucessão, a administração pode revogar pelo projeto e segmento com `app_private.president_map_revoke` e atribuir ao sucessor verificado com `app_private.president_map_assign`. O histórico de concessões permanece na tabela privada.

| Comissão | Área oficial total | Comercializável | Vendida | Em andamento |
|---|---:|---:|---:|---:|
| ICS | 25.153,81 m² | 25.153,81 m² | 12.112,98 m² | 1.931,44 m² |
| Exporural | 46.126,64 m² | 41.580,81 m² | 15.762,55 m² | 3.821,31 m² |
| Automóvel | 10.176,60 m² | 10.176,60 m² | 1.531,82 m² | 2.299,64 m² |

- **ICS.** A união por UUID soma 105 lotes externos e 1.202 módulos. Os pavilhões 1, 3, 5, 7, 8, 12, 13 e 14 têm respectivamente 189, 214, 81, 57, 114, 257, 104 e 186 módulos. A descendência persistida inclui 139 módulos sem segmento próprio. A diferença para os 117 externos da referência visual corresponde a 12 lotes nas quadras Q e V sem vínculo persistido de segmento no lote ou na quadra. A atribuição atual os exclui.
- **Exporural.** As quadras R e S têm dez espaços cedidos que somam 4.545,83 m². Os 47 espaços vendidos ou em andamento representam 48,0% dos 98 comercializáveis e 47,1% da área comercializável.
- **Automóvel.** O cadastro confirma as quadras U, P, T e O. Vinte dos 52 espaços estão vendidos ou em andamento, ou 38,5% por quantidade.
- **Gastronomia.** O total de espaços corresponde a 29 pontos e um pacote comercial vigente, distribuídos em 13 estruturas. Três componentes do pacote sem venda histórica individual ficam fora da contagem. A área cartográfica das 13 estruturas soma 18.528,21 m². A união geométrica dá o mesmo valor. A medição usa a calibração vigente e o polígono de cada estrutura uma única vez. Os 30 espaços não têm metragem comercial individual cadastrada. Quatro pontos têm coordenadas individuais de marcador. Os demais usam a geometria da unidade ou sua estrutura de referência.

## Acesso e projeção de dados

O vínculo concede leitura através das RPCs de presidência. `map.view` permite consulta integral do mapa e `map.analytics.view` participa da autorização da dashboard interna. Nenhuma dessas capabilities foi concedida para ativar as presidências. A conta de ICS já possuía leitura integral por outra atribuição.

| Verificação | Resultado observado |
|---|---|
| Quatro identidades com atribuição | Cada uma recebeu o próprio recorte e consultou ficha com preço individual de tabela. A ficha de outro recorte foi recusada. |
| Conta com acesso a Exporural, sem atribuição de presidência | A capability de entrada no módulo devolveu uma lista de presidências vazia. O inventário direto de Exporural respondeu com `42501 PRESIDENT_MAP_FORBIDDEN`. |
| Link direto sem sessão | A aplicação encaminhou o link da dashboard para a tela “Entrar no Fenasoja Gestão”. |
| Consulta financeira | As quatro identidades receberam recusa ao consultar o agregado de vendas. A conta interna autorizada recebeu resposta do provedor financeiro. |
| Revogação | A revogação temporária de cada vínculo, em transação revertida, retirou o recorte e o acesso ao inventário. A busca da interface revalida a autorização. |
| Sessão e cache | Chaves distintas por usuário, organização, projeto e comissão. Troca de usuário e revogação desmontam a seleção e as consultas. A ficha é individual, não persistida e vinculada à revisão. |
| Atualização | A revisão igual retorna apenas a assinatura e duas coleções nulas. Uma alteração de situação devolve o recorte atualizado. Alterações de teste foram revertidas. |
| Área, preço e histórico | As áreas ausentes ficam pendentes. A ficha lê a tabela por lote. Um espaço cedido exige a permissão interna de vendas ou contratos para consultar o preço original. |

A resposta de inventário contém apenas a revisão, os espaços e seus contextos cartográficos. A ficha contém identificação, estado, metragem e dois preços de tabela. As RPCs de presidência não oferecem exportação ou escrita. O fluxo de consulta não solicita compradores, contratos, pagamentos, subtotais financeiros ou dados do provedor de gestão. A conferência do banco usou o papel autenticado e a identidade das contas em transações de teste. As restrições de integridade do cadastro impediram a edição de uma geometria travada, a remoção da âncora do pacote e a atribuição de m² fictícios ao ponto de alimentação.

## Revisão visual e navegação

| Comissão | Desktop · 1.440 × 960 | Celular · 390 × 844 |
|---|---|---|
| ICS | [Resumo e oito pavilhões](02-ics-desktop.jpg) | [Módulo localizado dentro do Pavilhão 13](07-ics-mobile.jpg) |
| Exporural | [Distribuição e planta por área oficial](06-exporural-desktop.jpg) | [Cards, cessões e evolução](05-exporural-mobile.jpg) |
| Automóvel | [Total, andamento e quadras](01-auto-desktop.jpg) | [Ficha individual com preços de teste](08-auto-mobile.jpg) |
| Gastronomia | [Cards e marcadores](03-gastronomia-desktop.jpg) · [Planta do parque](09-parque-gastronomia.jpg) | [Seleção de estrutura na maquete](04-gastronomia-mobile.jpg) |

- A revisão com Product Design partiu das quatro referências fornecidas. O rótulo **Total de espaços** se repete nas quatro telas. Os desenhos dos cards usam os contornos do próprio recorte. A cor de cada contorno indica a proporção daquela situação na quadra, no pavilhão ou na estrutura. O percentual combinado aparece em **Evolução comercial**, acompanhado das parcelas vendida e em andamento. O controle de informação explica o denominador. As metragens vendida e em andamento têm precedência visual sobre o total oficial e o comercializável.
- A maquete da Gastronomia foi enquadrada pela câmera ortográfica do módulo usando a cartografia de referência do repositório. A imagem de fundo contém a implantação do parque. Os marcadores interativos, as fichas e os estados comerciais vêm do recorte autorizado. A tela reutiliza o emblema da Gastronomia e a face de marcador do Mapa Comercial.
- O navegador confirmou a abertura dos oito pavilhões, a busca por número, zoom, enquadramento, troca entre mapa e dashboard e localização do módulo 02 dentro do Pavilhão 13. No celular, fechar a ficha do lote 08 devolveu a busca “08” e a quadra U. A seleção da estrutura Restaurante mostrou as duas unidades correspondentes. A avaliação de hierarquia, navegação, feedback, contraste, toque e foco seguiu a lista pública da Apple Design Skill. [Checklist utilizado](https://github.com/KanishkRanjan/apple-design-skill/blob/main/references/review-checklist.md)
- O border-beam foi experimentado em uma seleção isolada no navegador. O arquivo distribuído pelo pacote 1.4.1 pesa 99.219 bytes, ou 14.289 bytes com gzip. O realce entregue usa CSS por 480 ms e mantém o contorno estático com movimento reduzido. [Referência do Libraries.dev](https://github.com/Jakubantalik/Libraries.dev/blob/main/skills/libraries-dev/references/01-border-beam.md)

## Verificação do repositório

O Lovable aplicou e sincronizou as migrações `20261204050000`, `20261204051500` e `20261204053000` no projeto Fenasoja Log. Os commits correspondentes são `f7774e24`, `0c64f764` e `47a21e7b`. A última conferência da resposta autenticada de Gastronomia retornou 30 unidades, 13 estruturas, quatro posições próprias e 18.528,21 m² de área das estruturas.

O typecheck e o build de produção passaram. O Vite sinalizou chunks acima de 500 kB. A suíte focada executou 67 testes de presidência, portal, integração, cards, distribuição e dashboard interna. As falhas da suíte completa foram comparadas pelo nome de cada teste com uma cópia limpa da revisão anterior à implementação.

Na suíte completa, 4.658 testes passaram e 82 falharam. Os mesmos 82 testes falharam na cópia limpa do commit `2638b761`, que registrou 4.648 aprovações. O frontend acrescentou dez casos e todos passaram.
