'use client';
import { useEffect, useState } from 'react';
import { errMsg, fmt, money, num, PAY, r2, today, type Invoice } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { Modal, toast } from '@/components/ui';

/** Registar um pagamento (total ou parcial) numa factura. */
export function PayModal({ inv, onClose, onDone }: { inv: Invoice | null; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState(PAY[0]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (inv) { setAmount(String(inv.balance).replace('.', ',')); setDate(today()); setMethod(PAY[0]); } }, [inv]);

  async function save() {
    if (!inv) return;
    const v = r2(num(amount));
    if (v <= 0) { toast('Indique o valor recebido.', true); return; }
    if (v > inv.balance + 0.004) { toast('O valor é superior ao que falta pagar (' + money(inv.balance, inv.currency) + ').', true); return; }
    setBusy(true);
    const { error } = await supabase.rpc('register_payment', { p_invoice: inv.id, p_amount: v, p_date: date, p_method: method });
    setBusy(false);
    if (error) { toast(errMsg(error), true); return; }
    onClose(); onDone();
    toast(v >= inv.balance - 0.004 ? 'Factura paga na totalidade.' : 'Pagamento parcial registado.');
  }
  return (
    <Modal open={!!inv} onClose={onClose} title={inv ? 'Registar pagamento · ' + inv.number : ''}>
      {inv && <>
        <p className="muted">{inv.client_snapshot?.name} · falta pagar <b style={{ color: 'var(--ink)' }}>{money(inv.balance, inv.currency)}</b>{inv.paid > 0 && <> (já recebido {fmt(inv.paid)})</>}</p>
        <div className="fgrid">
          <div className="field wide"><label htmlFor="pa">Valor recebido ({inv.currency === 'USD' ? 'US$' : 'Kz'})</label><input id="pa" className="inp num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></div>
          <div className="field"><label htmlFor="pd">Data do pagamento</label><input id="pd" className="inp" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="pm">Forma de pagamento</label><select id="pm" className="inp" value={method} onChange={(e) => setMethod(e.target.value)}>{PAY.map((p) => <option key={p}>{p}</option>)}</select></div>
        </div>
        <div className="dact"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save} disabled={busy}>{busy ? 'A registar…' : 'Registar pagamento'}</button></div>
      </>}
    </Modal>
  );
}
