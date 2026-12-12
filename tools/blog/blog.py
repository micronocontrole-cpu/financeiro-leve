#!/usr/bin/env python3
"""Gera o blog do Micro no Controle (páginas estáticas) em /blog/.
Uso: python3 tools/blog/blog.py  (guias novos: acrescente em posts3.py ou num posts4.py importado aqui)."""
import json, os, re, html

RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))  # raiz do site
SITE = 'https://micronocontrole.com'
DATA = '2026-12-11'
DATA_BR = '11 de dezembro de 2026'

POSTS = []

POSTS.append(dict(
 slug='limite-do-mei-2027',
 titulo='Limite do MEI em 2027: R$ 110 mil, e R$ 140 mil em 2028. O que muda para você',
 h1='Limite do MEI: R$ 110 mil em 2027 e R$ 140 mil em 2028',
 desc='O teto do MEI sobe para R$ 110 mil em 2027 e R$ 140 mil em 2028. Veja o limite proporcional, o que acontece se passar e como acompanhar pelo celular.',
 lead='A Lei Complementar 238/2026 aumentou o teto de faturamento do MEI em duas etapas. Veja quanto você pode faturar em cada ano, a conta para quem abriu no meio do ano e o que fazer se estiver chegando perto.',
 minutos=6,
 ferramenta=('Consulte o seu CNPJ', '/ferramentas/consulta-cnpj/', 'Veja na hora se o seu CNPJ está ativo, se ainda é MEI e o limite do ano.'),
 corpo='''
<h2>O resumo em uma tabela</h2>
<table class="lista">
<thead><tr><th>Ano</th><th>Limite no ano</th><th>Por mês (abriu no meio do ano)</th></tr></thead>
<tbody>
<tr><td>2026</td><td>R$ 81.000</td><td>R$ 6.750</td></tr>
<tr><td>2027</td><td>R$ 110.000</td><td>R$ 9.166,67</td></tr>
<tr><td>2028 em diante</td><td>R$ 140.000</td><td>R$ 11.666,67</td></tr>
</tbody></table>
<p>A <a href="https://www.planalto.gov.br/ccivil_03/LEIS/LCP/lcp238.htm" rel="noopener">Lei Complementar 238</a> foi publicada em 21 de outubro de 2026. Para 2027 ela criou uma regra de transição, com teto de R$ 110 mil. O teto de R$ 140 mil vale a partir de 1º de janeiro de 2028; especialistas lembram que a lei condiciona essa segunda etapa à previsão no orçamento.</p>

<h2>Quem abriu o MEI no meio do ano tem limite menor</h2>
<p>O limite é proporcional aos meses de atividade, contando o mês de abertura como mês inteiro. A conta é simples: meses de atividade × valor por mês da tabela.</p>
<div class="formula">Abriu em julho de 2027 → 6 meses × R$ 9.166,67 = R$ 55.000 de limite em 2027</div>
<p>Esse é o erro mais comum: a pessoa abre o MEI em setembro, olha o número cheio (R$ 110 mil) e acha que tem folga, quando o limite dela naquele ano é bem menor.</p>

<h2>O que acontece se passar do limite</h2>
<p>Pela regra explicada pelo <a href="https://www.gov.br/memp/pt-br/teto-do-mei" rel="noopener">governo federal</a>:</p>
<ul>
<li><strong>Até 20% acima do teto</strong> (em 2026, até R$ 97.200): você paga um DAS complementar sobre o que passou e vira microempresa (ME) no ano seguinte.</li>
<li><strong>Mais de 20% acima</strong>: o desenquadramento volta para o começo do ano (ou para a abertura), e você paga os impostos de microempresa desde lá. É aqui que a conta fica cara.</li>
</ul>
<p>Pela mesma regra, com o teto de R$ 110 mil em 2027 a faixa dos 20% vai até R$ 132 mil. Se você está perto, converse com um contador antes de dezembro, e não depois.</p>

<h2>O que conta como faturamento</h2>
<p>Conta a <strong>receita bruta</strong>: tudo o que você vendeu, no dinheiro, no Pix, no cartão ou fiado, pelo valor da venda. Não é o lucro e não desconta a taxa da maquininha. Uma venda de R$ 100 no crédito conta R$ 100, mesmo que caiam R$ 96 na conta.</p>

<h2>Como acompanhar sem planilha</h2>
<p>O jeito mais seguro é olhar o acumulado do ano todo mês, e não só em dezembro. Três caminhos, do mais simples ao mais automático:</p>
<ul>
<li><strong>Caderno ou planilha:</strong> some as vendas de cada mês e compare com o limite proporcional.</li>
<li><strong>Consulta grátis:</strong> na nossa <a href="/ferramentas/consulta-cnpj/">consulta de CNPJ</a> você confere se ainda é MEI e vê o limite do ano.</li>
<li><strong>No WhatsApp:</strong> no Micro no Controle, as vendas que você anota (por áudio ou texto) entram na conta. Mande <em>meu cnpj</em> e o robô mostra quanto já foi do limite do ano; ao receber o XML de uma nota de venda, ele mostra de novo e avisa quando passa de 80%.</li>
</ul>

<h2>Também mudou: até 2 empregados</h2>
<p>A mesma lei permite que o MEI tenha <strong>até 2 empregados</strong> a partir de 2027 (antes era 1), recebendo um salário mínimo ou o piso da categoria. Antes de contratar, faça a conta do custo do empregado no caixa do mês.</p>

<h2>O que não mudou</h2>
<ul>
<li>O DAS continua vencendo todo dia 20. Se quiser, <a href="/ferramentas/lembrete-das/">ponha o lembrete no celular</a>.</li>
<li>A declaração anual (DASN-SIMEI) continua até 31 de maio.</li>
<li>Vendeu para empresa (CNPJ), precisa emitir nota fiscal. Veja <a href="/blog/nota-fiscal-mei/">quando o MEI precisa emitir nota</a>.</li>
</ul>
''',
 faq=[('O limite de R$ 140 mil já vale em 2027?', 'Não. Em 2027 o limite é de R$ 110 mil. O de R$ 140 mil está previsto para valer a partir de 1º de janeiro de 2028.'),
      ('Quanto é o limite por mês?', 'Para quem abriu no meio do ano: R$ 6.750 por mês em 2026, R$ 9.166,67 em 2027 e R$ 11.666,67 a partir de 2028, contando o mês de abertura como mês inteiro.'),
      ('Venda no cartão conta pelo valor bruto ou pelo que caiu na conta?', 'Pelo valor bruto da venda. A taxa da maquininha não é descontada do faturamento.'),
      ('Passei um pouco do limite. E agora?', 'Até 20% acima, você paga um DAS complementar sobre o excesso e vira microempresa no ano seguinte. Acima de 20%, o desenquadramento é retroativo. Procure um contador.')],
))

