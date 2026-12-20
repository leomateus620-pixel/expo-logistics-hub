# Agenda FENASOJA · Validação do relatório

Na Agenda FENASOJA, abra a Dashboard e procure **Relatório de eventos realizados** logo após os indicadores. Um administrador pode clicar em **Baixar PDF** sem preencher campos para incluir todo o histórico concluído da agenda em uso. A busca global e os gráficos mantêm seus próprios filtros.

O [PDF de novembro](./agenda-fenasoja-realizados-2026-11-01-a-2026-11-30.pdf) é o arquivo baixado pelo Chrome com dados fictícios. Os nomes e registros das capturas também são sintéticos.

| Evidência | Resultado esperado |
| --- | --- |
| [Desktop](./desktop.png) e [tema escuro](./desktop-dark.png) | 8 eventos de novembro. |
| [Chrome](./mobile.png) e [WebKit](./webkit.png) a 375 px | Uma coluna, datas centralizadas e ação de largura integral. |
| [Página 5 de 10](./people-5.png) | A continuação identifica evento, data e seção de convidados. |
| Mapa Comercial no [desktop](./map-1440.png) e [celular](./map-375.png) | Configurar mapa usa a linha de ações sem aumentar o card. |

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
for scenario in desktop mobile webkit volume people long retry portal
do
  node scripts/agenda-report/browser.cjs "$scenario" || exit 1
done
python scripts/agenda-report/verify.py
pdftoppm -png -scale-to 1000 "$QA/desktop.pdf" "$QA/demo"
pdftoppm -png -scale-to 1000 "$QA/people.pdf" "$QA/people"
pdftoppm -gray -png -scale-to 1000 -singlefile "$QA/desktop.pdf" "$QA/gray"
```

A medição em milissegundos cobre o clique até o arquivo salvo, inclusive a reconfirmação simulada de acesso. O contador de rede distingue o módulo de geração do pedido a `org_members`. O roteiro confere os deslocamentos de página 0, 500 e 1.000. O Python abre os arquivos, compara os títulos e nomes esperados, valida o tamanho A4 e confere a numeração de todas as páginas. O ensaio de recuperação interrompe o carregamento do módulo na primeira tentativa. O ensaio do Portal mede 13 larguras de 320 a 1.440 px e exercita Enter e Esc.

Após a verificação, encerre a prévia. A compilação acima é exclusiva para teste local. Para compilar com a configuração habitual, execute `npm run build` em um terminal sem as variáveis sintéticas.
