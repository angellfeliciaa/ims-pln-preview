import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import dashboardIcon from '../dist/pln-dashboard.svg';
import workspaceIcon from '../dist/pln-workspace.svg';
import searchIcon from '../dist/pln-search.svg';
import '../dist/styles.css';
import { LoginScreen } from './LoginScreen';
import { WorkspaceFrame } from './WorkspaceFrame';
import { WorkspaceHeader, WorkspaceNavigation } from './WorkspaceNavigation';

const container = document.getElementById('root');
if (!container) throw new Error('Kontainer IMS Workspace tidak tersedia.');

const frame = createRoot(container);
flushSync(() => frame.render(<WorkspaceFrame />));

const loginContainer = document.getElementById('login');
const navigationContainer = document.getElementById('navigation');
const headerContainer = document.getElementById('topbar');
if (!loginContainer || !navigationContainer || !headerContainer) {
  throw new Error('Kontainer IMS Workspace belum siap.');
}
const login = createRoot(loginContainer);
const navigation = createRoot(navigationContainer);
const header = createRoot(headerContainer);
let loginRevision = 0;

window.plnPreviewViews = {
  icons: { dashboard: dashboardIcon, workspace: workspaceIcon, search: searchIcon },
  renderLogin(props) {
    const revision = ++loginRevision;
    flushSync(() => login.render(<LoginScreen key={revision} {...props} />));
  },
  renderWorkspace(menu, account) {
    flushSync(() => {
      navigation.render(<WorkspaceNavigation {...menu} />);
      header.render(<WorkspaceHeader {...account} />);
    });
  },
};

void import('virtual:pln-preview').catch((error: unknown) => {
  console.error('IMS Workspace tidak dapat dimuat:', error);
  frame.render(
    <main className="signin-main">
      <section className="signin-card" role="alert">
        <h1>IMS Workspace belum dapat dimuat</h1>
        <p>Muat ulang halaman untuk mencoba kembali.</p>
        <button className="button primary" onClick={() => window.location.reload()}>Muat ulang</button>
      </section>
    </main>,
  );
});
