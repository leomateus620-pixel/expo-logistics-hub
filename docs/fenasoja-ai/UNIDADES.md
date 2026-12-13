# Inventário de comissões e assessorias

Gerado por `scripts/fenasoja-ai/catalog.ts`. As letras remetem à [matriz de autorização](MATRIZ.md). Cada frente usa o cadastro ativo da organização e o UUID da unidade. A lista de menus descreve as telas existentes. A matriz distingue as leituras disponíveis da navegação.

| Unidade | Tipo | Nomes de busca | Agenda | Entrada | Capacidade de módulo | Leituras | Exemplo ou limite |
|---|---|---|---|---|---|---|---|
| Acolhimento e Bem Comum | comissao | acolhimento-e-bem-comum, Acolhimento e Bem Comum, acolhimento | /comissoes/acolhimento-e-bem-comum/agenda | Área da unidade | acolhimento_e_bem_comum_access | U | Quais os próximos compromissos de Acolhimento e Bem Comum? |
| Agricultura, Soja e Derivados | comissao | agricultura-soja-e-derivados, Agricultura, Soja e Derivados, Agricultura e Soja, agricultura, soja e derivados | /comissoes/agricultura-soja-e-derivados/agenda | Área da unidade | agricultura_soja_e_derivados_access | U | Quais os próximos compromissos de Agricultura, Soja e Derivados? |
| Arte e Cultura | comissao | arte-e-cultura, Arte e Cultura, arte-cultura, arte e cultura | /comissoes/arte-cultura/agenda | /comissoes/arte-cultura/dashboard | arte_cultura_access | U | Palcos e atrações dependem de fonte operacional. |
| Bilheteria | comissao | bilheteria, Bilheteria | /comissoes/bilheteria/agenda | Área da unidade | bilheteria_access | U | Quais os próximos compromissos de Bilheteria? |
| Credenciamento | comissao | credenciamento, Credenciamento | /comissoes/credenciamento/agenda | Área da unidade | credenciamento_access | U | Quais os próximos compromissos de Credenciamento? |
| Cooperativismo | comissao | cooperativismo, Cooperativismo | /comissoes/cooperativismo/agenda | Área da unidade | cooperativismo_access | U | Quais os próximos compromissos de Cooperativismo? |
| Espaço do Automóvel | comissao | espaco-do-automovel, Espaço do Automóvel, automovel, espaco automovel | /comissoes/espaco-do-automovel/agenda | Área da unidade | espaco_do_automovel_access | U + M (espaco-automovel) | Qual a ocupação do setor? A visão setorial exige escopo próprio. |
| Exporural | comissao | exporural, Exporural, expo rural | /comissoes/exporural/agenda | /comissoes/exporural/mapa-comercial | exporural_access | U + M (exporural) | Qual a ocupação do setor? A visão setorial exige escopo próprio. |
| Gastronomia | comissao | gastronomia, Gastronomia | /comissoes/gastronomia/agenda | /comissoes/gastronomia/dashboard | gastronomia_access | U + M (gastronomia) + G | Quais os pontos de alimentação? E as bebidas? As finanças de cada ponto exigem autorização adicional. |
| Indústria, Comércio e Serviços | comissao | industria-comercio-e-servicos, Indústria, Comércio e Serviços, Indústria e Comércio, industria-comercio-servicos, ics, industria comercio servicos | /comissoes/industria-comercio-servicos/agenda | /comissoes/industria-comercio-servicos/mapa-comercial | industria_comercio_servicos_access | U + M (industria-comercio-servicos) | Qual a ocupação do setor? A visão setorial exige escopo próprio. |
| Infraestrutura e Segurança do Trabalho | comissao | infraestrutura-e-seguranca-do-trabalho, Infraestrutura e Segurança do Trabalho, Infraestrutura, infraestrutura | /comissoes/infraestrutura/agenda | /comissoes/infraestrutura/dashboard | infraestrutura_access | U | Obras e materiais dependem de fonte operacional. |
| Inovação e Tecnologia | comissao | inovacao-e-experiencia, Inovação e Tecnologia, inovacao, inovacao e tecnologia, inovacao-e-tecnologia | /comissoes/inovacao-e-experiencia/agenda | Área da unidade | inovacao_e_experiencia_access | U | Quais os próximos compromissos de Inovação e Tecnologia? |
| Logística, Hotelaria e Turismo | comissao | logistica-hotelaria-e-turismo, Logística, Hotelaria e Turismo, Logística, logistica, logistica hotelaria turismo | /comissoes/logistica/agenda | /comissoes/logistica/dashboard | logistica_access | U + L | Quais os deslocamentos, check-ins e tarefas pendentes? Como está a frota? |
| Mercosul | comissao | mercosul, Mercosul | /comissoes/mercosul/agenda | Área da unidade | mercosul_access | U | Quais os próximos compromissos de Mercosul? |
| Novas Gerações | comissao | novas-geracoes, Novas Gerações | /comissoes/novas-geracoes/agenda | /comissoes/novas-geracoes/dashboard | novas_geracoes_access | U | Escolas e lanches dependem de fonte operacional. |
| Pecuária | comissao | pecuaria, Pecuária | /comissoes/pecuaria/agenda | Área da unidade | pecuaria_access | U | Quais os próximos compromissos de Pecuária? |
| Prevenção e Combate a Incêndio | comissao | prevencao-e-combate-a-incendio, Prevenção e Combate a Incêndio, PPCI, ppci, incendio | /comissoes/prevencao-e-combate-a-incendio/agenda | Área da unidade | prevencao_e_combate_a_incendio_access | U | Quais os próximos compromissos de Prevenção e Combate a Incêndio? |
| Recepção e Eventos | comissao | recepcao-e-cerimonial, Recepção e Eventos, recepcao, cerimonial, recepcao e eventos | /comissoes/recepcao-e-cerimonial/agenda | Área da unidade | recepcao_e_cerimonial_access | U | Quais os próximos compromissos de Recepção e Eventos? |
| Relacionamento e Experiência | comissao | relacionamento-e-experiencia, Relacionamento e Experiência, relacionamento | /comissoes/relacionamento-e-experiencia/agenda | Área da unidade | relacionamento_e_experiencia_access | U | Quais os próximos compromissos de Relacionamento e Experiência? |
| Relações Estratégicas | comissao | relacoes-estrategicas, Relações Estratégicas, relacoes estrategicas | /comissoes/relacoes-estrategicas/agenda | Área da unidade | relacoes_estrategicas_access | U | Quais os próximos compromissos de Relações Estratégicas? |
| Saúde, Bem-Estar e Acessibilidade | comissao | saude-bem-estar-e-acessibilidade, Saúde, Bem-Estar e Acessibilidade, Saúde e Acessibilidade, saude, acessibilidade | /comissoes/saude-bem-estar-e-acessibilidade/agenda | Área da unidade | saude_bem_estar_e_acessibilidade_access | U | Quais os próximos compromissos de Saúde, Bem-Estar e Acessibilidade? |
| Segurança | comissao | seguranca, Segurança | /comissoes/seguranca/agenda | /comissoes/seguranca/dashboard | seguranca_access | U | Escalas e ocorrências dependem de fonte operacional. |
| Serviços | comissao | servicos, Serviços | /comissoes/servicos/agenda | /comissoes/servicos/dashboard | servicos_access | U | Chamados e ocorrências dependem de fonte operacional. |
| Shows | comissao | shows, Shows | /comissoes/shows/agenda | Área da unidade | shows_access | U | Quais os próximos compromissos de Shows? |
| Soja Store | comissao | soja-store, Soja Store, sojastore | /comissoes/soja-store/agenda | Área da unidade | soja_store_access | U + S | Qual a posição de estoque? Não há limite de reposição na fonte. |
| Soy Summit | comissao | soy-summit, Soy Summit, soysummit | /comissoes/soy-summit/agenda | Área da unidade | soy_summit_access | U | Abre a visita do Soy Summit (navegação). |
| Assessoria de Sustentabilidade | assessoria | assessoria-de-sustentabilidade, Assessoria de Sustentabilidade, sustentabilidade | /comissoes/assessoria-de-sustentabilidade/agenda | Área da unidade | assessoria_de_sustentabilidade_access | U | Quais os próximos compromissos de Assessoria de Sustentabilidade? |
| Assessoria de Imprensa | assessoria | assessoria-de-imprensa, Assessoria de Imprensa, imprensa | /comissoes/assessoria-de-imprensa/agenda | Área da unidade | assessoria_de_imprensa_access | U | Quais os próximos compromissos de Assessoria de Imprensa? |
| Assessoria Jurídica | assessoria | assessoria-juridica, Assessoria Jurídica, juridica, juridico | /comissoes/assessoria-juridica/agenda | Área da unidade | assessoria_juridica_access | U | Quais os próximos compromissos de Assessoria Jurídica? |
| Assessoria de Relações Internacionais | assessoria | assessoria-de-relacoes-internacionais, Assessoria de Relações Internacionais, Relações Internacionais, relacoes internacionais | /comissoes/assessoria-de-relacoes-internacionais/agenda | Área da unidade | assessoria_de_relacoes_internacionais_access | U | Quais os próximos compromissos de Assessoria de Relações Internacionais? |
| Assessoria de Protocolo | assessoria | assessoria-de-protocolo, Assessoria de Protocolo, protocolo | /comissoes/assessoria-de-protocolo/agenda | Área da unidade | assessoria_de_protocolo_access | U | Quais os próximos compromissos de Assessoria de Protocolo? |
| Assessoria de Marketing/Comunicação | assessoria | assessoria-de-marketing, Assessoria de Marketing/Comunicação, Marketing/Comunicação, marketing, marketing e comunicacao, marketing comunicacao, assessoria de marketing, assessoria de marketing e comunicacao, assessoria de marketing comunicacao | /comissoes/assessoria-de-marketing/agenda | Área da unidade | assessoria_de_marketing_access | U | Quais os próximos compromissos de Assessoria de Marketing/Comunicação? |
| Assessoria de Sistemas | assessoria | assessoria-de-sistemas, Assessoria de Sistemas, Sistemas, sistemas, assessoria de sistemas, ti, tecnologia da informacao | /comissoes/assessoria-de-sistemas/agenda | Área da unidade | assessoria_de_sistemas_access | U | Quais os próximos compromissos de Assessoria de Sistemas? |

