'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/lib/data';
import { dstatus, errMsg, fmt, fmtDate, lineCalc, money, num, publicUrl, qtyFmt, r2, shareMessage, today, waLink } from '@/lib/core';
import { docFromInvoice } from '@/lib/doc';
import { downloadPdf } from '@/lib/pdf';
import { supabase } from '@/lib/supabase';
import { Empty, Icon, Modal, toast, useConfirm } from '@/components/ui';
import { InvoicePaper } from '@/components/InvoicePaper';
import { PayModal } from '@/components/PayModal';

function Detail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const fresh = useSearchParams().get('novo') === '1';
  const { invoices, payments, clients, company, loading, reload } = useData();
  const { ask, node } = useConfirm();
  const [pay, setPay] = useState(false);
  const [credit, setCredit] = useState(false);
  const [reason, setReason] = useState('');
  const [cdate, setCdate] = useState(today());
  const [qtys, setQtys] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const inv = invoices.find((i) => i.id === id);
  if (loading) return <div className="empty">A carregar…</div>;
  if (!inv) return <><Link href="/facturas" className="back">← Facturas</Link><Empty title="Documento não encontrado" text="Pode ter sido eliminado." /></>;

  const s = dstatus(inv);
  const isNC = inv.type === 'NC';
  const sellable = (inv.type === 'FT' || inv.type === 'FR') && inv.status !== 'anulada';
  const url = publicUrl(inv.public_token);
  const phone = clients.find((c) => c.id === inv.client_id)?.phone || inv.client_snapshot?.phone || '';
  const doc = docFromInvoice(inv, company, invoices);
  const mine = payments.filter((p) => p.invoice_id === inv.id);
  const notes = invoices.filter((n) => n.ref_invoice_id === inv.id);
  const ref = inv.ref_invoice_id ? invoices.find((x) => x.id === inv.ref_invoice_id) : null;
  const creditable = r2(inv.total - inv.credited);
  const canAnnul = sellable && notes.length === 0 && (inv.type === 'FR' || mine.length === 0);

  async function copy() { try { await navigator.clipboard.writeText(url); toast('Link copiado.'); } catch { toast('Não foi possível copiar. Seleccione o link e copie.', true); } }
  async function pdf() { setBusy(true); try { await downloadPdf(doc); } catch { toast('Não foi possível gerar o PDF.', true); } setBusy(false); }
  async function annul() {
    if (!(await ask({ title: 'Anular ' + inv!.number + '?', text: 'O documento fica marcado como anulado e deixa de contar na facturação. Esta acção não pode ser desfeita.', ok: 'Anular factura', danger: true }))) return;
    const { error } = await supabase.from('invoices').update({ status: 'anulada', annulled_at: today() }).eq('id', inv!.id);
    if (error) { toast(errMsg(error), true); return; }
    await reload(); toast('Factura anulada.');
  }
  async function del() {
    if (!(await ask({ title: 'Eliminar ' + inv!.number + '?', text: 'O documento será eliminado de forma definitiva.', ok: 'Eliminar', danger: true }))) return;
    const { error } = await supabase.from('invoices').delete().eq('id', inv!.id);
    if (error) { toast('Não foi possível eliminar.', true); return; }
    await reload(); toast('Documento eliminado.'); router.replace('/facturas');
  }
  async function removePay(pid: string) {
    if (!(await ask({ title: 'Remover este pagamento?', text: 'O saldo da factura volta a aumentar. Use só para corrigir um registo errado.', ok: 'Remover', danger: true }))) return;
    const { error } = await supabase.rpc('remove_payment', { p_payment: pid });
    if (error) { toast(errMsg(error), true); return; }
    await reload(); toast('Pagamento removido.');
  }
  function openCredit() {
    // por defeito credita tudo o que ainda não foi creditado, se não houver notas anteriores
    setQtys(inv!.invoice_lines.map((l) => (notes.length ? '0' : String(l.qty).replace('.', ','))));
    setReason(''); setCdate(today()); setCredit(true);
  }
  const clines = inv.invoice_lines.map((l, i) => ({ description: l.description, qty: r2(Math.min(num(qtys[i]), l.qty)), price: l.price, discount: l.discount, vat: l.vat })).filter((l) => l.qty > 0);
  const ctotal = clines.reduce((t, l) => t + lineCalc({ qty: l.qty, price: l.price, discount: l.discount, vat: l.vat }).total, 0);
  async function issueCredit() {
    if (reason.trim().length < 3) { toast('Indique o motivo da nota de crédito.', true); return; }
    if (!clines.length) { toast('Indique a quantidade a creditar em pelo menos uma linha.', true); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('issue_credit_note', { p: { invoice_id: inv!.id, issue_date: cdate, reason: reason.trim(), lines: clines } });
    setBusy(false);
    if (error) { toast(errMsg(error), true); return; }
    setCredit(false); await reload(); toast('Nota de crédito emitida.'); router.push('/facturas/' + data + '?novo=1');
  }

  return (
    <>
      <Link href={ref ? '/facturas/' + ref.id : '/facturas'} className="back">← {ref ? ref.number : 'Facturas'}</Link>
      <header className="ph"><div><h1><span className="mono" style={{ fontSize: '.82em' }}>{inv.number}</span></h1><p className="sub">{inv.client_snapshot?.name} · {isNC ? '−' : ''}{money(inv.total, inv.currency)}</p></div></header>
      {fresh && <div className="hint" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>{isNC ? 'Nota de crédito emitida. Envie-a ao cliente por WhatsApp.' : 'Documento emitido. Envie-o ao cliente por WhatsApp para ele ver os dados de pagamento.'}</div>}
      <div className="vbar">
        <a className="btn wa" target="_blank" rel="noopener noreferrer" href={waLink(phone, shareMessage(inv, company?.name || '', url))}><Icon n="wa" />Enviar por WhatsApp</a>
        <button className="btn" onClick={copy}><Icon n="copy" />Copiar link</button>
        <button className="btn" onClick={pdf} disabled={busy}><Icon n="down" />{busy ? 'A gerar…' : 'PDF'}</button>
        {sellable && inv.balance > 0.004 && <button className="btn primary" onClick={() => setPay(true)}>Registar pagamento</button>}
        {sellable && creditable > 0.004 && <button className="btn" onClick={openCredit}>Nota de crédito</button>}
        {inv.type === 'PP' && <Link className="btn primary" href={`/facturas/nova?from=${inv.id}&tipo=FT`}>Converter em factura</Link>}
        {!isNC && <Link className="btn" href={`/facturas/nova?dup=${inv.id}`}>Duplicar</Link>}
        {inv.type === 'PP' || inv.is_example ? <button className="btn danger" onClick={del}>Eliminar</button> : canAnnul && <button className="btn danger" onClick={annul}>Anular</button>}
      </div>
      {!company?.name && <div className="hint">Os dados da sua empresa ainda não estão preenchidos. <Link href="/definicoes" style={{ textDecoration: 'underline' }}>Preencher agora</Link></div>}
      <InvoicePaper d={doc} />

      {sellable && (
        <section className="card pad" style={{ maxWidth: 900, margin: '20px auto 0' }}>
          <div className="sect"><h2>Pagamentos e saldo</h2><span className={'pill s-' + s}>{s === 'regularizada' ? 'Regularizada' : s === 'paga' ? 'Paga' : s === 'vencida' ? 'Vencida' : 'Pendente'}</span></div>
          <div className="tot-row"><span>Total da factura</span><span>{money(inv.total, inv.currency)}</span></div>
          {inv.credited > 0 && <div className="tot-row"><span>Notas de crédito</span><span>−{money(inv.credited, inv.currency)}</span></div>}
          <div className="tot-row"><span>Recebido</span><span>−{money(inv.paid, inv.currency)}</span></div>
          <div className="tot-row sum"><span>{inv.balance < -0.004 ? 'A devolver ao cliente' : 'Falta pagar'}</span><span>{money(Math.abs(inv.balance), inv.currency)}</span></div>
          {mine.length > 0 && <div style={{ marginTop: 14 }}>{mine.map((p) => (
            <div className="debt" key={p.id} style={{ gridTemplateColumns: 'minmax(0,1fr) auto auto', alignItems: 'center' }}>
              <div><div className="t">{fmtDate(p.paid_date)}</div><div className="s">{p.method}</div></div>
              <div className="a">{money(p.amount, inv.currency)}</div>
              {inv.type !== 'FR' ? <button className="btn sm danger" onClick={() => removePay(p.id)}>Remover</button> : <span />}
            </div>))}</div>}
          {notes.length > 0 && <div style={{ marginTop: 14 }}>{notes.map((n) => (
            <Link href={'/facturas/' + n.id} className="mrow" key={n.id}><div style={{ minWidth: 0 }}><div className="t"><span className="mono">{n.number}</span></div><div className="s">{fmtDate(n.issue_date)} · {n.credit_reason}</div></div><div className="a">−{money(n.total, n.currency)}</div></Link>))}</div>}
          {!canAnnul && !inv.is_example && <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>Esta factura tem movimentos e já não pode ser anulada. Para corrigir um erro, emita uma nota de crédito.</p>}
        </section>
      )}

      <PayModal inv={pay ? inv : null} onClose={() => setPay(false)} onDone={reload} />
      <Modal open={credit} onClose={() => setCredit(false)} title={'Nota de crédito · ' + inv.number}>
        <p className="muted">Indique a quantidade a creditar em cada linha. A nota reduz o valor em dívida e não altera a factura original.</p>
        <div className="fgrid">
          <div className="field wide"><label htmlFor="cr">Motivo *</label><input id="cr" className="inp" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: devolução de mercadoria, erro de preço" autoFocus /></div>
          <div className="field"><label htmlFor="cd">Data</label><input id="cd" className="inp" type="date" value={cdate} min={inv.issue_date} onChange={(e) => setCdate(e.target.value)} /></div>
        </div>
        <div>{inv.invoice_lines.map((l, i) => (
          <div className="cl" key={i} style={{ gridTemplateColumns: 'minmax(0,1fr) 90px' }}>
            <span className="n">{l.description}<span className="muted" style={{ display: 'block', fontWeight: 400, fontSize: 12 }}>facturado {qtyFmt(l.qty)} × {fmt(l.price)}</span></span>
            <input className="inp num" inputMode="decimal" aria-label={'Quantidade a creditar: ' + l.description} value={qtys[i] ?? ''} onChange={(e) => setQtys(qtys.map((q, k) => (k === i ? e.target.value : q)))} />
          </div>))}</div>
        <div className="tot-row sum"><span>Total a creditar</span><span>{money(ctotal, inv.currency)}</span></div>
        {ctotal > creditable + 0.004 && <p className="err">Excede o valor ainda creditável ({money(creditable, inv.currency)}).</p>}
        <div className="dact"><button className="btn" onClick={() => setCredit(false)}>Cancelar</button><button className="btn primary" onClick={issueCredit} disabled={busy || ctotal <= 0 || ctotal > creditable + 0.004}>{busy ? 'A emitir…' : 'Emitir nota de crédito'}</button></div>
      </Modal>
      {node}
    </>
  );
}
export default function Page() { return <Suspense fallback={<div className="empty">A carregar…</div>}><Detail /></Suspense>; }
