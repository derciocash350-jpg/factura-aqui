'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useData } from '@/lib/data';
import { dstatus, fmtDate, money, norm, SLABEL } from '@/lib/core';
import { Empty, Icon, PageHead, Pill } from '@/components/ui';

const FILTERS: [string, string][] = [['todas', 'Todas'], ['pendentes', 'Pendentes'], ['pagas', 'Pagas'], ['vencidas', 'Vencidas'], ['proformas', 'Proformas'], ['creditos', 'Notas de crédito'], ['anuladas', 'Anuladas']];
const match = (f: string, s: string) => f === 'todas' || (f === 'pendentes' && (s === 'pendente' || s === 'vencida')) || (f === 'pagas' && (s === 'paga' || s === 'regularizada')) || (f === 'vencidas' && s === 'vencida') || (f === 'proformas' && s === 'proforma') || (f === 'creditos' && s === 'emitida') || (f === 'anuladas' && s === 'anulada');

export default function Facturas() {
  const { invoices, loading } = useData();
  const [f, setF] = useState('todas');
  const [q, setQ] = useState('');
  const list = useMemo(() => invoices.filter((i) => match(f, dstatus(i)) && (!q || norm(i.number + ' ' + i.client_snapshot?.name + ' ' + i.client_snapshot?.nif).includes(norm(q)))), [invoices, f, q]);

  function exportCsv() {
    const n = (v: number) => (+v).toFixed(2).replace('.', ',');
    const esc = (v: any) => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const rows = [['Número', 'Emissão', 'Vencimento', 'Cliente', 'NIF', 'Moeda', 'Líquido', 'IVA', 'Total', 'Total Kz', 'Estado', 'Pago em']].concat(
      invoices.map((i) => [i.number, fmtDate(i.issue_date), i.type === 'FR' || i.type === 'NC' ? '' : fmtDate(i.due_date), i.client_snapshot?.name, i.client_snapshot?.nif, i.currency, n(i.net), n(i.vat), n(i.type === 'NC' ? -i.total : i.total), n(i.type === 'NC' ? -i.total_aoa : i.total_aoa), SLABEL[dstatus(i)], i.paid_date ? fmtDate(i.paid_date) : '']) as string[][]);
    const blob = new Blob(['﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'facturas.csv'; document.body.appendChild(a); a.click(); a.remove();
  }

  return (
    <>
      <PageHead title="Facturas" sub={loading ? '' : invoices.length + (invoices.length === 1 ? ' documento' : ' documentos')}>
        <Link href="/scanear" className="btn"><Icon n="scan" />Ler QR</Link>
        <Link href="/relatorios" className="btn"><Icon n="down" />Relatório</Link>
        {invoices.length > 0 && <button className="btn" onClick={exportCsv}><Icon n="down" />Exportar CSV</button>}
        <Link href="/facturas/nova" className="btn primary"><Icon n="plus" />Nova factura</Link>
      </PageHead>
      <div className="toolbar">
        <div className="chips">{FILTERS.map(([k, l]) => <button key={k} className={'chip' + (f === k ? ' on' : '')} onClick={() => setF(k)}>{l}<b>{invoices.filter((i) => match(k, dstatus(i))).length}</b></button>)}</div>
        <input className="inp search" type="search" placeholder="Pesquisar número, cliente ou NIF" aria-label="Pesquisar facturas" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card list">
        {loading ? <Empty title="A carregar…" /> : list.length === 0 ? (
          <Empty title="Nenhuma factura encontrada" text={invoices.length ? 'Experimente outro filtro ou pesquisa.' : 'Emita a primeira factura para a ver aqui.'}>{!invoices.length && <Link href="/venda" className="btn amber">Venda rápida</Link>}</Empty>
        ) : (
          <>
            <div className="irow ihead" aria-hidden="true"><span className="c-num">Número</span><span className="c-cli">Cliente</span><span className="c-iss">Emissão</span><span className="c-due">Vencimento</span><span className="c-st">Estado</span><span className="c-tot">Total</span></div>
            {list.map((i) => (
              <Link href={'/facturas/' + i.id} className="irow" key={i.id}>
                <span className="c-num mono">{i.number}</span><span className="c-cli">{i.client_snapshot?.name}</span>
                <span className="c-iss">{fmtDate(i.issue_date)}</span><span className="c-due">{i.type === 'FR' || i.type === 'NC' ? '—' : fmtDate(i.due_date)}</span>
                <span className="c-st"><Pill s={dstatus(i)} /></span><span className="c-tot">{i.type === 'NC' ? '−' : ''}{money(i.total, i.currency)}</span>
              </Link>
            ))}
          </>
        )}
      </div>
    </>
  );
}
