# Sessão e Mapa Comercial

## Como configurar

No portal, **Configurar mapa** fica no card do Mapa Comercial. A conta escolhe a qualidade de abertura, a aparência e a disponibilidade de chuva, modo noturno e rede hidrológica. **Salvar preferências** aguarda a confirmação do servidor. Uma falha deixa as escolhas no formulário e permite reenviar. A próxima abertura lê o perfil da conta no banco. Com o mapa já aberto, uma revalidação mantém a visita e a câmera.

O primeiro acesso de uma conta sem preferências usa Automática, Natural quente e os três extras disponíveis. O mapa público continua com a política visual do próprio link. Desmarcar uma ferramenta impede a importação da sua camada e a preparação associada na visita autenticada.

![Janela de preferências com o foco de teclado no interruptor da chuva](preferencias-portal.png)

No Chrome desktop e no WebKit móvel com o sistema em modo escuro, a superfície mede branco opaco. Título, rótulos e seletores atingiram contraste de 17,73 para 1. A descrição, o ícone de fechar e o interruptor desligado atingiram 7,10 para 1. O interruptor ligado atingiu 13,63 para 1 e o contorno de foco de 2 px atingiu 5,18 para 1. Os dois estados têm posições diferentes para o indicador.

## Reprodução pela rota do aplicativo

Base do incidente em `df3b4fb3e`. O comparativo do mapa usa o commit `18c50170` da PR, integrado à `main` com as migrações até `4a5bee754`. O último ajuste do portal foi exercitado com uma conta de acesso exclusivo ao setor. Foram usados builds de produção com diagnóstico explícito, a rota `/mapa-comercial`, o portal, a referência geográfica oficial empacotada e uma API local com contas e permissões sintéticas. Os rastros anotam fases, tipos de chamada, dimensões do buffer e mudanças de superfície. O registro contém apenas sinais técnicos e a etapa da interação. [Ocorrências antes e depois](ocorrencias.json)

| Interação | Antes | Depois |
| --- | --- | --- |
| Sair do mapa para o portal, voltar pelo histórico e reabrir o portal | A nova consulta de Gastronomia marcava a tela inteira como pendente, inclusive com vínculo e módulos conhecidos. O portal exibiu “Verificando seus acessos” | Destinos já autorizados ficaram disponíveis. A consulta pendente incidiu só nos módulos correspondentes |
| Foco seguido de visibilidade e `pageshow` com 150 ms de intervalo | Duas chamadas a `fenasoja_session_status` por retorno no roteiro | Zero dentro da janela de coalescência e uma após a janela. O Canvas permaneceu montado |
| Presidência com escopo, falha 503 na atualização e recuperação | O erro do inventário/vínculo retirou o Canvas. A recuperação montou outro | O mesmo Canvas permaneceu na falha temporária. Quando o servidor devolveu a remoção do vínculo, a rota retornou ao portal |
| Selecionar Pavilhão 1 ou 3 e entrar na planta | O leitor assíncrono pediu uma planta já construída pelo mapa de gestão. O `Suspense` da cena acionou novamente a preparação e o carregador, mesmo com o mesmo contexto gráfico | A seleção usa a planta já preparada, a ficha abre no exterior e a entrada apresenta a planta enquadrada. O exterior espera o enquadramento do pavilhão correspondente |
| Trocar rapidamente da estrutura B11 para B1 e B6 no campo móvel, confirmando com Enter | O campo já exibia B6 enquanto a consulta anterior ainda fornecia B11. No WebKit a ficha de B11 ficou aberta | A confirmação espera o resultado do texto submetido. A ficha e a planta finais pertencem ao Pavilhão 3 |
| Forçar LOW, HIGH e liberar no diagnóstico de Fluidez móvel | O manipulador mudou a largura do buffer de 390 para 526 e de volta para 390 entre quadros | A largura ficou em 390 dentro dos três eventos. Uma mudança efetiva ocorre no início do quadro R3F que vai apresentar a cena. O renderizador continua sob demanda |

No WebKit móvel, também repetimos o toque diretamente na superfície do Pavilhão 1 no Canvas, nas duas qualidades. Na base, o carregador apareceu no toque e na entrada. Na candidata, o toque abriu a ficha e depois a planta com o mesmo Canvas. O histórico voltou do interior ao portal e avançou novamente ao mapa.

![Sequência antes e depois no Pavilhão 1](pavilhao-1.jpg)

![Entrada, estrutura comum e troca para o Pavilhão 3](troca-rapida.jpg)

### Captura de quadros e dispositivos

Apple M5, macOS 26.6, Chrome 158.0.8127.108 em 1280 × 800 e emulação iPhone 13, e WebKit 26.5 com viewport e toque de iPhone 13. O roteiro incluiu arrastar, pan, zoom, ferramenta de vista, alternância de aba, ficha, entrada e saída dos pavilhões 1 e 3, estrutura comum, troca rápida, retorno ao portal e histórico. O navegador móvel Chromium também recebeu gestos nativos de arraste e pinça via CDP. No WebKit foram usadas capturas por etapa.

