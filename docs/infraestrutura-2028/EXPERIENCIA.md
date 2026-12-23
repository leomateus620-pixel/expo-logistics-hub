# Infraestrutura no navegador

## Operação

1. No início do turno, confirme a edição e o horário da última sincronização no menu lateral. Em **Equipes de campo**, confira responsável, integrantes, período e disponibilidade. A faixa de progresso usa a hora do servidor em São Paulo. O término já está fora do turno. Em caso de falta de rede, a equipe vê a defasagem no conteúdo.
2. Na sala, use **Em triagem** para validar um pedido. Se outra pessoa ligar, registre a origem e o mesmo local e entrada. A ficha preserva o contato adicional. Confirme o local antes de despachar. **Próximos atendimentos** contém até três pedidos prontos. **Ver todos** abre a seleção correspondente. Os filtros de período e setor acompanham o percurso.
3. Em campo, abra **Meu próximo atendimento**. Localize o ponto, registre chegada e visite o local. Em caso de impedimento, selecione o responsável pela pendência, informe causa e orientação e fotografe ou justifique a falta da imagem. Confira o retorno do servidor. Se a equipe mudar durante a queda da rede, mantenha a anotação e peça à central que confira a atribuição.
4. Quando a pendência do expositor for resolvida, use **Já está pronto** no acompanhamento privado. A central acompanha o mesmo protocolo na fila. Na pendência interna, trate a providência antes de retomar. Abertura do WhatsApp com mensagem preparada continua pendente de comprovação.
5. No almoxarifado, leia a etiqueta ou procure o material. A coluna **Livre** mostra o saldo apto menos reservas, com a unidade da variante. Na coleta, identifique o local e a custódia, confira quantidades por condição e registre o endereço de retorno. Confira a devolução parcial antes de encerrar o empréstimo.
6. No fechamento, confira as exceções de atendimento, materiais, obras, documentos e o saldo após compromissos segundo o perfil. Na TV, o horário permanece visível. Em **Relatórios**, confirme a edição e o intervalo antes de conferir o detalhe e exportar.

## Verificações de interface em homologação local

Os roteiros abaixo vivem em `scripts/infraestrutura`. Cada execução de navegador usa PostgreSQL 17.6 descartável, migrações do checkout e PostgREST 16.8. A autenticação e as superfícies institucionais de leitura são locais e controladas. As chamadas `infra_*` chegam ao banco. Os artefatos de cada execução ficam em `$INFRA_EVIDENCE`. Nomes e documentos dos ensaios são fictícios. A coluna de resultado delimita a verificação realizada nessa rodada.

| Casos | Roteiro | Resultado observado | Evidência |
|---|---|---|---|
| N01, N02 | `experience-navigation.mjs` com inventário local | Aprovado para a raiz, 14 destinos com recarga, seleção no menu, Equipe, Agenda, Tarefas, Documentos e outra comissão. Google Agenda e Notificações abriram e fecharam sem conectar contas. O seletor de edição ficou restrito ao menu e o lançador de IA ficou ausente na Infraestrutura | `navigation.json`, `menu-celular.png` |
| N03, N04, N06 | `experience-navigation.mjs`, `experience-flows.mjs`, `experience-scope.mjs`, `service.mjs` | Aprovado para escala por referência, colisão, perfis exercitados, vínculo, perda de concessão, expiração e retorno à lista filtrada. As 22 relações externas monitoradas permaneceram iguais | `escopo.json`, `equipes.png`, `conflito.png` |
| N05 | `experience-layout.mjs`, `experience-reader.mjs`, `experience-header.mjs` | 270 verificações em 39 estados no Chrome, em larguras de 320, 360, 375, 390, 768, 1024, 1366 e 1920 px. Verificações de estouro, altura de controles, foco, QR decodificado, texto a 200% e axe sobre o conteúdo operacional. O leitor virtual Guidepup percorreu menus, controles, filtros e retorno de foco. O ensaio em WebKit usa janela emulada. Validação presencial com usuários e aparelhos físicos permanece fora desse ensaio | `leitura-virtual.json`, `survey-layout.json`, `ampliado-200.png`, `qr.png`, `webkit-layout.json` |
| F01, F04, F09 | `journey.mjs`, `experience-flows.mjs`, `service.mjs` | Aprovado para a jornada isolada com duas origens, dois contatos, um pedido, duas visitas, uma foto e uma conclusão. Conflito e reatribuição no retorno da rede exercitados | `journey.json`, `campo.png`, `impedimento.png`, `visita-sem-rede.png`, `reatribuido.png` |
| O01, O05, O07 | `experience-stock.mjs`, `experience-custody.mjs` | Aprovado para estoque de 180 m aptos e 140 m livres, leitura autenticada da etiqueta, devolução parcial, avaria, vistoria e recolhimento de provisória | `estoque.png`, `etiqueta.pdf`, `emprestimo-parcial.png`, `recolhimento-celular.png` |
| O09 | `experience-history.mjs` | Aprovado para importação, rejeição de duplicata, reconciliação de 400 detalhados com 600 agregados e reversão | `historico-previa.png`, `historico-consolidado.csv` |
| D01, D02, D03 | `experience-safety.mjs`, `experience-letters.mjs`, `experience-evidence.mjs` | Aprovado após a revisão visual das três frentes para revisão de matriz, recebimento restrito, vencimento, substituição, numeração, minuta, anexo, revisão concorrente e negação de imagem interna | `safety.json`, `letters.json`, `evidence.json` |
| D05 | `experience-tv.mjs` | Aprovado para fila e panorama, atualização de 10 para 11 pedidos, uma carga de geometria, saída de rede e retomada. Inspeção dos campos retornados | `tv-fila.png`, `tv-parque.png`, `tv-sem-rede.png` |

