# Materiais, escala e limites da referência

![Bancada das texturas ativas](bancada.webp)

A primeira coluna repete cada amostra 4 × 4. A segunda projeta os mesmos pixels em perspectiva para tornar a repetição aparente. A terceira mostra contexto no mapa em escala 1:1. A resposta à luz deve ser julgada no [percurso](percurso.webp) e nos [recortes](recortes.webp). A bancada usa os mapas realmente vinculados aos materiais da cena. Uma peça no recorte pode usar mais de um deles.

## O que pertence a cada prédio

O cruzamento usa o identificador do cadastro de QA e [os perfis da arquitetura](../../../src/features/commercial-map/data/pavilionArchitecture2026.ts). Os horários abaixo identificam os JPEG do conjunto de 30/10/2026. A relação entre Pavilhão 3 e **B6** vem do cadastro. O comprador, o módulo e o número de exibição continuam independentes desse código.

| Código | Nome no parque | Referência do modelo | Tratamento |
|---|---|---|---|
| B1 | Pavilhão 1 | 10.39.51 (2), frente e lateral esquerda | Cobertura baixa oculta, concreto e caixilhos |
| B6 | Pavilhão 3 | 10.39.49 (1) e 10.39.49, frente | Três vãos, chapas, montantes, fechamento pintado e vidro |
| B8 | Pavilhão 5 | IMG_1765 a 1767, 19/11/2026 | Cobertura longitudinal baixa com eixo transversal X |
| B10 | Pavilhão 7 | Cadastro e referência comercial do P7 | Modelo existente sem substituir materiais por uma foto de outro prédio |
| B4 | Pavilhão 8 | 10.39.50 (3) e (2), frente | Duas águas e revestimento em faixas |
| B3 | Pavilhão 12 | 10.39.51 e 10.39.50 (4), frente | Dentes de serra, chapa e fachada |
| B5 | Pavilhão 13 | 10.39.50 (1) e 10.39.50, frente | Duas águas e identidade deslocada. Planta e módulos intactos |
| B2 | Pavilhão 14 | Cadastro, duas seções no modelo existente | Concreto e zinco do modelo original |
| B9, D4 | Pecuária e implantação rural | Galpões da Pecuária e reconstrução rural do projeto | Materiais próprios e luz do exterior |
| B12 | Sede Fenasoja, Casa Fenasoja no modo visita | FenasojaHeadquarters | Geometria e preparação existentes |
| D1 | Alameda Gastronômica | GastronomicAlameda | Pilares, cobertura contínua e emblemas independentes |
| C1 | Centro de Eventos Fenasoja | FenasojaEventCenter | Painéis, identidade e acesso preservados |
| G, J | Árvore Lunar e Parque de Diversões | Marcos próprios do projeto | Ativação, visibilidade e interação preservadas |

Só os seis perfis fotográficos passam pela biblioteca de superfícies de PhotoReferencedPavilion. Os demais recebem as mudanças comuns de ambiente, vias e vegetação conforme as camadas autorizadas. Os anexos cadastrados e as [pranchas históricas](../park-appearance/materiais.webp) delimitam a interpretação. Não houve levantamento dimensional novo. As vergas, rufos, beirais, molduras e peitoris modelados foram mantidos. Não foram inventados vãos, fixações ou interiores.

## Representação e custo

| Recurso | Origem e uso | Escala e canais | Bytes no disco | KiB com mipmaps¹ |
|---|---|---|---:|---:|
| park-asphalt-v1.webp | Síntese própria com ImageGen para este projeto, sem imagem de terceiros | 512² · RGB sRGB · 320 px/m | 88.040 | 1.365 |
| warm-metal-v1.webp | Acervo do projeto | 256² · RGB sRGB · 160 px/m | 1.272 | 341 |
| warm-grass-v2.webp | Acervo do projeto | 512² · RGB sRGB a 1,60 m e densidade A a 48 m | 151.688 | 1.365 |
| warm-woodland-v1.webp | Acervo do projeto | 256² · RGB sRGB a 1,60 m | 22.476 | 341 |
| woodland-cover-v2.png | Máscara territorial do projeto | 256² · RGBA linear | 21.303 | 341 |
| warm-interior-floor-v1.webp | Acervo do projeto, interior | 256² · RGB sRGB | 3.724 | 341 |
| Zinco, pintura e revestimento | Canvas procedural do projeto | 256² por textura · 64 px/m | 0 | 341 cada |
| Tijolo | Canvas procedural do projeto | 512² · 128 px/m, 18 × 60 fiadas por amostra | 0 | 1.365 |

