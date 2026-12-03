import { supabase } from '@/lib/supabase';
import { addDays, isoOf, today, totalsOf } from '@/lib/core';

/** Cria clientes, produtos e facturas de exemplo (marcados is_example, sem telefone real). */
export async function loadExamples() {
  const cs = [
    ['Comercial Kilamba, Lda.', '5417000011', 'Rua Rainha Ginga 45, Luanda'],
    ['Mbanza Construções, SA', '5417000022', 'Avenida 4 de Fevereiro 210, Luanda'],
    ['Farmácia Vida Nova', '5417000033', 'Rua Direita 12, Benguela'],
    ['Restaurante Ilha Sol', '5417000044', 'Ilha de Luanda, Luanda'],
    ['Tecno Luanda, Lda.', '5417000055', 'Talatona, Luanda'],
  ];
  const ps: [string, number, string, string][] = [
    ['Consultoria (hora)', 25000, 'h', 'servico'],
    ['Manutenção mensal de sistema', 120000, 'mês', 'servico'],
    ['Instalação de rede (ponto)', 18500, 'un', 'servico'],
    ['Resma de papel A4', 6500, 'un', 'produto'],
    ['Cabo de rede Cat6 (caixa 305 m)', 95000, 'un', 'produto'],
  ];
  const c = await supabase.from('clients').insert(cs.map((x) => ({ name: x[0], nif: x[1], address: x[2], is_example: true }))).select('id');
  if (c.error) throw c.error;
  const p = await supabase.from('products').insert(ps.map((x) => ({ name: x[0], price: x[1], vat: 14, unit: x[2], kind: x[3], is_example: true }))).select('id,name,price');
  if (p.error) throw p.error;
  const cid = c.data!.map((x: any) => x.id), prods = ps.map((x) => ({ name: x[0], price: x[1] }));
  // [meses atrás, dia, cliente, tipo, pago?, [produto, qtd, desc%]]
  const plan: [number, number, number, string, boolean, [number, number, number][]][] = [
    [5, 6, 0, 'FT', true, [[1, 1, 0], [0, 4, 0]]], [5, 19, 1, 'FT', true, [[2, 12, 0], [4, 2, 5]]], [4, 3, 2, 'FR', true, [[3, 10, 0]]],
    [4, 22, 3, 'FT', true, [[1, 1, 0]]], [3, 8, 4, 'FT', true, [[0, 8, 10], [1, 1, 0]]], [3, 27, 0, 'FT', true, [[4, 3, 0]]],
    [2, 12, 1, 'FT', true, [[2, 20, 0], [3, 15, 0]]], [2, 28, 2, 'FT', false, [[1, 1, 0]]], [1, 9, 3, 'FT', false, [[0, 6, 0]]],
    [1, 24, 4, 'FT', false, [[1, 1, 0], [2, 6, 0]]], [0, 2, 0, 'FT', false, [[0, 3, 0]]], [0, 3, 1, 'PP', false, [[4, 2, 0], [2, 8, 0]]],
  ];
  const now = new Date(), td = today();
  const rows = plan.map((x) => { let iso = isoOf(new Date(now.getFullYear(), now.getMonth() - x[0], x[1])); if (iso > td) iso = td; return { x, iso }; }).sort((a, b) => a.iso.localeCompare(b.iso));
  for (const { x, iso } of rows) {
    const r = await supabase.rpc('issue_invoice', { p: {
      type: x[3], client_id: cid[x[2]], issue_date: iso, due_date: addDays(iso, 30), is_example: true, pay_method: 'Numerário',
      lines: x[5].map((l) => ({ description: prods[l[0]].name, qty: l[1], price: prods[l[0]].price, discount: l[2], vat: 14 })),
    } });
    if (r.error) throw r.error;
    const lns = x[5].map((l) => ({ qty: l[1], price: prods[l[0]].price, discount: l[2], vat: 14 }));
    const tot = totalsOf(lns).total;
    if (x[4] && x[3] === 'FT') {
      let pd = addDays(iso, 9); if (pd > td) pd = td;
      const pr = await supabase.rpc('register_payment', { p_invoice: r.data as string, p_amount: tot, p_date: pd, p_method: 'Transferência bancária' });
      if (pr.error) throw pr.error;
    } else if (x[0] === 1 && x[1] === 9) {
      let pd = addDays(iso, 5); if (pd > td) pd = td;
      const pr = await supabase.rpc('register_payment', { p_invoice: r.data as string, p_amount: Math.round(tot * 0.4 * 100) / 100, p_date: pd, p_method: 'Multicaixa Express' });
      if (pr.error) throw pr.error;
    }
  }
}

export async function removeExamples() {
  const a = await supabase.from('invoices').delete().eq('is_example', true);
  if (a.error) throw a.error;
  const b = await supabase.from('clients').delete().eq('is_example', true);
  if (b.error) throw b.error;
  const c = await supabase.from('products').delete().eq('is_example', true);
  if (c.error) throw c.error;
}
