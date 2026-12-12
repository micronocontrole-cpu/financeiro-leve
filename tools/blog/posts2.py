# Guias novos (11/12/2026). Importado por blog.py.
NOVOS = []

NOVOS.append(dict(
 slug='das-mei-2027',
 titulo='DAS do MEI em 2027: como calcular, quando vence e o que fazer se atrasar',
 h1='DAS do MEI em 2027: valor, vencimento e atraso',
 desc='Como é calculado o DAS do MEI, quanto deve ficar em 2027 com o novo salário mínimo, quando vence, como pagar e o que acontece se atrasar.',
 lead='O DAS é a guia mensal do MEI. O valor não depende do quanto você vendeu: acompanha o salário mínimo. Veja a conta, a previsão para 2027 e como não pagar multa.',
 minutos=5,
 ferramenta=('Ponha o lembrete do DAS no celular', '/ferramentas/lembrete-das/', 'Com um toque, o calendário do celular avisa todo mês antes do dia 20, e também da declaração anual.'),
 corpo='''
<h2>Como o DAS é calculado</h2>
<p>A guia soma duas partes:</p>
<ul>
<li><strong>INSS:</strong> 5% do salário mínimo. É o que garante aposentadoria, auxílio-doença e salário-maternidade.</li>
<li><strong>Imposto fixo da atividade:</strong> R$ 1 de ICMS para comércio ou indústria, R$ 5 de ISS para serviços, ou os dois para quem faz as duas coisas.</li>
</ul>
<table class="lista">
<thead><tr><th>Atividade</th><th>2026 (mínimo de R$ 1.621)</th><th>2027, se o mínimo for R$ 1.741</th></tr></thead>
<tbody>
<tr><td>Comércio ou indústria</td><td>R$ 82,05</td><td>R$ 88,05</td></tr>
<tr><td>Serviços</td><td>R$ 86,05</td><td>R$ 92,05</td></tr>
<tr><td>Comércio e serviços</td><td>R$ 87,05</td><td>R$ 93,05</td></tr>
</tbody></table>
<p>O salário mínimo de 2027 ainda depende de decreto, que costuma sair no fim de dezembro. A proposta do governo é de R$ 1.741; se o valor final mudar alguns reais, a guia muda na mesma proporção. O MEI caminhoneiro paga 12% do mínimo de INSS, não 5%.</p>

<h2>Quando vence</h2>
<p>Todo <strong>dia 20 do mês seguinte</strong>. A guia de janeiro vence em 20 de fevereiro, a de fevereiro em 20 de março, e assim por diante. Vale pagar até a véspera se o dia 20 cair em fim de semana ou feriado.</p>

<h2>Como pagar</h2>
<ul>
<li>No <strong>app MEI</strong>, da Receita Federal, ou no Portal do Empreendedor, em gov.br/mei.</li>
<li>Por <strong>Pix</strong> (a guia tem QR Code), boleto ou débito automático.</li>
<li>Dá para gerar as guias do ano inteiro de uma vez e deixar agendado.</li>
</ul>

<h2>Atrasou: o que acontece</h2>
<p>A guia continua podendo ser paga, mas com multa de 0,33% por dia (até 20%) e juros. O problema maior vem com o tempo: meses sem pagar deixam o CNPJ com pendência, e esses meses não contam para os benefícios do INSS. Se acumulou, dá para parcelar no próprio Portal do Simples Nacional.</p>

<h2>O DAS não muda se você vender mais</h2>
<p>Vendendo R$ 500 ou R$ 8.000 no mês, a guia é a mesma. O que você precisa acompanhar é o <strong>limite do ano</strong>: R$ 81 mil em 2026 e R$ 110 mil em 2027. Veja o <a href="/blog/limite-do-mei-2027/">guia do limite do MEI</a>.</p>
''',
 faq=[('Quanto vai ser o DAS do MEI em 2027?', 'Depende do salário mínimo de 2027, que ainda sai por decreto. Com a previsão de R$ 1.741, o INSS fica em R$ 87,05 e a guia vai a R$ 88,05 (comércio), R$ 92,05 (serviços) ou R$ 93,05 (os dois).'),
      ('O DAS aumenta se eu faturar mais?', 'Não. O valor é fixo e só muda quando o salário mínimo muda.'),
      ('Quando vence o DAS?', 'Todo dia 20 do mês seguinte ao de referência.')],
))

