'use client';
import { useEffect, useState } from 'react';
import { useData } from '@/lib/data';
import { DEFAULT_FOOTER, num, VAT_RATES } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { PageHead, toast, useConfirm } from '@/components/ui';
import { loadExamples, removeExamples } from '@/components/examples';

export default function Definicoes() {
  const { company, user, reload, clients, products, invoices, loading } = useData();
  const [v, setV] = useState<any>({ name: '', nif: '', phone: '', whatsapp: '', email: '', address: '', bank: '', iban: '', default_vat: '14', term_days: '30', usd_rate: '', footer: DEFAULT_FOOTER });
  const [busy, setBusy] = useState(false);
  const { ask, node } = useConfirm();
  useEffect(() => {
    if (company) setV({ ...company, default_vat: String(company.default_vat), term_days: String(company.term_days), usd_rate: company.usd_rate ? String(company.usd_rate).replace('.', ',') : '' });
  }, [company]);
  const set = (k: string) => (e: any) => setV({ ...v, [k]: e.target.value });
  const exN = clients.filter((c) => c.is_example).length + products.filter((p) => p.is_example).length + invoices.filter((i) => i.is_example).length;

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const fx = num(v.usd_rate);
    const row = { owner_id: user.id, name: v.name.trim(), nif: v.nif.trim(), phone: v.phone.trim(), whatsapp: v.whatsapp.trim(), email: v.email.trim(), address: v.address.trim(), bank: v.bank.trim(), iban: v.iban.trim(), default_vat: num(v.default_vat), term_days: Math.max(0, Math.round(num(v.term_days)) || 30), usd_rate: fx > 0 ? fx : null, footer: v.footer.trim() };
    const { error } = await supabase.from('companies').upsert(row, { onConflict: 'owner_id' });
    setBusy(false);
    if (error) { toast('Não foi possível guardar as definições.', true); return; }
    await reload(); toast('Definições guardadas.');
  }
  async function seed() { try { await loadExamples(); await reload(); toast('Dados de exemplo carregados.'); } catch { toast('Não foi possível carregar os exemplos.', true); } }
  async function unseed() {
    if (!(await ask({ title: 'Remover dados de exemplo?', text: 'Só os registos marcados como exemplo são eliminados. Os seus dados ficam intactos.', ok: 'Remover', danger: true }))) return;
    try { await removeExamples(); await reload(); toast('Dados de exemplo removidos.'); } catch { toast('Não foi possível remover.', true); }
  }
  const F = (label: string, k: string, extra: any = {}) => (
    <div className={'field' + (extra.wide ? ' wide' : '')}><label htmlFor={'s-' + k}>{label}</label><input id={'s-' + k} className={'inp' + (extra.num ? ' num' : '')} inputMode={extra.mode} placeholder={extra.ph} value={v[k] ?? ''} onChange={set(k)} autoComplete="off" /></div>
  );
  return (
    <>
      <PageHead title="Definições" sub={user.email} />
      {!loading && !company?.name && <div className="banner">Preencha os dados da empresa para que apareçam nas facturas.</div>}
      <div className="sgrid">
        <form className="card pad" onSubmit={save}>
          <h2>Empresa</h2><p className="d">Estes dados vão para o cabeçalho das facturas, para o PDF e para a página que o cliente abre.</p>
          <div className="fgrid">
            {F('Nome da empresa', 'name', { wide: 1 })}{F('NIF', 'nif')}{F('Telefone', 'phone', { mode: 'tel' })}
            {F('WhatsApp do negócio', 'whatsapp', { mode: 'tel', ph: '923 000 000' })}{F('Email', 'email', { mode: 'email' })}
            <div className="field wide"><label htmlFor="s-address">Morada</label><textarea id="s-address" className="inp" value={v.address} onChange={set('address')} /></div>
            {F('Banco', 'bank')}{F('IBAN', 'iban', { ph: 'AO06 ...' })}
            <div className="field"><label htmlFor="s-dv">IVA por defeito</label><select id="s-dv" className="inp" value={v.default_vat} onChange={set('default_vat')}>{VAT_RATES.map((r) => <option key={r} value={r}>{r === 0 ? 'Isento (0%)' : r + '%'}</option>)}</select></div>
            {F('Prazo de pagamento (dias)', 'term_days', { num: 1, mode: 'numeric' })}
            {F('Câmbio habitual (Kz por 1 US$)', 'usd_rate', { num: 1, mode: 'decimal', ph: 'opcional' })}
            <div className="field wide"><label htmlFor="s-ft">Texto no rodapé das facturas</label><textarea id="s-ft" className="inp" value={v.footer} onChange={set('footer')} /></div>
          </div>
          <div className="acts" style={{ marginTop: 18 }}><button className="btn primary" disabled={busy}>Guardar definições</button></div>
        </form>
        <section className="card pad"><h2>Certificação AGT</h2><p className="d" style={{ marginBottom: 0 }}>Em Angola, o software de facturação precisa de certificação da AGT para emitir documentos com validade fiscal. O Factura Aqui é uma ferramenta de gestão e os documentos que gera não substituem facturas certificadas. Confirme os requisitos actuais com a AGT ou com o seu contabilista.</p></section>
        <section className="card pad"><h2>Dados de exemplo</h2><p className="d">{exN ? `Há ${exN} registos de exemplo marcados na aplicação.` : 'Carregue clientes, produtos e facturas fictícias para ver o painel com movimento.'}</p>
          <div className="acts">{exN ? <button className="btn danger" onClick={unseed}>Remover dados de exemplo</button> : <button className="btn" onClick={seed}>Carregar dados de exemplo</button>}</div></section>
      </div>
      {node}
    </>
  );
}