POSTS.append(dict(
 slug='como-cobrar-fiado',
 titulo='Como cobrar fiado sem constranger: 7 mensagens prontas para o WhatsApp',
 h1='Como cobrar fiado sem constranger (com 7 mensagens prontas)',
 desc='Mensagens prontas para cobrar fiado pelo WhatsApp, do lembrete gentil à última chamada, com chave Pix. Mais 4 regras para o fiado não virar prejuízo.',
 lead='Fiado não vira prejuízo por maldade do cliente; vira porque ninguém lembra, ninguém combina data e cobrar dá vergonha. Aqui estão as regras e as mensagens prontas para resolver as três coisas.',
 minutos=5,
 ferramenta=('Anote o fiado no WhatsApp', '/desafio?o=blog-fiado', 'Fale "a Maria levou 40 fiado" e o robô anota, lista quem deve e manda a cobrança com Pix.'),
 corpo='''
<h2>4 regras antes de vender fiado</h2>
<ul>
<li><strong>Só para quem você conhece</strong> e consegue encontrar de novo.</li>
<li><strong>Um limite por cliente</strong>, combinado em voz alta: "até R$ 100, beleza?".</li>
<li><strong>Data de acerto combinada na hora</strong>: "dia 5, quando você recebe?". Sem data, não existe atraso, e sem atraso fica difícil cobrar.</li>
<li><strong>Anotar na hora</strong>: quem levou, quanto, o quê e o dia. Anotar depois é esquecer.</li>
</ul>

<h2>As 7 mensagens</h2>
<p>Troque o que está entre colchetes. Mande sempre o valor certo e a chave Pix: quanto menos trabalho para pagar, menos desculpa.</p>
<h3>1. Lembrete na véspera</h3>
<div class="formula">Oi, [nome]! Passando pra lembrar do acerto de amanhã: R$ [valor]. Se for no Pix, a chave é [chave]. Obrigado!</div>
<h3>2. No dia combinado</h3>
<div class="formula">Bom dia, [nome]! Hoje é o dia do nosso acerto de R$ [valor]. Segue a chave Pix: [chave]. Qualquer coisa me avisa 🙂</div>
<h3>3. Passou do dia, tom leve</h3>
<div class="formula">Oi, [nome], tudo bem? Acho que o acerto de R$ [valor] passou batido. Consegue ver pra mim até [dia]? Chave Pix: [chave].</div>
<h3>4. Oferecendo dividir</h3>
<div class="formula">[nome], se ficar mais fácil, dá pra acertar os R$ [valor] em duas vezes: R$ [metade] agora e o resto dia [dia]. Pode ser?</div>
<h3>5. Firme e educado</h3>
<div class="formula">Oi, [nome]. O valor de R$ [valor] está em aberto desde [data]. Preciso que a gente acerte até [dia]. Chave Pix: [chave]. Obrigado pela compreensão.</div>
<h3>6. Última chamada</h3>
<div class="formula">[nome], é o último lembrete sobre os R$ [valor] em aberto. Até acertar, não consigo vender fiado de novo. Chave Pix: [chave].</div>
<h3>7. Depois que pagou</h3>
<div class="formula">Recebido, [nome]! Tudo certo, obrigado pela confiança. Até a próxima 🙌</div>
<p>A mensagem 7 parece detalhe, mas é ela que faz o cliente voltar sem vergonha.</p>

<h2>O que nunca fazer</h2>
<ul>
<li><strong>Expor o devedor</strong> em grupo, status ou lista na parede. O Código de Defesa do Consumidor (art. 42) proíbe expor quem deve ao ridículo ou a constrangimento.</li>
<li><strong>Cobrar com ameaça</strong> ou ligar toda hora.</li>
<li><strong>Deixar acumular</strong>: fiado velho é o mais difícil de receber. Cobre cedo, com gentileza.</li>
</ul>

<h2>Quando parar de vender fiado para alguém</h2>
<p>Se o cliente passou duas datas combinadas sem dar retorno, pare de vender fiado até acertar. A mensagem 6 já avisa isso de um jeito educado, sem briga.</p>

<h2>O fiado no WhatsApp, sem caderno</h2>
<p>No Micro no Controle você fala ou escreve do seu jeito: <em>"a Maria levou 40 fiado"</em>. O robô anota. Quando você manda <em>"quem me deve"</em>, ele mostra a lista com os valores, e o botão <strong>Cobrar</strong> prepara a mensagem com o Pix copia e cola no valor certo. Quando a Maria paga, você avisa e ele dá baixa.</p>
''',
 faq=[('Posso mandar a lista de devedores no grupo do bairro?', 'Não. O Código de Defesa do Consumidor (art. 42) proíbe expor quem deve ao ridículo ou a constrangimento. Cobre sempre no privado.'),
      ('Qual o melhor horário para cobrar?', 'De manhã, no dia combinado ou na véspera. Evite cobrar tarde da noite ou no fim de semana.'),
      ('Vale mandar a chave Pix na mensagem?', 'Vale. Com a chave e o valor certo na mensagem, pagar leva um minuto, e o cliente tem menos motivo para adiar.')],
))

