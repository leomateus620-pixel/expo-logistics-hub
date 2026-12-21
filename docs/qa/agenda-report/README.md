# Agenda FENASOJA · Validação do relatório

Na Agenda FENASOJA, abra a Dashboard e procure **Relatório de eventos realizados** logo após os indicadores. Um administrador pode clicar em **Baixar PDF** sem preencher campos para incluir todo o histórico concluído da agenda em uso. A busca global e os gráficos mantêm seus próprios filtros.

## Prévia e formatos

**Detalhado** abre a seleção com uma ficha por evento. **Resumo visual** reúne os indicadores em uma ou duas páginas A4. Alternar o formato mantém os filtros. A miniatura do documento, a contagem, os dias com eventos e a duração acompanham a seleção. As [capturas de desktop](./resumo-desktop.png) e [celular](./resumo-celular.png) ocultam os números internos para revisão pública.

As colunas são atalhos de data. Cada uma mostra o total que o administrador obterá ao selecioná-la, inclusive encontros que atravessam o limite entre duas colunas. Use **Voltar ao período** ou toque outra vez na coluna ativa para recuperar os limites anteriores. A troca de largura entre as duas apresentações preserva os controles na memória da página, com a mesma sessão, organização, papel de administrador e modo.

## Como ler o resumo

- A seleção vem da mesma lista autorizada de eventos concluídos do detalhado. A distribuição temporal do PDF atribui cada encontro à primeira data dentro do recorte. A escala acompanha a extensão das datas. O pico diário inclui eventos em andamento em cada dia. Em caso de empate, a data mais antiga aparece.
- A duração soma os intervalos válidos dentro do recorte, incluindo noites quando a data final é posterior à inicial. O tempo ocupado conta minutos simultâneos uma vez. A média usa somente os encontros com duração calculável. O turno segue a hora de início cadastrada.
- Os percentuais por comissão e local usam o total selecionado. Cada comissão participa no máximo uma vez por encontro. Os quatro primeiros de cada grupo aparecem com barras e percentuais. O mesmo evento pode contribuir para mais de uma comissão.
- O quadro de pessoas usa os identificadores dos responsáveis e corresponsáveis da ficha e dos subeventos válidos. A função principal prevalece se a pessoa acumular os dois papéis. Nomes avulsos ficam no detalhado. Os monogramas usam iniciais. A coluna **Com vínculo** informa quantos eventos têm responsável identificável, e **Da pessoa** indica quantos envolvem o destaque daquele mês. Ambos usam o total do mês como denominador.
- O resumo compacto reúne até três pessoas em um único mês. Quando há mais dados, a segunda página comporta até dez destaques gerais conforme o espaço e até 36 meses com eventos, priorizando os mais recentes. O total e os gráficos de evolução sempre consideram o recorte inteiro. Quando sobra espaço, aparece a distribuição por dia da semana.
- O símbolo oficial vem dos arquivos de marca da aplicação. A animação curta da folha usa Motion e respeita a preferência de movimento reduzido. O PDF usa fontes incorporadas, texto pesquisável e desenhos vetoriais. A geração ocorre em um worker local, com nova verificação de acesso antes do download.

## Arquivos de regressão do detalhado

O [PDF de novembro](./agenda-fenasoja-realizados-2026-11-01-a-2026-11-30.pdf) é o arquivo baixado pelo Chrome com dados fictícios. A [primeira página](./report.png) mostra o resumo dos filtros e os subeventos. A segunda mostra a lista em colunas. Os marcadores do leitor de PDF permitem ir direto ao mês ou evento. Os nomes e registros das capturas também são sintéticos.

| Evidência | Resultado esperado |
| --- | --- |
| [Desktop](./desktop.png) e [tema escuro](./desktop-dark.png) | 8 eventos de novembro. |
| [Chrome](./mobile.png) e [WebKit](./webkit.png) a 375 px | Uma coluna, datas centralizadas e ação de largura integral. |
| [Página 5 de 12](./people-5.png) | A continuação identifica evento, data e seção de convidados. |
| [Comissão Central](./aliases.png) de 15/07 a 20/12/2026 | Uma opção reúne oito encontros fictícios, inclusive um vinculado por dois subeventos. |
| Mapa Comercial no [desktop](./map-1440.png) e [celular](./map-375.png) | Configurar mapa usa a linha de ações sem aumentar o card. |