## Reprodução

Use o servidor de desenvolvimento local na porta de `INFRA_TEST_PORT`, por padrão 4562. Configure `INFRA_TEST_SOCKET` no diretório privado do PostgreSQL de ensaio, `POSTGREST_BIN`, `PQ_LIB` quando aplicável, `INFRA_EVIDENCE` para a pasta de resultados e `INFRA_NAV_INVENTORY` com o conjunto de geometria autorizado. O ambiente de QA inclui Playwright, axe-core, pngjs e jsqr. Os testes de TV usam `INFRA_TEST_TV=1`.

```sh
node scripts/infraestrutura/experience-navigation.mjs
node scripts/infraestrutura/journey.mjs
node scripts/infraestrutura/experience-flows.mjs
INFRA_LAYOUT_FOCUS=1 node scripts/infraestrutura/experience-layout.mjs
INFRA_LAYOUT_ENGINE=webkit node scripts/infraestrutura/experience-layout.mjs
INFRA_LAYOUT_ALL=1 node scripts/infraestrutura/experience-layout.mjs
INFRA_TEST_TV=1 node scripts/infraestrutura/experience-tv.mjs
```

O cenário `rush(app)` de `experience-room.mjs` complementa as capturas após a preparação de `menus.mjs`. Adiciona turnos e pedidos por RPC e retrocede o histórico dos pedidos ainda na fila somente em banco descartável `infra_test_*`. As capturas de pressão usam dados de ensaio e não representam tempo real de espera da feira. Os documentos de teste não habilitam emissão oficial, assinatura, envio ou liberação técnica.


## Decisões de interface

A edição e o ano compõem uma única linha de texto com a mesma tipografia, sobre um fundo discreto. O ícone de camadas, o foco e a indicação de seleção usam dourado. A última leitura se alinha à esquerda do rótulo. O menu evita um segundo cabeçalho nas páginas. Google Agenda e Notificações compartilham uma superfície, com alvos independentes e acesso pelo teclado.

