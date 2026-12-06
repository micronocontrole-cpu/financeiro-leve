# Robô do WhatsApp do Micro no Controle

O dono manda áudio ou texto do jeito que fala. O robô entende, mostra o que entendeu com botões, e só anota depois do "Está certo".

## Como funciona
1. A Meta (API oficial, sem intermediário) entrega a mensagem em `https://micronocontrole.com/api/whatsapp`.
2. Áudio é transcrito na própria Cloudflare (Workers AI, Whisper large v3 turbo). A cota grátis dá cerca de 200 minutos por dia.
3. O texto passa pelo mesmo motor do "Falar" do app (`app/falar.js`) e pelos ajustes de `lib/robo.js`: separa vários lançamentos numa fala só, entende fornecedor que "deixou e foi 320", fiado pago, fiado levado, contas, horários.
4. O robô responde com botões (Está certo / Corrigir; Já paguei / Vou pagar). Nada é salvo antes da confirmação.
5. Os lançamentos ficam no Supabase (`supabase/005_whatsapp.sql`), só acessíveis pelo servidor.

Comandos: "oi" ou "menu" (botões), "contas", "quem me deve" (lista para tocar e gerar a cobrança), "resumo", "vence dia 10" (ajusta a última conta sem data).
Teste grátis: 30 lançamentos por número. Depois, pede para assinar.

## O que não usamos, e por quê
- Twilio, MessageBird, Vonage e outros intermediários: cobram por cima da Meta. A API oficial direta é mais barata.
- Z-API, Evolution API, Baileys: não oficiais, risco de banimento do número.
- Postar no Status por API: não existe na API oficial. O Status é postado à mão.
- Inteligência artificial para entender: não, por enquanto. Regras fixas entendem os casos comuns e não inventam valor. IA entra só para o que as regras não pegarem, e depois de medir.

## Para ligar (uma vez)
1. Supabase › SQL Editor: rodar `supabase/005_whatsapp.sql`.
2. Meta for Developers (conta do micronocontrole@gmail.com): criar app do tipo Business › produto WhatsApp. Usar o número de teste da Meta no piloto (manda para até 5 números cadastrados).
3. Cloudflare Pages › micronocontrole › Settings:
   - Variables (como segredo): `WA_VERIFY_TOKEN` (uma senha inventada), `WA_APP_SECRET` (App Settings › Basic), `WA_TOKEN` (token do usuário do sistema), `WA_PHONE_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
   - Bindings: Workers AI com o nome `AI`.
4. Meta › WhatsApp › Configuration: Callback URL `https://micronocontrole.com/api/whatsapp`, Verify token = o mesmo `WA_VERIFY_TOKEN`, assinar o campo `messages`.
5. Mandar "oi" do celular cadastrado.

Sem as variáveis, o endpoint recusa tudo (resposta 401): não há risco de ficar aberto.

