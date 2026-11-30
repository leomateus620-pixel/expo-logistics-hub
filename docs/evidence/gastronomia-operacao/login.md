# Entrada da Gastronomia

A comparação partiu de `/comissoes/gastronomia/dashboard` em uma janela anônima do Chrome. As capturas anteriores vieram de `fenasojagestao.com`. As posteriores vieram da aplicação React local na mesma rota. O navegador abriu a autenticação institucional nos dois casos.

| Janela CSS | Antes | Depois | Borda inferior do botão Entrar |
|---|---|---|---|
| 1440 × 900 | [Publicado](login-antes-1440x900.jpg) | [Implementado](login-depois-1440x900.jpg) | 642 → 574 px |
| 360 × 800 | [Publicado](login-antes-360x800.jpg) | [Implementado](login-depois-360x800.jpg) | 908 → 472 px |
| 360 × 480 | [Publicado](login-antes-360x480.jpg) | [Implementado](login-depois-360x480.jpg) | 908 → 472 px |

O e-mail no celular passou de y=700 para y=259. A entrada da senha e o botão Entrar ficaram acessíveis na primeira tela nas três janelas. A tela baixa continua rolável para chegar a Voltar ao portal. Os campos e o botão principal têm 48 px de altura. A ação de mostrar a senha e o retorno ao portal têm pelo menos 44 × 44 px. A verificação de reorganização em 720 × 450 px corresponde à área de layout de um desktop de 1440 × 900 a 200%. Em todos os recortes, a largura do conteúdo coube na janela.

1. O teclado passou de e-mail para senha, mostrar senha e Entrar. A alternância atualizou o tipo do controle e seu estado acessível. O envio vazio marcou os campos e devolveu o foco ao e-mail. [Validação em tela baixa](login-depois-validacao-360x480.jpg)
2. Enter enviou as credenciais fictícias uma vez. Uma segunda submissão durante a espera manteve a mesma tentativa. O botão ficou desabilitado e a resposta de erro permitiu tentar novamente com o texto preenchido. O navegador interceptou a chamada da API antes que ela deixasse a máquina. [Envio](login-depois-validando-1440.jpg) · [Erro](login-depois-erro-1440.jpg)
3. Em uma execução separada, um adaptador de autenticação de teste produziu sucesso. A confirmação levou ao painel. Um teste de componente cobriu o retorno a Gastos por ponto com dia e ponto na URL. O mesmo conjunto cobriu credenciais colocadas no DOM por um gerenciador de senhas e a preservação dos campos após falha. [Confirmação](login-depois-confirmado-1440.jpg)
4. Abrir `/login/exporural` conservou o título da ExpoRural e sua composição própria. A suíte de autenticação cobriu também Agenda, Restaurante e Arena, Logística, Financeiro, Mapa Comercial, Indústria, Comércio e Serviços e slug desconhecido.

| Medição no Chrome | Contraste |
|---|---:|
| Rótulos de e-mail e senha, título e link Voltar ao portal | 16,97:1 |
| Texto do botão em repouso, foco, envio e confirmação | 10,71:1 |
| Texto do botão sob o ponteiro | 12,77:1 |
| Erro de campo obrigatório | 8,50:1 |
| Erro de credenciais | 7,56:1 |

O ensaio compara duas capturas PNG do mesmo estado, uma com o texto visível e a outra com os glifos transparentes. A razão usa luminância sRGB do texto renderizado e da superfície subjacente, considerando a opacidade efetiva. O registro usa o percentil 98 dos pixels alterados para privilegiar o interior dos traços sobre as bordas suavizadas. A medição revelou 2,67:1 no botão desabilitado antes da correção. A nova verificação mediu 10,71:1. O foco pelo teclado teve contorno contínuo de 2 px. [Medições anteriores](login-antes-medidas.json) · [Medições posteriores](login-depois-medidas.json)

O ensaio de navegador está em `scripts/gastronomia-operacao/login-qa.cjs`. Os modos `antes` e `depois` usam, respectivamente, a página pública e a aplicação em 127.0.0.1:4194. A suíte `src/test/loginExperience.test.tsx` utiliza a autenticação simulada já empregada nos testes do portal. Nenhuma credencial de produção foi usada.