NOVOS.append(dict(
 slug='declaracao-anual-mei',
 titulo='Declaração anual do MEI (DASN-SIMEI) 2027: prazo, o que informar e multa',
 h1='Declaração anual do MEI: prazo, o que informar e multa',
 desc='Como fazer a DASN-SIMEI de 2027 (referente a 2026): prazo até 31 de maio, as três informações pedidas, quem precisa entregar e quanto é a multa por atraso.',
 lead='Todo MEI precisa declarar uma vez por ano quanto faturou no ano anterior, mesmo quem não vendeu nada. São três perguntas, e a multa por esquecer custa mais que o DAS de um mês.',
 minutos=5,
 ferramenta=('Lembrete da declaração no celular', '/ferramentas/lembrete-das/', 'O mesmo lembrete do DAS avisa também da declaração anual, todo começo de maio.'),
 corpo='''
<h2>Prazo</h2>
<p>A declaração de 2027, sobre o que você faturou em 2026, vai de janeiro até <strong>31 de maio de 2027</strong>. Dá para entregar a partir de janeiro; não precisa esperar maio.</p>

<h2>Quem precisa entregar</h2>
<p>Todo MEI que esteve ativo em algum momento do ano, <strong>inclusive quem não faturou nada</strong>. Quem deu baixa no MEI faz a declaração de extinção, com outro prazo.</p>

<h2>O que a declaração pergunta</h2>
<ol>
<li><strong>Faturamento total do ano</strong>: tudo o que você vendeu ou recebeu por serviços, pelo valor bruto, antes de descontar custos e taxas.</li>
<li><strong>Quanto disso foi de comércio ou indústria</strong> (o resto é serviço).</li>
<li><strong>Se teve empregado</strong> registrado no ano.</li>
</ol>
<p>É por isso que anotar as vendas ao longo do ano faz tanta diferença: em maio, a resposta é uma soma, e não um chute.</p>

<h2>Como entregar</h2>
<p>Pelo <strong>app MEI</strong> ou pelo Portal do Empreendedor (gov.br/mei), com o CNPJ. Leva poucos minutos. Guarde o recibo da entrega.</p>

<h2>Multa por atraso</h2>
<p>Quem entrega depois de 31 de maio paga multa de 2% ao mês sobre os tributos do ano, limitada a 20%, com <strong>mínimo de R$ 50</strong>. A guia da multa sai na hora em que a declaração atrasada é enviada; pagando em até 30 dias, a multa cai pela metade, respeitado o mínimo.</p>

<h2>E se passei do limite?</h2>
<p>Em 2026 o limite foi de R$ 81 mil. Até 20% acima, você paga a diferença e vira microempresa no ano seguinte; acima disso, o desenquadramento é retroativo. Veja o <a href="/blog/limite-do-mei-2027/">guia do limite do MEI</a> e converse com um contador antes de entregar.</p>
''',
 faq=[('Até quando posso entregar a declaração do MEI em 2027?', 'Até 31 de maio de 2027, sobre o faturamento de 2026.'),
      ('Não faturei nada. Preciso declarar?', 'Precisa. Basta informar faturamento zero.'),
      ('Quanto é a multa por atrasar a declaração anual?', '2% ao mês sobre os tributos declarados, até 20%, com mínimo de R$ 50. Pagando em até 30 dias, a multa cai pela metade, respeitado o mínimo.')],
))

