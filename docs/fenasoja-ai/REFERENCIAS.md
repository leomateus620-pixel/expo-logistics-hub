# Luz e apresentação de resultados

A esfera combina o sol, duas curvas de folhas e linhas de altitude do parque. O fundo dos dados é opaco. A [folha de estilo](../../src/features/fenasoja-ai/assistant.css) limita a paleta OKLCH ao componente, preserva as cores dos estados comerciais e usa a família Inter do Portal. O [desenho original em Canvas 2D](../../src/features/fenasoja-ai/Orb.tsx) evita outro contexto WebGL. A cápsula usa 36 px para o globo, a abertura usa 172 px e a conversa com resultado usa 76 px. A curva de transição dura entre 350 e 380 ms. Em pouca altura, o resultado e o campo de entrada têm prioridade.

## Decisões de interface

| Referência consultada | Aplicação e limite |
|---|---|
| [affectUI](https://www.affectui.com/guides/show-what-ai-agent-is-doing) | Andamento observável, revisão e comprovante. O texto segue o estado real da requisição e preserva o raciocínio interno. |
| [HorizonX, Plasma e Chromatic Orb](https://horizonx.so/orbs-studio) | Profundidade por transparência e iluminação lateral. Escolhemos um horizonte baixo e folhas em verde e ouro. Dispensamos os shaders e as partículas contínuas pelo custo do Mapa. |
| [Libraries.dev](https://libraries.dev/voice), [voice-glow](https://github.com/Jakubantalik/Libraries.dev/tree/9194b0e215390773abbc753da506b35a081ad501/packages/voice-glow) e [thinking-orbs](https://github.com/Jakubantalik/Libraries.dev/tree/9194b0e215390773abbc753da506b35a081ad501/packages/thinking-orbs) | Protótipo local com VoiceBeam alimentado por `level`, valor de 0 a 0,8, 39 amostras em 640 ms, sem nova captura. O Canvas 2D de ThinkingOrb a 64 px admitiu pausa. O medidor do VoiceBeam continuou ativo com movimento reduzido. Preferimos desenhar um quadro estático em repouso. |
| [Bencho](https://bencho.dev/) | Troca de dias e cartões por toque e teclado. A pessoa pode escolher o próximo evento sem arrastar. |
| [BoardUI](https://www.boardui.com/components) | Datas junto aos eventos, números tabulares, unidade e fonte visíveis no espaço estreito. |
| [beUI](https://beui.dev/guides/ai-chat-animations-react) e [Transitions.dev](https://transitions.dev/detail.html?t=card-resize) | O mesmo painel passa de cápsula para convite e conversa, com transições interrompíveis. O teclado continua disponível durante a expansão. Movimento reduzido elimina a animação. |
| [Arc UI](https://uiarc.dev/components/multi-select) | Escolha progressiva de nomes e unidades com botões identificados. O servidor revalida a escolha e pode pedir nova identificação. |
| [Kobra](https://kobra.systems/components/chat-input) | Campo de mensagem, ação de enviar e interrupção da consulta em andamento. |
| [EvilCharts](https://evilcharts.com/docs/recharts/installation) | Uma fração verificada alimenta o texto e o anel. Sem denominador válido o cartão informa a limitação. A alternativa textual é a fonte acessível. |

Nenhum dos exemplos externos foi incorporado como dependência. Os protótipos MIT da Libraries.dev foram avaliados separadamente com React 18. O empacotamento mínimo local, sem React, mediu 22.952 bytes gzip para VoiceBeam e 10.989 para ThinkingOrb. O projeto usa React 18.3.1, Motion 14.3.0 e Recharts 2.15.4. A [regra de importação do projeto](../../eslint.config.js) reserva Motion às rotas sob demanda da Equipe. Aqui, CSS e as animações nativas fazem a transição. O anel carrega Recharts sob demanda. O medidor de entrada e o de saída atualizam referências independentes com ataque de 0,55 e decaimento de 0,14 por quadro. O desenho limita a frequência, para ao ocultar a aba e não renderiza React por amostra.

## Fontes de implementação

- [Autenticação nas funções Supabase](https://supabase.com/docs/guides/functions/auth), [assinaturas e cabeçalhos](https://supabase.com/docs/guides/functions/auth-headers) e [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) orientaram a validação do usuário, o uso do JWT original e o acesso por invocador.
