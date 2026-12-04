import { publicUrl, type CompanyLite, type Cur, type Invoice, type InvType, type Line, type Snapshot } from './core';

/** Formato único usado pela folha de factura, pelo PDF e pela página pública. */
export type Doc = {
  number: string; type: InvType; status: string; issue_date: string; due_date: string; currency: Cur; fx_rate: number;
  total_aoa?: number; notes: string; exemption_reason: string; paid_date: string | null; pay_method?: string | null; annulled_at?: string | null;
  client: Partial<Snapshot>; lines: Line[]; company: Partial<CompanyLite>;
  url?: string; ref_number?: string | null; credit_reason?: string; balance?: number | null;
};

export function docFromInvoice(i: Invoice, company: Partial<CompanyLite> | null, all: Invoice[] = []): Doc {
  return {
    number: i.number, type: i.type, status: i.status, issue_date: i.issue_date, due_date: i.due_date, currency: i.currency, fx_rate: i.fx_rate,
    total_aoa: i.total_aoa, notes: i.notes, exemption_reason: i.exemption_reason, paid_date: i.paid_date, pay_method: i.pay_method,
    annulled_at: i.annulled_at, client: i.client_snapshot || {}, lines: i.invoice_lines, company: company || {},
    url: publicUrl(i.public_token), ref_number: i.ref_invoice_id ? all.find((x) => x.id === i.ref_invoice_id)?.number : null, credit_reason: i.credit_reason, balance: i.type === 'FT' || i.type === 'FR' ? i.balance : null,
  };
}

export function docFromPublic(p: any): Doc {
  const inv = p.invoice;
  return {
    number: inv.number, type: inv.type, status: inv.status, issue_date: inv.issue_date, due_date: inv.due_date, currency: inv.currency,
    fx_rate: inv.fx_rate, total_aoa: inv.total_aoa, notes: inv.notes || '', exemption_reason: inv.exemption_reason || '', paid_date: inv.paid_date,
    client: { name: inv.client_name, nif: inv.client_nif }, lines: p.lines || [], company: p.company || {},
    ref_number: inv.ref_number, credit_reason: inv.credit_reason || '', balance: inv.balance == null ? null : Number(inv.balance),
  };
}
