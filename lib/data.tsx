'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { r2, type Client, type Company, type Invoice, type Payment, type Product } from './core';

type Ctx = {
  user: User;
  company: Company | null;
  clients: Client[];
  products: Product[];
  invoices: Invoice[];
  payments: Payment[];
  loading: boolean;
  error: boolean;
  reload: () => Promise<void>;
};
const DataCtx = createContext<Ctx | null>(null);
export const useData = () => {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData fora do provider');
  return c;
};

export function DataProvider({ user, children }: { user: User; children: React.ReactNode }) {
  const [company, setCompany] = useState<Company | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    const [c, cl, p, i, pay] = await Promise.all([
      supabase.from('companies').select('*').maybeSingle(),
      supabase.from('clients').select('*').order('name'),
      supabase.from('products').select('*').order('name'),
      supabase.from('invoices').select('*, invoice_lines(*)').order('issue_date', { ascending: false }).order('seq', { ascending: false }),
      supabase.from('payments').select('*').order('paid_date').order('created_at'),
    ]);
    if (c.error || cl.error || p.error || i.error || pay.error) { setError(true); setLoading(false); return; }
    setError(false);
    setCompany((c.data as Company) || null);
    setClients((cl.data as Client[]) || []);
    setProducts((p.data as Product[]) || []);
    const pays = ((pay.data as Payment[]) || []).map((x) => ({ ...x, amount: Number(x.amount) }));
    const raw = (i.data as any[]) || [];
    const paidBy: Record<string, number> = {}, credBy: Record<string, number> = {};
    pays.forEach((x) => { paidBy[x.invoice_id] = (paidBy[x.invoice_id] || 0) + x.amount; });
    raw.forEach((x) => { if (x.type === 'NC' && x.ref_invoice_id) credBy[x.ref_invoice_id] = (credBy[x.ref_invoice_id] || 0) + Number(x.total); });
    setPayments(pays);
    setInvoices(raw.map((x) => {
      const paid = r2(paidBy[x.id] || 0), credited = r2(credBy[x.id] || 0);
      return { ...x, total: Number(x.total), total_aoa: Number(x.total_aoa), fx_rate: Number(x.fx_rate), paid, credited, balance: r2(Number(x.total) - paid - credited),
        invoice_lines: [...(x.invoice_lines || [])].sort((a: any, b: any) => (a.position || 0) - (b.position || 0)) } as Invoice;
    }));
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload, user.id]);

  const value = useMemo(() => ({ user, company, clients, products, invoices, payments, loading, error, reload }), [user, company, clients, products, invoices, payments, loading, error, reload]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
