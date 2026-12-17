/* Micro no Controle — "Desafio 7 dias de caixa organizado", pelo próprio robô.
   Uma tarefa curta por dia, sempre com o que o robô já faz. Quem pede o próximo dia é o cliente
   (ele manda "desafio" ou toca no botão), então tudo acontece dentro da janela grátis de 24 h da Meta. */

export const DIAS = [
  { titulo: 'Anote falando',
    texto: 'Mande agora, num áudio ou escrito do seu jeito, *uma venda e um gasto* de hoje. Use o jeito do seu negócio:\n\n🏪 Loja, mercadinho, revenda: "vendi 50 no pix pro Carlos, a Maria levou 30 fiado"\n✂️ Hora marcada: "corte 40 no pix, escova 60 no cartão"\n🎂 Encomenda: "bolo 120 pra Ana, ela deu 60 de sinal no pix"\n\nE um gasto: "paguei 30 de gás".\n\nEu anoto na hora e mostro o botão Desfazer, caso algo saia errado.' },
  { titulo: 'Contas sem susto',
    texto: 'Mande a *foto ou o PDF de um boleto* que vai vencer (luz, aluguel, fornecedor). Eu leio o valor e a data, guardo o arquivo e te lembro antes de vencer.\n\nSem o papel aqui? Escreva: "conta de luz 180 dia 10".\n\nDepois mande *contas* para ver o que vence na semana.' },
  { titulo: 'Fiado no controle',
    texto: 'Anote quem ficou devendo: "a Maria levou 40 fiado".\n\nMande *quem me deve* para ver a lista. Cadastre sua chave Pix ("minha chave pix é …") e o botão Cobrar já leva o Pix copia e cola com o valor certinho.' },
  { titulo: 'O que sobrou',
    texto: 'Mande *resumo*: você vê quanto vendeu, quanto gastou e quanto sobrou no mês.\n\nDinheiro que vai para casa também conta: "tirei 100 pra casa". Assim o lucro do negócio não se mistura com o da família.' },
  { titulo: 'O banco bateu?',
    texto: 'Baixe o *extrato do banco* no app (OFX, Excel ou PDF) e me mande. Eu confiro o que já foi pago e marco o que está faltando.\n\n🔎 Lembre: só vale o Pix que caiu na conta. Comprovante na tela do cliente não é dinheiro, confira no seu banco antes de entregar.\n\nVende no cartão ou no iFood? Mande também o *relatório de vendas*: eu confiro as taxas e se o dinheiro caiu.' },
  { titulo: 'Tudo numa tela',
    texto: 'Mande *relatório*: abre o seu painel com o mês inteiro, sem senha.\n\nMande *planilha do ano* para receber o seu ano mês a mês no Excel.' },
  { titulo: 'Em dia com a Receita',
    texto: 'Mande *meu cnpj é* e o número: eu confiro na Receita se está ativo, se é MEI e mostro quanto falta para o limite do ano.\n\nNo painel tem o *pacote do mês para o contador*.\n\nAtende com hora marcada? Mande *ativar agenda*. Vende lanche ou produto? Mande *cardápio*.' }
];

export function ehDesafio(t) {
  return /^(o |meu |quero (o |fazer o )?|comecar (o )?|iniciar (o )?|fazer (o )?|entrar no )?desafio( de)?( 7 dias| sete dias)?( do caixa)?$|^(proximo dia|dia seguinte|proxima tarefa)( do desafio)?$|^(curso|cursos|o curso|quero o curso|power ?bi|curso de power ?bi)$/.test(t);
}
export function ehRecomecar(t) { return /^(recomecar|reiniciar|zerar|comecar de novo)( o)? desafio$|^desafio de novo$/.test(t); }

/* estado = { dia: 1..7, data: 'AAAA-MM-DD' (dia em que essa tarefa foi liberada) } ou null.
   Devolve { estado, texto, botao, fim } */
export function passoDesafio(estado, hoje, recomecar) {
  if (!estado || recomecar) return montar(1, hoje, '🎯 *Desafio 7 dias de caixa organizado*\nUma tarefa curta por dia, uns 5 minutos. Amanhã é só mandar *desafio* ou tocar no botão.\n\n');
  if (estado.dia >= DIAS.length && estado.data < hoje) return { estado: estado, fim: true, texto: '' };
  if (estado.data >= hoje) {
    const r = montar(estado.dia, estado.data, '');
    r.texto += estado.dia < DIAS.length ? '\n\n⏳ O dia ' + (estado.dia + 1) + ' libera amanhã.' : '';
    return r;
  }
  return montar(estado.dia + 1, hoje, '');
}
function montar(dia, data, antes) {
  const d = DIAS[dia - 1];
  return { estado: { dia: dia, data: data }, texto: antes + '*Dia ' + dia + ' de ' + DIAS.length + ': ' + d.titulo + '*\n\n' + d.texto, botao: dia < DIAS.length, fim: false, ultimo: dia === DIAS.length };
}