## Cobertura por fonte

- U usa cronograma_unit_agenda, cronograma_unit_metrics, commission_people e commission_responsibles. As 33 unidades oferecem agenda, próximos eventos, vínculos da equipe, indicadores, contagem de documentos e pendências da agenda. O teste discovery-test.mts usa uma conta por unidade e outra para tentar acessar o mesmo recurso.
- As áreas da unidade ficam em /comissoes/{slug}/ com as telas dashboard, agenda, documentos, equipe, tarefas. O plano de tarefas dessas áreas está em preparação. As unidades em estruturação mantêm telas sem fonte operacional.
- L usa transports, guests_safe, events, tasks, vehicles e electric_carts por organização e edição. Mostra horários e estados, sem contatos, placas ou comprovantes. A Agenda institucional e a programação operacional têm destinos diferentes.
- S usa soja_store_access e posições de estoque com stock.view. As telas específicas são produtos, estoque, vendas, caixa, fornecedores, compras, clientes, financeiro, configuracoes, importacoes. Compras, caixa, clientes e administração não entram na consulta.
- M usa o Mapa Comercial, o painel de presidência ou a Dashboard com regras próprias. G usa gastro_context e projeções de catálogo, energia, consumo, fornecedores, gastos e bebidas. Uma permissão de mapa não autoriza a operação.
- O Financeiro Gerencial tem registro de módulo próprio. A edição, as permissões e as fontes ficam na [matriz](MATRIZ.md).