### Situação (01/12/2026)
- App da Meta "Micro no Controle": ID 1173116241790703, portfólio 1425407549086552 (não verificado).
- Número de teste +1 555 175-6947, Phone Number ID 1507068592485963, conta do WhatsApp 29497415943248097.
- Cloudflare: binding `AI` (Workers AI), `WA_PHONE_ID` e `SUPABASE_URL` já cadastrados. Faltam os segredos (`WA_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `SUPABASE_SERVICE_KEY`), que o dono cola.
- 02/12: token permanente do usuário do sistema "robo" (acesso total à conta do WhatsApp e ao app), app publicado (modo desenvolvimento não entrega mensagens reais), webhook verificado com o campo messages.
- Supabase novo não dá acesso às tabelas criadas no SQL Editor: o `grant ... to service_role` no fim do 005 é obrigatório.
- Celular brasileiro chega às vezes sem o 9; `numeroBR()` põe o 9 antes de responder.
- Diagnóstico: `GET /api/whatsapp?diag=<WA_VERIFY_TOKEN>` mostra variáveis, banco, token, permissões e o último evento de cada tipo (recebida, enviada, envio com erro, assinatura recusada, erro).
- Número de teste americano não fala com celular brasileiro (erro 130497, restrição de mensagens entre países). Decisão: o robô usa o número da empresa +55 61 8225-4407 (conta de mensagens "Micro No Controle" 1328661309075035, Phone Number ID 1092382313957818), que sai do app WhatsApp Business.
- 03/12: ao apagar a conta no app, a Meta removeu número e conta antigos. Criada conta nova "Micro no Controle" (1696142825629263) com o 4407 (Phone Number ID 1509448208914369), CONNECTED/VERIFIED/CLOUD_API, webhooks assinados, usuário robo com acesso total. Número e conta ativos ficam no banco (`config:phone_id`, `config:waba_id` em wa_mensagens) e sobrepõem as variáveis do Cloudflare.
- Ativação do número (código por SMS e PIN, digitados pelo dono): `GET /api/whatsapp?ativar=<WA_VERIFY_TOKEN>`.
- Portfólio na Meta com razão social, endereço em Brasília e CNPJ (02/12).
- O Supabase grátis pausa depois de 7 dias parado (estava pausado em 01/12). `.github/workflows/manter-supabase.yml` faz uma consulta leve a cada 3 dias.

## Custos (dez/2026)
- Responder quem chamou: as primeiras 1.000 respostas por mês e por número são grátis. A partir daí, a Meta cobra por mensagem.
- Transcrição: grátis até cerca de 200 minutos por dia. Depois, US$ 0,0005 por minuto.
- Supabase e Cloudflare: plano grátis.

## Foto e PDF (04/12)
- `lib/boleto.js`: lê linha digitável/código de barras (bancário 47/44, convênio 48), confere dígitos verificadores, valor, vencimento pelo fator (com o recomeço de 22/02/2025) e banco.
- `lib/documento.js`: PDF com texto → Markdown Conversion da Cloudflare; foto ou PDF escaneado → modelo de visão (Llama 4 Scout, reserva Gemma 4). Valor só sai sem aviso se a linha fechar os dígitos.
- Robô: foto/PDF vira conta a pagar (ou despesa, se for nota) e pede "Está certo?". Foto ruim ou "boleto" → ensina o "Digitalizar documento" do WhatsApp.
- Teste: `GET /api/whatsapp?diag=<WA_VERIFY_TOKEN>&ler=/assets/teste/boleto-exemplo.jpg` (também `boleto-escaneado.pdf` e `boleto-texto.pdf`, boletos fictícios do banco 999).

## Escanear conta (04/12)
- "oi"/menu, "boleto" e foto ilegível mandam o botão "📄 Escanear conta" (mensagem cta_url) com link pessoal assinado (`lib/link.js`, vale 2 dias).
- `/escanear/`: câmera do celular, recorte pela claridade + contraste (efeito scanner) e leitura do código de barras pelo próprio celular (BarcodeDetector, ITF) quando houver. Envia para `/api/escanear`, que lê (código exato ou imagem) e manda o "Está certo?" no WhatsApp.

## Próximos passos
- Recorte com correção de perspectiva (Scanic/jscanify) no /escanear/, imagem-guia dos 3 passos e leitura de planilha.
- Lembrete de conta no dia anterior (exige modelo de mensagem aprovado pela Meta, e é cobrado).
- Formulário dentro do WhatsApp (Flows) para pedir a conferência: maquininha, iFood, mês.
- Resposta em áudio: quando houver voz em português boa e barata.
- Juntar com o app quando o login estiver pronto.

## Arquivo de comprovantes (04/12/2026)
- Toda foto/PDF lida com sucesso (WhatsApp ou /escanear/) vai para o Supabase Storage, balde privado `documentos` (criado sozinho pelo código na primeira gravação, 1 GB grátis ≈ 5.000 boletos).
- Antes da confirmação: `<telefone>/tmp/<uuid>.<ext>` (o caminho vai no item do pendente, campo `arq`). "Corrigir" apaga. "Está certo" move para `<telefone>/<id do lançamento>.<ext>` — o id do lançamento agora é gerado no código (crypto.randomUUID), então não precisou de coluna nova.
- Pedido na conversa (lib/arquivos.js → pedidoDeArquivo): "me manda o boleto da luz", "comprovantes de ontem", "contas que paguei dia 03/12", "comprovantes de novembro". Filtra por data do lançamento ou dia em que foi mandado, por mês e por palavras (descrição, nome, categoria, forma, texto). Manda até 5 arquivos por link assinado de 1 hora (imagem ou documento com legenda).
- Pendência: arquivos `tmp/` de pendentes nunca respondidos ficam órfãos (limpeza futura).

## Marcar conta como paga
- O botão *Contas* agora manda, depois do texto, uma lista "✅ Marcar paga" com até 10 contas em aberto (id `quitar:<id>`). Marca `pago=true` e `data=hoje`.
- "Já paguei" numa conta vencida/sem data agora grava `tipo=conta, pago=true, data=hoje` (antes virava `despesa`). O resumo do mês conta como gasto do mesmo jeito.
- Corrigido: "conta de luz 180 dia 10" (exemplo do próprio menu) caía na consulta de contas. Consulta agora só com a frase sozinha, sem número.
- Corrigido: "internet 99,90 venceu dia 2" ia para o mês seguinte; com "venceu/vencida/atrasada" fica no passado.

## Extrato do banco no robô (lib/extrato.js)
- Lê OFX (melhor), CSV, Excel (via env.AI.toMarkdown → tabela markdown) e PDF (tabelas ou texto corrido com sinal -, D/C ou palavras como "enviado/recebido").
- Confere com os lançamentos: conta em aberto + saída do mesmo valor entre 15 dias antes e 20 depois do vencimento → paga; saída igual a gasto já anotado (até 3 dias) → ignora; resto → oferece anotar como gasto (categoria "extrato" ou "tarifa do banco").
- Pendente com `origem=extrato` e `itens={quitar:[{id,data}], novas:[...]}`. Botões: `extok` (tudo), `extpagas` (só contas), `corrigir` (não mexer). No plano teste, anota só até o limite de 30 lançamentos.

## IA de reforço — Muse Spark (05/12/2026, lib/muse.js)
- Só entra quando o caminho grátis falha: (1) frase que as regras não entenderam; (2) foto/PDF que o Workers AI não leu ou não conferiu pelos dígitos do boleto; (3) extrato em PDF que o leitor não separou (manda só o texto, não o arquivo).
- Limite por cliente: MUSE_LIMITE_CLIENTE_MES (padrão 30 por mês, wa_mensagens musecli:<tel>:<AAAA-MM>).
- Variáveis na Cloudflare: `MUSE_API_KEY` (segredo), `MUSE_BASE_URL` (padrão https://openrouter.ai/api/v1), `MUSE_MODEL` (padrão meta/muse-spark-1.3), `MUSE_LIMITE_DIA` (padrão 300 chamadas/dia no total; 0 desliga).
- Modelo com "contributor" no nome é recusado no código (a Meta treina com os dados). Na OpenRouter vai `provider.data_collection = deny` e `reasoning.effort = low`.
- Uso do dia em wa_mensagens `config:muse_dia` ("AAAA-MM-DD|n"); eventos em `diag:muse`.
- Teste: GET /api/whatsapp?diag=<WA_VERIFY_TOKEN>&muse=<frase>  → JSON com os itens entendidos, tokens e tempo. O ?diag normal mostra `muse.ligado`.
- Mensagens ao cliente ganham "🤖 Entendi/Li com a ajuda da IA".

## Venda (05/12/2026)
- Teste grátis: 7 dias desde o primeiro contato (wa_clientes.criado_em), sem limite de lançamentos. Depois só consulta (resumo, contas, comprovantes, painel); anotar pede assinatura. `acesso(cli, env)` em whatsapp.js.
- Planos: teste | ativo | cortesia | atrasado | cancelado.
- Hotmart: POST /api/hotmart (Postback 2.0, header X-HOTMART-HOTTOK = segredo HOTMART_HOTTOK). Aprovada → ativo; cancelamento/reembolso/chargeback → cancelado; atraso → atrasado. Telefone do checkout vira o número do robô; se não bater, o cliente manda "ativar email@x.com". Compra guardada em wa_mensagens `compra:<email>`.
- /assinar → redireciona para HOTMART_CHECKOUT_URL.
- Perfil do negócio em wa_mensagens `perfil:<tel>` (JSON): negocio, cidade, pix, email, assinatura. Comandos: "minha chave pix é …", "meu negócio é …", "minha cidade é …", "assinatura", "ativar email".
- Cobrar fiado: com chave Pix cadastrada, manda o texto + Pix copia e cola com o valor (lib/pix.js, BR Code estático).
- Painel: "relatório" → link assinado 30 dias para /painel/ (functions/api/painel.js). Mostra sobrou no mês, contas, fiado, gastos por categoria, lançamentos com comprovante e baixa CSV.
- Avaliação no Google: "meu link do google é <link>" salva perfil.google. Depois de anotar venda/horário com nome, o robô oferece "⭐ Pedir avaliação" (mensagem pronta para encaminhar, igual para todos, sem brinde — regra do Google). Também "pedir avaliação para Maria".
- Atendimento: "falar com atendente" grava wa_mensagens `suporte:<tel>` e avisa o número ADMIN_WHATSAPP. Do número admin: "suporte" (lista), "responder <tel> texto", "fechar <tel>". (O admin precisa ter falado com o robô nas últimas 24 h para receber o aviso.)
- LGPD: "apagar meus dados" → confirmação → apaga lançamentos, pendentes, perfil, comprovantes; mantém só número e plano.

## Agenda pelo robô (05/12/2026, lib/agenda.js)
- SQL: supabase/006_agenda_robo.sql (dono pode ser nulo, coluna robo_tel, grants para service_role).
- Comandos: "ativar agenda" (cria negócio com o nome do perfil, slug único, expediente seg–sáb 9–18), "serviços:" + linhas "corte 40 30min", "funcionamento seg a sex 9h às 19h, sáb 8h às 13h", "agenda de hoje/amanhã", "link da agenda".
- Pedido pelo link: /agendar/ chama POST /api/agenda {id}; o servidor confere no banco (veio do link, < 20 min, avisa uma vez) e manda ao dono os botões Confirmar/Recusar (hok/hno). Fora da janela de 24 h usa o modelo WA_MODELO_HORARIO (novo_pedido_horario).
- Confirmar → status confirmado + lançamento tipo horario (base do agente de retorno) + link wa.me com a mensagem pronta para o cliente. Recusar → libera o horário + link com mensagem e link da agenda.
- Modelos: GET /api/whatsapp?diag=…&modelos=criar (cria novo_pedido_horario e resumo_contas) ou modelos=ver.
- Tabela de preços por foto: foto com legenda "tabela/preços/serviços/cardápio" (ou que a leitura classifica como tabela_precos) → lerTabelaPrecos (visão + Muse de reforço) → lista com tempo estimado por tipo de serviço (tempoPadrao) → botão "Salvar na agenda" (tabok) cria a agenda se precisar e grava os serviços.
- Link curto da agenda: /agendar/<slug> (functions/agendar/[slug].js serve a mesma página; ?n= continua valendo).

## Cardápio digital (05/12/2026, lib/cardapio.js) — o "Anota Aí" do MEI
- Comandos: "cardápio" (mostra/ensina), "cardápio:" + linhas "X-burguer 25" (linha terminando com ":" vira categoria), foto com legenda "cardápio" (ou a tabela lida por foto → botão 🍔 Cardápio), "fechar cardápio", "abrir cardápio".
- Guardado em wa_mensagens: cardapio:<slug> (JSON com nome, tel, itens, fechado) e cardslug:<tel>. Página /cardapio/<slug> (functions/cardapio/[slug].js), API /api/cardapio (GET dados, POST pedido).
- Pedido: o servidor recalcula o total pelos preços guardados, grava pedido:<uuid> (some em 7 dias), devolve link wa.me para o WhatsApp do dono com o pedido pronto e, se pagamento Pix e o dono tem chave, o Pix copia e cola do total. Se o dono falou com o robô nas últimas 24 h, recebe "🛒 Pedido #XXXX" com botão "Anotar venda" (pedok) → venda no caixa.
- Modelos da Meta (novo_pedido_horario, resumo_contas) são criados sozinhos na primeira mensagem recebida depois do deploy (config:modelos); resultado em diag:modelos.

## Agentes (05/12/2026, lib/agentes.js)
- Resumo do dia: depois da primeira mensagem do dia de cada cliente (janela grátis aberta), o robô manda uma lista "Resolver agora" se houver: contas vencidas ou vencendo em até 3 dias, clientes sumidos (ritmo de visitas × 1,4, mínimo 14 dias; 35 dias se só 1 visita; até 150 dias; ignora quem já tem horário marcado) e fiado parado há 15+ dias. Dedupe agente:<tel>:<dia>; cliente sumido sugerido não repete por 7 dias (avisado:<tel>:<nome>).
- Botões: contas, volta:<nome> (mensagem pronta para chamar de volta, com o link da agenda), cobrar:<nome> (cobrança com Pix).
- Sinal: "sinal 15" ou "sinal 30%" ou "sem sinal" (perfil.sinal). Ao confirmar horário, a mensagem para o cliente leva o Pix copia e cola do sinal.
- Pendente: lembrete agendado fora da janela (modelo resumo_contas) só quando a conta da Meta tiver forma de pagamento.
- Pedido na mesa (05/12): QR por mesa → /cardapio/<slug>?mesa=5 (ou mesa=balcao). Sem entrega/endereço, nome opcional, pagamento padrão "no caixa", botão "Enviar pedido para a cozinha". O pedido não abre WhatsApp do cliente: vai para o painel de pedidos e, se a janela de 24 h do dono estiver aberta, para o robô com os botões Recebido (pedrec), Pronto (pedpro), Anotar venda (pedok).
- "qr mesas 10" → /cardapio/qr/?n=<slug>&mesas=10 (página para imprimir; gerador MIT assets/vendor/qrcode.js, Kazuhiko Arase).
- "painel de pedidos" → /pedidos/#t=<link assinado 'pedidos', 30 dias>; API /api/pedidos (GET últimas 24 h; POST recebido|pronto|entregue|anotar). Atualiza a cada 8 s, toca aviso (após "Ativar som"), mantém a tela acesa quando o navegador deixa.
- Pedidos agora ficam em wa_mensagens pedido:<tel>:<uuid> (status novo|recebido|pronto|entregue, anotado), somem em 7 dias.
- Custo: nenhum uso de IA por pedido; avisos no robô grátis dentro da janela (o dono manda "abrir cardápio" de manhã; cada toque em botão renova).

## Segurança e conta do cliente (05/12/2026, lib/conta.js, lib/link.js)
- **A conta é o número do WhatsApp.** Só a Meta entrega mensagens assinadas (WA_APP_SECRET); cada consulta filtra pelo número de quem mandou. Um cliente nunca vê dados de outro.
- **Links pessoais** (painel, painel de pedidos, escanear, planilha) são assinados com HMAC e levam a versão `links` do perfil. O cliente manda **"cancelar meus links"** e todos os links antigos param na hora. Links de agenda e cardápio (para os clientes dele) não mudam.
- **Pedidos falsos no cardápio:** no máximo 6 pedidos por aparelho e 80 por cardápio a cada 15 minutos (o IP vira um resumo com o segredo, não é guardado). A agenda já tem limite no banco (3 pedidos em aberto por telefone, 20 por negócio).
- **Trocou ou perdeu o número:** do número novo, o cliente manda "troquei de número, o antigo era 61 9…". O atendente (ADMIN_WHATSAPP) recebe o resumo do número antigo e o comando pronto. Depois de conferir com a pessoa, manda **"mover ANTIGO NOVO"** e toca em *Mover agora*: vão lançamentos, comprovantes, perfil, agenda, cardápio, pedidos, conferências e o plano. Renovações da Hotmart no número antigo passam a ativar o novo (linha `migrou:<antigo>`). Também existe **"número 61 9…"** para ver o resumo de um cadastro.
- **Número reciclado:** a operadora repassa número parado para outra pessoa. Se um número com dados guardados volta depois de 90 dias sem falar com o robô, ele trava e pede o nome do negócio. Errou 3 vezes ou não sabe: atendente. "Sou novo aqui" arquiva os dados antigos (número com 0 na frente) e começa do zero.
- **"ativar e-mail"** liga uma compra a um número só. Se o número do checkout já usa o robô, a compra é dele.

## Contas semana a semana e conferências guardadas (05/12/2026, lib/semana.js, lib/xlsx.js)
- **"contas da semana"** (ou o botão 📅): vencidas, esta semana, próxima, as duas seguintes, sem data e pagas na semana (segunda a domingo).
- **"planilha de contas"**: manda um Excel de verdade (.xlsx) pelo WhatsApp, com as contas por semana e o total de cada semana. O arquivo sai de `/api/planilha` com um link de 1 dia.
- **Conferência do banco:** cada extrato conferido fica guardado para sempre (`conciliacao:<tel>:<início>_<fim>`), com todos os movimentos e a situação de cada um (conta paga, já anotada, não anotada, entrada). **"conferência de novembro"** devolve o resumo e a planilha do mês.
- **Painel:** contas agrupadas por semana com botão "Baixar contas por semana (Excel)" e a seção "Conferências do banco" com a planilha de cada mês.

## Custo por mensagem e robô que fala menos (05/12/2026)
- **Desde 01/10/2026 a Meta cobra as respostas** dentro das 24 h: 1.000 grátis por número por mês; depois, a tarifa de utilidade do Brasil (≈ R$ 0,035). **Sem forma de pagamento na Meta, o robô pode parar** depois das 1.000.
- **Contador:** `uso:<tel>:<AAAA-MM>` e `uso:total:<AAAA-MM>` (gravados no fim de cada mensagem recebida). O admin manda **"uso"** (ou "uso 11/2026") e vê total, custo estimado e quem mais usa. O diagnóstico mostra `mensagens_enviadas_no_mes` e `custo_estimado_meta`.
- **Anotar direto:** frase clara entendida pelas regras (texto ou áudio) e boleto conferido pelo código de barras são anotados na hora, com o botão **↩️ Desfazer** (e **⭐ Pedir avaliação** na mesma mensagem). Continua perguntando quando a IA ajudou, quando a leitura da foto precisa de conferência e quando a conta está vencida ("já pagou?").
- **Uma mensagem só:** menu, guia do boleto, contas da semana + marcar paga, planilha (resumo na legenda), conferência do mês, cobrar fiado e pedir avaliação.
- "a Maria pagou 10" vira pagamento do fiado quando a Maria está devendo.

## Lembrete das 8h (05/12/2026, functions/api/lembretes.js, supabase/007_lembretes.sql)
- O agendador do Supabase (pg_cron + pg_net) chama `/api/lembretes` a cada 2 minutos entre 8:00 e 8:58 (11h UTC). Cada chamada atende até 8 clientes e nunca repete o cliente no dia (`lembrete:<dia>:<tel>`).
- Proteção: cabeçalho `x-chave` igual a `config:cron_chave`, sorteada pelo próprio SQL e guardada só no banco.
- Quem recebe: plano ativo ou no teste, com conta vencida ou vencendo em até 3 dias, ou com horário marcado hoje.
- Dentro das 24 h: o resumo do dia completo (contas, fiado parado, clientes sumidos e a agenda de hoje), com botões. Fora das 24 h: o modelo `resumo_contas` (precisa estar aprovado; a Meta cobra como utilidade).
- Capacidade hoje: 30 chamadas × 8 = 240 clientes por manhã. Para mais, aumentar `?max=` (até 20) ou a frequência, ou passar a Cloudflare para o plano pago.

## Portal completo (05/12/2026, /painel/, functions/api/painel.js)
- **Entrar:** /entrar/ abre o WhatsApp com "relatório"; o robô devolve o link do painel (sem senha; a conta é o número).
- **Editar sem gastar mensagem:** tocar num lançamento abre a edição (tipo, valor, descrição, cliente, data, forma, conta paga), com "Marcar paga hoje" e "Apagar" (apaga o comprovante junto). POST /api/painel {t, acao: editar|apagar|pagar|perfil|cardapio|servicos}; sempre filtrado pelo número do link.
- **Meu negócio:** nome, cidade, chave Pix, link do Google (só domínios do Google) e sinal (R$ ou %).
- **Cardápio e serviços da agenda:** editar itens, preços, categorias, abrir/fechar o cardápio; serviços com preço e minutos.
- **Para o contador:** "pacote do mês" em Excel (resumo com "Sobrou no mês" em fórmula, lançamentos, conferência do banco) e os comprovantes do mês num .zip (até 40 por vez; GET /api/planilha?tipo=pacote|comprovantes&mes=).

## Planilhas no portal (05/12/2026)
- **Preenchidas com os números do cliente** (o diferencial contra planilha vazia de marketplace): contas por semana, quem me deve (fiado), o ano mês a mês, pacote do mês para o contador e comprovantes do mês (.zip). GET /api/planilha?tipo=contas|fiado|ano|pacote|comprovantes.
- **Modelos prontos:** as 7 planilhas premium de /planilhas/arquivo/ (Gestão do Mês, Preço e Margem, Estoque, MEI em Dia, Conferência de Recebimentos, Fechamento de Caixa, Contas e Fiado) e o kit .zip.
- No robô: "planilhas" (manda o painel), "planilha de contas", "planilha do fiado", "planilha do ano".

## Curso grátis: Power BI do zero (06/12/2026, /cursos/power-bi/)
- 7 módulos, 21 aulas e 7 testes, numa página só (navegação por #id, progresso salvo no navegador). Público: dono de MEI ou micro que nunca abriu o Power BI. Serve também de isca no site (está no rodapé e no sitemap).
- Base de prática inventada: `cursos/power-bi/arquivos/lanche-da-praca.xlsx` (Vendas, Produtos, Despesas, Metas, Pedidos), gerada por `tools/gerar-base-powerbi.py` (semente fixa: os números de "Confira" das aulas batem com ela; se mudar o gerador, refazer os números).
- Histórias escondidas para as aulas de IA: bebidas caem quase pela metade em julho (conserto do freezer nas despesas); pedido do app de entrega é maior (R$ 41,40 contra ~R$ 32).
- IA no curso (conferido em dez/2026): Copilot exige capacidade paga Fabric F2+ ou Premium P1+ (não ensinado); Q&A aposentado até o fim de dez/2026 (não ensinado); grátis: Árvore de decomposição, Principais influenciadores e IA de conversa para escrever DAX.
- Módulo 7 usa os dados do cliente: GET /api/planilha?tipo=powerbi (aba Lancamentos: Data, Tipo, Descricao, Cliente, Forma, Categoria, Situacao, Valor, Entrada, Saida). No portal: Planilhas → "Seus dados para o Power BI" e "Abrir o curso". No robô: "curso" ou "power bi".
