'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '@/lib/data';
import { dstatus, fmt, fmtDate, kz, lineCalc, MONTHS, r2, SLABEL, today, TYPES } from '@/lib/core';
import { Icon, PageHead, Pill } from '@/components/ui';

const n2 = (v: number) => v.toFixed(2).replace('.', ',');
const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function saveCsv(name: string, rows: (string | number)[][]) {
  const blob = new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export default function Relatorios() {
  const { invoices, loading, company } = useData();
  const [month, setMonth] = useState(today().slice(0, 7));

  const r = useMemo(() => {
    const all = invoices.filter((i) => i.type !== 'PP' && i.issue_date.slice(0, 7) === month);
    const docs = all.filter((i) => !i.is_example).sort((a, b) => a.issue_date.localeCompare(b.issue_date) || a.number.localeCompare(b.number));
    const live = docs.filter((i) => i.status !== 'anulada');
    const rates: Record<number, { rate: number; base: number; tax: number }> = {};
    const rows = docs.map((i) => {
      const sign = i.type === 'NC' ? -1 : 1, fx = Number(i.fx_rate || 1);
      let net = 0, vat = 0;
      i.invoice_lines.forEach((l) => {
        const c = lineCalc({ qty: l.qty, price: l.price, discount: l.discount, vat: l.vat });
        const b = r2(c.net * fx), t = r2(c.tax * fx);
        net += b; vat += t;
        if (i.status !== 'anulada') { const e = rates[c.vat] || (rates[c.vat] = { rate: c.vat, base: 0, tax: 0 }); e.base += sign * b; e.tax += sign * t; }
      });
      return { i, net: r2(sign * net), vat: r2(sign * vat), total: r2(sign * (net + vat)) };
    });
    const sumOf = (k: 'net' | 'vat' | 'total') => r2(rows.filter((x) => x.i.status !== 'anulada').reduce((s, x) => s + x[k], 0));
    return {
      docs, rows, examples: all.length - docs.length, annulled: docs.length - live.length,
      rates: Object.values(rates).sort((a, b) => b.rate - a.rate).map((x) => ({ ...x, base: r2(x.base), tax: r2(x.tax) })),
      net: sumOf('net'), vat: sumOf('vat'), total: sumOf('total'),
    };
  }, [invoices, month]);

  const [y, m] = month.split('-').map(Number);
  const label = MONTHS[(m || 1) - 1] + ' ' + y;
  const exportDocs = () => saveCsv(`documentos-${month}.csv`, [['Número', 'Tipo', 'Data', 'Cliente', 'NIF', 'Moeda', 'Câmbio', 'Líquido Kz', 'IVA Kz', 'Total Kz', 'Estado']].concat(
    r.rows.map(({ i, net, vat, total }) => [i.number, TYPES[i.type], fmtDate(i.issue_date), i.client_snapshot?.name, i.client_snapshot?.nif, i.currency, n2(Number(i.fx_rate || 1)), n2(net), n2(vat), n2(total), SLABEL[dstatus(i)]]) as string[][]));
  const exportIva = () => saveCsv(`iva-${month}.csv`, [['Taxa de IVA (%)', 'Incidência Kz', 'IVA Kz']].concat(
    r.rates.map((x) => [n2(x.rate), n2(x.base), n2(x.tax)]) as string[][], [['Total', n2(r.net), n2(r.vat)]]));

  return (
    <>
      <PageHead title="Relatório do mês" sub="Resumo de facturação e IVA para enviar ao contabilista.">
        <div className="field"><label htmlFor="mm" className="lbl" style={{ position: 'absolute', left: -9999 }}>Mês</label><input id="mm" className="inp" type="month" value={month} max={today().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></div>
      </PageHead>
      {loading ? <div className="empty">A carregar…</div> : (
        <>
          <div className="top3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
            <div className="stat"><div className="k">Facturado ({label})</div><div className="v">{kz(r.net)}</div><div className="s">sem IVA, líquido de notas de crédito</div></div>
            <div className="stat"><div className="k">IVA do mês</div><div className="v">{kz(r.vat)}</div><div className="s">liquidado nas facturas</div></div>
            <div className="stat"><div className="k">Total com IVA</div><div className="v">{kz(r.total)}</div><div className="s">{r.docs.length} {r.docs.length === 1 ? 'documento' : 'documentos'}{r.annulled ? ` · ${r.annulled} anulado${r.annulled > 1 ? 's' : ''}` : ''}</div></div>
          </div>
          {r.examples > 0 && <div className="hint" style={{ maxWidth: 'none' }}>{r.examples} documento{r.examples > 1 ? 's' : ''} de exemplo ignorado{r.examples > 1 ? 's' : ''} neste relatório.</div>}

          <div className="acts" style={{ marginBottom: 16 }}>
            <button className="btn primary" onClick={exportDocs} disabled={!r.docs.length}><Icon n="down" />Documentos (CSV)</button>
            <button className="btn" onClick={exportIva} disabled={!r.docs.length}><Icon n="down" />Resumo de IVA (CSV)</button>
          </div>

          <section className="card pad" style={{ marginBottom: 20 }}>
            <div className="sect"><h2>IVA por taxa</h2></div>
            {r.rates.length === 0 ? <p className="muted">Sem facturas neste mês.</p> : (
              <table className="p-iva" style={{ fontSize: 14 }}>
                <thead><tr><th style={{ color: 'var(--muted)' }}>Taxa</th><th style={{ color: 'var(--muted)' }}>Incidência</th><th style={{ color: 'var(--muted)' }}>IVA</th></tr></thead>
                <tbody>{r.rates.map((x) => <tr key={x.rate}><td>{x.rate ? fmt(x.rate).replace(',00', '') + '%' : 'Isento'}</td><td>{kz(x.base)}</td><td>{kz(x.tax)}</td></tr>)}
                  <tr style={{ fontWeight: 700 }}><td>Total</td><td>{kz(r.net)}</td><td>{kz(r.vat)}</td></tr></tbody>
              </table>
            )}
            <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Valores em kwanzas (facturas em dólares convertidas ao câmbio do documento). As notas de crédito são subtraídas e os documentos anulados não contam. Este relatório não é o ficheiro SAF-T da AGT.</p>
          </section>

          <section className="card list">
            {r.rows.length === 0 ? <div className="empty"><strong>Sem documentos em {label}</strong>Escolha outro mês.</div> : r.rows.map(({ i, total }) => (
              <Link href={'/facturas/' + i.id} className="irow" key={i.id} style={{ gridTemplateAreas: '"num tot" "cli cli" "iss st"' }}>
                <span className="c-num mono">{i.number}</span><span className="c-cli">{i.client_snapshot?.name}</span>
                <span className="c-iss">{fmtDate(i.issue_date)}</span><span className="c-st"><Pill s={dstatus(i)} /></span>
                <span className="c-tot">{i.status === 'anulada' ? <s>{kz(total)}</s> : kz(total)}</span>
              </Link>
            ))}
          </section>
          {!company?.nif && <div className="banner" style={{ marginTop: 16 }}>Preencha o NIF da empresa em <Link href="/definicoes" style={{ textDecoration: 'underline' }}>Definições</Link> para o contabilista identificar o relatório.</div>}
        </>
      )}
    </>
  );
}