## Comissões e locais históricos

O cenário `aliases` usa 128 eventos fictícios de 15/07 a 20/12/2026. Há uma única opção para a Comissão Central. Ela reúne o vínculo atual e o nome histórico dos subeventos. Comissão Central Norte continua separada. A Sala dos Voluntários é distinta da Casa FENASOJA mesmo quando o endereço menciona a Casa. O texto original dos locais livres permanece nas fichas.

| Comissão | Local | Eventos esperados no card e no PDF |
| --- | --- | ---: |
| Todas | Todos | 128 |
| Central | Todos | 8 |
| Central | Casa FENASOJA | 3 |
| Central | Centro Cívico | 2 |
| Central | Sala dos Voluntários | 2 |
| Todas | Casa FENASOJA | 4 |

A soma dos três locais destacados chega a sete. A Central também tem um encontro na sede. Os números acima são exclusivos da simulação. O relatório real depende dos eventos com conclusão registrada e disponíveis na sessão.

## Reproduzir os downloads

O roteiro usa Playwright, um Chrome local e o WebKit do Playwright. O verificador usa Python com pypdf e Pillow. São ferramentas externas de QA. O aplicativo usa as dependências do `bun.lock`. A partir da raiz, inicie a prévia com a URL sintética de loopback.

```sh
bun install --frozen-lockfile
VITE_SUPABASE_URL=http://127.0.0.1:55291 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic npm run build
npm run preview -- --host 127.0.0.1 --port 55291 --strictPort
```

Em outro terminal, use o ambiente que contém o Playwright e indique o executável de Chrome em `CHROME` se ele estiver fora do caminho padrão do macOS. A sessão e as respostas do Supabase são simuladas no navegador. O roteiro bloqueia acessos externos.

```sh
export QA="$(mktemp -d)"
for scenario in aliases desktop mobile webkit volume people long retry future undated portal
do
  node scripts/agenda-report/browser.cjs "$scenario" || exit 1
done
python scripts/agenda-report/verify.py
pdftoppm -png -scale-to 1000 "$QA/desktop-visual.pdf" "$QA/resumo"
pdftoppm -png -scale-to 1000 "$QA/future-visual.pdf" "$QA/periodo-longo"
pdftoppm -png -scale-to 1000 "$QA/desktop.pdf" "$QA/demo"
pdftoppm -png -scale-to 1000 -singlefile "$QA/desktop.pdf" "$QA/report"
pdftoppm -png -scale-to 1000 "$QA/people.pdf" "$QA/people"
pdftoppm -gray -png -scale-to 1000 -singlefile "$QA/desktop.pdf" "$QA/gray"
```

A medição em milissegundos cobre o clique até o arquivo salvo, inclusive a reconfirmação simulada de acesso. O contador de rede distingue o módulo de geração do pedido a `org_members`. O roteiro confere os deslocamentos de página 0, 500 e 1.000. O Python abre os arquivos, compara os títulos e nomes esperados, valida o tamanho A4 e confere a numeração de todas as páginas. O ensaio de recuperação interrompe o carregamento do módulo na primeira tentativa. O ensaio do Portal mede 13 larguras de 320 a 1.440 px e exercita Enter e Esc.

O roteiro também confere os atalhos por teclado, a rotação, a continuidade de julho de 2026 a dezembro de 2028, o agrupamento em trimestres, o limite de duas páginas e a identidade da imagem nas duas posições do resumo. Os cenários de regressão usam dados isolados. Para conferir registros da organização, use o acesso administrativo da Agenda e conserve os PDFs com nomes apenas em ambiente autorizado.

Após a verificação, encerre a prévia. A compilação acima é exclusiva para teste local. Para compilar com a configuração habitual, execute `npm run build` em um terminal sem as variáveis sintéticas.
