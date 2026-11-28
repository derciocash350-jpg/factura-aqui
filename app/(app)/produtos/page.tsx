'use client';
import { useState } from 'react';
import { useData } from '@/lib/data';
import { kz, norm, num, UNITS, VAT_RATES, type Product } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { Empty, Icon, Modal, PageHead, toast, useConfirm } from '@/components/ui';

function ProductForm({ initial, onDone, onCancel }: { initial: Partial<Product>; onDone: () => void; onCancel: () => void }) {
  const { reload, company } = useData();
  const [v, setV] = useState({ name: initial.name || '', price: initial.price != null ? String(initial.price).replace('.', ',') : '', vat: String(initial.vat ?? company?.default_vat ?? 14), unit: initial.unit || 'un', kind: initial.kind || 'servico' });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setV({ ...v, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) { toast('Indique a descrição.', true); return; }
    setBusy(true);
    const row = { name: v.name.trim(), price: num(v.price), vat: num(v.vat), unit: v.unit, kind: v.kind };
    const r = initial.id ? await supabase.from('products').update(row).eq('id', initial.id) : await supabase.from('products').insert(row);
    setBusy(false);
    if (r.error) { toast('Não foi possível guardar.', true); return; }
    await reload(); toast(initial.id ? 'Produto actualizado.' : 'Produto adicionado.'); onDone();
  }
  return (
    <form onSubmit={save} style={{ display: 'contents' }}>
      <div className="fgrid">
        <div className="field wide"><label htmlFor="p-n">Descrição *</label><input id="p-n" className="inp" autoFocus required value={v.name} onChange={set('name')} autoComplete="off" /></div>
        <div className="field"><label htmlFor="p-p">Preço sem IVA (Kz)</label><input id="p-p" className="inp num" inputMode="decimal" value={v.price} onChange={set('price')} autoComplete="off" /></div>
        <div className="field"><label htmlFor="p-v">IVA</label><select id="p-v" className="inp" value={v.vat} onChange={set('vat')}>{VAT_RATES.map((r) => <option key={r} value={r}>{r === 0 ? 'Isento (0%)' : r + '%'}</option>)}</select></div>
        <div className="field"><label htmlFor="p-u">Unidade</label><select id="p-u" className="inp" value={v.unit} onChange={set('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
        <div className="field"><label htmlFor="p-k">Tipo</label><select id="p-k" className="inp" value={v.kind} onChange={set('kind')}><option value="servico">Serviço</option><option value="produto">Produto</option></select></div>
      </div>
      <div className="dact"><button type="button" className="btn" onClick={onCancel}>Cancelar</button><button className="btn primary" disabled={busy}>Guardar</button></div>
    </form>
  );
}

export default function Produtos() {
  const { products, loading, reload } = useData();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Product> | null>(null);
  const { ask, node } = useConfirm();
  const list = products.filter((p) => !q || norm(p.name).includes(norm(q)));
  async function del(p: Product) {
    if (!(await ask({ title: 'Eliminar ' + p.name + '?', text: 'As facturas já emitidas não são alteradas.', ok: 'Eliminar', danger: true }))) return;
    const { error } = await supabase.from('products').delete().eq('id', p.id);
    if (error) { toast('Não foi possível eliminar.', true); return; }
    await reload(); toast('Produto eliminado.');
  }
  return (
    <>
      <PageHead title="Produtos e serviços" sub={products.length + (products.length === 1 ? ' item' : ' itens')}>
        <button className="btn primary" onClick={() => setEdit({})}><Icon n="plus" />Novo produto</button>
      </PageHead>
      {products.length > 0 && <div className="toolbar"><input className="inp search" style={{ marginLeft: 0 }} type="search" placeholder="Pesquisar produto ou serviço" aria-label="Pesquisar produtos" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      <div className="card list">
        {loading ? <Empty title="A carregar…" /> : list.length === 0 ? (
          <Empty title={products.length ? 'Nenhum produto encontrado' : 'Ainda não tem produtos nem serviços'} text={products.length ? 'Tente outra pesquisa.' : 'Os produtos aparecem como botões na Venda rápida.'}>{!products.length && <button className="btn primary" onClick={() => setEdit({})}>Adicionar produto</button>}</Empty>
        ) : list.map((p) => (
          <div className="crow" key={p.id}>
            <div style={{ minWidth: 0 }}><div className="nm">{p.name}{p.is_example && <span className="tag">Exemplo</span>}</div><div className="meta">{p.kind === 'servico' ? 'Serviço' : 'Produto'} · por {p.unit}</div></div>
            <div className="meta">IVA {Number(p.vat) === 0 ? 'isento (0%)' : Number(p.vat) + '%'}</div>
            <div className="amt">{kz(Number(p.price))}<div className="meta" style={{ fontWeight: 400 }}>sem IVA</div></div>
            <div className="acts"><button className="btn sm" onClick={() => setEdit(p)}>Editar</button><button className="btn sm danger" onClick={() => del(p)}>Eliminar</button></div>
          </div>
        ))}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar produto' : 'Novo produto ou serviço'}>{edit && <ProductForm initial={edit} onDone={() => setEdit(null)} onCancel={() => setEdit(null)} />}</Modal>
      {node}
    </>
  );
}