NOVOS.append(dict(
 slug='nota-fiscal-mei',
 titulo='MEI precisa emitir nota fiscal? Quando é obrigatório e como emitir de graça',
 h1='MEI precisa emitir nota fiscal? Quando é obrigatório',
 desc='Quando o MEI é obrigado a emitir nota fiscal, o que vale para pessoa física em 2027 e como emitir de graça pelo Emissor Nacional.',
 lead='A regra é simples: para empresa, sempre; para pessoa física, só se ela pedir. Em 2026 circulou a notícia de que isso mudaria em 2027; veja o que o governo disse depois e como emitir sem pagar nada.',
 minutos=5,
 ferramenta=('Precisa só de um recibo?', '/ferramentas/recibo/', 'Para cliente pessoa física que não pediu nota, um recibo em PDF com valor por extenso resolve. Grátis, pelo celular.'),
 corpo='''
<h2>Quando é obrigatório</h2>
<ul>
<li><strong>Venda ou serviço para empresa (CNPJ) ou órgão público:</strong> obrigatório, a não ser que a empresa compradora emita uma nota fiscal de entrada.</li>
<li><strong>Venda ou serviço para pessoa física:</strong> dispensado, a não ser que o cliente peça a nota.</li>
</ul>

<h2>E em 2027?</h2>
<p>Em 2026 muitos sites noticiaram que, com a reforma tributária, o MEI passaria a emitir nota em todas as vendas a partir de 2027. Depois disso, o governo anunciou que manteria a dispensa para pessoa física e que a própria declaração anual do MEI (DASN-SIMEI) passaria a servir como documento fiscal dessas vendas. Até a publicação deste guia, a página oficial do programa do MEI no gov.br seguia dizendo que a nota só é obrigatória para empresa ou órgão público. Como as regras da reforma ainda estão saindo, confirme com o seu contador no começo de 2027.</p>

<h2>Qual nota emitir</h2>
<ul>
<li><strong>Serviço:</strong> NFS-e pelo Emissor Nacional (site ou app), com o login gov.br. É grátis e não precisa de certificado digital.</li>
<li><strong>Produto:</strong> NF-e ou NFC-e, pelo sistema da Secretaria da Fazenda do seu estado. Alguns estados pedem credenciamento antes.</li>
</ul>

<h2>Recibo substitui nota?</h2>
<p>Não. O recibo prova que você recebeu, mas não é documento fiscal. Para cliente pessoa física que não pediu nota, ele é a forma mais simples de deixar tudo registrado.</p>

<h2>Guarde as notas que você emite e recebe</h2>
<p>As notas emitidas mostram o seu faturamento (e o limite do ano). As recebidas de fornecedor comprovam o que você comprou. No Micro no Controle, você manda o arquivo XML da nota no WhatsApp e o robô anota como venda ou compra pelo seu CNPJ e guarda o arquivo para o contador.</p>
''',
 faq=[('MEI é obrigado a emitir nota para pessoa física?', 'Não, a não ser que o cliente peça. Para empresa ou órgão público, é obrigatório, salvo quando a empresa compradora emite nota de entrada.'),
      ('Precisa de certificado digital para o MEI emitir nota de serviço?', 'Não. A NFS-e do MEI sai de graça pelo Emissor Nacional, no site ou no app, com o login gov.br.'),
      ('Recibo vale como nota fiscal?', 'Não. O recibo comprova o pagamento, mas não é documento fiscal.')],
))

NOVOS.append(dict(
 slug='separar-dinheiro-pessoal-e-do-negocio',
 titulo='Como separar o dinheiro da casa e o do negócio (sem complicar)',
 h1='Como separar o dinheiro da casa e o do negócio',
 desc='Cinco passos simples para o MEI parar de misturar o dinheiro da casa com o do negócio: conta separada, salário fixo, retiradas anotadas e reserva.',
 lead='Quando o Pix das vendas paga o mercado e o gás da casa sai do caixa da loja, ninguém sabe se o negócio dá lucro. Separar não exige contador nem planilha difícil: exige uma regra e o hábito de anotar.',
 minutos=4,
 ferramenta=('Anote as retiradas no WhatsApp', '/desafio?o=blog-separar', 'Fale "tirei 100 pra casa" e o robô separa do lucro do negócio. O resumo do mês mostra quanto foi para casa.'),
 corpo='''
<h2>1. Tenha uma conta só do negócio</h2>
<p>Muitos bancos digitais abrem conta para MEI sem mensalidade. Todo dinheiro de venda entra nela, e as contas do negócio saem dela. A conta pessoal fica para a vida pessoal.</p>

<h2>2. Defina um salário para você</h2>
<p>Escolha um valor fixo que você tira do negócio todo mês, como se fosse salário. Comece baixo: dá para aumentar quando o caixa mostrar que aguenta. O que sobra além disso fica no negócio, para reserva e reposição.</p>

<h2>3. Retirada fora do salário? Anote</h2>
<p>Precisou tirar R$ 100 para uma emergência da casa? Tudo bem, mas anote como retirada. Retirada sem anotação é o principal motivo de o dono achar que "o dinheiro some".</p>

<h2>4. Não pague conta da casa com o caixa da loja</h2>
<p>Se acontecer, anote como retirada no mesmo dia. Assim o lucro do negócio continua de verdade, e você sabe quanto a casa custou ao negócio no mês.</p>

<h2>5. Separe uma reserva</h2>
<p>Uma meta inicial simples: o suficiente para pagar um mês das contas fixas do negócio. É o que segura as semanas fracas sem precisar pegar empréstimo.</p>

<h2>Como saber se está funcionando</h2>
<p>No fim do mês, três números precisam estar claros: quanto o negócio vendeu, quanto gastou e quanto foi para casa. Se você consegue dizer os três, o dinheiro está separado.</p>
<p>No Micro no Controle, você fala no WhatsApp: <em>"vendi 80 no pix"</em>, <em>"paguei 120 de fornecedor"</em>, <em>"tirei 100 pra casa"</em>. Mande <em>resumo</em> e os três números aparecem.</p>
''',
 faq=[('MEI precisa ter conta PJ?', 'Não é obrigatório, mas ajuda muito a separar o dinheiro. Vários bancos digitais abrem conta para MEI sem mensalidade.'),
      ('Quanto devo tirar de salário do meu negócio?', 'Comece com um valor fixo que o caixa aguente todo mês, mesmo que pequeno, e aumente quando os números mostrarem folga.'),
      ('Tirei dinheiro do caixa para uma conta da casa. E agora?', 'Anote como retirada no mesmo dia. Assim o lucro do negócio continua correto.')],
))

