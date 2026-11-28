'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Client, Company, Invoice, Product } from './core';

type Ctx = {
  user: User;
  company: Company | null;
  clients: Client[];
  products: Product[];
  invoices: Invoice[];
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    const [c, cl, p, i] = await Promise.all([
      supabase.from('companies').select('*').maybeSingle(),
      supabase.from('clients').select('*').order('name'),
      supabase.from('products').select('*').order('name'),
      supabase.from('invoices').select('*, invoice_lines(*)').order('issue_date', { ascending: false }).order('seq', { ascending: false }),
    ]);
    if (c.error || cl.error || p.error || i.error) { setError(true); setLoading(false); return; }
    setError(false);
    setCompany((c.data as Company) || null);
    setClients((cl.data as Client[]) || []);
    setProducts((p.data as Product[]) || []);
    setInvoices(
      ((i.data as Invoice[]) || []).map((x) => ({ ...x, invoice_lines: [...(x.invoice_lines || [])].sort((a, b) => (a.position || 0) - (b.position || 0)) })),
    );
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload, user.id]);

  const value = useMemo(() => ({ user, company, clients, products, invoices, loading, error, reload }), [user, company, clients, products, invoices, loading, error, reload]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
