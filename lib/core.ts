export type Cur = 'AOA' | 'USD';
export type InvType = 'FT' | 'FR' | 'PP' | 'NC';

export type Line = { id?: string; position?: number; description: string; qty: number; price: number; discount: number; vat: number };
export type Snapshot = { name: string; nif: string; address: string; email: string; phone: string };
export type Invoice = {
  id: string; client_id: string | null; client_snapshot: Snapshot; type: InvType; year: number; seq: number; number: string;
  issue_date: string; due_date: string; status: 'pendente' | 'paga' | 'anulada' | 'proforma' | 'regularizada' | 'emitida'; currency: Cur; fx_rate: number;
  net: number; vat: number; total: number; total_aoa: number; notes: string; exemption_reason: string; pay_method: string | null;
  paid_date: string | null; annulled_at: string | null; public_token: string; is_example: boolean; created_at: string; invoice_lines: Line[];
  ref_invoice_id: string | null; credit_reason: string;
  /** calculados no cliente: pago, creditado (notas de crédito) e saldo, na moeda do documento */
  paid: number; credited: number; balance: number;
};
export type Payment = { id: string; invoice_id: string; amount: number; paid_date: string; method: string; created_at: string };
export type Client = { id: string; name: string; nif: string; phone: string; email: string; address: string; is_example: boolean };
export type Product = { id: string; name: string; price: number; vat: number; unit: string; kind: 'servico' | 'produto'; is_example: boolean };
export type Company = {
  owner_id: string; name: string; nif: string; address: string; phone: string; whatsapp: string; email: string; bank: string; iban: string;
  default_vat: number; term_days: number; usd_rate: number | null; footer: string;
};
export type CompanyLite = Pick<Company, 'name' | 'nif' | 'address' | 'phone' | 'whatsapp' | 'email' | 'bank' | 'iban' | 'footer'>;

export const TYPES: Record<InvType, string> = { FT: 'Factura', FR: 'Factura-recibo', PP: 'Factura proforma', NC: 'Nota de crédito' };
export const SLABEL: Record<string, string> = { pendente: 'Pendente', paga: 'Paga', vencida: 'Vencida', anulada: 'Anulada', proforma: 'Proforma', regularizada: 'Regularizada', emitida: 'Emitida' };
export const PAY = ['Numerário', 'Multicaixa Express', 'TPA (Multicaixa)', 'Transferência bancária', 'Cheque', 'Outro'];
export const VAT_RATES = [14, 7, 5, 0];
export const UNITS = ['un', 'h', 'dia', 'mês', 'kg', 'm', 'serviço'];
export const DEFAULT_FOOTER = 'Documento sem validade fiscal (software não certificado pela AGT).';

