export type LoginScreenProps = {
  logo: string;
  type: 'internal' | 'external';
  selectedAccount: string;
  accounts: Array<{ id: string; label: string; documentRole: boolean }>;
};

export function LoginScreen({ logo, type, selectedAccount, accounts }: LoginScreenProps) {
  const external = type === 'external';
  const option = ({ id, label }: LoginScreenProps['accounts'][number]) =>
    <option key={id} value={id}>{label}</option>;

  return (
    <div className="signin">
      <aside className="signin-art" aria-label="Integrated Management System">
        <div className="signin-art-copy">
          <strong>Integrated Management System</strong>
          <p>Kelola audit, tindak lanjut, dan dokumen dalam satu workspace.</p>
        </div>
      </aside>
      <section className="signin-main" aria-labelledby="login-title">
        <div className="signin-card">
          <img className="signin-logo" src={logo} alt="PLN Indonesia Power" width="208" height="45" />
          <div className="signin-environment"><span className="badge warning">Lingkungan demo</span></div>
          <h1 id="login-title">Masuk ke IMS Workspace</h1>
          <p className="signin-intro">{external
            ? 'Pilih akun contoh lembaga sertifikasi untuk mencoba audit eksternal.'
            : 'Pilih akun contoh sesuai peran yang ingin Anda coba.'}</p>
          <div className="signin-tabs" role="group" aria-label="Jenis akun">
            <button type="button" className="button" data-action="login-type" data-id="internal" aria-pressed={!external}>Akun PLN</button>
            <button type="button" className="button" data-action="login-type" data-id="external" aria-pressed={external}>Akun eksternal</button>
          </div>
          <section className="sample-access" aria-label="Akun contoh">
            <div className="sample-picker">
              <label htmlFor="sample-role">Peran akun contoh</label>
              <select id="sample-role" defaultValue={selectedAccount}>
                {external ? accounts.map(option) : <>
                  <optgroup label="Audit dan unit">{accounts.filter(account => !account.documentRole).map(option)}</optgroup>
                  <optgroup label="Dokumen">{accounts.filter(account => account.documentRole).map(option)}</optgroup>
                </>}
              </select>
              <button type="button" className="button primary" data-action="sample-login">Masuk dengan akun contoh</button>
            </div>
            <div className="sample-reset">
              <button type="button" className="button quiet small" data-action="reset-sample">Atur ulang data contoh</button>
            </div>
          </section>
          <details className="signin-manual">
            <summary>Masuk dengan email dan kata sandi demo</summary>
            <form className="signin-form">
              <div className="field">
                <label htmlFor="email">Email akun</label>
                <input type="email" id="email" name="email" autoComplete="username"
                  placeholder={external ? 'nama@sertifikasi.example' : 'nama@pln.example'} required />
              </div>
              <div className="field">
                <label htmlFor="password">Kata sandi</label>
                <div className="password-wrap">
                  <input type="password" id="password" name="password" autoComplete="current-password"
                    placeholder="Masukkan kata sandi" required />
                  <button type="button" className="password-toggle" data-action="show-password" aria-label="Tampilkan kata sandi">
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" />
                      <circle cx="12" cy="12" r="2.5" />
                    </svg>
                  </button>
                </div>
              </div>
              <p id="login-error" className="signin-error" role="alert" hidden />
              <button type="submit" className="button primary login-submit">Masuk</button>
            </form>
          </details>
          <p className="signin-support">Perlu bantuan akses? Hubungi pengelola IMS di unit Anda.</p>
        </div>
      </section>
    </div>
  );
}
