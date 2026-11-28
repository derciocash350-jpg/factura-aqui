'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useData } from '@/lib/data';
import { compact, daysBetween, firstName, fmtDate, greeting, isRevenue, kz, MONTHS, publicUrl, reminderMessage, today, waLink, type Invoice } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { Icon, PageHead, toast, Modal } from '@/components/ui';
import { loadExamples } from '@/components/examples';
import { PAY } from '@/lib/core';

const niceMax = (m: number) => {
  if (m <= 0) return 4;
  const mag = Math.pow(10, Math.floor(Math.log10(m / 4)));
  for (const s of [1, 2, 2.5, 5, 10]) if (s * mag * 4 >= m) return s * mag * 4;
  return 10 * mag * 4;
};

export default function Painel() {
  const { company, clients, invoices, loading, user, reload } = useData();
  const [seeding, setSeeding] = useState(false);
  const [payFor, setPayFor] = useState<Invoice | null>(null);
  const [method, setMethod] = useState(PAY[0]);
  const [pdate, setPdate] = useState(today());

  if (loading) return <div className="empty">A carregar os seus dados…</div>;

  const name = company?.name || firstName(user.email?.split('@')[0] || '');
  const hello = <div className="hello"><div className="d">{greeting()}</div><h1>{name ? name : 'Bem-vindo'}</h1></div>;

  async function seed() { setSeeding(true); try { await loadExamples(); await reload(); toast('Dados de exemplo carregados.'); } catch { toast('Não foi possível carregar os exemplos.', true); } setSeeding(false); }

  if (!invoices.length) {
    const hasCo = !!company?.name, hasC = clients.length > 0;
    const step = (done: boolean, t: string, d: string, act: React.ReactNode) => (
      <li className={done ? 'done' : ''}><span className="tick">{done ? '✓' : ''}</span><span><strong>{t}</strong><span className="d">{d}</span></span>{act}</li>
    );
    return (
      <>
        {hello}
        <section className="card steps">
          <h2>Comece por aqui</h2>
          <p className="muted" style={{ marginTop: 4 }}>Três passos até à primeira factura enviada por WhatsApp.</p>
          <ol>
            {step(hasCo, 'Dados da empresa', 'Nome, NIF e IBAN aparecem em cada factura.', <Link href="/definicoes" className="btn sm">Preencher</Link>)}
            {step(hasC, 'Primeiro cliente', 'Guarde NIF e telefone uma vez e reutilize.', <Link href="/clientes" className="btn sm">Adicionar</Link>)}
            {step(false, 'Primeira venda', 'Toque, emita e envie por WhatsApp.', <Link href="/venda" className="btn sm amber">Venda rápida</Link>)}
          </ol>
          <div className="ex"><span>Quer ver como fica com movimento?</span><button className="btn" onClick={seed} disabled={seeding}>{seeding ? 'A carregar…' : 'Carregar dados de exemplo'}</button></div>
        </section>
      </>
    );
  }

  const td = today(), now = new Date(), yr = now.getFullYear();
  const rev = invoices.filter(isRevenue);
  const sum = (a: Invoice[]) => a.reduce((s, i) => s + Number(i.total_aoa), 0);
  const open = rev.filter((i) => i.status !== 'paga');
  const over = open.filter((i) => i.due_date && i.due_date < td);
  const mkey = `${yr}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthRev = rev.filter((i) => i.issue_date.slice(0, 7) === mkey);
  const months = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - k), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = rev.filter((i) => i.issue_date.slice(0, 7) === key);
    return { label: MONTHS[d.getMonth()], total: sum(m), paid: sum(m.filter((i) => i.status === 'paga')), cur: k === 5 };
  });
  const top = niceMax(Math.max(1, ...months.map((m) => m.total)));
  const ticks = [0, 1, 2, 3, 4].map((i) => (top / 4) * i);
  const soon = open.filter((i) => i.due_date >= td && daysBetween(td, i.due_date) <= 7);
  const debts = [...over].sort((a, b) => a.due_date.localeCompare(b.due_date)).concat(soon.sort((a, b) => a.due_date.localeCompare(b.due_date))).slice(0, 6);

  async function confirmPay() {
    if (!payFor) return;
    const { error } = await supabase.from('invoices').update({ status: 'paga', paid_date: pdate, pay_method: method }).eq('id', payFor.id);
    if (error) { toast('Não foi possível registar o pagamento.', true); return; }
    setPayFor(null); await reload(); toast('Pagamento registado.');
  }

  return (
    <>
      <PageHead title={name || 'Início'} sub={greeting() + '. Veja como está o seu negócio hoje.'}>
        <Link href="/facturas/nova" className="btn primary"><Icon n="plus" />Nova factura</Link>
      </PageHead>

      <div className="top3">
        <div className="hero">
          <span className="k">Por receber</span>
          <span className="v">{kz(sum(open))}</span>
          <span className="s">{open.length} {open.length === 1 ? 'factura' : 'facturas'} em aberto{over.length > 0 && <> · <b>{over.length} em atraso ({kz(sum(over))})</b></>}</span>
        </div>
        <div className="stat"><div className="k">Facturado em {MONTHS[now.getMonth()]}</div><div className="v">{kz(sum(monthRev))}</div><div className="s">{monthRev.length} {monthRev.length === 1 ? 'documento' : 'documentos'}</div></div>
        <div className="stat"><div className="k">Recebido em {MONTHS[now.getMonth()]}</div><div className="v">{kz(sum(monthRev.filter((i) => i.status === 'paga')))}</div><div className="s">do facturado no mês</div></div>
        <div className="stat"><div className="k">Clientes</div><div className="v">{clients.length}</div><div className="s">{rev.filter((i) => i.issue_date.slice(0, 4) === String(yr)).length} facturas em {yr}</div></div>
      </div>

      <div className="grid2">
        <section className="card pad">
          <div className="sect"><h2>Quem lhe deve</h2><Link href="/facturas">Ver facturas</Link></div>
          {debts.length === 0 ? <p className="muted">Ninguém em atraso e nada a vencer nos próximos 7 dias.</p> : debts.map((i) => {
            const dd = daysBetween(td, i.due_date), late = dd < 0;
            const txt = late ? `Venceu há ${-dd} ${dd === -1 ? 'dia' : 'dias'}` : dd === 0 ? 'Vence hoje' : `Vence em ${dd} ${dd === 1 ? 'dia' : 'dias'}`;
            const phone = clients.find((c) => c.id === i.client_id)?.phone || i.client_snapshot?.phone || '';
            return (
              <div className="debt" key={i.id}>
                <div style={{ minWidth: 0 }}><div className="t">{i.client_snapshot?.name}</div><div className={'s' + (late ? ' late' : '')}><span className="mono">{i.number}</span> · {txt}</div></div>
                <div className="a">{kz(i.total_aoa)}</div>
                <div className="qa">
                  <a className="btn wa sm" target="_blank" rel="noopener noreferrer" href={waLink(phone, reminderMessage(i, company, publicUrl(i.public_token)))}><Icon n="wa" />Cobrar</a>
                  <button className="btn sm" onClick={() => { setPayFor(i); setPdate(today()); }}>Marcar paga</button>
                  <Link className="btn sm" href={'/facturas/' + i.id}>Abrir</Link>
                </div>
              </div>
            );
          })}
        </section>

        <section className="card pad">
          <div className="sect"><h2>Facturação mensal</h2><div className="legend"><span><i style={{ background: 'var(--amber-soft)', boxShadow: 'inset 0 0 0 1px var(--amber)' }} />Facturado</span><span><i style={{ background: 'var(--amber)' }} />Recebido</span></div></div>
          <div className="chart" role="img" aria-label={'Facturação dos últimos seis meses: ' + months.map((m) => m.label + ' ' + kz(m.total)).join(', ')}>
            <div className="yax">{ticks.map((t, i) => <span key={i} style={{ bottom: i * 25 + '%' }}>{compact(t)}</span>)}</div>
            <div className="plot">
              {ticks.map((_, i) => <div key={i} className={'gl' + (i === 0 ? ' z' : '')} style={{ bottom: i * 25 + '%' }} />)}
              <div className="bars">
                {months.map((m, i) => {
                  const h = (m.total / top) * 100, p = m.total ? (m.paid / m.total) * 100 : 0;
                  return <div className="bcol" key={i}>{m.total > 0 && <><span className="bval" style={{ bottom: `calc(${h}% + 4px)` }}>{compact(m.total)}</span><div className="bar" style={{ height: h + '%' }}><i style={{ height: p + '%' }} /></div></>}</div>;
                })}
              </div>
            </div>
            <div className="xax">{months.map((m, i) => <span key={i} className={m.cur ? 'cur' : ''}>{m.label}</span>)}</div>
          </div>
        </section>
      </div>

      <section className="card pad">
        <div className="sect"><h2>Últimas facturas</h2><Link href="/facturas">Ver todas</Link></div>
        {invoices.slice(0, 6).map((i) => (
          <Link href={'/facturas/' + i.id} className="mrow" key={i.id}>
            <div style={{ minWidth: 0 }}><div className="t"><span className="mono">{i.number}</span> · {i.client_snapshot?.name}</div><div className="s">{fmtDate(i.issue_date)}</div></div>
            <div className="a">{kz(i.total_aoa)}</div>
          </Link>
        ))}
      </section>

      <Modal open={!!payFor} onClose={() => setPayFor(null)} title={payFor ? 'Marcar ' + payFor.number + ' como paga' : ''}>
        <div className="fgrid">
          <div className="field"><label htmlFor="pd">Data do pagamento</label><input id="pd" className="inp" type="date" value={pdate} onChange={(e) => setPdate(e.target.value)} /></div>
          <div className="field"><label htmlFor="pm">Forma de pagamento</label><select id="pm" className="inp" value={method} onChange={(e) => setMethod(e.target.value)}>{PAY.map((p) => <option key={p}>{p}</option>)}</select></div>
        </div>
        <div className="dact"><button className="btn" onClick={() => setPayFor(null)}>Cancelar</button><button className="btn primary" onClick={confirmPay}>Confirmar pagamento</button></div>
      </Modal>
    </>
  );
}
