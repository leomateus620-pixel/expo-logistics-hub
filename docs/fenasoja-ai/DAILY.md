# A primeira conversa do dia

A Fenasoja AI aguarda a liberação do Portal e verifica foco, diálogos e reunião. A primeira aba elegível pede uma reserva para a data de São Paulo. Só a vencedora prepara o resumo. Ao consumir, o servidor confere sessão, organização, permissões, dados e validade. A marca de apresentação segue o primeiro quadro visível. Uma resposta perdida após o consumo fecha o dia para aquela conta. A aba antiga com `hello` recebe orientação genérica em texto.

**Resumo de hoje** abre uma consulta manual na mesma cápsula. **Me explica** preserva o assunto. A abertura da Agenda, de um checklist ou de um indicador passa novamente pela Edge. A recepção é de leitura. O fluxo de revisão e confirmação existente continua responsável pela criação de eventos.

- [Fontes, permissões, janelas e limites de cada ação](DAILY-SOURCES.md)
- [Instalação, duas sessões simultâneas, retenção e reversão](DAILY-DB.md)
- [Decisões das 14 referências, licença e ensaio executivo](MOVIMENTO.md)
## Somente texto

A saudação mostra o título, a mensagem e os dados autorizados assim que o cartão chega. O usuário pode escrever uma pergunta, abrir o destino ou recolher o cartão. As preferências de linguagem neutra e regional continuam disponíveis. Preferências antigas de áudio são ignoradas mesmo em navegadores que já deram permissão de microfone.

A Edge recebe `prepare`, `consume` e `presented` na abertura. A nova versão do contrato não contém texto de narração, leitura privada, identificadores de voz ou permissões de síntese. Pedidos antigos de reprodução, transcrição ou confirmação por voz recebem HTTP 400. Não há chave do ElevenLabs na configuração da função nem integração com uma segunda assistente.

### Reprodução

Com o [laboratório descartável](QA.md), execute `npm run test:fenasoja-ai` incluindo `AI_QA_BIN` e `AI_QA_LIBPQ` para o ensaio HTTP completo. Rode também `npm run typecheck`, `npm run build`, `npm test -- --maxWorkers=4` e `npm run lint`.

Para a jornada, inicie `AI_QA_DAILY=1 node --import tsx scripts/fenasoja-ai/preview.mts` e, em outro terminal, rode `node scripts/fenasoja-ai/daily-browser.cjs`. O teste usa sessões diferentes no fuso de Tóquio. Ele verifica uma recepção, uma pergunta sobre amanhã, a segunda entrada sem reabertura, o resumo manual e um novo compromisso aberto pelo ID após recuar os recibos sintéticos um dia. Reinicie o laboratório limpo para `node scripts/fenasoja-ai/daily-browser.cjs --measure 10`. A rota de simulação só existe no servidor de teste em loopback. Os roteiros `session-browser.cjs`, `browser-test.cjs` e `week-inventory.cjs` usam o preview padrão, sem a variável diária. Nenhum desses ensaios exige uma sessão de produção.

### Resposta lenta após a autorização

Em laboratório limpo, `node scripts/fenasoja-ai/daily-browser.cjs --slow` atrasa a entrega das respostas de preparo e consumo em 3,1 s cada. Com o prazo único de 5,5 s o cartão não apareceu. Com os prazos independentes de 8,5 s para preparar e 12,5 s para receber a autorização, o teste registrou um cartão, nenhuma reprodução e nenhuma captura de microfone. As confirmações têm até 10 s. Interação, perda de foco, reunião ou saída do Portal continuam interrompendo a oferta. O consumo não é repetido.