POSTS.append(dict(
 slug='maquininha-cobrou-a-mais',
 titulo='Como saber se a maquininha cobrou taxa a mais (e se o repasse caiu certo)',
 h1='Como saber se a maquininha cobrou taxa a mais',
 desc='Passo a passo para conferir a taxa da maquininha e ver se o repasse caiu certo no banco: o que baixar, a conta da taxa efetiva e o que dá diferença.',
 lead='A maquininha mostra quanto você vendeu; o banco mostra quanto caiu. Entre os dois ficam a taxa, a antecipação e às vezes um erro. Veja como conferir em 5 passos, sem trocar de banco nem de maquininha.',
 minutos=7,
 ferramenta=('Confira grátis no navegador', '/conferir/', 'Suba as vendas da maquininha e o extrato do banco e veja na hora qual repasse não caiu ou caiu a menos. O arquivo não sai do seu celular.'),
 corpo='''
<h2>O que você precisa ter em mãos</h2>
<ul>
<li><strong>Relatório de vendas da maquininha</strong> do período (no app ou no site da maquininha, em Excel ou CSV).</li>
<li><strong>Extrato do banco</strong> onde o dinheiro cai, do mesmo período.</li>
<li><strong>As taxas combinadas</strong>: débito, crédito à vista, parcelado e antecipação. Ficam no contrato ou no app.</li>
</ul>

<h2>Passo 1: separe as vendas por tipo</h2>
<p>Débito, crédito à vista, crédito parcelado, Pix na maquininha e vale-refeição têm taxas e prazos diferentes. Misturar tudo esconde a diferença. Separe também por bandeira, porque a taxa pode mudar de uma para outra.</p>

<h2>Passo 2: calcule a taxa que você pagou de verdade</h2>
<div class="formula">taxa efetiva = (valor da venda − valor que vai cair) ÷ valor da venda × 100<br>Ex.: venda de R$ 200, caem R$ 193,40 → (200 − 193,40) ÷ 200 × 100 = 3,3%</div>
<p>Compare com a taxa combinada para aquele tipo. Uma diferença pequena em cada venda vira dinheiro no fim do mês. Para fazer a conta rápido, use a <a href="/ferramentas/taxa-da-maquininha/">calculadora de taxa da maquininha</a>.</p>

<h2>Passo 3: veja se tem antecipação</h2>
<p>Se o crédito cai no dia seguinte, em vez de 30 dias depois, provavelmente existe antecipação, e ela tem custo. Muita gente nem lembra que ativou a "antecipação automática". Confira no app: às vezes vale mais receber no prazo normal.</p>

<h2>Passo 4: confira se o repasse caiu</h2>
<p>O relatório da maquininha diz quanto vai cair em cada data. Some o valor líquido previsto para o dia e procure no extrato. Dois cuidados:</p>
<ul>
<li>O repasse de um dia pode vir <strong>dividido em mais de um depósito</strong>.</li>
<li>Se a data cai em fim de semana ou feriado, costuma entrar no dia útil seguinte.</li>
</ul>
<p>O que não aparecer depois de uns dias úteis, anote como "a identificar" e pergunte.</p>

<h2>Passo 5: os motivos mais comuns de diferença</h2>
<ul>
<li><strong>Taxa promocional que venceu</strong> e voltou para a normal sem você perceber.</li>
<li><strong>Aluguel da máquina</strong> descontado do repasse.</li>
<li><strong>Antecipação</strong> cobrada em vendas que você não queria antecipar.</li>
<li><strong>Venda cancelada ou contestada</strong> (estorno ou chargeback) descontada depois.</li>
<li><strong>Vale-refeição</strong> (Alelo, VR, Pluxee, Ticket): costuma pagar separado, com relatório e prazo próprios, e não aparece no repasse da maquininha.</li>
</ul>

<h2>Achou diferença? Faça assim</h2>
<ol>
<li>Separe as vendas com diferença: data, valor, tipo e quanto deveria ter caído.</li>
<li>Abra um chamado na central da maquininha e anote o número do protocolo.</li>
<li>Guarde os prints do app e do extrato.</li>
</ol>

<h2>Sem fazer a conta na mão</h2>
<p>Na <a href="/conferir/">conferência grátis</a> você sobe as vendas da maquininha e o extrato e vê na hora qual repasse não caiu ou caiu a menos. No Micro no Controle, você manda os mesmos arquivos no WhatsApp e o robô confere as taxas e os repasses e avisa o que não bateu. Funciona com o banco e a maquininha que você já usa.</p>
''',
 faq=[('A taxa do débito pode mudar conforme a bandeira?', 'Pode. Muitas maquininhas cobram taxas diferentes por bandeira e por tipo de venda. Confira a tabela do seu contrato.'),
      ('Quanto tempo o repasse do crédito à vista leva para cair?', 'Depende do plano contratado. Sem antecipação, costuma levar cerca de 30 dias; com antecipação, cai antes, mas com custo.'),
      ('O vale-refeição entra no repasse da maquininha?', 'Normalmente não. Alelo, VR, Pluxee e Ticket pagam pelos próprios canais, com relatório e prazo próprios.')],
))


