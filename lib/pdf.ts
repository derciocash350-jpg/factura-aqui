import { dueLabel, fmt, fmtDate, lineCalc, qtyFmt, totalsOf, TYPES, money } from './core';
import type { Doc } from './doc';
import { qrDataUrl } from './qr';

const INK: [number, number, number] = [18, 22, 28];
const MUT: [number, number, number] = [91, 100, 112];
const LN: [number, number, number] = [220, 224, 229];
const AMB: [number, number, number] = [242, 169, 0];
const HEAD: [number, number, number] = [243, 244, 246];

/** Gera o PDF no navegador. Devolve um Blob pronto a descarregar. */
export async function buildPdf(d: Doc): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const co = d.company || {}, cl = d.client || {}, t = totalsOf(d.lines);
  const cur = d.currency;
  const W = 210, H = 297, M = 16, R = W - M;
  const P = (s: unknown) => String(s ?? '').replace(/[  ]/g, ' ');
  const set = (w: 'normal' | 'bold', s: number, c = INK) => { doc.setFont('helvetica', w); doc.setFontSize(s); doc.setTextColor(c[0], c[1], c[2]); };
  const T = (s: unknown, x: number, y: number, o?: any) => doc.text(P(s), x, y, o);
  const m = (n: number) => P(fmt(n));
  const unit = cur === 'USD' ? 'US$' : 'Kz';

  let y = M;
  doc.setFillColor(INK[0], INK[1], INK[2]); doc.rect(0, 0, W, 4, 'F');
  doc.setFillColor(AMB[0], AMB[1], AMB[2]); doc.rect(0, 0, 38, 4, 'F');
  y = M + 4;
  set('bold', 15); T(co.name || 'Nome da empresa', M, y + 5);
  let ly = y + 11; set('normal', 9, MUT);
  const left: string[] = [];
  if (co.nif) left.push('NIF: ' + co.nif);
  if (co.address) doc.splitTextToSize(P(co.address), 84).forEach((x: string) => left.push(x));
  const ct = [co.phone, co.email].filter(Boolean).join('  |  ');
  if (ct) left.push(ct);
  left.forEach((x) => { T(x, M, ly); ly += 4.4; });
  set('bold', 8.5, MUT); T(TYPES[d.type].toUpperCase(), R, y + 4, { align: 'right' });
  set('bold', 16); T(d.number, R, y + 11.5, { align: 'right' });
  set('normal', 9, MUT);
  let ry = y + 17.5; T('Data de emissão: ' + fmtDate(d.issue_date), R, ry, { align: 'right' });
  if ((d.type === 'FT' || d.type === 'PP')) { ry += 4.4; T(dueLabel(d.type) + ': ' + fmtDate(d.due_date), R, ry, { align: 'right' }); }
  if (cur === 'USD') { ry += 4.4; T('Câmbio: 1 US$ = ' + m(d.fx_rate) + ' Kz', R, ry, { align: 'right' }); }
  y = Math.max(ly, ry) + 5; doc.setDrawColor(LN[0], LN[1], LN[2]); doc.setLineWidth(0.3); doc.line(M, y, R, y); y += 7;

  set('bold', 7.5, MUT); T('CLIENTE', M, y); y += 5; set('bold', 11); T(cl.name || '', M, y); y += 5; set('normal', 9, MUT);
  const cld: string[] = [];
  if (cl.nif) cld.push('NIF: ' + cl.nif);
  if (cl.address) doc.splitTextToSize(P(cl.address), 100).forEach((x: string) => cld.push(x));
  const cc = [cl.email, cl.phone].filter(Boolean).join('  |  ');
  if (cc) cld.push(cc);
  cld.forEach((x) => { T(x, M, y); y += 4.4; });
  y += 5;

  const qR = M + 98, pR = M + 124, dR = M + 141, vR = M + 157;
  const head = () => {
    doc.setFillColor(HEAD[0], HEAD[1], HEAD[2]); doc.rect(M, y, R - M, 8, 'F'); set('bold', 7.5, MUT);
    T('DESCRIÇÃO', M + 2, y + 5.3); T('QTD.', qR, y + 5.3, { align: 'right' }); T('PREÇO UNIT.', pR, y + 5.3, { align: 'right' });
    T('DESC.', dR, y + 5.3, { align: 'right' }); T('IVA', vR, y + 5.3, { align: 'right' }); T('VALOR (' + unit.toUpperCase() + ')', R - 2, y + 5.3, { align: 'right' });
    y += 8;
  };
  head();
  d.lines.forEach((l) => {
    const c = lineCalc(l);
    const dl = doc.splitTextToSize(P(l.description), 90) as string[];
    const rh = Math.max(8, dl.length * 4.2 + 3.8);
    if (y + rh > H - 30) { doc.addPage(); y = M; head(); }
    set('normal', 9); doc.text(dl, M + 2, y + 5);
    T(qtyFmt(c.qty), qR, y + 5, { align: 'right' }); T(m(c.price), pR, y + 5, { align: 'right' });
    T(c.disc ? qtyFmt(c.disc) + '%' : '-', dR, y + 5, { align: 'right' }); T(c.vat ? qtyFmt(c.vat) + '%' : 'Isento', vR, y + 5, { align: 'right' });
    T(m(c.net), R - 2, y + 5, { align: 'right' });
    y += rh; doc.setDrawColor(LN[0], LN[1], LN[2]); doc.line(M, y, R, y);
  });

  y += 8; if (y + 58 > H - 24) { doc.addPage(); y = M; }
  const ty = y; set('bold', 7.5, MUT); T('RESUMO DE IVA', M, ty + 3);
  let iy = ty + 9; T('TAXA', M, iy); T('INCIDÊNCIA', M + 50, iy, { align: 'right' }); T('IMPOSTO', M + 82, iy, { align: 'right' });
  doc.line(M, iy + 1.8, M + 82, iy + 1.8); iy += 6.5; set('normal', 9);
  t.rates.forEach((r) => { T(r.rate ? qtyFmt(r.rate) + '%' : 'Isento', M, iy); T(m(r.base), M + 50, iy, { align: 'right' }); T(m(r.tax), M + 82, iy, { align: 'right' }); iy += 5; });

  const tx = M + 100; let yy = ty + 3;
  const row = (k: string, v: string) => { set('normal', 9.5, MUT); T(k, tx, yy); set('normal', 9.5); T(v, R, yy, { align: 'right' }); yy += 6; };
  row('Total ilíquido', m(t.gross) + ' ' + unit); row('Descontos', m(t.disc) + ' ' + unit); row('Total líquido', m(t.net) + ' ' + unit); row('IVA', m(t.vat) + ' ' + unit);
  yy += 1; doc.setFillColor(INK[0], INK[1], INK[2]); doc.rect(tx - 2, yy - 4.6, R - tx + 2, 10.5, 'F');
  set('bold', 9, AMB); T('TOTAL', tx + 1, yy + 1.6); set('bold', 12.5, [255, 255, 255]); T(m(t.total) + ' ' + unit, R - 2, yy + 2, { align: 'right' }); yy += 10;
  if (cur === 'USD') { set('normal', 8.5, MUT); T('Equivalente: ' + P(money(d.total_aoa ?? t.total * d.fx_rate, 'AOA')), R, yy + 2, { align: 'right' }); yy += 5; }
  y = Math.max(iy, yy) + 4;

  const block = (k: string, txt: string) => {
    const ls = doc.splitTextToSize(P(txt), R - M) as string[]; const h = ls.length * 4.3 + 8;
    if (y + h > H - 24) { doc.addPage(); y = M; }
    set('bold', 7.5, MUT); T(k.toUpperCase(), M, y); y += 4.6; set('normal', 9); doc.text(ls, M, y); y += ls.length * 4.3 + 4;
  };
  if (d.ref_number) block('Referente a', d.ref_number + (d.credit_reason ? ' - ' + d.credit_reason : ''));
  if ((d.type === 'FT' || d.type === 'FR') && d.status !== 'anulada' && d.balance != null && d.balance > 0.004 && d.balance < t.total - 0.004) block('Saldo em dívida', money(d.balance, d.currency) + ' de ' + money(t.total, d.currency));
  if (d.status === 'paga' && d.paid_date) block('Pagamento', 'Recebido em ' + fmtDate(d.paid_date) + (d.pay_method ? ' - ' + d.pay_method : ''));
  if (d.exemption_reason && t.rates.some((r) => r.rate === 0)) block('Motivo de isenção', d.exemption_reason);
  if (d.notes) block('Observações', d.notes);
  if ((co.iban || co.bank) && (d.type === 'FT' || d.type === 'PP')) block('Dados para pagamento', [co.bank, co.iban ? 'IBAN ' + co.iban : ''].filter(Boolean).join('\n'));

  const link = d.url || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  if (link) {
    try {
      const png = await qrDataUrl(link, 360);
      if (y > H - 17 - 36) { doc.addPage(); y = M; }
      doc.addImage(png, 'PNG', R - 24, H - 17 - 32, 24, 24);
      set('normal', 6.5, MUT); T('Verificar documento', R - 12, H - 17 - 5.5, { align: 'center' });
    } catch {}
  }

  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p); doc.setDrawColor(LN[0], LN[1], LN[2]); doc.line(M, H - 17, R, H - 17); set('normal', 7.5, MUT);
    if (co.footer) T(co.footer, M, H - 12.5, { maxWidth: R - M - 30 });
    T('Página ' + p + '/' + n, R, H - 12.5, { align: 'right' });
    if (d.status === 'anulada') {
      try { doc.setGState(new (doc as any).GState({ opacity: 0.14 })); } catch {}
      set('bold', 72, [194, 58, 43]); T('ANULADA', W / 2, H / 2, { align: 'center', angle: 30 });
      try { doc.setGState(new (doc as any).GState({ opacity: 1 })); } catch {}
    }
  }
  return doc.output('blob');
}

export async function downloadPdf(d: Doc) {
  const blob = await buildPdf(d);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = d.number.replace(/[ \/]+/g, '-') + '.pdf';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
