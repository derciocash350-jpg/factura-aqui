'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { DataProvider, useData } from '@/lib/data';
import { Icon, Logo } from './ui';

const ITEMS = [
  { href: '/', n: 'inicio', t: 'Início' },
  { href: '/facturas', n: 'facturas', t: 'Facturas' },
  { href: '/clientes', n: 'clientes', t: 'Clientes' },
  { href: '/produtos', n: 'produtos', t: 'Produtos' },
  { href: '/relatorios', n: 'down', t: 'Relatório' },
];
const active = (p: string, h: string) => (h === '/' ? p === '/' : p === h || p.startsWith(h + '/'));

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (session === null) router.replace('/login'); }, [session, router]);
  if (!session) return <div className="page"><div className="empty">A carregar…</div></div>;
  return <DataProvider user={session.user}><Frame>{children}</Frame></DataProvider>;
}

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { error } = useData();
  const out = async () => { await supabase.auth.signOut(); router.replace('/login'); };
  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <Link href="/" className="brand"><Logo size={30} /><span>Factura <b>Aqui</b></span></Link>
          <nav className="dnav" aria-label="Principal">
            {ITEMS.map((i) => <Link key={i.href} href={i.href} className={active(path, i.href) ? 'on' : ''} aria-current={active(path, i.href) ? 'page' : undefined}><Icon n={i.n} />{i.t}</Link>)}
          </nav>
          <div className="top-act">
            <Link href="/venda" className="btn amber sm top-venda"><Icon n="venda" />Venda rápida</Link>
            <Link href="/scanear" className={'icon-link' + (path.startsWith('/scanear') ? ' on' : '')} aria-label="Ler QR de uma factura"><Icon n="scan" /></Link>
            <Link href="/definicoes" className={'icon-link' + (path.startsWith('/definicoes') ? ' on' : '')} aria-label="Definições"><Icon n="definicoes" /></Link>
            <button className="icon-link" onClick={out} aria-label="Sair"><Icon n="out" /></button>
          </div>
        </div>
      </header>
      <main className="page">
        {error && <div className="banner">Não foi possível ler os seus dados. Recarregue a página.</div>}
        {children}
      </main>
      <nav className="tabbar" aria-label="Navegação">
        <Link href="/" className={active(path, '/') ? 'on' : ''}><Icon n="inicio" />Início</Link>
        <Link href="/facturas" className={active(path, '/facturas') ? 'on' : ''}><Icon n="facturas" />Facturas</Link>
        <Link href="/venda" className="fab" aria-label="Venda rápida"><span className="c"><Icon n="venda" /></span><em>Venda</em></Link>
        <Link href="/clientes" className={active(path, '/clientes') ? 'on' : ''}><Icon n="clientes" />Clientes</Link>
        <Link href="/produtos" className={active(path, '/produtos') ? 'on' : ''}><Icon n="produtos" />Produtos</Link>
      </nav>
    </>
  );
}