import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from posts2 import NOVOS
POSTS.extend(NOVOS)
from posts3 import MAIS
POSTS.extend(MAIS)

def esc(s): return html.escape(s, quote=True)

CABECA = '''<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{titulo}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{titulo}"><meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}"><meta property="og:type" content="{tipo}">
<meta property="og:image" content="https://micronocontrole.com/img/og.png"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#0F3D3E">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="Blog do Micro no Controle" href="/blog/feed.xml">
<link rel="stylesheet" href="/assets/fontes.css">
<link rel="stylesheet" href="/assets/site.css">
<script src="/assets/origem.js"></script>
<style>
.meta-post{{color:#9FD3CC;font-size:14.5px;margin-top:10px}}
.f-topo{{padding-bottom:56px}}
.f-topo+.wrap{{padding-top:40px}}
.texto h3{{font-size:19px;margin:26px 0 6px}}
.texto ol{{padding-left:22px;margin:10px 0}}
.texto table.lista{{font-size:15px;margin:14px 0}}
.texto a{{color:var(--menta-esc);font-weight:600}}
.posts{{display:grid;gap:16px;margin:8px 0 0}}
.post{{display:block;background:#fff;border:1px solid var(--linha);border-radius:var(--r-l);padding:22px 24px;text-decoration:none;color:var(--tinta)}}
.post:hover{{border-color:var(--menta)}}
.post b{{display:block;font-size:20px;line-height:1.25;letter-spacing:-.01em}}
.post span{{display:block;color:var(--muted);margin-top:6px}}
.post small{{display:block;color:var(--muted);margin-top:10px;font-size:13px}}
@media (max-width:350px){{.topo .menu{{display:none}}}}
@media (max-width:480px){{.topo .logo small{{display:none}}.topo .logo{{font-size:16px;white-space:nowrap}}.topo .menu .btn{{font-size:14px;padding:9px 14px;white-space:nowrap}}}}
</style>
{jsonld}</head><body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header class="topo"><div class="wrap">
 <a class="logo" href="/"><i></i><span>Micro no Controle<small>assistente do MEI no WhatsApp</small></span></a>
 <nav class="menu" aria-label="Principal">
  <a href="/ferramentas/">Ferramentas</a><a href="/blog/">Blog</a>
  <a class="btn btn-menta" href="/w?o={origem}&amp;text=Oi%2C%20quero%20testar%20o%20Micro%20no%20Controle">Testar grátis</a>
 </nav></div></header>
'''

