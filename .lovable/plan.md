# Avisar Roberto Steffen e Leonardo sobre a REUNIÃO COM INFRAESTRUTURA

## O que foi confirmado

Evento: REUNIÃO COM INFRAESTRUTURA, 22/12/2026, 13h30–14h30, Casa Fenasoja. Responsáveis: Leonardo (principal), Roberto Steffen e Djeison Drey.

- Roberto Steffen: o aviso foi gerado às 16h19 e descartado como "sem aparelho ativo". A conta dele não tem nenhum aparelho com notificações ligadas, e por isso também não entrou no lembrete de 1 hora antes.
- Leonardo: quem cadastra o evento não recebe o aviso de vínculo (regra do sistema). Os três aparelhos dele estão ativos e o lembrete de 1 hora antes está agendado para 22/12 às 12h30.
- Djeison Drey: recebeu o aviso às 16h27.
- O lembrete por e-mail está desligado no sistema desde setembro, e hoje só existe o lembrete de 1 hora antes no celular.
- O domínio de e-mail (notify.fenasojagestao.com) está ativo e o endereço do Roberto não está bloqueado.

## O que será feito

1. Leonardo: reenviar agora o aviso do evento para o celular, criando o registro de aviso pendente em nome dele; a rotina que roda a cada minuto faz o envio. Conferir em seguida que ficou como "enviado".
2. Roberto: enviar um e-mail deste evento para o endereço da conta dele, usando o modelo "Lembrete de evento" já existente (título, data, horário, local, comissão e botão para abrir o evento).
3. Conferir o envio do e-mail no histórico de entregas e informar o resultado.
4. Manter como está: o lembrete por e-mail continua desligado para todos os outros eventos e pessoas; nada é publicado.

## Detalhes técnicos

- Passo 1: inserir uma linha `pending` em `event_assignment_notifications` (evento `6885e4a7…`, usuário `b664fc22…`, `source='responsible'`); o cron `event-assignment-push` processa em até 1 minuto. Verificar `status='sent'` e a linha correspondente em `push_send_log`.
- Passo 2: `send-transactional-email` só aceita chamada interna, então o envio passa pela `event-reminders`. Abrir uma exceção restrita em `supabase/functions/event-reminders/index.ts`: uma entrega de e-mail marcada como aviso manual não é cancelada pelo `EMAIL_REMINDERS_ENABLED = false`; as demais seguem canceladas. Antes de editar, conferir as restrições de `event_reminder_deliveries` (valores aceitos em `notification_type`/`channel`, chave de idempotência) e o filtro da consulta de pendentes, para escolher o marcador sem migração; se exigir migração, usar o fluxo oficial.
- Publicar só a função `event-reminders` e inserir uma entrega `pending`, canal `email`, para o usuário `92596009…`, com `scheduled_for` imediato.
- A lista de rotinas agendadas não mostra hoje um job do despachante da fila de e-mails (`process-email-queue`), e o último e-mail saiu em 10/09. Primeiro passo da execução: confirmar como a fila é despachada; se estiver parada, acionar o despacho para este envio e relatar, sem religar lembretes em massa (há 261 antigos como pendentes no registro, que não devem ser enviados).
- Verificação: `event_reminder_deliveries.status='sent'`, `email_send_log` e o histórico de entregas do domínio para o endereço do Roberto.

## Ideias opcionais (não incluídas)

- Mostrar no evento quem não recebeu o aviso por não ter notificações ativadas.
- Religar os lembretes por e-mail como reserva para quem não tem aparelho ativo.
