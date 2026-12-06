# Base de prática do curso "Power BI do zero" — Lanche da Praça (negócio inventado).
# Gera cursos/power-bi/arquivos/lanche-da-praca.xlsx com 4 abas: Vendas, Produtos, Despesas, Metas.
# Histórias escondidas nos dados (para as aulas de IA acharem):
#  - julho: as bebidas caem quase pela metade (o freezer quebrou);
#  - pedidos do app de entrega têm mais itens; sábado é o dia mais forte.
import random, datetime as dt, sys, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.table import Table, TableStyleInfo

random.seed(2026)
OUT = sys.argv[1] if len(sys.argv) > 1 else 'cursos/power-bi/arquivos/lanche-da-praca.xlsx'
F = 'Arial'
produtos = [  # nome, categoria, preço, custo
    ('X-Burguer', 'Lanches', 22.0, 8.60), ('X-Salada', 'Lanches', 24.0, 9.40), ('X-Bacon', 'Lanches', 28.0, 11.20),
    ('X-Tudo', 'Lanches', 34.0, 14.10), ('Misto quente', 'Lanches', 12.0, 4.20), ('Pastel de carne', 'Pastéis', 10.0, 3.30),
    ('Pastel de queijo', 'Pastéis', 10.0, 3.10), ('Pastel de frango', 'Pastéis', 11.0, 3.60), ('Batata frita', 'Porções', 18.0, 5.90),
    ('Batata com cheddar', 'Porções', 24.0, 8.10), ('Refrigerante lata', 'Bebidas', 6.0, 3.10), ('Suco natural', 'Bebidas', 9.0, 3.20),
    ('Água', 'Bebidas', 4.0, 1.30), ('Açaí 300 ml', 'Sobremesas', 15.0, 6.20), ('Brownie', 'Sobremesas', 9.0, 3.40),
]
peso = {'Lanches': 4, 'Pastéis': 3, 'Porções': 1.4, 'Bebidas': 3.2, 'Sobremesas': 1}
canais = [('Balcão', 0.55), ('WhatsApp', 0.2), ('App de entrega', 0.25)]
formas_balcao = [('Pix', 0.42), ('Cartão de débito', 0.22), ('Cartão de crédito', 0.2), ('Dinheiro', 0.16)]
dia_fator = {0: 0.75, 1: 0.8, 2: 0.85, 3: 0.9, 4: 1.15, 5: 1.45, 6: 1.1}  # seg..dom
mes_fator = {1: 0.95, 2: 0.9, 3: 1.0, 4: 0.98, 5: 1.02, 6: 1.05, 7: 0.97, 8: 1.0, 9: 1.04, 10: 1.08, 11: 1.12}

def escolhe(lista):
    r = random.random() * sum(p for _, p in lista); a = 0
    for v, p in lista:
        a += p
        if r <= a: return v
    return lista[-1][0]

vendas = []; pedido = 1000
d = dt.date(2026, 1, 2); fim = dt.date(2026, 11, 30)
while d <= fim:
    if d.weekday() == 0 and random.random() < 0.5: d += dt.timedelta(days=1); continue  # folga em algumas segundas
    n = int(round(24 * dia_fator[d.weekday()] * mes_fator[d.month] * random.uniform(0.85, 1.15)))
    for _ in range(n):
        pedido += 1
        canal = escolhe(canais)
        forma = 'Pago no app' if canal == 'App de entrega' else escolhe(formas_balcao) if canal == 'Balcão' else escolhe([('Pix', 0.7), ('Dinheiro', 0.3)])
        itens = random.choice([1, 1, 2, 2, 2, 3]) + (1 if canal == 'App de entrega' and random.random() < 0.6 else 0)
        usados = set()
        for _ in range(itens):
            cats = list(peso.items())
            w = dict(cats)
            if d.month == 7: w['Bebidas'] = w['Bebidas'] * 0.5   # freezer quebrado em julho
            cat = escolhe(list(w.items()))
            p = random.choice([x for x in produtos if x[1] == cat])
            if p[0] in usados: continue
            usados.add(p[0])
            q = 1 if random.random() < 0.8 else 2
            vendas.append((d, pedido, canal, forma, p[0], q, p[2]))
    d += dt.timedelta(days=1)

