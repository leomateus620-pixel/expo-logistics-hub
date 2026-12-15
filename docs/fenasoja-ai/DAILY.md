# A primeira conversa do dia

A Fenasoja AI aguarda a liberação do Portal e verifica foco, diálogos e reunião. A primeira aba elegível pede uma reserva para a data de São Paulo. Só a vencedora prepara o resumo. Ao consumir, o servidor confere sessão, organização, permissões, dados e validade. A marca de apresentação segue o primeiro quadro visível. Uma resposta perdida após o consumo fecha o dia para aquela conta. A aba antiga com `hello` recebe orientação genérica sem autorização de áudio.

**Resumo de hoje** abre uma consulta manual na mesma cápsula. **Me explica** preserva o assunto. A abertura da Agenda, de um checklist ou de um indicador passa novamente pela Edge. A recepção é de leitura. O fluxo de revisão e confirmação existente continua responsável pela criação de eventos.

- [Fontes, permissões, janelas e limites de cada ação](DAILY-SOURCES.md)
- [Instalação, duas sessões simultâneas, retenção e reversão](DAILY-DB.md)
- [Decisões das 14 referências, licença e ensaio executivo](MOVIMENTO.md)

## Voz e redação

O Portal conduz a primeira fala. A integração usa [síntese em fluxo](https://elevenlabs.io/docs/api-reference/text-to-speech/stream) com Eleven Flash v2.5, português, PCM a 24 kHz e até 460 caracteres. Somente a introdução aprovada recebe permissão cifrada de fala. Nomes curtos passam pelo validador existente e apelidos e frases de estreia exigem vínculo editorial com liberação externa. A apresentação de um apelido não concede capacidades. Dados operacionais ficam no cartão. **Ouvir resumo** exige nova verificação e voz local em português. A falta de voz compatível preserva a leitura visual. O [bloqueio de reprodução](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay) oferece um botão para ouvir. A recepção não pede captura de áudio.

A prova em português brasileiro usou uma [voz instantânea](https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning/instant-voice-cloning) já disponível na conta institucional. O solicitante aprovou a pronúncia de nomes e marcas em 15/12/2026, sem substituição fonética. Manter a grafia visual. A prova usou velocidade normal, estabilidade 0,50 e similaridade 0,75. A gravação, a identificação da voz e os vínculos reais ficam fora do repositório. A lista de agentes da conta consultada estava vazia. Se houver integração de agente no futuro, [desative a primeira fala concorrente](https://elevenlabs.io/docs/eleven-agents/customization/personalization/overrides).

**Ficha editorial.** Cumprimento civil antes das 12h, das 12h às 17h59 e a partir das 18h. Vocativo curto, pausa natural na pontuação e um convite. Usar “tu” e “dá uma olhadinha” com moderação. Reservar humor pessoal para a estreia vinculada. O tom neutro usa o nome validado e a descrição do assunto. Gravações privadas não entram no classificador. O cartão fornece os horários e números. Só há indicação de alteração quando a origem permite comparar os dois estados.

### Ativação e reversão

1. Mantenha o provedor direto e configure o [exemplo de ambiente](servidor.env.example) no cofre da Edge. O perfil `institutional` requer `FENASOJA_AI_CUSTOM_VOICE_ID`, o mesmo valor em `FENASOJA_AI_VOICE_PT_BR_VERIFIED_ID` após a escuta e `FENASOJA_AI_VOICE_CONSENT=approved`. O perfil institucional não se apresenta como outra pessoa.
2. Para reverter, use `FENASOJA_AI_VOICE_CONSENT=revoked` ou `FENASOJA_AI_VOICE_PROFILE=default`. A Edge volta à voz básica configurada ou a Beatriz e recusa permissões da versão anterior. Para suspender só a recepção use `FENASOJA_AI_DAILY=false`. Publique a configuração no ambiente ativo. O Lovable separa prévia e publicação.
3. Aplique a migração versionada pelo [processo de banco](DAILY-DB.md), confira os vínculos de forma privada e publique a Edge e o cliente correspondentes. Valide em conta autorizada. Uma falha de provedor antes do início pode usar a voz local. Interrupção após o início encerra a frase.

## Ensaio do Portal em 15/12/2026

Referência `3eaf0bec`. macOS Apple Silicon, Vite de desenvolvimento, Chromium 151 no Playwright, PostgreSQL 16 local, autenticação de teste e reprodução controlada. Dez aberturas por versão com uma primeira carga fria, relógio monotônico e percentis pelo posto mais próximo. Cada abertura fornece 30 intervalos de quadro. A comparação mede separadamente o início do Portal e o trabalho posterior à primeira cápsula visível.

| Medição em ms | Antes P50 | Antes P95 | Depois P50 | Depois P95 |
|---|---:|---:|---:|---:|
| Navegação até a cápsula | 1425,7 | 6986,2 | 1985,7 | 11963,7 |
| Cápsula até texto útil | 358,0 | 669,5 | 278,2 | 453,8 |
| Cápsula até início do áudio simulado | 400,4 | 747,0 | 497,2 | 1195,5 |
| Recolher até o quadro seguinte | 3,4 | 16,0 | 8,0 | 13,6 |
| Intervalo de quadro | 16,7 | 17,6 | 16,7 | 17,5 |

O P95 de navegação inclui o pior carregamento de desenvolvimento e aumentou. A amostra pequena com outros processos concorrentes não isola a causa. As chamadas de reserva começam depois da liberação do Portal. A entrada JS da build manteve 105.845 bytes. O JS sob demanda da assistente passou de 76.805 para 92.680 bytes e o CSS de 27.472 para 33.031 bytes na compilação final. Não há novo motor de animação.

O primeiro acesso com áudio de teste registrou preparo, consumo, apresentação, verificação local e início de áudio. A segunda entrada com voz habilitada fez só o preparo e nenhuma reprodução. Os [tempos de servidor e totais de RPC](DAILY-DB.md) usam Auth e PostgREST reais no laboratório. Os testes automatizados gastam zero créditos externos. Em uso, a abertura falada pede uma síntese sob demanda com o tamanho da introdução. O valor faturado da prova de 207 caracteres no estúdio não foi informado no resultado. A latência e o custo reais do provedor não são medidos pelo áudio de teste.

### Reprodução

Com o [laboratório descartável](QA.md), execute `npm run test:fenasoja-ai` incluindo `AI_QA_BIN` e `AI_QA_LIBPQ` para o ensaio HTTP completo. Rode também `npm run typecheck`, `npm run build`, `npm test -- --maxWorkers=4` e `npm run lint`.

Para a jornada, inicie `AI_QA_DAILY=1 node --import tsx scripts/fenasoja-ai/preview.mts` e, em outro terminal, rode `node scripts/fenasoja-ai/daily-browser.cjs`. O teste usa sessões diferentes no fuso de Tóquio. Ele verifica uma recepção, uma pergunta sobre amanhã, a segunda entrada silenciosa, o resumo manual e um novo compromisso aberto pelo ID após recuar os recibos sintéticos um dia. Reinicie o laboratório limpo para `node scripts/fenasoja-ai/daily-browser.cjs --measure 10`. A rota de simulação só existe no servidor de teste em loopback. Os roteiros `session-browser.cjs`, `voice-browser.cjs`, `browser-test.cjs` e `week-inventory.cjs` usam o preview padrão, sem a variável diária. Nenhum desses ensaios exige uma sessão de produção.

### Resposta lenta após a autorização

Em laboratório limpo, `node scripts/fenasoja-ai/daily-browser.cjs --slow` atrasa a entrega das respostas de preparo e consumo em 3,1 s cada. Com o prazo único de 5,5 s o cartão não apareceu. Com os prazos independentes de 8,5 s para preparar e 12,5 s para receber a autorização, o teste registrou um cartão, uma reprodução simulada e nenhuma captura de microfone. As confirmações têm até 10 s. Interação, perda de foco, reunião ou saída do Portal continuam interrompendo a oferta. O consumo não é repetido.

Na primeira verificação no domínio oficial, antes desta correção, houve autorização sem confirmação de apresentação ou áudio. Os registros não distinguem a expiração do prazo de um cancelamento por interação ou perda de foco. O recibo foi preservado. A consulta manual em sessão autenticada na prévia permitiu ouvir a resposta e abrir o compromisso.