## Módulos e telas

| Módulo | Situação | Entrada | Menus do registro |
|---|---|---|---|
| Logística | active | /comissoes/logistica/dashboard | dashboard, transportes, veiculos, carrinhos-eletricos, hospedes, agenda, agenda-operacional, equipe, checklist, despesas, relatorio |
| Gastronomia | active | /comissoes/gastronomia/dashboard | dashboard, fornecedores, locacoes, locais, energia, gastos-por-ponto, consumo, distribuicao-bebidas, mapa-comercial |
| Infraestrutura | structuring | /comissoes/infraestrutura/dashboard | dashboard, obras, materiais, demandas, equipes, fornecedores, avanco-fisico, anexos, relatorios |
| Serviços | structuring | /comissoes/servicos/dashboard | dashboard, chamados, demandas, equipes, status, ocorrencias, relatorios |
| Arte e Cultura | structuring | /comissoes/arte-cultura/dashboard | dashboard, atracoes, artistas, palcos, agenda, demandas-tecnicas, contratos, relatorios |
| Novas Gerações | structuring | /comissoes/novas-geracoes/dashboard | dashboard, escolas, participantes, atividades, lanches, agenda, relatorios |
| Segurança | structuring | /comissoes/seguranca/dashboard | dashboard, escalas, ocorrencias, pontos-criticos, equipes, relatorios |
| Financeiro Gerencial | restricted | /comissoes/financeiro-gerencial/dashboard | dashboard, receitas-projetadas, receitas-confirmadas, despesas-previstas, despesas-realizadas, orcamento-comissoes, patrocinios, simulacoes, relatorios |
| Exporural | active | /comissoes/exporural/mapa-comercial | mapa-comercial |
| Indústria, Comércio e Serviços | active | /comissoes/industria-comercio-servicos/mapa-comercial | mapa-comercial |
| Espaço do Automóvel | active | /comissoes/espaco-automovel/mapa-comercial | mapa-comercial |

Limpeza está aposentada. O CCPF é um conselho do seletor institucional, sem cartão próprio no Portal. A Agenda da unidade tem rota própria inclusive nos módulos de mapa.
