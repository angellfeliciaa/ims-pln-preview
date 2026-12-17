import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import logo from '../../dist/pln-logo.svg';
import { WorkspaceNavigation } from '../WorkspaceNavigation';
import { can } from '../lib/api';
import type { Principal } from '../lib/api';
import { Data, DataList, Panel } from './Data';
import { AuditUnitDetail, AuditUnits, ProgramDetail, Programs } from './Audit';
import { Accounts } from './Accounts';
import type { Role } from './Accounts';
import { PlanningDashboard } from './Dashboard';

type Section = 'programs' | 'units' | 'standards' | 'users' | 'roles';
type View =
  | { type: 'home' | Exclude<Section, 'programs'> }
  | { type: 'programs'; createDraft?: boolean }
  | { type: 'program'; id: string }
  | { type: 'unit'; id: string; programId?: string };

const groups: {
  id: string;
  label: string;
  icon: ReactNode;
  links: { type: Section; label: string; description: string; permission: string }[];
}[] = [
  {
    id: 'internal-audit',
    label: 'Audit Internal',
    icon: <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1M8.5 10H15m-6.5 4H15m-6.5 4H12" />
    </svg>,
    links: [
      { type: 'programs', label: 'Program Audit', description: 'Lihat rencana, jadwal, dan dokumen per program.', permission: 'PROGRAM' },
      { type: 'units', label: 'Audit Unit', description: 'Buka jadwal dan penugasan auditor per unit.', permission: 'PROGRAM' },
    ],
  },
  {
    id: 'administration',
    label: 'Administrasi',
    icon: <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="6" width="16" height="14" rx="2" />
      <path d="M9 6V4h6v2M4 12h16m-10 0v2h4v-2" />
    </svg>,
    links: [
      { type: 'standards', label: 'Master Standar', description: 'Lihat kode, nama, dan status standar audit.', permission: 'MASTER_CERT' },
      { type: 'users', label: 'Akun Pengguna', description: 'Cari akun dan periksa status pengguna.', permission: 'USER_ROLE' },
      { type: 'roles', label: 'Peran dan Hak Akses', description: 'Lihat daftar peran dan statusnya.', permission: 'CUSTOM_ROLE' },
    ],
  },
];

function sectionOf(view: View) {
  return view.type === 'program' ? 'programs' : view.type === 'unit' ? 'units' : view.type;
}

interface Standard { id: string; code: string; name: string; isActive: boolean }

const status = (active: boolean) => <span className={'badge ' + (active ? 'success' : 'neutral')}>{active ? 'Aktif' : 'Nonaktif'}</span>;

