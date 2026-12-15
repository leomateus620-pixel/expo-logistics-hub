# Google Agenda do Roque: somente Restaurante e Arena

## O que encontrei

Conferi a conexão do Roque Vanderlei Lugoch, feita hoje às 08h47 (Brasília).

- **Agenda Fenasoja enviada por inteiro:** 332 eventos foram para o Google Agenda dele, que são todos os eventos da Agenda Fenasoja com data.
- **Por quê:** o perfil dele tem acesso total (gestor, Comissão Central). No primeiro envio após conectar, quem tem acesso total recebe todos os eventos da Agenda Fenasoja, sem passar pela regra de "só eventos ligados à pessoa".
- **Restaurante e Arena atrasados, não perdidos:** os 27 eventos futuros e ativos entraram na fila ao conectar, mas o primeiro envio da Agenda Fenasoja cancelou essa fila. Eles foram refeitos às 09h01 e concluídos às 09h03. Hoje os 27 constam como enviados.
- **Eventos passados:** os 91 eventos de Restaurante e Arena com data anterior a ontem não são enviados; a regra atual manda só os futuros.
- **Inscrição dele:** Restaurante e Arena estão ligados para Google Agenda e avisos. Essa parte está correta.
- **Falta uma opção:** hoje não existe como desligar a Agenda Fenasoja para uma pessoa. Mesmo pela regra normal ele receberia os eventos da Comissão Central (134) e os 7 em que é responsável.

## O que vou fazer

1. **Criar a opção por pessoa "Agenda Fenasoja no Google Agenda" (ligada/desligada).** Fica ligada para todos, como hoje; só muda para quem for desligado.
2. **Desligar essa opção para o Roque.** Com isso, nenhum evento da Agenda Fenasoja vai para o Google Agenda dele: nem no primeiro envio, nem em eventos novos ou alterados, nem se ele reconectar.
3. **Corrigir o cancelamento indevido.** O primeiro envio da Agenda Fenasoja deixa de cancelar a fila de Restaurante e Arena, para que esses eventos não atrasem nem se percam em novas conexões.
4. **Limpar o Google Agenda dele.** Remover os 332 eventos da Agenda Fenasoja pela fila normal de sincronização. A remoção acontece só no calendário criado pelo sistema; os compromissos pessoais dele não são tocados.
5. **Ressincronizar Restaurante e Arena.** Reenviar os eventos futuros e ativos para garantir que estão atualizados.
6. **Conferir o resultado.** Terminar só quando constar: zero eventos da Agenda Fenasoja no Google Agenda dele, todos os eventos futuros e ativos de Restaurante e Arena enviados, e fila sem falhas.
7. **Testar a regra.** Um evento novo da Agenda Fenasoja ligado à Comissão Central não pode entrar na fila dele; um evento de Restaurante ou Arena precisa entrar.

## O que não muda

- A sincronização dos outros usuários continua como está.
- Avisos no celular e lembretes por e-mail do Roque não são alterados.
- O site não é publicado; a mudança é só nos serviços de bastidores da sincronização.

## Detalhes técnicos

- Migração (fluxo oficial `lov_database--migration`): coluna `sync_agenda boolean NOT NULL DEFAULT true` em `google_calendar_sync_preferences` e `google_calendar_connections`; `google_user_eligible_for_event` passa a devolver falso quando a preferência do usuário está desligada, o que cobre `tg_evento_google_sync`, `google_sync_affected_users`, `reconcile_google_sync_event` e `reconcile_google_sync_user`.
- `google-calendar-oauth`: copia `sync_agenda` da preferência para a conexão ao iniciar, como já faz com `sync_scope`.
- `google-calendar-oauth-callback` (`prepareInitialBackfill`): com `sync_agenda=false`, lista de eventos vazia; o cancelamento de tarefas pendentes passa a filtrar `venue_event_id IS NULL`.
- `google-sync-worker`: em tarefa de evento da Agenda Fenasoja com `sync_agenda=false`, remove a cópia remota e marca o mapeamento como apagado, em vez de enviar.
- Dados: `upsert` da preferência do Roque (`sync_agenda=false`) e atualização da conexão; `queue_google_sync_for_user(..., 'delete')` para os 332 mapeamentos; `queue_google_venue_sync_for_user(..., 'upsert')` para os eventos elegíveis; disparo do `google-sync-worker`.
- Implantação individual de `google-calendar-oauth`, `google-calendar-oauth-callback` e `google-sync-worker`; nenhuma outra função.
- Verificação por consulta: `google_calendar_event_map` (ativos com e sem `venue_event_id`) e `google_sync_outbox` por estado.
- Regra registrada em `src/components/cronograma-eventos/AGENTS.md` e na memória do projeto.

## Ideias opcionais

- Mostrar essa opção na tela de avisos de Restaurante e Arena, para o administrador ligar ou desligar por pessoa sem pedir aqui.
- Fazer o primeiro envio de quem tem acesso total seguir a mesma regra de "só eventos ligados à pessoa" usada no dia a dia. Isso mudaria o que outros gestores recebem ao reconectar.
- Enviar também os eventos passados de Restaurante e Arena.
