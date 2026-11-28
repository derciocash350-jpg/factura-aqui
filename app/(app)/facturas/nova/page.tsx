'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/lib/data';
import { addDays, errMsg, fmt, lineCalc, money, norm, num, PAY, r2, today, totalsOf, TYPES, VAT_RATES, type Cur, type InvType } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { Icon, Modal, PageHead, toast } from '@/components/ui';
import { ClientForm } from '@/components/ClientForm';

type L = { description: string; qty: string; price: string; discount: string; vat: string };
const sv = (n: number) => String(n).replace('.', ',');

function Editor() {
  const router = useRouter();
  const sp = useSearchParams();
  const { company, clients, products, invoices, reload } = useData();
  const src = invoices.find((i) => i.id === (sp.get('dup') || sp.get('from')));
  const defVat = String(company?.default_vat ?? 14);
  const t0 = today();

  const [type, setType] = useState<InvType>(((sp.get('tipo') as InvType) || src?.type || 'FT') as InvType);
  const [clientId, setClientId] = useState(src?.client_id || '');
  const [issue, setIssue] = useState(t0);
  const [due, setDue] = useState(addDays(t0, company?.term_days ?? 30));
  const [cur, setCur] = useState<Cur>(src?.currency || 'AOA');
  const [fx, setFx] = useState(src?.currency === 'USD' ? sv(src.fx_rate) : company?.usd_rate ? sv(company.usd_rate) : '');
  const [payM, setPayM] = useState(PAY[0]);
  const [notes, setNotes] = useState(src?.notes || '');
  const [ex, setEx] = useState(src?.exemption_reason || '');
  const [lines, setLines] = useState<L[]>(src ? src.invoice_lines.map((l) => ({ description: l.description, qty: sv(l.qty), price: sv(l.price), discount: sv(l.discount), vat: String(l.vat) })) : [{ description: '', qty: '1', price: '', discount: '0', vat: defVat }]);
  const [newClient, setNewClient] = useState(false);
  const [busy, setBusy] = useState(false);

  const t = useMemo(() => totalsOf(lines.map((l) => ({ ...l }))), [lines]);
  const hasZero = t.rates.some((r) => r.rate === 0);
  const upd = (i: number, k: keyof L, v: string) => setLines((a) => a.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  function pickProduct(i: number, name: string) {
    upd(i, 'description', name);
    const p = products.find((x) => norm(x.name) === norm(name));
    if (!p) return;
    const rate = cur === 'USD' ? num(fx) : 1;
    setLines((a) => a.map((l, j) => (j === i ? { ...l, description: p.name, price: sv(cur === 'USD' && rate > 0 ? r2(Number(p.price) / rate) : Number(p.price)), vat: String(Number(p.vat)), qty: num(l.qty) ? l.qty : '1' } : l)));
  }

  async function issueIt() {
    const real = lines.filter((l) => l.description.trim() || num(l.price));
    if (!real.length) return toast('Adicione pelo menos uma linha.', true);
    if (real.some((l) => !l.description.trim())) return toast('Todas as linhas precisam de descrição.', true);
    if (real.some((l) => num(l.qty) <= 0)) return toast('A quantidade tem de ser maior que zero.', true);
    if (cur === 'USD' && num(fx) <= 0) return toast('Indique o câmbio para facturar em dólares.', true);
    if (hasZero && !ex.trim()) return toast('Indique o motivo de isenção de IVA.', true);
    setBusy(true);
    const { data, error } = await supabase.rpc('issue_invoice', { p: {
      type, client_id: clientId || null, issue_date: issue, due_date: type === 'FR' ? issue : due, currency: cur, fx_rate: cur === 'USD' ? num(fx) : 1,
      notes: notes.trim(), exemption_reason: ex.trim(), pay_method: payM,
      lines: real.map((l) => ({ description: l.description.trim(), qty: num(l.qty), price: num(l.price), discount: Math.min(100, Math.max(0, num(l.discount))), vat: num(l.vat) })),
    } });
    setBusy(false);
    if (error) return toast(errMsg(error), true);
    await reload();
    router.replace('/facturas/' + data + '?novo=1');
  }

  return (
    <>
      <Link href="/facturas" className="back">← Facturas</Link>
      <PageHead title={sp.get('from') ? 'Converter proforma' : src ? 'Duplicar documento' : 'Nova factura'} />
      <datalist id="prodlist">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <div className="editor">
        <div className="ed-main">
          <section className="card pad">
            <h2 style={{ marginBottom: 14 }}>Documento</h2>
            <div className="fgrid">
              <div className="field"><label htmlFor="e-type">Tipo</label><select id="e-type" className="inp" value={type} onChange={(e) => setType(e.target.value as InvType)}>{(Object.keys(TYPES) as InvType[]).map((k) => <option key={k} value={k}>{TYPES[k]}</option>)}</select></div>
              <div className="field"><label htmlFor="e-client">Cliente</label>
                <div className="row-inline"><select id="e-client" className="inp" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">Consumidor final</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.nif ? ' · ' + c.nif : ''}</option>)}</select><button type="button" className="btn" onClick={() => setNewClient(true)} aria-label="Novo cliente"><Icon n="plus" /></button></div></div>
              <div className="field"><label htmlFor="e-issue">Data de emissão</label><input id="e-issue" className="inp" type="date" value={issue} onChange={(e) => { setIssue(e.target.value); if (e.target.value) setDue(addDays(e.target.value, company?.term_days ?? 30)); }} /></div>
              {type !== 'FR' ? <div className="field"><label htmlFor="e-due">{type === 'PP' ? 'Válida até' : 'Vencimento'}</label><input id="e-due" className="inp" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
                : <div className="field"><label htmlFor="e-pay">Forma de pagamento</label><select id="e-pay" className="inp" value={payM} onChange={(e) => setPayM(e.target.value)}>{PAY.map((p) => <option key={p}>{p}</option>)}</select></div>}
              <div className="field"><span className="lbl">Moeda</span><div className="seg" role="group" aria-label="Moeda"><button type="button" className={cur === 'AOA' ? 'on' : ''} onClick={() => setCur('AOA')}>Kwanza</button><button type="button" className={cur === 'USD' ? 'on' : ''} onClick={() => setCur('USD')}>Dólar</button></div></div>
              {cur === 'USD' && <div className="field"><label htmlFor="e-fx">Câmbio (Kz por 1 US$)</label><input id="e-fx" className="inp num" inputMode="decimal" placeholder="ex.: 912,50" value={fx} onChange={(e) => setFx(e.target.value)} /></div>}
            </div>
          </section>
          <section className="card pad">
            <h2 style={{ marginBottom: 14 }}>Linhas</h2>
            <div className="lines">
              <div className="lhead"><span>Descrição</span><span>Qtd.</span><span>Preço sem IVA</span><span>Desc. %</span><span>IVA</span><span>Total c/ IVA</span><span /></div>
              {lines.map((l, i) => (
                <div className="line" key={i}>
                  <div className="cell c-desc" data-label="Descrição"><input className="inp" list="prodlist" value={l.description} placeholder="Produto ou serviço" aria-label={`Descrição da linha ${i + 1}`} autoComplete="off" onChange={(e) => pickProduct(i, e.target.value)} /></div>
                  <div className="cell" data-label="Qtd."><input className="inp num" inputMode="decimal" value={l.qty} aria-label={`Quantidade da linha ${i + 1}`} onChange={(e) => upd(i, 'qty', e.target.value)} /></div>
                  <div className="cell" data-label="Preço sem IVA"><input className="inp num" inputMode="decimal" value={l.price} placeholder="0,00" aria-label={`Preço da linha ${i + 1}`} onChange={(e) => upd(i, 'price', e.target.value)} /></div>
                  <div className="cell" data-label="Desc. %"><input className="inp num" inputMode="decimal" value={l.discount} aria-label={`Desconto da linha ${i + 1}`} onChange={(e) => upd(i, 'discount', e.target.value)} /></div>
                  <div className="cell" data-label="IVA"><select className="inp" value={l.vat} aria-label={`IVA da linha ${i + 1}`} onChange={(e) => upd(i, 'vat', e.target.value)}>{VAT_RATES.map((v) => <option key={v} value={v}>{v === 0 ? 'Isento' : v + '%'}</option>)}</select></div>
                  <div className="cell" data-label="Total c/ IVA"><output>{fmt(lineCalc(l).total)}</output></div>
                  <div className="cell rm">{lines.length > 1 && <button type="button" className="icon-btn" onClick={() => setLines((a) => a.filter((_, j) => j !== i))} aria-label={`Remover linha ${i + 1}`}><Icon n="trash" /></button>}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12 }}><button type="button" className="btn" onClick={() => setLines((a) => [...a, { description: '', qty: '1', price: '', discount: '0', vat: defVat }])}><Icon n="plus" />Adicionar linha</button></div>
          </section>
          <section className="card pad">
            <div className="fgrid">
              <div className="field wide"><label htmlFor="e-notes">Observações</label><textarea id="e-notes" className="inp" placeholder="Condições, referência da encomenda, etc." value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
              {hasZero && <div className="field wide"><label htmlFor="e-ex">Motivo de isenção de IVA</label><input id="e-ex" className="inp" placeholder="Obrigatório quando há linhas isentas" value={ex} onChange={(e) => setEx(e.target.value)} /></div>}
            </div>
          </section>
        </div>
        <aside className="card pad ed-side" aria-label="Totais">
          <h2 style={{ marginBottom: 10 }}>Totais</h2>
          <div className="tot-row"><span>Total ilíquido</span><span>{money(t.gross, cur)}</span></div>
          <div className="tot-row"><span>Descontos</span><span>{money(t.disc, cur)}</span></div>
          <div className="tot-row"><span>Total líquido</span><span>{money(t.net, cur)}</span></div>
          <div className="tot-row"><span>IVA</span><span>{money(t.vat, cur)}</span></div>
          <div className="tot-row sum"><span>Total</span><span>{money(t.total, cur)}</span></div>
          {cur === 'USD' && num(fx) > 0 && <div className="tot-row"><span>Equivalente</span><span>{money(r2(t.total * num(fx)), 'AOA')}</span></div>}
          <div className="rates">{t.rates.length ? t.rates.map((r) => <div key={r.rate}><span>IVA {r.rate ? r.rate + '%' : 'isento'} sobre {fmt(r.base)}</span><span>{fmt(r.tax)}</span></div>) : <div><span>Sem linhas com valor</span></div>}</div>
          <button className="btn primary block" onClick={issueIt} disabled={busy}>{busy ? 'A emitir…' : type === 'PP' ? 'Guardar proforma' : type === 'FR' ? 'Emitir factura-recibo' : 'Emitir factura'}</button>
        </aside>
      </div>
      <Modal open={newClient} onClose={() => setNewClient(false)} title="Novo cliente">
        {newClient && <ClientForm onDone={(id) => { setClientId(id); setNewClient(false); }} onCancel={() => setNewClient(false)} />}
      </Modal>
    </>
  );
}
export default function Page() { return <Suspense fallback={<div className="empty">A carregar…</div>}><Editor /></Suspense>; }
