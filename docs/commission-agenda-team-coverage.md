# Cobertura da Agenda e da Equipe

Levantamento anterior à implementação a partir de `officialCommissionCatalog.ts`, `commissionRegistry.ts` e `App.tsx`, na main `31c20a13`. O diretório autenticado do domínio listava as 37 equipes abaixo na organização Fenasoja. As rotas na tabela têm prefixo `/comissoes/`.

- **M** · Sessão e organização, mais `ModuleAccessGuard` (função administrativa, capability do módulo ou vínculo institucional ativo quando aplicável).
- **G** · Sessão e organização, mais o contexto autorizado de Gastronomia. A rota de Agenda usa o mesmo guard da operação.
- **E** · Sessão, organização e unidade ativa no diretório. Gestão e contato dependem de `team_manageable_commission_ids`, com revalidação a cada operação. A regra vigente aceita a administração ativa ou um vínculo responsável ativo com conta na própria unidade.
- Os aliases resolvem para a identidade canônica. Um alias textual do catálogo não equivale a um segundo módulo ou a uma nova rota operacional.
- `logistica/agenda-operacional` e a antiga `/agenda` mantêm seus caminhos operacionais. `logistica/agenda` é a Agenda institucional. A Equipe de Logística também preserva a aba Escalas e operação.
- O Espaço do Automóvel tem um painel no slug institucional `espaco-do-automovel`, além do portal comercial restrito `espaco-automovel`. Ambos resolvem para a mesma equipe. Exporural e Indústria, Comércio e Serviços mantêm os painéis do Mapa Comercial.
- CCPF é conselho e permanece fora da Equipe. Fotografia permanece inativa e Limpeza, aposentada. Financeiro Gerencial exige o acesso financeiro próprio e não ganha Agenda ou resumo; a Equipe só existe para unidades ativas registradas.
- A Agenda Fenasoja (`/cronograma-eventos`) e a Agenda Restaurante e Arena mantêm suas rotas, permissões e componentes.