export function LiveWorkspace({ principal, logout, changePassword }: {
  principal: Principal; logout: () => void; changePassword: () => void;
}) {
  const [view, setView] = useState<View>({ type: 'home' });
  const [expanded, setExpanded] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const content = useRef<HTMLElement>(null);
  const profile = useRef<HTMLDetailsElement>(null);
  const visibleGroups = groups
    .map(group => ({ ...group, links: group.links.filter(item => can(principal, item.permission)) }))
    .filter(group => group.links.length);
  const visible = visibleGroups.flatMap(group => group.links);
  const section = sectionOf(view);
  const currentGroup = visibleGroups.find(group => group.links.some(item => item.type === section));
  const currentItem = currentGroup?.links.find(item => item.type === section);
  const allowed = section === 'home' || Boolean(currentItem);
  const title = !allowed ? 'Akses terbatas' : view.type === 'program' ? 'Detail Program Audit' :
    view.type === 'unit' ? 'Detail Audit Unit' : currentItem?.label ?? 'Dasbor';
  const showPlanningDashboard = view.type === 'home'
    && can(principal, 'DASHBOARD') && can(principal, 'PROGRAM') && can(principal, 'PROGRAM', 'write');
  const breadcrumbGroup = showPlanningDashboard ? 'IMS Workspace' : currentGroup?.label;

  function toggleGroup(id: string, open: boolean) {
    setCollapsedGroups(current => {
      if (current.includes(id) === !open) return current;
      return open ? current.filter(group => group !== id) : [...current, id];
    });
  }

  function go(next: View) {
    const group = visibleGroups.find(item => item.links.some(link => link.type === sectionOf(next)));
    if (group) toggleGroup(group.id, true);
    setView(next);
    setExpanded(false);
    content.current?.querySelector('.workspace-content')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }

  function navigate(action: string) {
    if (action === 'dashboard') {
      go({ type: 'home' });
      return;
    }
    const item = visible.find(link => link.type === action);
    if (item) go({ type: item.type });
  }

  const initials = (principal.fullName.match(/[\p{L}\p{N}]+/gu) ?? [principal.username])
    .slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
  const roleNames = [...new Set(principal.roles.map(role => role.roleName))].join(' · ') || principal.username;
  function runProfileAction(action: () => void) {
    profile.current?.removeAttribute('open');
    action();
  }

  return <>
    <a className="skip" href="#content">Lewati ke konten</a>
    <div className="shell live-shell">
      <aside className="sidebar" aria-label="Navigasi workspace">
        <div className="brand-mark"><img className="logo" src={logo} alt="PLN Indonesia Power" /></div>
        <button type="button" className="button small mobile-navigation" aria-expanded={expanded} aria-controls="navigation"
          onClick={() => setExpanded(open => !open)}>Menu</button>
        <div className="workspace"><strong>IMS Workspace</strong></div>
        <nav id="navigation" data-expanded={expanded} aria-label="Navigasi utama">
          <WorkspaceNavigation current={section === 'home' ? 'dashboard' : section} onNavigate={navigate}
            onGroupToggle={toggleGroup} sections={visibleGroups.map(group => ({
              id: group.id, label: group.label, icon: group.icon, expanded: !collapsedGroups.includes(group.id),
              links: group.links.map(item => ({ action: item.type, label: item.label })),
            }))} />
        </nav>
      </aside>
      <div className="main-shell">
        <header className="topbar live-topbar">
          <nav className="live-breadcrumb" aria-label="Posisi halaman">
            {breadcrumbGroup && <><span>{breadcrumbGroup}</span><span aria-hidden="true">/</span></>}
            <span aria-current="page">{title}</span>
          </nav>
          <details className="live-profile" ref={profile}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={event => {
              if (event.key !== 'Escape' || !event.currentTarget.open) return;
              event.preventDefault();
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }}>
            <summary>
              <span className="avatar" aria-hidden="true">{initials}</span>
              <span className="account-summary"><strong>{principal.fullName}</strong><span>{roleNames}</span></span>
            </summary>
            <div className="live-profile-actions">
              {principal.accountType === 'LOCAL' && <button type="button" onClick={() => runProfileAction(changePassword)}>Ganti kata sandi</button>}
              <button type="button" onClick={() => runProfileAction(logout)}>Keluar</button>
            </div>
          </details>
        </header>
        <main id="content" tabIndex={-1} ref={content}>
          <div className="workspace-content live-stack" key={view.type}>
            {!allowed ? <p className="note" role="alert">Akses ke halaman ini tidak tersedia.</p> :
              showPlanningDashboard ? <PlanningDashboard
                createProgram={() => go({ type: 'programs', createDraft: true })}
                showPrograms={() => go({ type: 'programs' })}
                showUnits={() => go({ type: 'units' })}
                openProgram={id => go({ type: 'program', id })}
                openUnit={id => go({ type: 'unit', id })} /> :
              view.type === 'home' ? <>
                <div className="heading"><div><h1>Dasbor</h1><p>Selamat datang, {principal.fullName}.</p></div></div>
                <section className="live-shortcuts" aria-labelledby="shortcut-title">
                  <h2 id="shortcut-title">Pintasan</h2>
                  {visible.length ? <ul>{visible.map(item => <li key={item.type}>
                    <button type="button" className="live-shortcut" aria-labelledby={'shortcut-' + item.type}
                      aria-describedby={'shortcut-desc-' + item.type} onClick={() => go({ type: item.type })}>
                      <strong id={'shortcut-' + item.type}>{item.label}</strong>
                      <span id={'shortcut-desc-' + item.type}>{item.description}</span>
                    </button>
                  </li>)}</ul> : <p className="note">Belum ada menu yang tersedia untuk akses akun ini.</p>}
                </section>
              </> : view.type === 'programs' ? <Programs key={view.createDraft ? 'draft' : 'list'} principal={principal}
                createDraft={view.createDraft} open={id => go({ type: 'program', id })} /> :
              view.type === 'program' ? <ProgramDetail key={view.id} id={view.id} principal={principal}
                back={() => go({ type: 'programs' })} openUnit={id => go({ type: 'unit', id, programId: view.id })} /> :
              view.type === 'units' ? <AuditUnits open={id => go({ type: 'unit', id })}
                openPrograms={can(principal, 'PROGRAM', 'write') ? () => go({ type: 'programs' }) : undefined} /> :
              view.type === 'unit' ? <AuditUnitDetail key={view.id} id={view.id} principal={principal}
                back={() => go(view.programId ? { type: 'program', id: view.programId } : { type: 'units' })} /> :
              view.type === 'standards' ? <>
                <h1>Master Standar</h1>
                <DataList<Standard> title="Daftar standar" path="/standards" filter={{ name: 'q', label: 'Cari kode atau standar' }}>
                  {row => <><div><h3>{row.code}</h3><p className="meta">{row.name}</p></div>{status(row.isActive)}</>}
                </DataList>
              </> : view.type === 'users' ? <Accounts principal={principal} /> : <>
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
