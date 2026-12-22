# FENASOJA | Entrada pública dos mapas

A [raiz do mapa](https://mapafenasoja.com/) abre a escolha de destinos sem login. O endereço com www continua apontando para a raiz canônica. O domínio da Gestão e os ambientes de prévia mantêm a entrada interna. Links dedicados, parâmetros do parque e QR continuam abrindo seus destinos diretamente.

O cartão inteiro é um link. O destaque **Entrar** acompanha o ícone e o nome da área. **Todos os mapas** (ou **Mapas** em telas compactas) volta à seleção, inclusive para quem veio de um link compartilhado. Quando há uma entrada reconhecida no histórico, o retorno recupera o cartão e a posição de rolagem. A página consulta novamente as publicações e foca a seção se o cartão saiu do ar.

## Evidências

[Gravação de 17 s](fluxo.mp4) da escolha do Pavilhão 14, retorno, Exporural, retorno e Parque Completo. As esperas de carregamento foram encurtadas. [Antes](antes.png), a raiz recebia HTTP 200 com o título da Gestão e exibia um aviso de link inválido.

![Comparação da referência com a página pública em computador e celular](comparacao.jpg)

[1440 × 900](mapas-1440.png) · [1366 × 768](mapas-1366.png) · [768 × 1024](mapas-768.png) · [390 × 844](mapas-390.png) · [360 × 800](mapas-360.png) · [WebKit](webkit.png)

## Destinos verificados em 22/12/2026

Chrome em sessão anônima, com a compilação de produção servida localmente por HTTPS nos nomes de domínio e consultas aos dados públicos reais. Foram conferidos o endereço completo na memória do navegador, o escopo e o título, a cena pronta e o retorno à seleção. As quantidades são as observadas na visita e podem mudar.

| Destino | Slug ou caminho | Publicado | Mesmo link da Gestão | Resultado |
| --- | --- | --- | --- | --- |
| Pavilhão 1 | `pavilhao-1` | Sim | Sim | Planta com 190 espaços |
| Pavilhão 3 | `pavilhao-3` | Sim | Sim | B6 com 214 espaços |
| Pavilhão 5 | `pavilhao-5` | Sim | Sim | Floriculturas com 81 espaços |
| Pavilhão 8 | `pavilhao-8` | Sim | Sim | Planta com 114 espaços |
| Pavilhão 12 | `pavilhao-12` | Sim | Sim | Planta com 258 espaços |
| Pavilhão 13 | `pavilhao-13` | Sim | Sim | Planta com 104 espaços |
| Pavilhão 14 | `pavilhao-14` | Sim | Sim | B2 com 186 espaços |
| Exporural | `exporural` | Sim | Sim | Setor com 108 espaços |
| Indústria, Comércio e Serviços — área externa | `industria-comercio-servicos-externo` | Sim | Sim | Área externa com 105 espaços |
| Espaço do Automóvel | `espaco-automovel` | Sim | Sim | Conjunto com 64 espaços |
| Parque Completo | `/parque-completo` | Sim | Sim | Parque em 3D |

## Origem dos dados e implantação

- A [PR 326](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/326) introduziu a consulta de leitura `public_map_directory()`. O Lovable aplicou as migrações 0059 e 0060 (verificação). As duas constam no histórico do banco com os mesmos hashes dos arquivos. A entrega da página depende da publicação da versão da interface que consome essa consulta.
- A consulta confere o vínculo aprovado, o projeto, o escopo ativo, a validade e a revogação. Retorna somente slug e token vigente. Os papéis `anon` e `authenticated` receberam os mesmos dez destinos distintos. O Pavilhão 7 ficou fora. O acesso anônimo à função administrativa continua bloqueado e as políticas das tabelas foram preservadas.
- Os dez pares conferem com os registros usados pela Gestão e foram aceitos pelo resolvedor. Os dois fluxos montam os links com `publicAreaUrl` e a mesma versão `?v=2`. O parque usa a verificação de publicação independente e `PUBLIC_PARK_URL`. Nenhum link ou QR foi criado, rotacionado ou suspenso.
- Para reverter, publique a versão anterior da interface e retire a função em migração posterior conforme indicado na 0059. Preserve o histórico de migrações e os vínculos existentes.

## Validação

- Com o cache desativado no Chrome, a raiz fez 51 requisições HTTP e transferiu 492.675 bytes. As únicas consultas de dados foram a lista e o estado do parque. O clique no Pavilhão 14 acrescentou 283 requisições e 2.021.030 bytes até a planta pronta. A raiz não iniciou WebGL, inventários ou módulos da Gestão. Medição local por Chrome DevTools Protocol, com telemetria de visitas desativada.
- Conferidos HTML inicial, prévias sociais, URL canônica, recarga, campanha, links antigos, lista, setor do parque, endereço desconhecido e token inválido. Portal, raiz e mapa comercial da Gestão exigiram login. Foi verificada a resolução do QR ativo no banco e simulada a resposta dos QR ativo e expirado no navegador.
- Teclado, nova aba, toque, voltar, avançar, rotação e rolagem passaram. Texto em 100% e 200% conferido em 13 larguras de 320 a 1366 px. A análise axe da entrada em desktop não apontou violações. WebKit com identificação de WhatsApp e telas móveis emuladas, sem teste em aparelho físico.
- Atraso, falha parcial, nova tentativa, saída de um cartão, inclusão explícita e parque pausado foram simulados. O PostgreSQL isolado cobriu escopo, expiração, rotação, revogação e acessos. A cópia na Gestão foi exercitada em teste de componente. O isolamento da sessão foi verificado nas requisições e nos dois papéis do banco, sem usar uma conta administrativa no navegador.
- Passaram `npm run typecheck`, `npm test` (1.319 testes em 160 arquivos), `npm run build`, ESLint dos módulos novos e testes SQL em PGlite.
