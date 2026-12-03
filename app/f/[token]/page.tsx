import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { docFromPublic } from '@/lib/doc';
import { money, TYPES, waLink, waPhone } from '@/lib/core';
import { InvoicePaper } from '@/components/InvoicePaper';
import { PublicActions } from '@/components/PublicActions';
import { Logo } from '@/components/ui';

export const dynamic = 'force-dynamic';

async function load(token: string) {
  const { data } = await supabase.rpc('get_public_invoice', { p_token: token });
  return data && (data as any).invoice ? data : null;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const p: any = await load(token);
  if (!p) return { title: 'Documento não encontrado', robots: { index: false } };
  const i = p.invoice;
  return {
    title: `${TYPES[i.type as keyof typeof TYPES]} ${i.number}${p.company?.name ? ' · ' + p.company.name : ''}`,
    description: `Total ${money(Number(i.total), i.currency)}. Veja os detalhes e os dados de pagamento.`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicInvoice({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p: any = await load(token);
  if (!p) notFound();
  const doc = docFromPublic(p);
  const co = p.company || {};
  const wa = co.whatsapp || co.phone || '';
  return (
    <div className="pub">
      <div className="pub-top">
        <div className="brand" style={{ color: 'var(--ink)' }}><Logo size={28} /><span style={{ fontSize: 17 }}>{co.name || 'Documento'}</span></div>
        <PublicActions doc={doc} iban={doc.type === 'FT' || doc.type === 'PP' ? co.iban : ''} />
      </div>
      {waPhone(wa) && (
        <div className="sharebox card" style={{ maxWidth: 900 }}>
          <span className="muted" style={{ flex: 1, minWidth: 180 }}>Dúvidas sobre este documento?</span>
          <a className="btn wa sm" target="_blank" rel="noopener noreferrer" href={waLink(wa, `Olá! Tenho uma questão sobre ${TYPES[doc.type].toLowerCase()} ${doc.number}.`)}>Falar com {co.name || 'o emissor'} no WhatsApp</a>
        </div>
      )}
      <InvoicePaper d={doc} />
      <p className="pub-note">Emitido com <a href="/login">Factura Aqui</a>. Ferramenta de gestão, sem validade fiscal AGT.</p>
    </div>
  );
}
