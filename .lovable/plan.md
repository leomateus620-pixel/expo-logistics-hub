# QR Code do Parque Completo válido até 15 de maio de 2028

## O que encontrei

- O QR Code atual abre `https://mapafenasoja.com/q/<código>` e vale só até 31 de março de 2027 às 21:36 (horário de Brasília).
- A validade é fixa em 120 dias: o banco recusa qualquer código com outro prazo.
- Um código novo só pode ser emitido depois que o atual vence, e ao emitir, o anterior deixa de funcionar.
- O domínio `mapafenasoja.com` está conectado e o site está publicado. A publicação do Parque Completo está ativa, com 10 áreas liberadas.
- A página aberta pelo QR Code já está no ar e consulta a validade no servidor, então um código novo funciona sem precisar publicar o site.

## O que será feito

1. **Emitir um QR Code novo, válido até o fim do dia 15 de maio de 2028**
   - Vencimento em 16/05/2028 às 00:00 de Brasília, para que o dia 15 inteiro funcione.
   - O prazo fixo de 120 dias deixa de ser obrigatório; passa a valer apenas que o vencimento seja posterior à emissão.
   - O código novo passa a ser o exibido na janela "Links públicos" do Mapa Comercial.

2. **Garantir que ele não seja trocado nem derrubado**
   - A emissão de outro código continua bloqueada enquanto este estiver válido, ou seja, até maio de 2028.
   - O código atual (impresso ou já compartilhado) continua funcionando até a data original dele, 31/03/2027, em vez de ser cancelado pela troca.
   - Depois de maio de 2028, novas emissões voltam ao prazo normal de 120 dias.

3. **Melhorar a janela do QR Code no Mapa Comercial**
   - "Baixar PNG" passa a gerar a imagem em alta resolução para impressão (2048 px, com correção de erro mais forte, que tolera dobras e manchas da revista).
   - O campo do endereço mostra o link exatamente como é (hoje aparece em maiúsculas).
   - Visualizar, copiar e baixar continuam no mesmo lugar.

4. **Deixar a página do QR Code mais tolerante**
   - Aceitar o código digitado em maiúsculas.
   - Em falha de conexão, tentar de novo sozinha algumas vezes antes de mostrar "temporariamente indisponível".

5. **Entregar o PNG**
   - Arquivo em alta resolução salvo nos seus Arquivos, pronto para enviar à revista.

6. **Conferir**
   - O banco responde "ativo" para o código novo e para o anterior.
   - O PNG é lido de volta e confere com o endereço esperado.
   - O endereço do QR Code abre o Parque Completo em `mapafenasoja.com`.

## O que depende de você

- **Renovação do domínio**: `mapafenasoja.com` foi comprado pelo Lovable. Não consigo ver daqui a data de renovação; ele precisa permanecer pago até depois de maio de 2028. Vale conferir em Configurações → Domínios.
- **Plano e site publicado**: o site precisa continuar publicado nesse período.
- **Áreas do mapa**: se alguém da gestão desativar a publicação do Parque ou todos os links públicos, o QR Code mostra "temporariamente indisponível" até reativar. Esse controle continua existindo de propósito.
- **Publicação do site**: os itens 3 e 4 só chegam ao site no ar quando você pedir a publicação. O QR Code novo e o PNG funcionam antes disso.

## Detalhes técnicos

- Migração versionada (espelho em `supabase/migrations` + Drizzle, no padrão do projeto), em uma transação:
  - `app_private.park_qr_codes`: trocar o CHECK `park_qr_lifetime` (`expires_at = issued_at + 2880h`) por `expires_at > issued_at`.
  - Marcar o código atual como `is_current=false` e inserir o novo com `expires_at = '2028-05-16 00:00 America/Sao_Paulo'`, com guarda para não emitir duas vezes.
  - `public.public_park_qr_resolve`: validar só por `expires_at` (sem exigir `is_current`), mantendo `active` / `unavailable` / `expired` e os grants atuais.
  - `park_qr_issue`, `park_qr_current`, `park_qr_status` e permissões: sem mudança de contrato.
- Frontend: `ParkQrPanel.tsx` (PNG de impressão com `errorCorrectionLevel: 'Q'`, largura 2048; prévia inalterada), `public-map-links.css` (campo sem maiúsculas), `publicParkQr.ts` + `PublicParkQrPage.tsx` (normalizar o código, novas tentativas com intervalo crescente).
- Testes: atualizar `scripts/public-park/database.mjs` e `qr-concurrency.cjs` para a nova regra (código anterior segue válido até o próprio prazo) e adicionar teste da normalização do código.
- PNG gerado com a mesma biblioteca `qrcode` e decodificado de volta para conferência; salvo em `/mnt/documents`.

## Ideias opcionais

- Entregar também em SVG (vetor), que a gráfica pode ampliar sem perda.
- Aviso na janela do QR Code quando faltarem 30 dias para o vencimento.