¹ Orçamento de RGBA8 em nível base × 4/3. O navegador e o driver podem alocar de forma diferente. A tabela não soma novamente um mesmo objeto usado como cor e relevo. A procedência dos arquivos anteriores e seus IDs de geração estão no [inventário original](../park-appearance/materiais.md). Mantêm-se as condições de uso do acervo. A amostra nova é sintética e integra esta entrega para uso no projeto. Não se declara licença pública adicional nem equivalência a uma ortofoto de Santa Rosa.

O [preparo offline](../../../scripts/commercial-map-performance/prepare-asphalt.cjs) usa uma amostra quadrada ortogonal de asfalto seco, ajusta a média do cinza, mistura bordas opostas e codifica WebP a 76. O arquivo publicado é o material final. A imagem anterior à calibração não entra no cliente. O asfalto procedural já existe no primeiro desenho e continua funcionando se o WebP falhar. O mapa de cor opcional ocupa mais uma textura. Os mapas físicos de escala maior continuam independentes. O ensaio não mediu um transcodificador KTX2 em telefone físico. Seu custo e a comparação com uma ortofoto local ficam em aberto.

## Decisões verificáveis

- **Chapa e vidro.** Uma unidade de cena vale 6,67 m. A base de 0,60 unidade cobre 4 m. Há 40 nervuras por amostra de relevo e 1,60 m por amostra opcional de cor. As coordenadas de cor, altura, normal e rugosidade seguem o mesmo eixo local. A frequência da nervura perde peso entre 2,2 e 5,2 cm por pixel. A resposta especular varia discretamente entre chapas de 1 m. O zincado existente é um mapa de cor sRGB também usado para relevo. O canal decodificado continua a mesma fonte de altura, sem reinterpretar dados de normal como cor. A oclusão da moldura afeta a iluminação indireta e usa as dimensões da instância. Não há captura por janela.
- **Rua.** As faces dos cruzamentos tinham ordem de vértices invertida em relação a +Y. A correção usa o mesmo X/−Z do topo extrudado e conserva limites e elevação. O agregado é estável no terreno e não tem remendo periódico pintado. A via posterior preserva seu sistema de fitas. A perturbação secundária da normal fica desativada onde já existe normal mapeada. Concreto, acesso, brita, solo compactado e guias continuam nos materiais de origem.
- **Copa.** Mantidos atlas, distribuição, sementes e recorte de 0,32 com profundidade. O suporte geométrico e as UVs diminuem juntos nas margens vazias. A direção de iluminação das folhas varia por vértice, com contraluz cúbica orientada pelo sol. A casca do piloto chega aos troncos com atlas. Não há uma segunda copa semitransparente. Árvores especiais e espécies com modelos próprios mantêm seus desenhos. A cobertura alfa dos mipmaps usa a filtragem já existente.
- **Céu.** A contribuição física diurna cresce de 8% para até 34% antes do ajuste de cor da baixa altitude. Quatro leituras do ruído compartilhado substituem a faixa de ondas. Uma amostra deslocada para o sol ilumina a borda. A projeção equiretangular do reflexo passa a usar a meia-volta de atan2 da versão instalada. Permanecem a transição do horizonte, a direção do sol, a exposição, a névoa e o caminho de saída do compositor. O teste de gradiente não constitui medição fotométrica de uma manhã real.
- **Recursos.** As camadas de acabamento são removidas por consumidor e a última saída recompõe o estado inicial. A assinatura dos programas identifica os dois eixos de cobertura e os ganchos de vidro, céu e folhagem. O cache de texturas continua por renderer. A publicação utiliza a mesma luz estática, sem importar ferramentas privadas.

![Passes do material](passes.webp)

O diagnóstico substitui apenas a saída dos materiais Standard e Lambert. A normal é vista pela câmera. Preto na rugosidade também pode indicar Lambert. As UVs de superfícies sem relevo mostram a repetição do mapa de cor. A profundidade é exponencial. A máscara de sombra representa a luz direta. Materiais especializados, céu e textos podem manter a cor original.

![Controles separados](separacao.webp)

As três posições de céu desligam nuvens na candidata. No ensaio das folhas a versão central mantém o recorte e a casca da candidata e desliga a transmissão. Na via cada coluna retira um componente, mantendo os demais. Os desligamentos ocorrem apenas no navegador de ensaio.
