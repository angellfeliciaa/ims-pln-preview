import { useEffect, useState, useSyncExternalStore } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import logo from '../../dist/pln-logo.svg';
import { ApiError, session } from '../lib/api';
import { LiveWorkspace } from './Workspace';
import { ErrorMessage } from './ErrorMessage';
import './live.css';

const resetRoute = window.location.pathname === '/reset-password';
const resetToken = resetRoute ? new URLSearchParams(window.location.search).get('token') : null;
if (resetToken) window.history.replaceState(null, '', window.location.pathname);

function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="signin">
      <aside className="signin-art">
        <div className="signin-art-copy"><strong>Integrated Management System</strong></div>
      </aside>
      <section className="signin-main" aria-labelledby="login-title">
        <div className="signin-card live-signin">
          <img className="signin-logo" src={logo} alt="PLN Indonesia Power" width="208" height="45" />
          <h1 id="login-title">{title}</h1>
          {children}
        </div>
      </section>
    </main>
  );
}

function Login({ notice, initialError }: { notice?: string; initialError: unknown }) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setError(null);
    setBusy(true);
    try {
      await session.login(String(data.get('username')).trim(), String(data.get('password')));
      await session.me();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell title="Masuk ke IMS Workspace">
      {notice && <p className="note success" role="status">{notice}</p>}
      <form className="signin-form" onSubmit={submit} aria-busy={busy}>
        <div className="field">
          <label htmlFor="live-username">Username</label>
          <input id="live-username" name="username" autoComplete="username" autoCapitalize="none" required />
        </div>
        <div className="field">
          <label htmlFor="live-password">Kata sandi</label>
          <input id="live-password" type="password" name="password" autoComplete="current-password" required />
        </div>
        <ErrorMessage error={error} />
        <button className="button primary" disabled={busy} type="submit">{busy ? 'Memeriksa akun…' : 'Masuk'}</button>
      </form>
      <p className="signin-support">Lupa kata sandi? Hubungi administrator IMS.</p>
    </AuthShell>
  );
}

function PasswordForm({ reset, required, done, cancel }: {
  reset: boolean; required?: boolean; done: () => void; cancel: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const available = !reset || Boolean(resetToken);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !available) return;
    const fields = new FormData(event.currentTarget);
    const newPassword = String(fields.get('new'));
    if (newPassword !== fields.get('confirm')) {
      setError(new ApiError(400, 'PASSWORD_CONFIRMATION', 'Konfirmasi kata sandi harus sama dengan kata sandi baru.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (reset && resetToken) await session.confirmReset(resetToken, newPassword);
      else await session.changePassword(String(fields.get('current')), newPassword);
      done();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell title={reset ? 'Reset kata sandi' : 'Ganti kata sandi'}>
      {required && <p className="signin-intro">Ganti kata sandi sementara untuk melanjutkan ke IMS Workspace.</p>}
      {!available ? (
        <p className="signin-error" role="alert">Tautan reset tidak lengkap. Hubungi administrator IMS.</p>
      ) : (
        <form className="signin-form" onSubmit={submit} aria-busy={busy}>
          {!reset && <div className="field">
            <label htmlFor="current-password">Kata sandi saat ini</label>
            <input id="current-password" type="password" name="current" autoComplete="current-password" required />
          </div>}
          <div className="field">
            <label htmlFor="new-password">Kata sandi baru</label>
            <input id="new-password" type="password" name="new" minLength={8} maxLength={128}
              autoComplete="new-password" aria-describedby="password-rules" required />
            <p className="meta" id="password-rules">Gunakan 8–128 karakter dengan huruf dan angka.</p>
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Konfirmasi kata sandi</label>
            <input id="confirm-password" type="password" name="confirm" autoComplete="new-password" required />
          </div>
          <ErrorMessage error={error} />
          <button className="button primary" disabled={busy} type="submit">{busy ? 'Menyimpan…' : 'Simpan kata sandi'}</button>
        </form>
      )}
      <button type="button" className="button quiet live-cancel" onClick={cancel} disabled={busy}>
        {reset ? 'Kembali ke halaman masuk' : required ? 'Keluar' : 'Batal'}
      </button>
    </AuthShell>
  );
}

function App() {
  const principal = useSyncExternalStore(session.subscribe, session.current);
  const [restoring, setRestoring] = useState(!resetRoute && session.hasRefresh());
  const [initialError, setInitialError] = useState<unknown>(null);
  const [changing, setChanging] = useState(false);
  const [reset, setReset] = useState(resetRoute);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!restoring) return;
    let active = true;
    void session.restore().then(() => session.me()).catch(error => {
      if (active) setInitialError(error);
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [restoring]);

  function leaveReset(completed: boolean) {
    if (completed) setNotice('Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.');
    window.history.replaceState(null, '', '/');
    setReset(false);
  }
  function logout() {
    setChanging(false);
    setInitialError(null);
    void session.logout().catch(() => {
      setInitialError(new ApiError(0, 'LOGOUT_FAILED', 'Sesi lokal berakhir. Server belum bisa mengonfirmasi logout.'));
    });
  }

  if (reset) return <PasswordForm reset done={() => leaveReset(true)} cancel={() => leaveReset(false)} />;
  if (restoring) return <AuthShell title="Memeriksa sesi"><p className="signin-intro" role="status">Memuat akun IMS…</p></AuthShell>;
  if (!principal) return <Login notice={notice} initialError={initialError} />;
  if (principal.mustChangePassword || changing) {
    return <PasswordForm reset={false} required={principal.mustChangePassword}
      done={() => setChanging(false)} cancel={principal.mustChangePassword ? logout : () => setChanging(false)} />;
  }
  return <LiveWorkspace key={principal.id} principal={principal} logout={logout} changePassword={() => setChanging(true)} />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Kontainer IMS belum tersedia.');
createRoot(root).render(<App />);