A [biblioteca de referências de Jakub Antalik](https://github.com/Jakubantalik/Libraries.dev) orientou a busca e as microinterações. O campo visível aceita a tecla `/` quando o foco não está em um campo ou diálogo. Escape limpa a pesquisa e uma segunda pressão devolve o controle à página. O detalhe dourado responde uma vez à entrada no campo. O foco continua visível sem animação. O comando de filtros exibe ajustes deslizantes e a quantidade ativa. No celular, o texto é substituído por um nome acessível e o espaço é reservado à ação do menu.

| Referência | Problema | Decisão aplicada |
| --- | --- | --- |
| [affectUI](https://github.com/flohoeller/affectui) | A central precisa identificar quem tomou a decisão anterior. | O histórico do pedido agrupa autor, origem, instante e orientação, com acesso à foto da visita. |
| [Motion](https://github.com/motiondivision/motion) | Uma resposta do servidor pode chegar enquanto a pessoa toca a fila. | A seleção permanece pelo identificador do pedido. As aberturas e confirmações usam transições curtas e respeitam movimento reduzido. |
| [Anime.js](https://github.com/juliangarnier/anime) | Uma variação na medição de uma etapa precisa ser compreendida na sequência da obra. | Os marcos e as medições têm uma ordem de leitura estável. O resumo não reinicia o movimento de todas as linhas. |
| [Remotion Skills](https://github.com/remotion-dev/skills) | A sala precisa sustentar a leitura de um quadro a distância. | A TV separa panorama e fila, mantém o foco ao atualizar e deixa a troca com o operador. |
| [Lottie Web](https://github.com/airbnb/lottie-web) | Uma operação pode falhar depois do primeiro toque. | O envio em curso e a confirmação de servidor têm mensagens distintas. O resultado continua legível sem animação. |
| [Manim](https://github.com/ManimCommunity/manim) | Quem confere uma falta precisa refazer o cálculo. | As parcelas de disponibilidade, comprometimento e falta ficam visíveis com a unidade da variante. |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | É fácil perder a relação entre um trecho e o marco da obra. | A ficha usa a mesma seleção do mapa, responsável e avanço. O trecho destacado permanece identificável ao abrir a obra. |
| [Konva](https://github.com/konvajs/konva) | O toque de inspeção não pode alterar uma geometria. | O modo de marcação é explícito. Mostra vértices e oferece desfazer e conferir antes de gravar. |
| [Two.js](https://github.com/jonobr1/two.js) | As redes precisam ser distinguíveis no papel e no telefone. | Simbologia vetorial, espessura e legenda separam os trechos. O recorte do aviso exclui os vizinhos. |
| [gifenc](https://github.com/mattdesl/gifenc) | Uma animação de comparação pode ocultar uma diferença pequena. | As imagens antes e depois ficam simultaneamente disponíveis na conferência. A comparação da cena permite revelar cada lado manualmente. |
| [Shifty](https://github.com/jeremyckahn/shifty) | O leitor precisa do número exato mesmo durante a interação. | Os totais são mostrados diretamente. As curvas de transição se aplicam à mudança de estado dos controles. |
| [LUME](https://github.com/lume/lume) | Ícones próximos podem encobrir lotes e esconder o ponto certo. | Os agrupamentos consideram a distância na cena. A seleção permite escolher cada filho e abrir a ficha. |
| [TweenJS](https://github.com/CreateJS/TweenJS) | Mudar de área durante uma animação pode deixar o foco fora do controle. | Os efeitos locais terminam ao desmontar a tela. A ficha devolve o foco ao controle que a abriu. |

As referências orientaram composição e comportamento. O projeto mantém o mesmo renderizador do parque e não acrescenta dependências de vídeo ou motores de animação à aplicação.

### Conferência de documentos e controles

Nos comprovantes a identidade vem do símbolo oficial e da tipografia. A data de aceite fica junto do evento. Local, itens, unidade e total ocupam campos próprios. A carta usa hierarquia de destinatário, assunto, corpo e assinatura. Os extratos têm colunas numéricas e cabeçalhos repetidos. Não há rodapé de fuso horário ou relógio de geração. As referências de composição foram o [manual de padronização documental da UFOP](https://ufop.br/sites/default/files/manual_de_padronizacao_de_documentos_2023.pdf#page=22), a [apresentação de documentos da Stripe](https://stripe.com/invoicing) e as [tabelas do USWDS](https://designsystem.digital.gov/components/table/). Os textos oficiais ainda precisam da homologação de cada modelo.

Na verificação foram considerados [contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [área dos controles](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e [controle de acesso a arquivos](https://supabase.com/docs/guides/storage/security/access-control). Os arquivos deste domínio ficam em relações privadas do PostgreSQL. A autorização acontece antes de devolver o conteúdo. Não é preciso criar bucket público.
