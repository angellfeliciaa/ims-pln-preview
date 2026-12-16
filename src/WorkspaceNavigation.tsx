import type { ReactNode } from 'react';
import dashboardIcon from '../dist/pln-dashboard.svg';
import searchIcon from '../dist/pln-search.svg';
import workspaceIcon from '../dist/pln-workspace.svg';

type NavigationLink = { action: string; label: string };

export type NavigationProps = {
  current: string;
  sections: Array<{
    id: string;
    label: string;
    action?: string;
    expanded: boolean;
    links: NavigationLink[];
    icon?: ReactNode;
  }>;
  onNavigate?: (action: string) => void;
  onGroupToggle?: (id: string, expanded: boolean) => void;
};

export type WorkspaceHeaderProps = {
  name: string;
  initials: string;
  role: string;
  title: string;
  canSearch: boolean;
  canSwitchRole: boolean;
};

export function WorkspaceNavigation({ current, sections, onNavigate, onGroupToggle }: NavigationProps) {
  return (
    <>
      <button type="button" className="nav-button" data-action="dashboard"
        onClick={onNavigate && (() => onNavigate('dashboard'))}
        aria-current={current === 'dashboard' ? 'page' : undefined}>
        <img className="figma-icon" src={dashboardIcon} width="16" height="16" alt="" /> Dasbor
      </button>
      {sections.map(({ action, ...section }) => action ? (
        <button type="button" key={section.id} className="nav-button" data-action={action}
          onClick={onNavigate && (() => onNavigate(action))}
          aria-current={current === action ? 'page' : undefined}>{section.label}</button>
      ) : (
        <details key={section.id} className="nav-group" data-group={section.id}
          data-current={section.links.some(link => link.action === current)} open={section.expanded}
          onToggle={onGroupToggle && (event => onGroupToggle(section.id, event.currentTarget.open))}>
          <summary>{section.icon ? <span className="nav-group-label">{section.icon}{section.label}</span> : section.label}</summary>
          <div className="nav-children">
            {section.links.map(link => (
              <button type="button" key={link.action} className="nav-button nav-sub" data-action={link.action}
                onClick={onNavigate && (() => onNavigate(link.action))}
                aria-current={current === link.action ? 'page' : undefined}>{link.label}</button>
            ))}
          </div>
        </details>
      ))}
    </>
  );
}

export function WorkspaceHeader({ name, initials, role, title, canSearch, canSwitchRole }: WorkspaceHeaderProps) {
  const workspace = title === 'IMS Workspace';
  return (
    <>
      <div className="topbar-main">
        <div className={workspace ? 'topbar-title' : 'topbar-title module'}>
          {workspace && <><img className="figma-icon" src={workspaceIcon} width="16" height="16" alt="" />{' '}</>}
          {title}
        </div>
        {canSearch && <form className="audit-search" role="search" aria-label="Cari audit atau temuan">
          <label className="sr-only" htmlFor="search-audit">Cari nomor audit atau temuan</label>
          <img className="figma-icon" src={searchIcon} width="16" height="16" alt="" />
          <input id="search-audit" name="query" type="search" placeholder="Cari nomor audit atau temuan" required />
        </form>}
      </div>
      <div className="account">
        <span className="avatar" aria-hidden="true">{initials}</span>
        <div className="account-summary"><strong>{name}</strong><span>{role}</span></div>
        {canSwitchRole && <button type="button" className="button small" data-action="preview-role">Pilih peran</button>}
        <button type="button" className="button quiet small" data-action="logout">Keluar</button>
      </div>
    </>
  );
}
