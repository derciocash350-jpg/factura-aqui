'use client';
import { useState } from 'react';
import { useData } from '@/lib/data';
import type { Client } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui';

export function ClientForm({ initial, onDone, onCancel }: { initial?: Partial<Client>; onDone: (id: string) => void; onCancel: () => void }) {
  const { reload } = useData();
  const [v, setV] = useState({ name: initial?.name || '', nif: initial?.nif || '', phone: initial?.phone || '', email: initial?.email || '', address: initial?.address || '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setV({ ...v, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) { toast('Indique o nome do cliente.', true); return; }
    setBusy(true);
    const row = { name: v.name.trim(), nif: v.nif.trim(), phone: v.phone.trim(), email: v.email.trim(), address: v.address.trim() };
    const r = initial?.id ? await supabase.from('clients').update(row).eq('id', initial.id).select('id').single() : await supabase.from('clients').insert(row).select('id').single();
    setBusy(false);
    if (r.error) { toast('Não foi possível guardar o cliente.', true); return; }
    await reload(); toast(initial?.id ? 'Cliente actualizado.' : 'Cliente adicionado.'); onDone((r.data as any).id);
  }
  return (
    <form onSubmit={save} style={{ display: 'contents' }}>
      <div className="fgrid">
        <div className="field wide"><label htmlFor="c-n">Nome *</label><input id="c-n" className="inp" autoFocus required value={v.name} onChange={set('name')} autoComplete="off" /></div>
        <div className="field"><label htmlFor="c-nif">NIF</label><input id="c-nif" className="inp" value={v.nif} onChange={set('nif')} autoComplete="off" /></div>
        <div className="field"><label htmlFor="c-ph">Telefone / WhatsApp</label><input id="c-ph" className="inp" inputMode="tel" placeholder="923 000 000" value={v.phone} onChange={set('phone')} autoComplete="off" /></div>
        <div className="field wide"><label htmlFor="c-em">Email</label><input id="c-em" className="inp" inputMode="email" value={v.email} onChange={set('email')} autoComplete="off" /></div>
        <div className="field wide"><label htmlFor="c-ad">Morada</label><textarea id="c-ad" className="inp" value={v.address} onChange={set('address')} /></div>
      </div>
      <div className="dact"><button type="button" className="btn" onClick={onCancel}>Cancelar</button><button className="btn primary" disabled={busy}>Guardar cliente</button></div>
    </form>
  );
}
