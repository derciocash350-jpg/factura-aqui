'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { useData } from '@/lib/data';
import { dstatus, fmtDate, money, norm, num, r2, SLABEL, TYPES, type Cur, type InvType } from '@/lib/core';
import { tokenFromText } from '@/lib/qr';
import { supabase } from '@/lib/supabase';
import { Icon, PageHead, toast } from '@/components/ui';

type Pub = {
  invoice: { number: string; type: InvType; issue_date: string; due_date: string; status: string; currency: Cur; fx_rate: number; total: number; client_name: string; balance: number | null };
  lines: { description: string; qty: number; price: number; discount: number; vat: number }[];
  company: { name?: string; nif?: string } | null;
};

export default function Scanear() {
  const { invoices, products, reload } = useData();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<any>(0);
  const [live, setLive] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [res, setRes] = useState<Pub | null | 'none'>(null);
  const [paste, setPaste] = useState('');
  const [pick, setPick] = useState<boolean[]>([]);
  const [saving, setSaving] = useState(false);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null; setLive(false);
  }, []);
  useEffect(() => stop, [stop]);

  const lookup = useCallback(async (text: string) => {
    const tk = tokenFromText(text);
    stop();
    if (!tk) { setToken(''); setRes('none'); setErr('Este QR não é de uma factura do Factura Aqui.'); return; }
    setBusy(true); setErr(''); setToken(tk);
    const { data, error } = await supabase.rpc('get_public_invoice', { p_token: tk });
    setBusy(false);
    if (error || !data || !(data as any).invoice) { setRes('none'); return; }
    const p = data as Pub;
    setRes(p);
    const have = new Set(products.map((x) => norm(x.name)));
    setPick(p.lines.map((l) => !have.has(norm(l.description))));
  }, [products, stop]);

  async function start() {
    setErr(''); setRes(null);
    if (!navigator.mediaDevices?.getUserMedia) { setErr('Este navegador não deixa abrir a câmara. Use "Tirar foto ao QR".'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      stream.current = s;
      const v = video.current!; v.srcObject = s; v.setAttribute('playsinline', 'true'); await v.play();
      setLive(true);
      const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true })!;
      const tick = () => {
        if (!stream.current) return;
        if (v.videoWidth) {
          const sc = Math.min(1, 640 / v.videoWidth); c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc);
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const img = ctx.getImageData(0, 0, c.width, c.height);
          const code = jsQR(img.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
          if (code?.data) { lookup(code.data); return; }
        }
        timer.current = setTimeout(tick, 180);
      };
      tick();
    } catch { stop(); setErr('Não foi possível abrir a câmara. Permita o acesso à câmara no navegador ou use "Tirar foto ao QR".'); }
  }

  async function fromFile(f?: File | null) {
    if (!f) return;
    setErr(''); setRes(null);
    try {
      const bmp = await createImageBitmap(f);
      const sc = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      const ctx = c.getContext('2d')!; ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
      if (!code?.data) { setErr('Não encontrei nenhum QR nessa foto. Aproxime-se, evite reflexos e tente de novo.'); return; }
      lookup(code.data);
    } catch { setErr('Não foi possível ler essa imagem.'); }
  }

  function reset() { setRes(null); setToken(''); setErr(''); setPaste(''); }

  async function addProducts() {
    if (!res || res === 'none') return;
    const fx = res.invoice.currency === 'USD' ? Number(res.invoice.fx_rate || 1) : 1;
    const have = new Set(products.map((x) => norm(x.name)));
    const rows = res.lines.filter((_, i) => pick[i]).filter((l) => !have.has(norm(l.description)))
      .map((l) => ({ name: l.description.slice(0, 200), price: r2(Math.max(0, num(l.price) * fx)), vat: num(l.vat), unit: 'un', kind: 'servico' }));
    if (!rows.length) { toast('Nada novo para adicionar.', true); return; }
    setSaving(true);
    const { error } = await supabase.from('products').insert(rows);
    setSaving(false);
    if (error) { toast('Não foi possível adicionar os produtos.', true); return; }
    await reload(); toast(rows.length === 1 ? '1 produto adicionado ao catálogo.' : rows.length + ' produtos adicionados ao catálogo.');
    setPick(res.lines.map(() => false));
  }

  const own = token ? invoices.find((i) => i.public_token === token) : null;
  const have = new Set(products.map((x) => norm(x.name)));

  return (
    <>
      <PageHead title="Ler QR" sub="Confirme uma factura do Factura Aqui e junte os produtos dela ao seu catálogo." />
      <div className="scan-wrap">
        {!res && (
          <>
            <div className="scan-view" hidden={!live}>
              <video ref={video} muted playsInline />
              <div className="frame" />
              <div className="hintbar">Aponte para o código QR da factura</div>
            </div>
            {!live && <div className="card pad"><p className="muted">Aponte a câmara ao código QR que está em cada factura (no papel, no PDF ou no ecrã de outro telemóvel).</p></div>}
            {err && <div className="banner" role="alert">{err}</div>}
            <div className="acts">
              {!live ? <button className="btn primary" onClick={start} disabled={busy}><Icon n="scan" />{busy ? 'A verificar…' : 'Abrir câmara'}</button> : <button className="btn" onClick={stop}>Parar câmara</button>}
              <label className="btn" style={{ cursor: 'pointer' }}><Icon n="facturas" />Tirar foto ao QR<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
            </div>
            <form className="card pad" onSubmit={(e) => { e.preventDefault(); if (paste.trim()) lookup(paste); }}>
              <div className="field"><label htmlFor="lk">Ou cole o link da factura</label>
                <div className="row-inline"><input id="lk" className="inp" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://…/f/…" autoComplete="off" /><button className="btn" type="submit" disabled={busy || !paste.trim()}>Verificar</button></div></div>
            </form>
          </>
        )}

        {res === 'none' && (
          <div className="vres">
            <div className="vbad"><Icon n="scan" /><div>Documento não encontrado<small>{err || 'O QR pode estar errado, o documento pode ter sido eliminado ou não ser do Factura Aqui.'}</small></div></div>
            <div className="acts"><button className="btn primary" onClick={reset}>Ler outro QR</button></div>
          </div>
        )}

        {res && res !== 'none' && (
          <div className="vres">
            <div className="vok"><Icon n="scan" /><div>Documento encontrado<small>Existe no Factura Aqui e os dados abaixo vêm do emissor. Isto não substitui a validação fiscal da AGT.</small></div></div>
            <section className="card pad">
              <dl className="kv">
                <dt>Documento</dt><dd>{TYPES[res.invoice.type]} <span className="mono">{res.invoice.number}</span></dd>
                <dt>Emitido por</dt><dd>{res.company?.name || '—'}{res.company?.nif ? ' · NIF ' + res.company.nif : ''}</dd>
                <dt>Cliente</dt><dd>{res.invoice.client_name}</dd>
                <dt>Emissão</dt><dd>{fmtDate(res.invoice.issue_date)}</dd>
                <dt>Total</dt><dd>{res.invoice.type === 'NC' ? '−' : ''}{money(Number(res.invoice.total), res.invoice.currency)}</dd>
                <dt>Estado</dt><dd>{SLABEL[dstatus({ status: res.invoice.status, type: res.invoice.type, due_date: res.invoice.due_date })]}</dd>
                {res.invoice.balance != null && Number(res.invoice.balance) > 0.004 && <><dt>Em dívida</dt><dd>{money(Number(res.invoice.balance), res.invoice.currency)}</dd></>}
              </dl>
              {own && <p className="hint" style={{ margin: '14px 0 0', maxWidth: 'none' }}>Esta factura é sua. <Link href={'/facturas/' + own.id} style={{ textDecoration: 'underline' }}>Abrir</Link></p>}
            </section>
            <section className="card pad">
              <div className="sect"><h2>Produtos nesta factura</h2></div>
              {res.lines.map((l, i) => {
                const dup = have.has(norm(l.description));
                return (
                  <label className="pl" key={i}>
                    <input type="checkbox" checked={!!pick[i] && !dup} disabled={dup} onChange={(e) => setPick(pick.map((x, k) => (k === i ? e.target.checked : x)))} />
                    <span><span className="n">{l.description}</span><span className="m" style={{ display: 'block' }}>{dup ? 'Já está no seu catálogo' : 'IVA ' + (num(l.vat) ? num(l.vat) + '%' : 'isento')}</span></span>
                    <span className="a">{money(r2(num(l.price) * (res.invoice.currency === 'USD' ? Number(res.invoice.fx_rate || 1) : 1)), 'AOA')}</span>
                  </label>
                );
              })}
              <div className="acts" style={{ marginTop: 14 }}>
                <button className="btn amber" onClick={addProducts} disabled={saving || !pick.some((x, i) => x && !have.has(norm(res.lines[i].description)))}>{saving ? 'A adicionar…' : 'Adicionar ao meu catálogo'}</button>
              </div>
              <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Os preços são os da factura, sem IVA e já convertidos para kwanzas. Pode ajustá-los depois em Produtos.</p>
            </section>
            <div className="acts"><button className="btn primary" onClick={reset}>Ler outro QR</button><a className="btn" href={'/f/' + token} target="_blank" rel="noopener noreferrer">Ver documento completo</a></div>
          </div>
        )}
      </div>
    </>
  );
}
