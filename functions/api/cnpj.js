/* GET /api/cnpj?c=12345678000190 → resumo público do CNPJ (situação, MEI, atividade, cidade), pela BrasilAPI.
   Usado pela página /ferramentas/consulta-cnpj/. Não devolve sócios, e-mail, telefone nem endereço. */
import { consultarCnpj } from '../../lib/cnpj.js';

const MSG = {
  invalido: 'Esse CNPJ não existe: confira os números.',
  'nao-encontrado': 'Não achei esse CNPJ na Receita Federal.',
  'fora-do-ar': 'A consulta está fora do ar agora. Tente de novo em alguns minutos.'
};

export async function onRequestGet({ request }) {
  const c = new URL(request.url).searchParams.get('c') || '';
  const r = await consultarCnpj(c);
  const status = r.ok ? 200 : r.erro === 'fora-do-ar' ? 503 : r.erro === 'nao-encontrado' ? 404 : 400;
  return new Response(JSON.stringify(r.ok ? r.dados : { erro: r.erro, mensagem: MSG[r.erro] }), {
    status: status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': r.ok ? 'public, max-age=3600' : 'no-store', 'X-Robots-Tag': 'noindex' }
  });
}
