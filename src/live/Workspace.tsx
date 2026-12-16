import { useRef, useState } from 'react';
import logo from '../../dist/pln-logo.svg';
import { can } from '../lib/api';
import type { Principal } from '../lib/api';
import { Data, DataList, Panel } from './Data';
import { AuditUnitDetail, AuditUnits, ProgramDetail, Programs } from './Audit';

type View =
  | { type: 'home' | 'programs' | 'units' | 'standards' | 'users' | 'roles' }
  | { type: 'program'; id: string }
  | { type: 'unit'; id: string; programId?: string };

const modules = [
  { type: 'programs', label: 'Program Audit', permission: 'PROGRAM' },
  { type: 'units', label: 'Audit Unit', permission: 'PROGRAM' },
  { type: 'standards', label: 'Master Standar', permission: 'MASTER_CERT' },
  { type: 'users', label: 'Akun Pengguna', permission: 'USER_ROLE' },
  { type: 'roles', label: 'Peran dan Hak Akses', permission: 'CUSTOM_ROLE' },
] as const;

interface Standard { id: string; code: string; name: string; isActive: boolean }
interface Account { id: string; username: string; fullName: string; positionTitle: string | null; isActive: boolean }
interface Role { id: string; code: string; name: string; description: string | null; isActive: boolean }

const status = (active: boolean) => <span className={'badge ' + (active ? 'success' : 'neutral')}>{active ? 'Aktif' : 'Nonaktif'}</span>;

export function LiveWorkspace({ principal, logout, changePassword }: {
  principal: Principal; logout: () => void; changePassword: () => void;
}) {
  const [view, setView] = useState<View>({ type: 'home' });
  const [expanded, setExpanded] = useState(false);
  const content = useRef<HTMLElement>(null);
  const visible = modules.filter(item => can(principal, item.permission));
  const section = view.type === 'program' ? 'programs' : view.type === 'unit' ? 'units' : view.type;
  const allowed = section === 'home' || visible.some(item => item.type === section);
  function go(next: View) {
    setView(next);
    setExpanded(false);
    content.current?.querySelector('.workspace-content')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }
  const items = [
    { type: 'home' as const, label: 'Dasbor' },
    ...visible,
  ];
  return <>
    <a className="skip" href="#content">Lewati ke konten</a>
    <div className="shell">
      <aside className="sidebar" aria-label="Navigasi workspace">
        <div className="brand-mark"><img className="logo" src={logo} alt="PLN Indonesia Power" /></div>
        <button type="button" className="button small mobile-navigation" aria-expanded={expanded} aria-controls="navigation"
          onClick={() => setExpanded(open => !open)}>Menu</button>
        <div className="workspace"><strong>IMS Workspace</strong></div>
        <nav id="navigation" data-expanded={expanded} aria-label="Menu audit">
          {items.map(item => <button className="nav-button" key={item.type} aria-current={section === item.type ? 'page' : undefined}
            onClick={() => go({ type: item.type })}>{item.label}</button>)}
        </nav>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-main"><span className="topbar-title">IMS Workspace</span></div>
          <div className="account live-account">
            <div className="account-summary"><strong>{principal.fullName}</strong>
              <span>{[...new Set(principal.roles.map(role => role.roleName))].join(' · ') || principal.username}</span></div>
            {principal.accountType === 'LOCAL' && <button className="button small" onClick={changePassword}>Ganti kata sandi</button>}
            <button className="button quiet small" onClick={logout}>Keluar</button>
          </div>
        </header>
        <main id="content" tabIndex={-1} ref={content}>
          <div className="workspace-content live-stack" key={view.type}>
            {!allowed ? <p className="note" role="alert">Akses ke halaman ini tidak tersedia.</p> :
              view.type === 'home' ? <>
                <div className="heading"><div><h1>Dasbor</h1><p>Selamat datang, {principal.fullName}.</p></div></div>
                <Panel title="Menu sesuai akses">
                  {visible.length ? <div className="panel-body actions">{visible.map(item =>
                    <button key={item.type} className="button" onClick={() => go({ type: item.type })}>{item.label}</button>)}</div> :
                    <p className="panel-body meta">Belum ada menu yang tersedia untuk akses akun ini.</p>}
                </Panel>
              </> : view.type === 'programs' ? <Programs principal={principal} open={id => go({ type: 'program', id })} /> :
              view.type === 'program' ? <ProgramDetail key={view.id} id={view.id} principal={principal}
                back={() => go({ type: 'programs' })} openUnit={id => go({ type: 'unit', id, programId: view.id })} /> :
              view.type === 'units' ? <AuditUnits open={id => go({ type: 'unit', id })} /> :
              view.type === 'unit' ? <AuditUnitDetail key={view.id} id={view.id} principal={principal}
                back={() => go(view.programId ? { type: 'program', id: view.programId } : { type: 'units' })} /> :
              view.type === 'standards' ? <>
                <h1>Master Standar</h1>
                <DataList<Standard> title="Daftar standar" path="/standards" filter={{ name: 'q', label: 'Cari kode atau standar' }}>
                  {row => <><div><h3>{row.code}</h3><p className="meta">{row.name}</p></div>{status(row.isActive)}</>}
                </DataList>
              </> : view.type === 'users' ? <>
                <h1>Akun Pengguna</h1>
                <DataList<Account> title="Daftar akun" path="/users" filter={{ name: 'q', label: 'Cari nama atau username' }}>
                  {row => <><div><h3>{row.fullName}</h3><p className="meta">{[row.username, row.positionTitle].filter(Boolean).join(' · ')}</p></div>{status(row.isActive)}</>}
                </DataList>
              </> : <>
                <h1>Peran dan Hak Akses</h1>
                <Panel title="Daftar peran"><Data<Role[]> path="/roles">{roles => roles.length ? roles.map(row =>
                  <article className="dash-item" key={row.id}>
                    <div><h3>{row.name}</h3><p className="meta">{[row.code, row.description].filter(Boolean).join(' · ')}</p></div>
                    {status(row.isActive)}
                  </article>) : <p className="panel-body meta">Belum ada peran yang tersedia.</p>}</Data></Panel>
              </>}
          </div>
        </main>
      </div>
    </div>
  </>;
}
