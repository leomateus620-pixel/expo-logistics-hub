# Efeito das preferências na abertura e nos gestos

Desativar noite e rede hidrológica evitou sete arquivos de JavaScript no desktop, incluindo o worker. Com CPU e rede limitadas, mantendo chuva disponível, o mapa abriu 53 ms mais cedo pela diferença entre as medianas de seis visitas. Durante os gestos, o p95 dos intervalos entre quadros passou de 18,37 para 18,55 ms. A economia de recursos é consistente. A série não demonstrou um ganho perceptível de fluidez.

## Resultados no modo Fluidez

Cada linha é a mediana de seis visitas frias. O tempo de abertura vai do início da navegação ao sinal de mapa pronto e apresentado. As colunas de quadros descrevem o percentil 95 dos intervalos medidos pelo renderizador enquanto a câmera se movia. Menor é melhor.

| Ambiente | Extras disponíveis | Abertura | p95 nos primeiros gestos | p95 nos gestos após repouso |
| --- | --- | ---: | ---: | ---: |
| Desktop | Chuva, noite e hidrologia | 2,85 s | 17,68 ms | 17,91 ms |
| Desktop | Só chuva | 2,73 s | 17,70 ms | 17,67 ms |
| Desktop | Nenhum | 2,81 s | 17,76 ms | 17,66 ms |
| CPU e rede limitadas | Chuva, noite e hidrologia | 8,06 s | 27,82 ms | 18,37 ms |
| CPU e rede limitadas | Só chuva | 8,01 s | 26,94 ms | 18,55 ms |
| CPU e rede limitadas | Nenhum | 8,03 s | 27,17 ms | 18,31 ms |

Com CPU e rede limitadas, só chuva abriu mais cedo em seis de seis comparações pareadas, com diferenças de 12 a 102 ms. As medianas diferiram em 0,66%. Desligar todos economizou 33 ms pela diferença entre medianas. No desktop, a ordem variou entre rodadas. Com todos os extras, o intervalo das aberturas foi de 2,71 a 3,25 s. Com só chuva foi de 2,68 a 3,14 s. O p50 dos quadros em navegação estabilizada ficou entre 16,60 e 16,65 ms nas seis configurações.

## Custo dos módulos

No desktop, permitir todos os extras levou a oito arquivos específicos, com 79.695 bytes de JavaScript. Com só chuva, ficou um arquivo de 12.435 bytes. Desligar noite e hidrologia poupou 67.260 bytes de JavaScript, aproximadamente 25,1 KiB se cada arquivo for servido com gzip. Com os três desligados houve zero requisições a esses módulos nas 12 visitas correspondentes. Os tamanhos gzip são estimativas calculadas nos arquivos do build.

No perfil limitado, o carregamento progressivo chegou a cinco ou sete arquivos com tudo habilitado e a zero ou um com só chuva até o fim da janela medida. O mapa permite interagir antes de terminar a preparação opcional. O terreno, a iluminação compartilhada do parque e a geometria básica continuam fazendo parte da visita em todas as configurações.

## Método e reprodução

- 36 visitas sequenciais na rota privada `/mapa-comercial`, com a referência oficial empacotada e respostas locais de uma conta administrativa. Chuva, modo noturno e rede hidrológica ficaram visualmente inativos em todas as visitas. As opções de perfil determinaram quais ferramentas a cena podia carregar.
- Apple M5, macOS 26.6, Chrome 158.0.8127.108 headless, GPU ANGLE Metal Apple M5. Desktop de 1280 × 800 sem limitação de CPU ou rede. Perfil móvel de 390 × 664 CSS px conforme a definição do perfil iPhone 13 no Playwright, CPU 4×, 40 ms de latência e limite de download de 3 MB/s. A GPU continuou a do Mac em ambos os casos.
- Um navegador novo por visita, cache HTTP desativado e service workers bloqueados. A ordem das três configurações alternou entre as seis permutações e os perfis trocaram a ordem de execução por rodada. Nenhum dos efeitos foi acionado para produzir o resultado.
- Mesma qualidade Fluidez, aparência Natural quente e DPR efetivo de 1. Arraste, pan e zoom desde a primeira apresentação, 6,5 s de repouso e repetição dos gestos. Foram medidos 11.503 intervalos de quadros ativos, excluindo a pausa do renderizador sob demanda. O custo de entrada em um navegador recém-aberto inclui o login sintético e a preparação do mapa.
- Para repetir, crie um build com `VITE_SUPABASE_URL=http://127.0.0.1:4199`, `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local_fixture` e `VITE_COMMERCIAL_MAP_DIAGNOSTICS=true`. Sirva-o com Vite Preview em `127.0.0.1:4192` e rode `node scripts/commercial-map-performance/account-extras.cjs` com Playwright e Chrome instalados. O script aceita um módulo Playwright externo em `PLAYWRIGHT_MODULE` e um novo arquivo em `MAP_BENCH_OUTPUT`. Todas as chamadas à API são interceptadas localmente. [Roteiro](../../../scripts/commercial-map-performance/account-extras.cjs)
- A tabela usa medianas por visita e atribui o mesmo peso a cada rodada. A variação dentro de uma visita está no p50 e no p95 do CSV. Um aparelho com memória e GPU próprias ou um inventário operacional maior pode produzir resultados diferentes. A percepção de usuários e o comportamento em iPhone físico permanecem sem aferição. [Medições por rodada](medicoes.csv)
