# Login e destinos do Fenasoja Gestão

## Acesso por rota

A coluna de verificação descreve a cobertura local da revisão. Sessões sintéticas em testes exercitam as regras existentes de módulo e capability. Elas não comprovam paridade em contas reais.

| Contexto | Regra anterior dos destinos | Com o login global | Verificação automatizada |
| --- | --- | --- | --- |
| Visitante | Portal e Ecossistema abriam pela entrada anônima | `/`, `/portal` e links internos levam ao login | Entrada, restauração e link do Ecossistema |
| Administração | Admin ativo, gestor, `full_access` explícito ou `admin_access` para a área administrativa. Financeiro usa acesso próprio | Destinos efetivos, sem atalho de presidência para admin | Resolução de módulo e exclusão do atalho |
| Comissão Central sem presidência | Capabilities e vínculos institucionais da conta | Mantém destinos concedidos. A Central isolada não abre atalho de presidência | Vínculo Central em perfil acumulado |
| Presidência de comissão e assessoria | Vínculo ativo e acesso do módulo | Atalho por sessão de login e organização. Vários módulos elegíveis na mesma lista | Papéis de liderança, acesso negado, identidades distintas e recorrência |
| Central com presidência | Soma de capabilities e vínculos ativos | Atalho da presidência e os demais destinos autorizados | Perfil sintético acumulado. O registro de Marketing possui vínculo principal ativo com conta também vinculada à Central |
| Voluntariado com conta | Vínculo institucional e capabilities quando concedidos | Destinos efetivos da conta, sem atalho de presidência pelo papel de apoio | Vínculo de apoio com acesso ao próprio módulo |
| Especial, mapa e Financeiro | `map.view` para mapa integral, regra do portal do segmento para mapa por setor e acesso financeiro explícito | Entradas filtradas com as mesmas regras de rota e os guards existentes | Capabilities explícitas e ausência de acesso financeiro implícito |
| Agenda, Equipes e Mobilidade | `cronograma_eventos_access`, `venue_events_access`, organização ativa para o diretório e `mobility_access` para Mobilidade | Agenda no portal. Diretório e Mobilidade no menu Administrador, com a permissão própria de Mobilidade | Retomada autorizada e negada da Agenda, atalhos administrativos, rotas de equipe e aliases |
| Sem organização ativa | Sem destinos internos operacionais | Mensagem de acesso indisponível e opção Sair | Estado de organização continua definido pelo servidor |

Presidência é o vínculo oficial ativo `principal` ou `copresidente` com `person_id` e `user_id` correspondentes na organização. `is_primary` controla apresentação. Corresponsabilidade, apoio e capability por si só não identificam presidência. A lista é reduzida ao destino que a sessão consegue abrir.

## Entradas públicas e técnicas

- Host `mapafenasoja.com`, `/parque-completo` e links públicos do mapa publicados naquele host continuam no aplicativo público.
- `/areas/:slug/:token` continua no fluxo público dedicado e com validação do token. A moldura incorporada da maquete 3D de Gastronomia conserva sua inicialização técnica.
- `/unsubscribe`, `/google-calendar/callback` e `/.lovable/oauth/consent` continuam fora da barreira do portal. Consentimento OAuth continua usando a autenticação própria do fluxo.
- Convites e recuperação existentes continuam passando pelo processamento de links do Supabase Auth. O aplicativo não ganha autoinscrição.
- Prévia da Agenda e visita Soy Summit sob `/__dev` permanecem disponíveis em desenvolvimento. Diagnósticos fora dessas prévias passam pela entrada autenticada.

## Limite da sessão

A RPC `fenasoja_session_status` lê a criação da sessão autenticada e usa o menor prazo entre 720 horas e o `not_after` do servidor. Na primeira abertura o portal aguarda essa confirmação. Para uma sessão já confirmada, a aba mantém o menor prazo recebido. Renovar o token, navegar ou voltar ao aplicativo preserva esse prazo.

A aba consulta a RPC a cada 60 segundos para detectar revogação mesmo sem uso. Eventos de foco, visibilidade, reconexão e `pageshow` compartilham o pedido em andamento e uma janela de cinco segundos após o sucesso. Depois de uma falha, as próximas tentativas esperam 10, 20, 40 e até 60 segundos. O prazo de expiração corre também durante a consulta. A primeira abertura sem confirmação oferece nova tentativa. Uma falha de rede no mesmo escopo já confirmado mantém a rota. Uma negativa definitiva, mudança de conta ou de organização retira a visualização anterior.

O PostgREST chama `fenasoja_session_gate` antes das requisições autenticadas da Data API, inclusive RPCs de negócio. A RPC de consulta do próprio prazo continua respondendo com o saldo para clientes anteriores. O servidor rejeita a operação protegida ao vencer o prazo ou ao desaparecer a sessão. A política restritiva do Storage faz a mesma verificação nos buckets privados `map-contracts`, `map-references` e `commercial-sale-logos`. As políticas de organização, módulo e capacidade continuam avaliando a autorização de cada operação. [Segurança da Data API](https://supabase.com/docs/guides/api/securing-your-api)

O hook do PostgREST cobre as operações que atravessam esse serviço. Realtime e Edge Functions com credencial de serviço têm fronteiras próprias. Uma URL de Storage já assinada segue seu prazo de emissão. Os links públicos do mapa usam o cliente anônimo e a autorização do token do próprio link. A configuração global do Supabase Auth continua com a política existente. [Sessões do Supabase Auth](https://supabase.com/docs/guides/auth/sessions)

A validação controlada usa PostgreSQL descartável e o SQL versionado. Cobre as fronteiras de um milissegundo, renovação, prazo nativo anterior, sessão revogada, isolamento entre contas, privilégios anônimos, buckets privados e preferências. [Teste de banco](../scripts/commercial-map-session-db-qa.mjs)
