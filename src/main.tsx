import '../dist/styles.css';

const load = import.meta.env.VITE_API_BASE_URL?.trim()
  ? import('./live/main')
  : import('./demo');

void load.catch(() => {
  const root = document.getElementById('root');
  if (!root) return;
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = 'IMS Workspace belum dapat dimuat. Muat ulang halaman untuk mencoba kembali.';
  root.replaceChildren(message);
});
