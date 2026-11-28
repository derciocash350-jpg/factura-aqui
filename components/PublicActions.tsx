'use client';
import { useState } from 'react';
import type { Doc } from '@/lib/doc';
import { downloadPdf } from '@/lib/pdf';
import { Icon, toast } from './ui';

export function PublicActions({ doc, iban }: { doc: Doc; iban?: string }) {
  const [busy, setBusy] = useState(false);
  async function pdf() { setBusy(true); try { await downloadPdf(doc); } catch { toast('Não foi possível gerar o PDF.', true); } setBusy(false); }
  async function copy() { try { await navigator.clipboard.writeText(iban || ''); toast('IBAN copiado.'); } catch { toast('Não foi possível copiar o IBAN.', true); } }
  return (
    <div className="ph-act">
      {iban && <button className="btn" onClick={copy}><Icon n="copy" />Copiar IBAN</button>}
      <button className="btn primary" onClick={pdf} disabled={busy}><Icon n="down" />{busy ? 'A gerar…' : 'Descarregar PDF'}</button>
    </div>
  );
}
