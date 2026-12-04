'use client';
import { useEffect, useRef, useState } from 'react';
import { SLABEL } from '@/lib/core';

/* ---------- toast ---------- */
export function toast(msg: string, bad = false) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('fa-toast', { detail: { msg, bad } }));
}
export function Toaster() {
  const [t, setT] = useState<{ msg: string; bad: boolean } | null>(null);
  useEffect(() => {
    let id: any;
    const on = (e: any) => { setT(e.detail); clearTimeout(id); id = setTimeout(() => setT(null), 3400); };
    window.addEventListener('fa-toast', on);
    return () => { window.removeEventListener('fa-toast', on); clearTimeout(id); };
  }, []);
  return <div id="toast" role="status" aria-live="polite" className={t ? 'show' + (t.bad ? ' bad' : '') : ''}>{t?.msg}</div>;
}

/* ---------- modal ---------- */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={title}>
      {open && <div className="dform"><h2>{title}</h2>{children}</div>}
    </dialog>
  );
}

export function useConfirm() {
  const [st, setSt] = useState<null | { title: string; text: string; ok: string; danger?: boolean; res: (v: boolean) => void }>(null);
  const ask = (o: { title: string; text: string; ok: string; danger?: boolean }) => new Promise<boolean>((res) => setSt({ ...o, res }));
  const close = (v: boolean) => { st?.res(v); setSt(null); };
  const node = (
    <Modal open={!!st} onClose={() => close(false)} title={st?.title || ''}>
      <p className="muted">{st?.text}</p>
      <div className="dact">
        <button className="btn" onClick={() => close(false)}>Cancelar</button>
        <button className={'btn ' + (st?.danger ? 'danger-solid' : 'primary')} onClick={() => close(true)}>{st?.ok}</button>
      </div>
    </Modal>
  );
  return { ask, node };
}

/* ---------- peças pequenas ---------- */
export const Pill = ({ s }: { s: string }) => <span className={'pill s-' + s}>{SLABEL[s]}</span>;

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#F2A900" />
      <path d="M9 6.5h14v19l-2.33-1.7L18.33 25.5 16 23.8l-2.33 1.7-2.34-1.7L9 25.5z" fill="#12161C" />
      <path d="M12.5 12.2l2.3 2.3 4.7-4.7" fill="none" stroke="#F2A900" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 18.5h7" stroke="#F2A900" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const P = (d: string) => <path d={d} />;
export const Icon = ({ n }: { n: string }) => {
  const m: Record<string, React.ReactNode> = {
    inicio: <>{P('M4 11.5L12 4l8 7.5')}{P('M6 10v9.5h12V10')}</>,
    facturas: <>{P('M6 3.5h12v17l-2.2-1.6-1.9 1.6-1.9-1.6-1.9 1.6-2.2-1.6z')}{P('M9.5 8.5h5M9.5 12h5')}</>,
    clientes: <><circle cx="12" cy="8.5" r="3.6" />{P('M4.5 20c.6-3.6 3.6-5.6 7.5-5.6s6.9 2 7.5 5.6')}</>,
    produtos: <>{P('M12 3.5l8 4.2v8.6l-8 4.2-8-4.2V7.7z')}{P('M4.3 7.9L12 12l7.7-4.1M12 12v8.3')}</>,
    definicoes: <>{P('M4 7h9M17 7h3M4 17h3M11 17h9')}<circle cx="15" cy="7" r="2.2" /><circle cx="9" cy="17" r="2.2" /></>,
    venda: <>{P('M13 3L5 13.5h6L10 21l8-10.5h-6z')}</>,
    plus: <>{P('M12 5v14M5 12h14')}</>,
    trash: <>{P('M5 7h14M10 7V4.5h4V7M7 7l.8 12h8.4L17 7')}</>,
    down: <>{P('M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14')}</>,
    wa: <>{P('M4 20l1.3-4.2A8 8 0 1 1 8.4 18.8z')}{P('M9.2 9.2c.3 2.2 2.4 4.3 4.6 4.6l1.2-1.2-1.8-1-0.8.7c-.8-.4-1.5-1.1-1.9-1.9l.7-.8-1-1.8z')}</>,
    copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2" />{P('M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5')}</>,
    scan: <>{P('M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2')}<rect x="8" y="8" width="3" height="3" /><rect x="13" y="8" width="3" height="3" /><rect x="8" y="13" width="3" height="3" />{P('M14 14h2v2h-2z')}</>,
    out: <>{P('M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H10M14 8l4 4-4 4M18 12H9.5')}</>,
  };
  return <svg viewBox="0 0 24 24" className="ic" aria-hidden="true">{m[n]}</svg>;
};

export function Empty({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return <div className="empty"><strong>{title}</strong>{text}{children && <div style={{ marginTop: 14 }}>{children}</div>}</div>;
}
export function PageHead({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return <header className="ph"><div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div><div className="ph-act">{children}</div></header>;
}