| Captura Chromium durante interações | Quadros antes | Quadros depois | Quadros pretos antes / depois |
| --- | ---: | ---: | ---: |
| Desktop · Fluidez | 381 | 378 | 0 / 0 |
| Desktop · Detalhe | 384 | 415 | 0 / 0 |
| Móvel · Fluidez | 427 | 361 | 0 / 0 |
| Móvel · Detalhe | 312 | 367 | 0 / 0 |

O critério de quadro preto foi pelo menos 95% da região central escura nos três canais (até 12 em 255). Amostragem do compositor com JPEG reduzido e inspeção visual das etapas. O relato de quadro preto independente do carregador não se reproduziu nas 1.504 amostras anteriores nem nas 1.521 posteriores. A alteração do buffer entre quadros foi reproduzida separadamente. A relação causal com o quadro preto relatado em aparelho físico segue em aberto.

Após a abertura, o roteiro corrigido terminou nos três ambientes em ambas as qualidades, com um Canvas e um contexto por visita e nenhuma perda de contexto. A saída da rota para o portal encerrou a visita. Voltar a uma nova visita pelo histórico manteve a barreira inicial. O intervalo p95 do `requestAnimationFrame` nas três rodadas de arraste ficou aproximadamente em 16,7–16,8 ms no Chrome antes e depois. No WebKit móvel variou de 44–50 ms antes para 62–80 ms depois nessa passagem única, com captura de tela e carga de máquina variáveis. Em uma segunda comparação no WebKit, com três visitas por versão e qualidade, sem capturas durante os gestos, a mediana do p95 dos quadros ativos em Fluidez foi de 18 ms nas duas versões (DPR 1). Em Detalhe passou de 19 para 20 ms (DPR 1,75). A comparação das preferências usou 36 visitas separadas. [Desempenho com extras opcionais](desempenho.md)

### Carregamento por perfil

O navegador de desktop gravou Fluidez, Clássico e os três extras desligados no servidor simulado após uma primeira resposta 503. Outra sessão de navegador, com armazenamento limpo e perfil móvel WebKit, abriu com as escolhas gravadas. A seleção de recursos na barra e na cena acompanhou cada combinação. Na conta autorizada somente para Exporural, o controle abriu no card do setor e o mapa integral continuou restrito.

| Recursos permitidos | Requisições e preparação observadas |
| --- | --- |
| Nenhum | Nenhuma camada opcional, worker de hidrologia ou etapa de preparação das três ferramentas |
| Só chuva | Camada e preparação da chuva |
| Só modo noturno | Camada de iluminação noturna |
| Só rede hidrológica | Catálogo, camada, preparação e worker de hidrologia |
| Todos | As três famílias de recursos |

### Sessão, regressões e publicação

- A vigência absoluta de 720 horas e a revogação são avaliadas no servidor nas operações autenticadas do PostgREST e nos três buckets privados do mapa. O catálogo do projeto confirmou o hook, a política restritiva do Storage, as três políticas de preferências por proprietário e a indisponibilidade da tabela para anônimos. [Política da sessão](../../fenasoja-login-verification.md)
- O PostgreSQL descartável passou em nove cenários, entre eles renovação, corte exato de 30 dias, acesso de outra conta, RLS e primeiro salvamento de conta sem perfil. O conector Lovable aplicou e versionou as migrações 0043–0046 no projeto principal. O conector exercitou o gatilho de perfil em transação revertida. As verificações do aplicativo usaram dados locais. Nenhuma venda, cobrança ou contrato real foi criado.
- Em navegador com API local, a conta administrativa entrou e saiu do Modo Vendas e abriu a Agenda. Um contexto de navegador anônimo consultou a lista por link público e exibiu “Link indisponível” ao abrir o link revogado.
- Typecheck e build de produção passaram. Os 207 testes focados passaram, incluindo portal, sessão, presidência, recuperação gráfica, carrinho, estados de checkout, preferências e links públicos. Na suíte completa passaram 4.685 de 4.765. Os 80 testes que falham também falhavam na base, que tinha 83 falhas. A comparação foi feita pelo nome de cada teste.
- No GitHub Actions do commit `18c50170`, passaram os fluxos de Alvorada, mapa público e arquitetura rural. Falharam os fluxos espacial, territorial, dashboard comercial, Memorial e Arena. Entre os motivos constam contratos de geometria e de dados já divergentes na base, a ausência do arquivo MemorialViewer esperado pela auditoria e o tempo limite da captura visual da Arena. [Verificações no GitHub](https://github.com/leomateus620-pixel/expo-logistics-hub/commit/18c5017005c7859f79fba6cfc6e0ac2d191a4a19/checks)
- Aceite pendente em Safari de iPhone físico, com credenciais reais de administração e presidência. A aprovação do frontend, a publicação pelo fluxo do projeto, a conferência da revisão servida e a repetição do roteiro publicado seguem pendentes.
