'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Logo } from '@/components/ui';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);

  useEffect(() => { supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace('/'); }); }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (error) setMsg({ t: error.message.toLowerCase().includes('confirm') ? 'Confirme o seu email antes de entrar.' : 'Email ou palavra-passe incorrectos.' });
        else router.replace('/');
      } else {
        if (pass.length < 8) { setMsg({ t: 'A palavra-passe precisa de pelo menos 8 caracteres.' }); return; }
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: pass, options: { emailRedirectTo: window.location.origin } });
        if (error) setMsg({ t: error.message.toLowerCase().includes('registered') ? 'Este email já tem conta. Use "Entrar".' : 'Não foi possível criar a conta. Verifique os dados.' });
        else if (data.session) router.replace('/definicoes');
        else setMsg({ t: 'Conta criada. Enviámos um email para confirmar o seu endereço.', ok: true });
      }
    } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <aside className="auth-side">
        <div className="brand"><Logo size={34} /><span>Factura <b>Aqui</b></span></div>
        <div style={{ display: 'grid', gap: 28 }}>
          <h2>Factura em segundos. <em>Cobra no WhatsApp.</em></h2>
          <ul>
            <li><i>01</i><span><b>Venda rápida.</b> Toque nos produtos, escolha como o cliente paga e emita.</span></li>
            <li><i>02</i><span><b>Envio por WhatsApp.</b> O cliente abre a factura num link, sem instalar nada.</span></li>
            <li><i>03</i><span><b>Kwanzas e dólares.</b> Facture em US$ com câmbio e veja o equivalente em Kz.</span></li>
            <li><i>04</i><span><b>Quem lhe deve.</b> Veja as facturas em atraso e envie o lembrete num toque.</span></li>
          </ul>
        </div>
        <p style={{ color: 'var(--bar-muted)', fontSize: 13, maxWidth: '48ch' }}>Ferramenta de gestão. Os documentos não substituem facturas certificadas pela AGT.</p>
      </aside>
      <main className="auth-main">
        <div className="auth-box">
          <div className="brand" style={{ display: 'flex' }}><Logo size={30} /><span>Factura <b>Aqui</b></span></div>
          <div>
            <h1 style={{ fontSize: 26 }}>{mode === 'in' ? 'Entrar' : 'Criar conta'}</h1>
            <p className="muted" style={{ marginTop: 4 }}>{mode === 'in' ? 'Bem-vindo de volta.' : 'Comece a facturar em poucos minutos.'}</p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <div className="field"><label htmlFor="em">Email</label><input id="em" className="inp" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="field"><label htmlFor="pw">Palavra-passe</label><input id="pw" className="inp" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required value={pass} onChange={(e) => setPass(e.target.value)} /></div>
            {msg && <p className={msg.ok ? 'muted' : 'err'} role="alert">{msg.t}</p>}
            <button className="btn primary block" disabled={busy}>{busy ? 'A processar…' : mode === 'in' ? 'Entrar' : 'Criar conta'}</button>
          </form>
          <p className="muted" style={{ fontSize: 14 }}>
            {mode === 'in' ? 'Ainda não tem conta? ' : 'Já tem conta? '}
            <button type="button" className="back" style={{ margin: 0, color: 'var(--amber-text)' }} onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }}>{mode === 'in' ? 'Criar conta' : 'Entrar'}</button>
          </p>
        </div>
      </main>
    </div>
  );
}
