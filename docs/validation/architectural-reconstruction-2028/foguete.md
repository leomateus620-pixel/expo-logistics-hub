# FENASOJA 2028 · Lançamento no memorial lunar

Dê dois cliques ou dois toques na réplica ao lado da Árvore Lunar, identificada por G. A contagem começa no segundo gesto. O alto-falante silencia ou reativa a faixa. **Pular** e **Esc** encerram a sequência e restauram a vista. Após o voo completo, **Voltar à vista anterior** retorna ao memorial.

A câmera se aproxima durante a contagem, acompanha o foguete e mostra o parque do alto. O novo perfil inclui bocal, anéis, aletas e juntas pintadas no atlas existente de 512 × 1024. A altura, o canteiro, a posição da árvore e a classificação não comercial de G seguem o modelo anterior. Os pormenores do motor, a trajetória e a combustão são interpretações visuais para a animação.

| Antes | Depois |
| --- | --- |
| ![Decolagem na base](foguete/before-decolagem.webp) | ![Decolagem no mapa comercial](foguete/desktop-decolagem.webp) |

| Contagem | Ignição | Subida | Retorno disponível |
| --- | --- | --- | --- |
| ![Quatro](foguete/mobile-contagem.webp) | ![Um](foguete/mobile-ignicao.webp) | ![Voo](foguete/mobile-ascensao.webp) | ![Botão acima da legenda](foguete/mobile-fim.webp) |

[Vista de perseguição no mapa comercial](foguete/desktop-orbita.webp) · [Subida no parque público](foguete/public-ascensao.webp) · [Visão pública no celular](foguete/public-mobile-decolagem.webp) · [Faixa de contagem e motor](../../../public/map-audio/lancamento.mp3)

## Som e desempenho

O arquivo MP3 local tem 182.273 bytes. O navegador solicita a faixa pelo gesto de lançamento. A voz em português brasileiro acompanha os dígitos de 5 a 1, um por segundo. A ignição começa em 3,82 s e o foguete deixa a base após 5 s. A sequência termina em 11,32 s. O relógio da cena controla a animação e a barra de progresso mesmo com áudio bloqueado. O botão permite tentar novamente. Pausar a apresentação ou ocultar a aba suspende a reprodução.

A chama usa três planos em uma chamada instanciada. A luz dinâmica permanece montada com intensidade zero ao encerrar o voo. Isso evita mudar a quantidade de luzes quando a réplica desaparece. As quatro reservas de partículas somam 142 pontos e começam a atualizar na ignição.

| Ensaio local | Programas WebGL em ascensão | Ao fim | Ao retornar |
| --- | ---: | ---: | ---: |
| Gestão, base `0a557635` | 293 | 392 | 394 |
| Gestão, candidata | 310 | 311 | 311 |
| Gestão, toque emulado | 310 | 311 | 311 |
| Parque público, candidata | 176 | 177 | 178 |
| Parque público, toque emulado | 165 | 166 | 166 |

A tabela registra `gl.info.programs.length` em quadros específicos do voo. A comparação mais útil é a passagem da ascensão para o fim, com acréscimo de 99 programas na base e de um na candidata. O total inclui as demais alterações do parque. Esta medição não estima FPS.

## Validação

Chrome 159.0.8154.113 com compilação local de produção, inventários sintéticos e WebGL. Foram usadas janelas de 1366 × 850 na Gestão, 1440 × 900 no parque completo e 390 × 844 com toque emulado. O ensaio posiciona a câmera por código para localizar a réplica e usa os eventos de mouse ou toque do navegador. O retorno é comparado ao instante do segundo gesto, pois o primeiro clique pode iniciar o enquadramento da ficha. As capturas são quadros da aplicação.

- Zero requisições do MP3 antes do gesto. Contagem, reprodução, ignição em repouso e subida confirmadas. Sem erro registrado de página ou de shader e com o renderizador pronto nas amostras.
- Voo completo, retorno, segundo lançamento, silenciar, reativar e pular verificados. A câmera retomou a posição anterior e o áudio parou. Em tela estreita, o retorno ficou acima da gaveta de segmentos.
- No parque completo, o alvo de lançamento tem interação própria e não abre a ficha comercial. Os links de áreas preservam a regra de contexto passivo. A maquete fixa de Gastronomia compartilha a geometria. O teste de voo cobre a Gestão e o parque completo, sem sessão de produção ou aparelho físico.
- Cinco testes em `src/test/commercialMapLunarLaunch.test.tsx` cobrem também as transições de velocidade, gestos inválidos, isolamento entre cenas, suspensão, descarte e recusa do áudio pelo navegador.

Na revisão quadro a quadro da rotação, a interpolação linear aproximava demais a ponta do foguete do painel. A câmera agora interpola também o raio da órbita. A nova captura manteve a ponta visível durante a curva. A voz é sintética, original em português brasileiro, criada no Sound com autorização. O arquivo entregue ao navegador já contém a contagem e a combustão combinadas. Não há identificação da voz ou credencial no cliente.

### Reprodução

Use a preparação dos inventários e das prévias do [ensaio de desempenho](performance.md). Execute a partir da raiz, com Chrome e Playwright disponíveis. As portas abaixo representam a prévia base, a candidata e o serviço local de respostas públicas. Cada execução grava capturas e um `report.json` na pasta indicada.

```sh
node_modules/.bin/vitest run src/test/commercialMapLunarLaunch.test.tsx
node scripts/commercial-map-performance/lunar-flight.cjs 4800 "$QA/g.json" "$QA/antes" base
node scripts/commercial-map-performance/lunar-flight.cjs 4802 "$QA/g.json" "$QA/gestao" desktop
node scripts/commercial-map-performance/lunar-flight.cjs 4802 "$QA/g.json" "$QA/toque" mobile
PARK_CANDIDATE_PORT=4801 node scripts/commercial-map-performance/lunar-flight.cjs 4802 "$QA/g.json" "$QA/parque" public
PARK_CANDIDATE_PORT=4801 node scripts/commercial-map-performance/lunar-flight.cjs 4802 "$QA/g.json" "$QA/parque-toque" public-mobile
```
