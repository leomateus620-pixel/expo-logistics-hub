# Entrada e Mapa Comercial das presidências · Fenasoja 2028

Validação de 4 de dezembro de 2026 no projeto Fenasoja Log. A entrada por senha oferece o módulo operacional e a Dashboard da comissão. No portal, Dashboard e Mapa Comercial usam o mesmo componente de cartão de Agenda e Comissões. O botão Dashboard abre o painel dentro do Mapa Comercial. Fechar ou localizar um espaço conserva a cena e os controles do mapa.

## Percurso das quatro comissões

As imagens mostram o build de produção local em Chromium, com sessões de teste e respostas de inventário mascaradas. Os preços exibidos nas imagens são fictícios. A validação de permissões e do inventário ocorreu separadamente no banco do projeto, pelo conector Lovable.

| Comissão e atribuição | Total de espaços na edição | Desktop · 1.430 × 930 | Celular · 390 × 844 | Localização verificada |
|---|---:|---|---|---|
| Indústria, Comércio e Serviços · ativa | 1.307 | [Dashboard](industria-comercio-servicos-desktop-dashboard.jpg) | [Dashboard](industria-comercio-servicos-mobile-dashboard.jpg) | [Módulo 01 dentro do Pavilhão 13](industria-comercio-servicos-desktop-interior.jpg) |
| Exporural · ativa | 108 | [Dashboard](exporural-desktop-dashboard.jpg) | [Dashboard](exporural-mobile-dashboard.jpg) | [Quadras rurais no parque](exporural-desktop-mapa.jpg) |
| Espaço do Automóvel · ativa | 52 | [Dashboard](espaco-automovel-desktop-dashboard.jpg) | [Dashboard](espaco-automovel-mobile-dashboard.jpg) | [Quadras automotivas no parque](espaco-automovel-mobile-mapa.jpg) |
| Gastronomia · ativa | 30 | [Dashboard](gastronomia-desktop-dashboard.jpg) | [Dashboard](gastronomia-mobile-dashboard.jpg) | [Estruturas da Gastronomia no parque](gastronomia-mobile-mapa.jpg) |

O navegador percorreu login, boas-vindas, portal, dashboard, ficha e localização para os quatro perfis nas duas larguras. A árvore da cena permaneceu montada nos oito percursos. Em ICS, os cartões dos oito pavilhões abriram seus recortes e listas. A ação de localizar o módulo selecionado abriu o interior do Pavilhão 13. Na Gastronomia, a ficha do ponto 1 do Balão abriu pela relação ponto–estrutura. Inserir uma busca depois da revogação simulada fechou a consulta. O link direto da dashboard com sessão abriu o recorte correto. A abertura sem sessão encaminhou à tela de login no navegador integrado.

## Revisão visual

- No celular, o fundo opaco do pop-up permite ler o título, as duas opções e a ação de continuar sobre a contagem regressiva. A Gastronomia usa o emblema do próprio módulo. Um pequeno gráfico distingue a entrada da dashboard. [Boas-vindas da Gastronomia](gastronomia-mobile-entrada.jpg)
- O cartão da dashboard ocupa toda a largura no celular e tem ação, título e ícone como os demais módulos. O cartão padrão do mapa aparece em seguida. [Portal no celular](gastronomia-mobile-portal.jpg)
- No desktop, os cartões da dashboard e do mapa ficam lado a lado. O nome de ICS pode quebrar linha e o foco de teclado é visível nas escolhas do pop-up. [Boas-vindas de ICS](industria-comercio-servicos-desktop-entrada.jpg) · [Portal no desktop](industria-comercio-servicos-desktop-portal.jpg)
- A planta apresenta construções, vias e demais referências físicas. Situação, busca, ficha e preço individual são fornecidos pelo inventário autorizado. Os indicadores mantêm a mesma definição de total de espaços nas quatro comissões. Na Gastronomia, a área das estruturas fica identificada como área cartográfica. [Critérios dos indicadores e conciliação por comissão](../dashboard-presidencias-2028/README.md)

## Banco e autorização

A migração versionada foi aplicada pelo Lovable e sincronizada em main no commit 7e9ae317. As quatro atribuições existentes continuaram ativas. A permissão de mapa integral que ICS já tinha segue disponível. A abertura do portal por uma presidência dispensa a pré-carga do inventário integral. [Migração da planta física](../../../supabase/migrations/20261204063000_president_map_park_context.sql)

| Verificação no ambiente da edição | Resultado |
|---|---|
| Atribuições reais e ficha | Quatro identidades autenticadas, cada uma com seu recorte e preço individual devolvido pela consulta de detalhe. |
| Planta do parque | 115 entidades físicas e dez camadas. A lista de campos inclui a geometria de orientação. O inventário de venda vem de uma consulta separada. |
| Atualização da planta | Resposta inicial de 86.815 bytes. Com a mesma revisão, 82 bytes. A verificação da atribuição antecede ambas as respostas. |
| Outra comissão, organização e perfil | As 12 combinações entre comissões distintas foram recusadas. Organização incorreta, conta sem atribuição e sessão anônima também ficaram sem acesso. |
| Revogação | As quatro atribuições foram revogadas em transações de teste revertidas. A chamada seguinte perdeu acesso. As atribuições reais foram preservadas. |
| Gestão interna | O agregado financeiro foi recusado para os quatro presidentes. Um perfil interno autorizado recebeu resposta do provedor. O fluxo de comissão solicita apenas planta, inventário e ficha pelas consultas de presidência. |

## Verificação do código

Typecheck e build de produção passaram. O Vite manteve o aviso de tamanho dos chunks. Os 76 testes focados de portal, boas-vindas, pré-carga, navegação, projeção, ficha e dashboard interna passaram.

Na suíte completa, 4.663 testes passaram e 82 falharam. Os mesmos 82 testes falharam na cópia limpa da revisão de referência 66bf94a5, que teve 4.659 aprovações. A comparação usou o arquivo e o nome completo de cada teste.