NOVOS.append(dict(
 slug='fluxo-de-caixa-mei',
 titulo='Fluxo de caixa para MEI: como fazer em 5 minutos por dia',
 h1='Fluxo de caixa para MEI em 5 minutos por dia',
 desc='O que é fluxo de caixa, o que anotar todo dia, como ver as contas que vêm pela frente e um exemplo de uma semana de um pequeno negócio.',
 lead='Fluxo de caixa é só isto: o que entrou, o que saiu e o que vai sair. Quem acompanha isso toda semana não é pego de surpresa por boleto nem confunde movimento com lucro.',
 minutos=5,
 ferramenta=('Planilhas grátis', '/planilhas/', 'Modelos prontos de fluxo de caixa e fechamento, ou faça tudo falando no WhatsApp.'),
 corpo='''
<h2>O que anotar todo dia</h2>
<ul>
<li><strong>Entradas:</strong> cada venda, com a forma de pagamento (dinheiro, Pix, cartão, fiado).</li>
<li><strong>Saídas:</strong> cada gasto do negócio, com o motivo (fornecedor, aluguel, gás, embalagem).</li>
<li><strong>Retiradas:</strong> o que foi para casa.</li>
</ul>
<p>Venda no cartão de crédito entra como venda no dia, mas o dinheiro só cai depois. Fiado também: é venda, mas ainda não é dinheiro.</p>

<h2>Exemplo de uma semana</h2>
<table class="lista">
<thead><tr><th>Dia</th><th>Entrou</th><th>Saiu</th><th>Saldo</th></tr></thead>
<tbody>
<tr><td>Saldo inicial</td><td></td><td></td><td>R$ 400</td></tr>
<tr><td>Segunda</td><td>R$ 320</td><td>R$ 180 (fornecedor)</td><td>R$ 540</td></tr>
<tr><td>Terça</td><td>R$ 260</td><td>R$ 45 (gás)</td><td>R$ 755</td></tr>
<tr><td>Quarta</td><td>R$ 190</td><td>R$ 600 (aluguel)</td><td>R$ 345</td></tr>
<tr><td>Quinta</td><td>R$ 410</td><td>R$ 100 (retirada)</td><td>R$ 655</td></tr>
<tr><td>Sexta</td><td>R$ 520</td><td>R$ 230 (fornecedor)</td><td>R$ 945</td></tr>
</tbody></table>
<p>Exemplo com números fictícios. Repare na quarta: a semana vendeu bem, mas o aluguel quase zerou o caixa. É isso que o fluxo de caixa mostra antes de acontecer.</p>

<h2>Olhe para a frente, não só para trás</h2>
<p>Uma vez por semana, liste as contas dos próximos 7 dias e compare com o saldo. Se não fecha, dá tempo de negociar a data, segurar uma compra ou cobrar o fiado.</p>

<h2>Movimento não é lucro</h2>
<p>Caixa cheio no fim do dia pode ser dinheiro do fornecedor da semana que vem. O lucro aparece no fim do mês: vendas menos todos os gastos do negócio. Use o fluxo para não faltar dinheiro e o resumo do mês para saber se sobrou.</p>

<h2>Sem planilha</h2>
<p>No Micro no Controle você anota falando no WhatsApp, manda <em>contas</em> para ver o que vence na semana e <em>resumo</em> para ver o mês. A <a href="/ferramentas/fechamento-de-caixa/">calculadora de fechamento de caixa</a> ajuda a conferir a gaveta no fim do dia.</p>
''',
 faq=[('Qual a diferença entre fluxo de caixa e lucro?', 'Fluxo de caixa mostra o dinheiro que entra e sai no dia a dia. Lucro é o que sobra no mês depois de todos os gastos do negócio.'),
      ('Venda no cartão entra quando no fluxo de caixa?', 'Como venda, no dia da venda. Como dinheiro, na data em que a maquininha repassa.'),
      ('Com que frequência devo olhar o fluxo de caixa?', 'Anote todo dia e olhe as contas da semana seguinte uma vez por semana.')],
))

