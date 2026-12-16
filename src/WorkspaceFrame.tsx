import logo from '../dist/pln-logo.svg';

export function WorkspaceFrame() {
  return (
    <>
      <main id="login" tabIndex={-1} />
      <a className="skip" id="skip" href="#content" hidden>Lewati ke konten</a>
      <div className="shell" id="workspace" hidden>
        <aside className="sidebar" aria-label="Navigasi workspace">
          <div className="brand-mark">
            <img className="logo" src={logo} alt="PLN Indonesia Power" width="208" height="45" />
          </div>
          <button type="button" className="button small mobile-navigation" data-action="toggle-nav"
            aria-expanded="false" aria-controls="navigation">Menu</button>
          <div className="workspace"><strong>IMS Workspace</strong></div>
          <nav id="navigation" aria-label="Menu audit" />
        </aside>
        <div className="main-shell">
          <header className="topbar" id="topbar" />
          <main id="content" tabIndex={-1} />
        </div>
      </div>
      <dialog id="dialog" aria-labelledby="modal-title" />
      <dialog id="onboarding" aria-labelledby="tour-title" aria-describedby="tour-copy">
        <div className="tour-spotlight" aria-hidden="true" />
        <section className="tour-card">
          <div className="tour-card-top">
            <p className="tour-progress" id="tour-progress" />
            <button type="button" className="button quiet small" data-tour="skip">Lewati</button>
          </div>
          <h2 id="tour-title" tabIndex={-1} />
          <p id="tour-copy" />
          <div className="tour-controls">
            <button type="button" className="button small" data-tour="back">Kembali</button>
            <button type="button" className="button primary small" data-tour="next">Lanjut</button>
          </div>
        </section>
      </dialog>
      <div className="toast" id="toast" role="status" aria-live="polite" />
    </>
  );
}