despesas = []
for m in range(1, 12):
    ini = dt.date(2026, m, 1)
    fat = sum(q * pr for (dd, _, c, _, _, q, pr) in vendas if dd.month == m)
    app = sum(q * pr for (dd, _, c, _, _, q, pr) in vendas if dd.month == m and c == 'App de entrega')
    cartao = sum(q * pr for (dd, _, c, f, _, q, pr) in vendas if dd.month == m and f.startswith('Cartão'))
    despesas += [
        (ini.replace(day=5), 'Aluguel', 'Aluguel do ponto', 2800.00),
        (ini.replace(day=10), 'Contas', 'Energia', round(random.uniform(640, 820) + (180 if m in (1, 2, 12) else 0), 2)),
        (ini.replace(day=12), 'Contas', 'Água', round(random.uniform(150, 210), 2)),
        (ini.replace(day=15), 'Contas', 'Internet e telefone', 129.90),
        (ini.replace(day=20), 'Impostos', 'DAS', 81.90),
        (ini.replace(day=6), 'Pessoal', 'Ajudante', 1800.00),
        (ini.replace(day=21), 'Pessoal', 'Ajudante', 1800.00),
        (ini.replace(day=8), 'Embalagens', 'Embalagens e guardanapos', round(fat * 0.025, 2)),
        (ini.replace(day=28), 'Taxas', 'Taxa do app de entrega', round(app * 0.2, 2)),
        (ini.replace(day=28), 'Taxas', 'Taxa da maquininha', round(cartao * 0.024, 2)),
        (ini.replace(day=14), 'Gás', 'Botijão de gás', round(random.uniform(230, 280), 2)),
    ]
    if m == 7: despesas.append((dt.date(2026, 7, 18), 'Manutenção', 'Conserto do freezer', 650.00))
    if m in (3, 9): despesas.append((ini.replace(day=25), 'Manutenção', 'Manutenção da chapa', round(random.uniform(180, 320), 2)))

metas = [(dt.date(2026, m, 1), v) for m, v in zip(range(1, 13), [24000, 24000, 24000, 24000, 24000, 24000, 25000, 25000, 25000, 26000, 26000, 30000])]

wb = Workbook()
def aba(ws, cab, linhas, larg, fmts, nome_tab):
    ws.append(cab)
    for c in ws[1]: c.font = Font(name=F, bold=True, color='FFFFFF'); c.fill = PatternFill('solid', start_color='0E3B3C'); c.alignment = Alignment(horizontal='center')
    for l in linhas: ws.append(list(l))
    for i, w in enumerate(larg): ws.column_dimensions[chr(65 + i)].width = w
    for col, f in fmts.items():
        for c in ws[col][1:]: c.number_format = f
    for row in ws.iter_rows(min_row=2):
        for c in row: c.font = Font(name=F)
    ws.auto_filter.ref = 'A1:' + chr(64 + len(cab)) + str(len(linhas) + 1)  # sem 'Tabela do Excel': o Power BI mostra só a aba, sem nome repetido
    ws.freeze_panes = 'A2'

ws = wb.active; ws.title = 'Vendas'
aba(ws, ['Data', 'Pedido', 'Canal', 'Forma de pagamento', 'Produto', 'Quantidade', 'Preco'], vendas, [12, 9, 16, 20, 20, 12, 10], {'A': 'dd/mm/yyyy', 'G': '"R$" #,##0.00'}, 'Vendas')
aba(wb.create_sheet('Produtos'), ['Produto', 'Categoria', 'Preco', 'Custo'], produtos, [20, 14, 10, 10], {'C': '"R$" #,##0.00', 'D': '"R$" #,##0.00'}, 'Produtos')
aba(wb.create_sheet('Despesas'), ['Data', 'Categoria', 'Descricao', 'Valor'], sorted(despesas), [12, 14, 28, 12], {'A': 'dd/mm/yyyy', 'D': '"R$" #,##0.00'}, 'Despesas')
aba(wb.create_sheet('Metas'), ['Mes', 'Meta'], metas, [12, 12], {'A': 'mm/yyyy', 'B': '"R$" #,##0.00'}, 'Metas')
DSEM = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
ped = {}
for (dd, pe, c, f, prod, q, pr) in vendas:
    x = ped.setdefault(pe, [dd, pe, DSEM[dd.weekday()], c, f, 0, 0.0])
    x[5] += q; x[6] += q * pr
aba(wb.create_sheet('Pedidos'), ['Data', 'Pedido', 'Dia da semana', 'Canal', 'Forma de pagamento', 'Itens', 'Valor do pedido'],
    [tuple(v[:6]) + (round(v[6], 2),) for v in ped.values()], [12, 9, 14, 16, 20, 8, 15], {'A': 'dd/mm/yyyy', 'G': '"R$" #,##0.00'}, 'Pedidos')
ws = wb.create_sheet('Leia-me', 0)
ws.column_dimensions['A'].width = 100
for i, t in enumerate(['Lanche da Praça — base de prática do curso Power BI do zero (Micro no Controle)', '',
    'Negócio inventado: os números servem só para treinar. Nada aqui é de uma empresa real.', '',
    'Abas:', '• Vendas: uma linha por produto vendido (o mesmo pedido pode ter várias linhas). De 02/01/2026 a 30/11/2026.',
    '• Produtos: categoria, preço de venda e custo de cada produto.', '• Despesas: aluguel, contas, pessoal, taxas e o resto, por data.',
    '• Metas: a meta de faturamento de cada mês.', '• Pedidos: um pedido por linha, com o valor total (usada na aula de Principais influenciadores).', '', 'Não precisa mexer em nada: abra o Power BI e siga a aula 1.3.'], 1):
    ws.cell(i, 1, t).font = Font(name=F, size=14 if i == 1 else 11, bold=i == 1)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
wb.save(OUT)
fat = sum(q * p for *_, q, p in vendas)
print(len(vendas), 'linhas de venda;', pedido - 1000, 'pedidos; faturamento R$', round(fat, 2), '; despesas', len(despesas))