NOVOS.append(dict(
 slug='como-calcular-preco-de-venda',
 titulo='Como calcular o preço de venda: a conta que inclui taxa, despesas e lucro',
 h1='Como calcular o preço de venda do seu produto ou serviço',
 desc='A conta do preço de venda: custo, despesas fixas, taxa da maquininha e margem de lucro, com exemplo e a diferença entre margem e markup.',
 lead='Preço "pelo concorrente" ou "custo vezes dois" costuma esconder prejuízo. A conta certa leva em consideração tudo o que sai de cada venda antes de sobrar lucro.',
 minutos=6,
 ferramenta=('Calcule o lucro e o ponto de equilíbrio', '/ferramentas/lucro-e-ponto-de-equilibrio/', 'Veja quanto precisa vender por mês para pagar as contas e quanto sobra em cada venda.'),
 corpo='''
<h2>As quatro partes do preço</h2>
<ol>
<li><strong>Custo direto:</strong> o que você gasta para fazer aquele produto ou serviço (ingredientes, material, embalagem).</li>
<li><strong>Despesas fixas:</strong> aluguel, luz, internet, DAS, seu salário. Divida pelo faturamento do mês para virar uma porcentagem.</li>
<li><strong>Taxas da venda:</strong> maquininha, aplicativo de entrega, comissão.</li>
<li><strong>Margem de lucro:</strong> o que você quer que sobre de cada venda.</li>
</ol>

<h2>A conta</h2>
<div class="formula">preço = custo direto ÷ (1 − despesas fixas % − taxas % − margem %)</div>
<p><strong>Exemplo:</strong> um lanche custa R$ 10 de ingredientes e embalagem. As despesas fixas dão 20% do faturamento, a maquininha leva 3% e você quer 15% de margem.</p>
<div class="formula">preço = 10 ÷ (1 − 0,20 − 0,03 − 0,15) = 10 ÷ 0,62 = R$ 16,13</div>
<p>Arredondando para R$ 16,90, sobra um pouco mais de margem. Vendendo a R$ 13, o lanche "vende bem" e mesmo assim dá prejuízo.</p>

<h2>Margem não é markup</h2>
<p><strong>Markup</strong> é quanto você soma em cima do custo; <strong>margem</strong> é quanto do preço fica com você. No exemplo, o markup é de 61% (de R$ 10 para R$ 16,13), mas a margem de lucro é 15%, porque o resto vai para despesas e taxas. Confundir os dois é o erro mais comum de quem diz "ponho 50% em cima".</p>

<h2>Venda no aplicativo pede outro preço</h2>
<p>Se o aplicativo de entrega cobra comissão alta, a taxa da conta muda, e o preço no aplicativo precisa ser outro. Faça a conta separada para cada canal: balcão, WhatsApp e aplicativo.</p>

<h2>Revise de tempos em tempos</h2>
<p>Ingrediente subiu, aluguel mudou, taxa da maquininha voltou ao normal depois da promoção: refaça a conta. Para conferir a taxa que você paga de verdade, use a <a href="/ferramentas/taxa-da-maquininha/">calculadora da taxa da maquininha</a>.</p>
''',
 faq=[('Como calcular o preço de venda de um produto?', 'Divida o custo direto por (1 menos a soma das porcentagens de despesas fixas, taxas e margem). Ex.: custo de R$ 10, com 20% de despesas, 3% de taxa e 15% de margem, dá R$ 16,13.'),
      ('Qual a diferença entre margem e markup?', 'Markup é quanto se soma sobre o custo. Margem é a parte do preço que sobra como lucro depois de custos, despesas e taxas.'),
      ('O preço no aplicativo de entrega pode ser diferente do balcão?', 'Pode, e muitas vezes precisa: a comissão do aplicativo entra na conta como taxa da venda.')],
))
