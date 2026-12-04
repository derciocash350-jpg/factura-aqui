'use client';
import { useEffect, useState } from 'react';
import { qrDataUrl } from '@/lib/qr';

/** QR da página pública do documento. Sem `value`, usa o endereço actual. */
export function QrCode({ value, size = 96 }: { value?: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let ok = true;
    qrDataUrl(value || window.location.origin + window.location.pathname, size * 3).then((u) => ok && setSrc(u)).catch(() => {});
    return () => { ok = false; };
  }, [value, size]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} width={size} height={size} alt="Código QR para verificar este documento" /> : <span style={{ display: 'inline-block', width: size, height: size }} />;
}