/* ---------- dinheiro ---------- */
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return isFinite(n) ? n : 0;
};
export function fmt(n: number) {
  n = r2(+n || 0);
  const p = Math.abs(n).toFixed(2).split('.');
  return (n < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + p[1];
}
export const money = (n: number, cur: Cur = 'AOA') => (cur === 'USD' ? 'US$ ' + fmt(n) : fmt(n) + ' Kz');
export const kz = (n: number) => money(n, 'AOA');
export const qtyFmt = (n: number) => String(+(+n).toFixed(3)).replace('.', ',');
export function compact(n: number) {
  if (n >= 1e6) { const v = n / 1e6; return String(v >= 10 ? Math.round(v) : +v.toFixed(1)).replace('.', ',') + ' M'; }
  if (n >= 1e3) { const v = n / 1e3; return String(v >= 100 ? Math.round(v) : +v.toFixed(1)).replace('.', ',') + ' mil'; }
  return String(Math.round(n));
}

type LineIn = { qty: unknown; price: unknown; discount?: unknown; vat: unknown };
export function lineCalc(l: LineIn) {
  const qty = num(l.qty), price = num(l.price), disc = Math.min(100, Math.max(0, num(l.discount))), vat = num(l.vat);
  const gross = r2(qty * price), d = r2((gross * disc) / 100), net = r2(gross - d), tax = r2((net * vat) / 100);
  return { qty, price, disc, vat, gross, discAmt: d, net, tax, total: r2(net + tax) };
}
export function totalsOf(lines: LineIn[]) {
  const t = { gross: 0, disc: 0, net: 0, vat: 0, total: 0, rates: [] as { rate: number; base: number; tax: number }[] };
  const br: Record<number, { rate: number; base: number; tax: number }> = {};
  (lines || []).forEach((l) => {
    const c = lineCalc(l);
    t.gross += c.gross; t.disc += c.discAmt; t.net += c.net; t.vat += c.tax;
    const b = br[c.vat] || (br[c.vat] = { rate: c.vat, base: 0, tax: 0 });
    b.base += c.net; b.tax += c.tax;
  });
  t.gross = r2(t.gross); t.disc = r2(t.disc); t.net = r2(t.net); t.vat = r2(t.vat); t.total = r2(t.net + t.vat);
  t.rates = Object.values(br).sort((a, b) => b.rate - a.rate).map((x) => ({ rate: x.rate, base: r2(x.base), tax: r2(x.tax) }));
  return t;
}

/* ---------- datas (fuso local, Luanda) ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => isoOf(new Date());
export const addDays = (iso: string, n: number) => { const p = iso.split('-').map(Number); return isoOf(new Date(p[0], p[1] - 1, p[2] + n)); };
export const daysBetween = (a: string, b: string) => {
  const x = a.split('-').map(Number), y = b.split('-').map(Number);
  return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5);
};
export const fmtDate = (iso?: string | null) => (iso ? iso.split('-').reverse().join('/') : '—');
export const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const dueLabel = (t: InvType) => (t === 'PP' ? 'Válida até' : 'Vencimento');
export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite';
}

export function dstatus(i: { status: string; type: string; due_date: string }) {
  if (i.type === 'NC') return 'emitida';
  if (i.status === 'anulada') return 'anulada';
  if (i.status === 'regularizada') return 'regularizada';
  if (i.type === 'PP') return 'proforma';
  if (i.status === 'paga') return 'paga';
  return i.due_date && i.due_date < today() ? 'vencida' : 'pendente';
}
export const isRevenue = (i: Invoice) => (i.type === 'FT' || i.type === 'FR') && i.status !== 'anulada';
/** Valor líquido de notas de crédito, em kwanzas */
export const netAoa = (i: Invoice) => r2((Number(i.total) - (i.credited || 0)) * Number(i.fx_rate || 1));
/** Saldo em dívida em kwanzas (nunca negativo) */
export const balanceAoa = (i: Invoice) => r2(Math.max(0, i.balance || 0) * Number(i.fx_rate || 1));
export const isOpen = (i: Invoice) => isRevenue(i) && i.balance > 0.004;
export const norm = (s: unknown) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const firstName = (s: string) => (s || '').trim().split(/\s+/)[0] || '';

/* ---------- WhatsApp ---------- */
export function waPhone(raw: string) {
  let d = (raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 9 && d.startsWith('9')) d = '244' + d;
  return d.length >= 11 ? d : '';
}
export const waLink = (phone: string, text: string) => 'https://wa.me/' + waPhone(phone) + '?text=' + encodeURIComponent(text);
export const publicUrl = (token: string) => (typeof window === 'undefined' ? '' : window.location.origin) + '/f/' + token;

export function shareMessage(inv: Invoice, company: string, url: string) {
  const who = firstName(inv.client_snapshot?.name);
  return `Olá${who && inv.client_snapshot.nif !== '999999999' ? ' ' + who : ''}! Segue ${TYPES[inv.type].toLowerCase()} ${inv.number}${company ? ' de ' + company : ''}, no valor de ${money(inv.total, inv.currency)}.\nPode ver os detalhes e os dados de pagamento aqui: ${url}`;
}
export function reminderMessage(inv: Invoice, company: Company | null, url: string) {
  const who = firstName(inv.client_snapshot?.name);
  const late = inv.due_date < today();
  return `Olá${who ? ' ' + who : ''}, tudo bem? Um lembrete amigável: a ${TYPES[inv.type].toLowerCase()} ${inv.number} (${money(inv.balance > 0 && inv.balance < inv.total ? inv.balance : inv.total, inv.currency)}) ${late ? 'venceu' : 'vence'} em ${fmtDate(inv.due_date)}.${company?.iban ? `\nPode pagar por transferência para o IBAN ${company.iban}.` : ''}\nDetalhes: ${url}`;
}

export function errMsg(e: any) {
  const m = String(e?.message || e || '');
  const map: Record<string, string> = {
    exemption_reason_required: 'Indique o motivo de isenção de IVA.',
    fx_required: 'Indique o câmbio para facturar em dólares.',
    no_lines: 'Adicione pelo menos uma linha.',
    client_not_found: 'Cliente não encontrado.',
    not_authenticated: 'Sessão expirada. Entre novamente.',
    invoice_immutable: 'Este documento já não pode ser alterado.',
    invoice_annulled: 'Este documento já foi anulado.',
    too_many_lines: 'Demasiadas linhas (máximo 200).',
    payment_exceeds_balance: 'O valor é superior ao que falta pagar.',
    invalid_amount: 'Indique um valor válido.',
    payment_before_issue: 'A data do pagamento não pode ser anterior à emissão.',
    payment_not_allowed: 'Não é possível registar pagamentos neste documento.',
    credit_exceeds_invoice: 'O valor da nota de crédito excede o valor da factura.',
    credit_not_allowed: 'Não é possível emitir nota de crédito para este documento.',
    credit_before_issue: 'A nota de crédito não pode ser anterior à factura.',
    reason_required: 'Indique o motivo (pelo menos 3 letras).',
    full_after_credit: 'Já existem notas de crédito. Indique as linhas a creditar.',
    annul_blocked_credit: 'Esta factura tem notas de crédito e já não pode ser anulada.',
    annul_blocked_payments: 'Esta factura tem pagamentos. Emita uma nota de crédito em vez de anular.',
    fr_payment_locked: 'O pagamento de uma factura-recibo não pode ser removido.',
    use_payment_flow: 'Use "Registar pagamento" para alterar o estado.',
  };
  for (const k of Object.keys(map)) if (m.includes(k)) return map[k];
  return 'Não foi possível concluir. Tente novamente.';
}
