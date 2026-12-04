import QRCode from 'qrcode';

/** QR (PNG em data URL) com o texto indicado. */
export const qrDataUrl = (text: string, px = 256) =>
  QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width: px, color: { dark: '#12161C', light: '#FFFFFF' } });

/** Extrai o código da factura de um link /f/<código> (ou de um código solto). */
export function tokenFromText(t: string): string | null {
  const s = String(t || '').trim();
  const m = s.match(/\/f\/([A-Za-z0-9]{24,64})(?:[/?#]|$)/);
  if (m) return m[1];
  return /^[A-Za-z0-9]{32}$/.test(s) ? s : null;
}
