'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useData } from '@/lib/data';
import { errMsg, fmt, kz, num, PAY, today, totalsOf } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { Icon, PageHead, toast } from '@/components/ui';

type Item = { key: string; name: string; price: number; vat: number; qty: number };
const QUICK_PAY = ['Numerário', 'Multicaixa Express', 'TPA (Multicaixa)', 'Transferência bancária'];

export default function Venda() {
  const router = useRouter();
  const { products, clients, company, reload, loading } = useData();
  const [cart, setCart] = useState<Record<string, Item>>({});
  const [clientId, setClientId] = useState('');
  const [payM, setPayM] = useState(PAY[0]);
  const [custom, setCustom] = useState({ name: '', price: '' });
  const [busy, setBusy] = useState(false);

  const items = Object.values(cart);
  const t = useMemo(() => totalsOf(items.map((i) => ({ qty: i.qty, price: i.price, discount: 0, vat: i.vat }))), [items]);
  const add = (key: string, name: string, price: number, vat: number) => setCart((c) => ({ ...c, [key]: { key, name, price, vat, qty: (c[key]?.qty || 0) + 1 } }));
  const step = (key: string, d: number) => setCart((c) => { const q = (c[key]?.qty || 0) + d; const n = { ...c }; if (q <= 0) delete n[key]; else n[key] = { ...c[key], qty: q }; return n; });
  function addCustom() {
    const p = num(custom.price);
    if (!custom.name.trim() || p <= 0) return toast('Indique a descrição e o preço.', true);
    add('c-' + Date.now(), custom.name.trim(), p, company?.default_vat ?? 14); setCustom({ name: '', price: '' });
  }

  async function issue() {
    if (!items.length) return toast('Toque num produto para começar.', true);
    setBusy(true);
    const { data, error } = await supabase.rpc('issue_invoice', { p: {
      type: 'FR', client_id: clientId || null, issue_date: today(), pay_method: payM, currency: 'AOA',
      lines: items.map((i) => ({ description: i.name, qty: i.qty, price: i.price, discount: 0, vat: i.vat })),
    } });
    setBusy(false);
    if (error) return toast(errMsg(error), true);
    await reload();
    router.replace('/facturas/' + data + '?novo=1');
  }

  return (
    <>
      <PageHead title="Venda rápida" sub="Toque nos produtos, escolha como o cliente paga e emita uma factura-recibo." />
      <div className="pos">
        <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
          <section className="card pad">
            <h2 style={{ marginBottom: 12 }}>Produtos e serviços</h2>
            {loading ? <p className="muted">A carregar…</p> : products.length === 0 ? (
              <p className="muted">Ainda não tem produtos. <Link href="/produtos" style={{ color: 'var(--amber-text)', fontWeight: 700 }}>Adicionar produtos</Link> para os ter como botões, ou use o item avulso abaixo.</p>
            ) : (
              <div className="tiles">
                {products.map((p) => (
                  <button key={p.id} type="button" className="tile" onClick={() => add(p.id, p.name, Number(p.price), Number(p.vat))}>
                    {cart[p.id] && <span className="q">{cart[p.id].qty}</span>}
                    <span className="n">{p.name}</span><span className="p">{kz(Number(p.price))}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
          <section className="card pad">
            <h2 style={{ marginBottom: 12 }}>Item avulso</h2>
            <div className="row-inline" style={{ flexWrap: 'wrap' }}>
              <input className="inp" style={{ flex: '2 1 200px' }} placeholder="Descrição" aria-label="Descrição do item avulso" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
              <input className="inp num" style={{ flex: '1 1 120px' }} inputMode="decimal" placeholder="Preço sem IVA" aria-label="Preço do item avulso" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} />
              <button type="button" className="btn" onClick={addCustom}><Icon n="plus" />Adicionar</button>
            </div>
          </section>
        </div>

        <aside className="card pad cart" aria-label="Venda actual">
          <h2 style={{ marginBottom: 8 }}>Venda actual</h2>
          {items.length === 0 ? <p className="muted" style={{ padding: '12px 0' }}>Nada adicionado ainda.</p> : items.map((i) => (
            <div className="cl" key={i.key}>
              <span className="n">{i.name}</span>
              <span className="step"><button type="button" onClick={() => step(i.key, -1)} aria-label={'Menos ' + i.name}>−</button><span>{i.qty}</span><button type="button" onClick={() => step(i.key, 1)} aria-label={'Mais ' + i.name}>+</button></span>
              <span className="m">{fmt(i.qty * i.price * (1 + i.vat / 100))}</span>
            </div>
          ))}
          <div className="big-total"><span>Total c/ IVA</span><span>{kz(t.total)}</span></div>
          <div className="field"><label htmlFor="v-cl">Cliente (opcional)</label>
            <select id="v-cl" className="inp" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">Consumidor final</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <span className="lbl" style={{ display: 'block', marginTop: 14 }}>Como o cliente paga</span>
          <div className="paychips" role="group" aria-label="Forma de pagamento">{QUICK_PAY.map((p) => <button key={p} type="button" className={'chip' + (payM === p ? ' on' : '')} onClick={() => setPayM(p)}>{p}</button>)}</div>
          <button className="btn amber block" onClick={issue} disabled={busy || !items.length}>{busy ? 'A emitir…' : 'Emitir e partilhar'}</button>
        </aside>
      </div>
    </>
  );
}
