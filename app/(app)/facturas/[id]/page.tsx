'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/lib/data';
import { dstatus, money, PAY, publicUrl, shareMessage, today, waLink } from '@/lib/core';
import { docFromInvoice } from '@/lib/doc';
import { downloadPdf } from '@/lib/pdf';
import { supabase } from '@/lib/supabase';
import { Empty, Icon, Modal, toast, useConfirm } from '@/components/ui';
import { InvoicePaper } from '@/components/InvoicePaper';

function Detail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const fresh = useSearchParams().get('novo') === '1';
  const { invoices, clients, company, loading, reload } = useData();
  const { ask, node } = useConfirm();
  const [pay, setPay] = useState(false);
  const [method, setMethod] = useState(PAY[0]);
  const [pdate, setPdate] = useState(today());
  const [busy, setBusy] = useState(false);

  const inv = invoices.find((i) => i.id === id);
  if (loading) return <div className="empty">A carregar…</div>;
  if (!inv) return <><Link href="/facturas" className="back">← Facturas</Link><Empty title="Documento não encontrado" text="Pode ter sido eliminado." /></>;

  const s = dstatus(inv);
  const url = publicUrl(inv.public_token);
  const phone = clients.find((c) => c.id === inv.client_id)?.phone || inv.client_snapshot?.phone || '';
  const doc = docFromInvoice(inv, company);

  async function copy() { try { await navigator.clipboard.writeText(url); toast('Link copiado.'); } catch { toast('Não foi possível copiar. Seleccione o link e copie.', true); } }
  async function pdf() { setBusy(true); try { await downloadPdf(doc); } catch { toast('Não foi possível gerar o PDF.', true); } setBusy(false); }
  async function confirmPay() {
    const { error } = await supabase.from('invoices').update({ status: 'paga', paid_date: pdate, pay_method: method }).eq('id', inv!.id);
    if (error) { toast('Não foi possível registar o pagamento.', true); return; }
    setPay(false); await reload(); toast('Factura marcada como paga.');
  }
  async function annul() {
    if (!(await ask({ title: 'Anular ' + inv!.number + '?', text: 'O documento fica marcado como anulado e deixa de contar na facturação. Esta acção não pode ser desfeita.', ok: 'Anular factura', danger: true }))) return;
    const { error } = await supabase.from('invoices').update({ status: 'anulada', annulled_at: today() }).eq('id', inv!.id);
    if (error) { toast('Não foi possível anular.', true); return; }
    await reload(); toast('Factura anulada.');
  }
  async function del() {
    if (!(await ask({ title: 'Eliminar ' + inv!.number + '?', text: 'O documento será eliminado de forma definitiva.', ok: 'Eliminar', danger: true }))) return;
    const { error } = await supabase.from('invoices').delete().eq('id', inv!.id);
    if (error) { toast('Não foi possível eliminar.', true); return; }
    await reload(); toast('Documento eliminado.'); router.replace('/facturas');
  }

  return (
    <>
      <Link href="/facturas" className="back">← Facturas</Link>
      <header className="ph"><div><h1><span className="mono" style={{ fontSize: '.82em' }}>{inv.number}</span></h1><p className="sub">{inv.client_snapshot?.name} · {money(inv.total, inv.currency)}</p></div></header>
      {fresh && <div className="hint" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>Documento emitido. Envie-o ao cliente por WhatsApp para ele ver os dados de pagamento.</div>}
      <div className="vbar">
        {inv.type !== 'PP' || true ? <a className="btn wa" target="_blank" rel="noopener noreferrer" href={waLink(phone, shareMessage(inv, company?.name || '', url))}><Icon n="wa" />Enviar por WhatsApp</a> : null}
        <button className="btn" onClick={copy}><Icon n="copy" />Copiar link</button>
        <button className="btn" onClick={pdf} disabled={busy}><Icon n="down" />{busy ? 'A gerar…' : 'PDF'}</button>
        {inv.type === 'FT' && inv.status === 'pendente' && <button className="btn primary" onClick={() => { setPay(true); setPdate(today()); }}>Marcar como paga</button>}
        {inv.type === 'PP' && <Link className="btn primary" href={`/facturas/nova?from=${inv.id}&tipo=FT`}>Converter em factura</Link>}
        <Link className="btn" href={`/facturas/nova?dup=${inv.id}`}>Duplicar</Link>
        {inv.type === 'PP' || inv.is_example ? <button className="btn danger" onClick={del}>Eliminar</button> : s !== 'anulada' && <button className="btn danger" onClick={annul}>Anular</button>}
      </div>
      {!company?.name && <div className="hint">Os dados da sua empresa ainda não estão preenchidos. <Link href="/definicoes" style={{ textDecoration: 'underline' }}>Preencher agora</Link></div>}
      <InvoicePaper d={doc} />
      <Modal open={pay} onClose={() => setPay(false)} title={'Marcar ' + inv.number + ' como paga'}>
        <div className="fgrid">
          <div className="field"><label htmlFor="pd">Data do pagamento</label><input id="pd" className="inp" type="date" value={pdate} onChange={(e) => setPdate(e.target.value)} /></div>
          <div className="field"><label htmlFor="pm">Forma de pagamento</label><select id="pm" className="inp" value={method} onChange={(e) => setMethod(e.target.value)}>{PAY.map((p) => <option key={p}>{p}</option>)}</select></div>
        </div>
        <div className="dact"><button className="btn" onClick={() => setPay(false)}>Cancelar</button><button className="btn primary" onClick={confirmPay}>Confirmar pagamento</button></div>
      </Modal>
      {node}
    </>
  );
}
export default function Page() { return <Suspense fallback={<div className="empty">A carregar…</div>}><Detail /></Suspense>; }
