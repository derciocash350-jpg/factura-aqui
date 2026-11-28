'use client';
import { useState } from 'react';
import { useData } from '@/lib/data';
import { isRevenue, kz, norm, waLink, type Client } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { Empty, Icon, Modal, PageHead, toast, useConfirm } from '@/components/ui';
import { ClientForm } from '@/components/ClientForm';

export default function Clientes() {
  const { clients, invoices, loading, reload } = useData();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Client> | null>(null);
  const { ask, node } = useConfirm();
  const rev = invoices.filter(isRevenue);
  const list = clients.filter((c) => !q || norm(c.name + ' ' + c.nif + ' ' + c.email).includes(norm(q)));

  async function del(c: Client) {
    if (!(await ask({ title: 'Eliminar ' + c.name + '?', text: 'As facturas já emitidas mantêm os dados deste cliente.', ok: 'Eliminar', danger: true }))) return;
    const { error } = await supabase.from('clients').delete().eq('id', c.id);
    if (error) { toast('Não foi possível eliminar.', true); return; }
    await reload(); toast('Cliente eliminado.');
  }

  return (
    <>
      <PageHead title="Clientes" sub={clients.length + (clients.length === 1 ? ' cliente' : ' clientes')}>
        <button className="btn primary" onClick={() => setEdit({})}><Icon n="plus" />Novo cliente</button>
      </PageHead>
      {clients.length > 0 && <div className="toolbar"><input className="inp search" style={{ marginLeft: 0 }} type="search" placeholder="Pesquisar nome, NIF ou email" aria-label="Pesquisar clientes" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      <div className="card list">
        {loading ? <Empty title="A carregar…" /> : list.length === 0 ? (
          <Empty title={clients.length ? 'Nenhum cliente encontrado' : 'Ainda não tem clientes'} text={clients.length ? 'Tente outra pesquisa.' : 'Guarde NIF e telefone para facturar e cobrar mais depressa.'}>{!clients.length && <button className="btn primary" onClick={() => setEdit({})}>Adicionar cliente</button>}</Empty>
        ) : list.map((c) => {
          const mine = rev.filter((i) => i.client_id === c.id);
          return (
            <div className="crow" key={c.id}>
              <div style={{ minWidth: 0 }}><div className="nm">{c.name}{c.is_example && <span className="tag">Exemplo</span>}</div><div className="meta">{c.nif ? 'NIF ' + c.nif : 'Sem NIF'}</div></div>
              <div className="meta">{[c.phone, c.email].filter(Boolean).join(' · ') || 'Sem contactos'}</div>
              <div className="amt">{kz(mine.reduce((s, i) => s + Number(i.total_aoa), 0))}<div className="meta" style={{ fontWeight: 400 }}>{mine.length} {mine.length === 1 ? 'factura' : 'facturas'}</div></div>
              <div className="acts">
                {c.phone && <a className="btn sm wa" target="_blank" rel="noopener noreferrer" href={waLink(c.phone, 'Olá ' + c.name.split(' ')[0] + '!')} aria-label={'WhatsApp para ' + c.name}><Icon n="wa" /></a>}
                <button className="btn sm" onClick={() => setEdit(c)}>Editar</button>
                <button className="btn sm danger" onClick={() => del(c)}>Eliminar</button>
              </div>
            </div>
          );
        })}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar cliente' : 'Novo cliente'}>{edit && <ClientForm initial={edit} onDone={() => setEdit(null)} onCancel={() => setEdit(null)} />}</Modal>
      {node}
    </>
  );
}