RODAPE = '''<footer class="rodape"><div class="wrap">
 <div><a class="logo" href="/"><i></i><span>Micro no Controle<small>assistente do MEI no WhatsApp</small></span></a>
  <p style="margin-top:14px;max-width:36ch">Organiza o caixa, o fiado e as contas pelo WhatsApp, sem trocar de banco nem de maquininha.</p></div>
 <div><h4>Guias</h4>
{links_posts}</div>
 <div><h4>Ferramentas grátis</h4>
  <a href="/ferramentas/recibo/">Recibo e orçamento em PDF</a>
  <a href="/ferramentas/consulta-cnpj/">Consulta de CNPJ do MEI</a>
  <a href="/ferramentas/lembrete-das/">Lembrete do DAS no celular</a>
  <a href="/conferir/">Conferir a maquininha</a></div>
 <p class="fino">Conteúdo informativo, revisado em {data}. Não substitui o seu contador. © 2026 Micro no Controle. Não usamos pixel de anúncios nem cookies de rastreamento.</p>
</div></footer>
</body></html>
'''


def jsonld(objs):
    return ''.join('<script type="application/ld+json">' + json.dumps(o, ensure_ascii=False) + '</script>\n' for o in objs)


def links_posts():
    return '\n'.join('  <a href="/blog/%s/">%s</a>' % (p['slug'], esc(p['h1'].split(':')[0].split(' (')[0])) for p in POSTS[-5:]) + '\n  <a href="/blog/">Todos os guias</a>'


