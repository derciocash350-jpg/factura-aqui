import { dstatus, dueLabel, fmt, fmtDate, lineCalc, money, qtyFmt, SLABEL, totalsOf, TYPES } from '@/lib/core';
import type { Doc } from '@/lib/doc';
import { QrCode } from './QrCode';

export function InvoicePaper({ d }: { d: Doc }) {
  const t = totalsOf(d.lines), co = d.company || {}, cl = d.client || {};
  const cur = d.currency;
  const s = dstatus({ status: d.status, type: d.type, due_date: d.due_date });
  const hasZero = t.rates.some((r) => r.rate === 0);
  const partial = (d.type === 'FT' || d.type === 'FR') && d.status !== 'anulada' && d.balance != null && d.balance > 0.004 && d.balance < t.total - 0.004;
  const lines = (txt?: string) => (txt || '').split('\n').map((x, i, a) => <span key={i}>{x}{i < a.length - 1 && <br />}</span>);
  return (
    <article className="paper" aria-label={'Documento ' + d.number}>
      <div className="p-head">
        <div className="p-co">
          <strong>{co.name || 'Nome da empresa'}</strong>
          {co.nif && <>NIF {co.nif}<br /></>}
          {co.address && <>{lines(co.address)}<br /></>}
          {[co.phone, co.email].filter(Boolean).join(' · ')}
        </div>
        <div className="p-doc">
          <div className="p-type">{TYPES[d.type]}</div>
          <div className="p-num">{d.number}</div>
          <div className="p-dates">
            Emissão: {fmtDate(d.issue_date)}
            {(d.type === 'FT' || d.type === 'PP') && <><br />{dueLabel(d.type)}: {fmtDate(d.due_date)}</>}
            {cur === 'USD' && <><br />Câmbio: 1 US$ = {fmt(d.fx_rate)} Kz</>}
          </div>
          {(s === 'paga' || s === 'anulada' || s === 'vencida') && <div><span className={'stamp ' + s}>{SLABEL[s]}</span></div>}
        </div>
      </div>
      <div className="p-cl">
        <span className="p-k">Cliente</span>
        <strong>{cl.name}</strong><br />
        {cl.nif && <>NIF {cl.nif}<br /></>}
        {cl.address && <>{lines(cl.address)}<br /></>}
        {[cl.email, cl.phone].filter(Boolean).join(' · ')}
      </div>
      <div className="p-tw">
        <table className="p-table">
          <thead><tr><th>Descrição</th><th>Qtd.</th><th>Preço unit.</th><th>Desc.</th><th>IVA</th><th>Valor ({cur === 'USD' ? 'US$' : 'Kz'})</th></tr></thead>
          <tbody>
            {d.lines.map((l, i) => {
              const c = lineCalc(l);
              return <tr key={i}><td>{l.description}</td><td data-l="Qtd.">{qtyFmt(c.qty)}</td><td data-l="Preço unit.">{fmt(c.price)}</td>{c.disc ? <td data-l="Desconto">{qtyFmt(c.disc) + '%'}</td> : <td data-l="Desconto" className="nodisc">—</td>}<td data-l="IVA">{c.vat ? qtyFmt(c.vat) + '%' : 'Isento'}</td><td data-l={'Valor (' + (cur === 'USD' ? 'US$' : 'Kz') + ')'}>{fmt(c.net)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
      <div className="p-foot">
        <div>
          <span className="p-k">Resumo de IVA</span>
          <table className="p-iva">
            <thead><tr><th>Taxa</th><th>Incidência</th><th>Imposto</th></tr></thead>
            <tbody>{t.rates.map((r) => <tr key={r.rate}><td>{r.rate ? qtyFmt(r.rate) + '%' : 'Isento'}</td><td>{fmt(r.base)}</td><td>{fmt(r.tax)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="p-tot">
          <div className="r"><span>Total ilíquido</span><span>{money(t.gross, cur)}</span></div>
          <div className="r"><span>Descontos</span><span>{money(t.disc, cur)}</span></div>
          <div className="r"><span>Total líquido</span><span>{money(t.net, cur)}</span></div>
          <div className="r"><span>IVA</span><span>{money(t.vat, cur)}</span></div>
          <div className="r sum"><span>Total</span><span>{money(t.total, cur)}</span></div>
          {cur === 'USD' && <div className="r"><span>Equivalente</span><span>{money(d.total_aoa ?? t.total * d.fx_rate, 'AOA')}</span></div>}
        </div>
      </div>
      {(d.paid_date || d.ref_number || d.exemption_reason || d.notes || (partial && d.balance != null) || ((co.iban || co.bank) && (d.type === 'FT' || d.type === 'PP'))) && (
        <div className="p-extra">
          {d.ref_number && <div><span className="p-k">Referente a</span>{d.ref_number}{d.credit_reason ? ' · ' + d.credit_reason : ''}</div>}
          {partial && <div><span className="p-k">Saldo em dívida</span><b>{money(d.balance as number, cur)}</b> de {money(t.total, cur)}</div>}
          {d.status === 'paga' && d.paid_date && <div><span className="p-k">Pagamento</span>Recebido em <b>{fmtDate(d.paid_date)}</b>{d.pay_method ? ' · ' + d.pay_method : ''}</div>}
          {hasZero && d.exemption_reason && <div><span className="p-k">Motivo de isenção</span>{d.exemption_reason}</div>}
          {d.notes && <div><span className="p-k">Observações</span>{lines(d.notes)}</div>}
          {(co.iban || co.bank) && (d.type === 'FT' || d.type === 'PP') && <div><span className="p-k">Dados para pagamento</span>{co.bank}{co.bank && <br />}{co.iban && <>IBAN <span className="mono">{co.iban}</span></>}</div>}
        </div>
      )}
      <div className="p-qr"><QrCode value={d.url} size={88} /><div><strong>Verifique este documento</strong><span>Leia o código QR com a app Factura Aqui ou com a câmara do telemóvel para confirmar que ele existe e está correcto.</span></div></div>
      {co.footer && <div className="p-legal">{co.footer}</div>}
    </article>
  );
}
