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

A RPC `fenasoja_session_status` valida a sessão identificada pelo JWT da própria conta, consulta sua criação no servidor e calcula um limite de 720 horas, respeitando um `not_after` anterior. O navegador valida antes de montar qualquer rota interna, revalida periodicamente e encerra o acesso local no prazo. A renovação mantém a sessão e o prazo originais. Falha de conexão abre recuperação de verificação.

A configuração **Time-box user sessions** é uma opção global do Supabase em planos compatíveis. Ela é aplicada na renovação do JWT. O aplicativo também tem clientes de Data API, Storage, Realtime e Edge Functions e o mesmo Auth atende fluxos OAuth e integrações. A RPC protege a entrada do aplicativo e não impõe a expiração a essas APIs quando recebem um JWT já emitido. O corte em todas as APIs e a configuração nativa exigem validação própria antes de mudar o Auth global. [Supabase Auth](https://supabase.com/docs/guides/auth/sessions#limiting-session-lifetime-and-number-of-allowed-sessions)

Validação controlada em PostgreSQL descartável: 1 ms antes do limite, no limite e 1 ms depois. Testes adicionais cobrem renovação com o mesmo ID de sessão, prazo nativo mais cedo, revogação, outro usuário e ausência de permissão anônima para a RPC. O teste não usa registros ou credenciais de produção.