def pagina_post(p):
    url = SITE + '/blog/' + p['slug'] + '/'
    org = {"@type": "Organization", "name": "Micro no Controle", "url": SITE + "/"}
    objs = [
        {"@context": "https://schema.org", "@type": "BlogPosting", "headline": p['h1'], "description": p['desc'], "datePublished": p.get('data', DATA), "dateModified": p.get('data', DATA),
         "inLanguage": "pt-BR", "author": org, "publisher": org, "image": SITE + "/img/og.png", "mainEntityOfPage": url},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Início", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Blog", "item": SITE + "/blog/"},
            {"@type": "ListItem", "position": 3, "name": p['h1'], "item": url}]},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p['faq']]},
    ]
    nome, link, texto = p['ferramenta']
    faq = '\n'.join('  <details><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in p['faq'])
    corpo = CABECA.format(titulo=esc(p['titulo']), desc=esc(p['desc']), url=url, tipo='article', jsonld=jsonld(objs), origem='blog-' + p['slug'].split('-')[0])
    corpo += '''
<main id="conteudo">
<section class="f-topo"><div class="wrap">
 <p class="trilha"><a href="/">Início</a> / <a href="/blog/">Blog</a></p>
 <h1>{h1}</h1>
 <p>{lead}</p>
 <p class="meta-post">Publicado em {data} · {min} min de leitura</p></div></section>
<div class="wrap">
 <article class="texto">
{corpo}
  <h2>Perguntas frequentes</h2>
{faq}
 </article>
 <div class="cta-kit"><div><strong>{nome}</strong>
  <p>{texto}</p></div>
  <a class="btn btn-menta" href="{link}">{botao}</a></div>
 <div class="cta-kit" style="margin-top:18px;background:#fff;color:var(--tinta);border:1px solid var(--linha)"><div><strong style="color:var(--tinta)">Organize o caixa em 7 dias, pelo WhatsApp</strong>
  <p style="color:var(--muted)">Uma tarefa curta por dia, com o robô do Micro no Controle. Sem baixar app, sem cartão.</p></div>
  <a class="btn btn-menta" href="/desafio?o=blog-{slug}">Começar o desafio</a></div>
</div></main>
'''.format(h1=esc(p['h1']), lead=esc(p['lead']), data=p.get('data_br', DATA_BR), min=p['minutos'], corpo=p['corpo'], faq=faq, nome=esc(nome), texto=esc(texto),
           link=link, botao='Abrir' if not link.startswith('/desafio') else 'Começar no WhatsApp', slug=p['slug'].split('-')[0])
    corpo += RODAPE.format(links_posts=links_posts(), data=p.get('data_br', DATA_BR))
    return corpo


def pagina_indice():
    url = SITE + '/blog/'
    objs = [{"@context": "https://schema.org", "@type": "Blog", "name": "Blog do Micro no Controle", "url": url, "inLanguage": "pt-BR",
             "blogPost": [{"@type": "BlogPosting", "headline": p['h1'], "url": SITE + '/blog/' + p['slug'] + '/', "datePublished": p.get('data', DATA)} for p in POSTS]}]
    corpo = CABECA.format(titulo='Blog do Micro no Controle: guias práticos para MEI e pequeno negócio', desc='Guias curtos e práticos sobre caixa, fiado, maquininha, limite do MEI e DAS, com exemplos e ferramentas grátis.',
                          url=url, tipo='website', jsonld=jsonld(objs), origem='blog')
    itens = '\n'.join('  <a class="post" href="/blog/%s/"><b>%s</b><span>%s</span><small>%s · %d min de leitura</small></a>' % (p['slug'], esc(p['h1']), esc(p['desc']), p.get('data_br', DATA_BR), p['minutos']) for p in reversed(POSTS))
    corpo += '''
<main id="conteudo">
<section class="f-topo"><div class="wrap">
 <p class="trilha"><a href="/">Início</a> / Blog</p>
 <h1>Guias práticos para MEI e pequeno negócio</h1>
 <p>Caixa, fiado, boletos, recibo, limite do MEI e DAS, explicados com exemplo e passo a passo. Cada guia leva a uma ferramenta grátis.</p></div></section>
<div class="wrap">
 <div class="posts">
{itens}
 </div>
 <div class="cta-kit"><div><strong>Prefere que o WhatsApp faça por você?</strong>
  <p>O Micro no Controle anota o caixa por áudio, cobra o fiado com Pix e confere a maquininha. 7 dias grátis.</p></div>
  <a class="btn btn-menta" href="/desafio?o=blog">Começar o desafio de 7 dias</a></div>
</div></main>
'''.format(itens=itens)
    corpo += RODAPE.format(links_posts=links_posts(), data=DATA_BR)
    return corpo


def feed():
    itens = ''.join('<item><title>%s</title><link>%s/blog/%s/</link><guid>%s/blog/%s/</guid><pubDate>%s</pubDate><description>%s</description></item>'
                    % (esc(p['h1']), SITE, p['slug'], SITE, p['slug'], 'Sat, 12 Dec 2026 12:00:00 -0300' if p.get('data') == '2026-12-12' else 'Fri, 11 Dec 2026 12:00:00 -0300', esc(p['desc'])) for p in POSTS)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Blog do Micro no Controle</title><link>%s/blog/</link>'
            '<description>Guias práticos para MEI e pequeno negócio</description><language>pt-BR</language>%s</channel></rss>\n' % (SITE, itens))


os.makedirs(RAIZ + '/blog', exist_ok=True)
open(RAIZ + '/blog/index.html', 'w').write(pagina_indice())
open(RAIZ + '/blog/feed.xml', 'w').write(feed())
for p in POSTS:
    os.makedirs(RAIZ + '/blog/' + p['slug'], exist_ok=True)
    open(RAIZ + '/blog/' + p['slug'] + '/index.html', 'w').write(pagina_post(p))
    txt = re.sub(r'<[^>]+>', ' ', p['corpo'])
    print(p['slug'], len(txt.split()), 'palavras', len(p['desc']), 'desc')