| Unidade e slug canônico | Tipo | Módulo | Agenda | Painel com resumo da Agenda | Equipe | Acesso Agenda / Equipe | Aliases relevantes |
|---|---|---|---|---|---|---|---|
| Acolhimento e Bem Comum · `acolhimento-e-bem-comum` | Comissão | Derivado | `acolhimento-e-bem-comum/agenda` | `acolhimento-e-bem-comum/dashboard` | `acolhimento-e-bem-comum/equipe` | M / E | acolhimento |
| Agricultura, Soja e Derivados · `agricultura-soja-e-derivados` | Comissão | Derivado | `agricultura-soja-e-derivados/agenda` | `agricultura-soja-e-derivados/dashboard` | `agricultura-soja-e-derivados/equipe` | M / E | agricultura; soja e derivados |
| Arte e Cultura · `arte-e-cultura` | Comissão | Registrado | `arte-cultura/agenda` | Painel legado · sem resumo | `arte-e-cultura/equipe` | M / E | arte-cultura; arte e cultura |
| Bilheteria · `bilheteria` | Comissão | Derivado | `bilheteria/agenda` | `bilheteria/dashboard` | `bilheteria/equipe` | M / E | — |
| Credenciamento · `credenciamento` | Comissão | Derivado | `credenciamento/agenda` | `credenciamento/dashboard` | `credenciamento/equipe` | M / E | — |
| Cooperativismo · `cooperativismo` | Comissão | Derivado | `cooperativismo/agenda` | `cooperativismo/dashboard` | `cooperativismo/equipe` | M / E | — |
| Espaço do Automóvel · `espaco-do-automovel` | Comissão | Derivado + portal de mapa | `espaco-do-automovel/agenda` | `espaco-do-automovel/dashboard` | `espaco-do-automovel/equipe` | M / E | espaco-automovel; automovel; espaco automovel |
| Exporural · `exporural` | Comissão | Especializado | `exporural/agenda` | Operacional · sem resumo | `exporural/equipe` | M / E | expo rural |
| Gastronomia · `gastronomia` | Comissão | Especializado | `gastronomia/agenda` | Operacional · sem resumo | `gastronomia/equipe` | G / E | — |
| Indústria, Comércio e Serviços · `industria-comercio-e-servicos` | Comissão | Especializado | `industria-comercio-servicos/agenda` | Operacional · sem resumo | `industria-comercio-e-servicos/equipe` | M / E | industria-comercio-servicos; ics; industria comercio servicos |
| Infraestrutura e Segurança do Trabalho · `infraestrutura-e-seguranca-do-trabalho` | Comissão | Registrado | `infraestrutura/agenda` | Painel legado · sem resumo | `infraestrutura-e-seguranca-do-trabalho/equipe` | M / E | infraestrutura |
| Inovação e Tecnologia · `inovacao-e-experiencia` | Comissão | Derivado | `inovacao-e-experiencia/agenda` | `inovacao-e-experiencia/dashboard` | `inovacao-e-experiencia/equipe` | M / E | inovacao; inovacao e tecnologia; inovacao-e-tecnologia |
| Logística, Hotelaria e Turismo · `logistica-hotelaria-e-turismo` | Comissão | Especializado | `logistica/agenda` | Operacional · sem resumo | `logistica-hotelaria-e-turismo/equipe` | M / E | logistica; logistica hotelaria turismo |
| Mercosul · `mercosul` | Comissão | Derivado | `mercosul/agenda` | `mercosul/dashboard` | `mercosul/equipe` | M / E | — |
| Novas Gerações · `novas-geracoes` | Comissão | Registrado | `novas-geracoes/agenda` | Painel legado · sem resumo | `novas-geracoes/equipe` | M / E | — |
| Pecuária · `pecuaria` | Comissão | Derivado | `pecuaria/agenda` | `pecuaria/dashboard` | `pecuaria/equipe` | M / E | — |
| Prevenção e Combate a Incêndio · `prevencao-e-combate-a-incendio` | Comissão | Derivado | `prevencao-e-combate-a-incendio/agenda` | `prevencao-e-combate-a-incendio/dashboard` | `prevencao-e-combate-a-incendio/equipe` | M / E | ppci; incendio |
| Recepção e Eventos · `recepcao-e-cerimonial` | Comissão | Derivado | `recepcao-e-cerimonial/agenda` | `recepcao-e-cerimonial/dashboard` | `recepcao-e-cerimonial/equipe` | M / E | recepcao; cerimonial; recepcao e eventos |
| Relacionamento e Experiência · `relacionamento-e-experiencia` | Comissão | Derivado | `relacionamento-e-experiencia/agenda` | `relacionamento-e-experiencia/dashboard` | `relacionamento-e-experiencia/equipe` | M / E | relacionamento |
| Relações Estratégicas · `relacoes-estrategicas` | Comissão | Derivado | `relacoes-estrategicas/agenda` | `relacoes-estrategicas/dashboard` | `relacoes-estrategicas/equipe` | M / E | relacoes estrategicas |
| Saúde, Bem-Estar e Acessibilidade · `saude-bem-estar-e-acessibilidade` | Comissão | Derivado | `saude-bem-estar-e-acessibilidade/agenda` | `saude-bem-estar-e-acessibilidade/dashboard` | `saude-bem-estar-e-acessibilidade/equipe` | M / E | saude; acessibilidade |
| Segurança · `seguranca` | Comissão | Registrado | `seguranca/agenda` | Painel legado · sem resumo | `seguranca/equipe` | M / E | — |
| Serviços · `servicos` | Comissão | Registrado | `servicos/agenda` | Painel legado · sem resumo | `servicos/equipe` | M / E | — |
| Shows · `shows` | Comissão | Derivado | `shows/agenda` | `shows/dashboard` | `shows/equipe` | M / E | — |
| Soja Store · `soja-store` | Comissão | Derivado + especialização | `soja-store/agenda` | `soja-store/dashboard` + operação da loja | `soja-store/equipe` | M / E | sojastore |
| Soy Summit · `soy-summit` | Comissão | Derivado + visita 3D | `soy-summit/agenda` | `soy-summit/dashboard` | `soy-summit/equipe` | M / E | soysummit |
| Assessoria de Sustentabilidade · `assessoria-de-sustentabilidade` | Assessoria | Derivado | `assessoria-de-sustentabilidade/agenda` | `assessoria-de-sustentabilidade/dashboard` | `assessoria-de-sustentabilidade/equipe` | M / E | sustentabilidade |
| Assessoria de Imprensa · `assessoria-de-imprensa` | Assessoria | Derivado | `assessoria-de-imprensa/agenda` | `assessoria-de-imprensa/dashboard` | `assessoria-de-imprensa/equipe` | M / E | imprensa |
| Assessoria Jurídica · `assessoria-juridica` | Assessoria | Derivado | `assessoria-juridica/agenda` | `assessoria-juridica/dashboard` | `assessoria-juridica/equipe` | M / E | juridica; juridico |
| Assessoria de Relações Internacionais · `assessoria-de-relacoes-internacionais` | Assessoria | Derivado | `assessoria-de-relacoes-internacionais/agenda` | `assessoria-de-relacoes-internacionais/dashboard` | `assessoria-de-relacoes-internacionais/equipe` | M / E | relacoes internacionais |
| Assessoria de Protocolo · `assessoria-de-protocolo` | Assessoria | Derivado | `assessoria-de-protocolo/agenda` | `assessoria-de-protocolo/dashboard` | `assessoria-de-protocolo/equipe` | M / E | protocolo |
| Assessoria de Marketing/Comunicação · `assessoria-de-marketing` | Assessoria | Derivado | `assessoria-de-marketing/agenda` | `assessoria-de-marketing/dashboard` | `assessoria-de-marketing/equipe` | M / E | marketing; marketing e comunicacao; marketing comunicacao; assessoria de marketing; assessoria de marketing e comunicacao; assessoria de marketing comunicacao |
| Assessoria de Sistemas · `assessoria-de-sistemas` | Assessoria | Derivado | `assessoria-de-sistemas/agenda` | `assessoria-de-sistemas/dashboard` | `assessoria-de-sistemas/equipe` | M / E | sistemas; assessoria de sistemas; ti; tecnologia da informacao |
| Comissão Central · `central` | Comissão | Diretório | — | — | `central/equipe` | E | — |
| Assessoria de Projetos e Captações Institucionais · `assessoria-projetos-e-captacoes-institucionais` | Assessoria | Diretório | — | — | `assessoria-projetos-e-captacoes-institucionais/equipe` | E | — |
| Etnias · `etnias` | Comissão | Diretório | — | — | `etnias/equipe` | E | — |
| Relações Institucionais · `relacoes-institucionais` | Comissão | Diretório | — | — | `relacoes-institucionais/equipe` | E | — |
