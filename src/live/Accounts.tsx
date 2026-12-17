import { useEffect, useRef, useState } from 'react';
import { api, ApiError, can } from '../lib/api';
import type { Principal } from '../lib/api';
import { Data, DataList } from './Data';
import { CatalogSelect, EditForm } from './Planning';

type Scope = 'GLOBAL' | 'UNIT' | 'AUDIT_UNIT';
type Account = {
  id: string; username: string; fullName: string; positionTitle: string | null;
  userKind: 'INTERNAL' | 'EXTERNAL'; isActive: boolean;
};
export type Role = { id: string; code: string; name: string; description: string | null; scope: Scope; isActive: boolean };
type Assignment = { id: string; roleName: string; roleIsActive: boolean; scope: Scope; unitId: string | null; auditUnitId: string | null };
type CreatedAccount = { user: Account; temporaryPassword: string };
type AccountEditor = { type: 'create' } | { type: 'roles'; account: Account; temporaryPassword?: string };

const scopes: Record<Scope, string> = { GLOBAL: 'Global', UNIT: 'Unit', AUDIT_UNIT: 'Audit Unit' };
const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const invalid = (message: string) => new ApiError(400, 'VALIDATION_FAILED', message);
const uuid = '[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}';

export function Accounts({ principal }: { principal: Principal }) {
  const [editor, setEditor] = useState<AccountEditor | null>(null);
  const [revision, setRevision] = useState(0);
  const write = can(principal, 'USER_ROLE', 'write');
  const assign = write && can(principal, 'CUSTOM_ROLE');
  return <>
    <div className="heading">
      <h1>Akun Pengguna</h1>
      {write && <button type="button" className="button primary" onClick={() => setEditor({ type: 'create' })}>Tambah akun</button>}
    </div>
    <DataList<Account> title="Daftar akun" path="/users" revision={revision}
      filter={{ name: 'q', label: 'Cari nama atau username' }}>
      {account => <>
        <div><h3>{account.fullName}</h3><p className="meta">{[account.username, account.positionTitle].filter(Boolean).join(' · ')}</p></div>
        <div className="actions account-row-actions">
          <span className={'badge ' + (account.isActive ? 'success' : 'neutral')}>{account.isActive ? 'Aktif' : 'Nonaktif'}</span>
          {assign && <button type="button" className="button small" aria-label={'Tetapkan peran untuk ' + account.fullName}
            onClick={() => setEditor({ type: 'roles', account })}>Tetapkan peran</button>}
        </div>
      </>}
    </DataList>
    {editor && write && <AccountDialog editor={editor} mayAssign={assign} mayListAuditUnits={can(principal, 'PROGRAM')}
      close={() => setEditor(null)} created={result => {
        setRevision(current => current + 1);
        setEditor({ type: 'roles', account: result.user, temporaryPassword: result.temporaryPassword });
      }} />}
  </>;
}

function AccountDialog({ editor, close, created, mayAssign, mayListAuditUnits }: {
  editor: AccountEditor; close: () => void; created: (result: CreatedAccount) => void;
  mayAssign: boolean; mayListAuditUnits: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => { heading.current?.focus(); }, [editor.type]);

  const label = editor.type === 'create' ? 'Tambah akun' : editor.temporaryPassword ? 'Akun berhasil dibuat' : 'Tetapkan peran';
  return <dialog ref={dialog} className="account-dialog" aria-labelledby="account-dialog-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <div className="account-dialog-head">
      <h2 ref={heading} id="account-dialog-title" tabIndex={-1}>{label}</h2>
      <button type="button" className="button small" onClick={close} disabled={busy}>Tutup</button>
    </div>
    <div className="account-dialog-body live-stack">
      {editor.type === 'create' ? <CreateAccount close={close} created={created} onBusyChange={setBusy} /> : <>
        <p className="meta"><strong>{editor.account.fullName}</strong> · {editor.account.username}</p>
        {editor.temporaryPassword && <TemporaryPassword password={editor.temporaryPassword} />}
        {mayAssign ? <AccountRoles account={editor.account} mayListAuditUnits={mayListAuditUnits} close={close}
          onBusyChange={setBusy} /> : <p className="note">Penetapan peran di halaman ini memerlukan akses ke katalog peran.</p>}
      </>}
    </div>
  </dialog>;
}

function CreateAccount({ close, created, onBusyChange }: {
  close: () => void; created: (result: CreatedAccount) => void; onBusyChange: (busy: boolean) => void;
}) {
  const [userKind, setUserKind] = useState<Account['userKind']>('INTERNAL');
  return <EditForm action="Simpan akun" close={close} onBusyChange={onBusyChange} onSubmit={async data => {
    const username = value(data, 'username'), fullName = value(data, 'fullName'), email = value(data, 'email');
    const certificationBodyId = value(data, 'certificationBodyId');
    if (!username || !fullName) throw invalid('Isi username dan nama lengkap.');
    if (userKind === 'EXTERNAL' && !certificationBodyId) throw invalid('Pilih lembaga sertifikasi.');
    const result = await api.post<CreatedAccount>('/users', {
      username, fullName, userKind, ...(email ? { email } : {}),
      ...(userKind === 'EXTERNAL' ? { certificationBodyId } : {}),
    });
    created(result);
  }}>
    <label className="field"><strong>Jenis akun</strong><select value={userKind}
      onChange={event => setUserKind(event.target.value === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL')}>
      <option value="INTERNAL">Internal</option><option value="EXTERNAL">Eksternal</option>
    </select></label>
    <div className="field"><label htmlFor="new-user-username">Username</label>
      <input id="new-user-username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={150}
        pattern={'[A-Za-z0-9._\\-]+'} aria-describedby="new-user-username-help" />
      <small className="meta" id="new-user-username-help">Gunakan huruf, angka, titik, garis bawah, atau tanda minus.</small>
    </div>
    <label className="field"><strong>Nama lengkap</strong><input name="fullName" maxLength={200} required /></label>
    <label className="field"><strong>Email (opsional)</strong><input name="email" type="email" maxLength={320} /></label>
    {userKind === 'EXTERNAL' &&
      <CatalogSelect name="certificationBodyId" path="/certification-bodies" label="Lembaga sertifikasi" required />}
  </EditForm>;
}

function TemporaryPassword({ password }: { password: string }) {
  const [visible, setVisible] = useState(false);
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setFeedback('Kata sandi sementara disalin.');
    } catch {
      setFeedback('Tampilkan kata sandi untuk menyalinnya secara manual.');
    }
  }
  return <section className="account-receipt live-stack" aria-labelledby="temp-password-heading">
    <h3 id="temp-password-heading">Kata sandi sementara</h3>
    <p className="meta">Simpan sekarang. Pengguna akan diminta menggantinya saat login pertama.</p>
    <input aria-labelledby="temp-password-heading" type={visible ? 'text' : 'password'} value={password}
      readOnly autoComplete="off" spellCheck={false} />
    <div className="actions">
      <button type="button" className="button small" onClick={() => setVisible(current => !current)}>
        {visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
      </button>
      <button type="button" className="button small" onClick={() => void copy()}>Salin kata sandi</button>
    </div>
    {feedback && <p role="status" className="meta">{feedback}</p>}
  </section>;
}

function AccountRoles({ account, mayListAuditUnits, close, onBusyChange }: {
  account: Account; mayListAuditUnits: boolean; close: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const path = '/users/' + encodeURIComponent(account.id) + '/roles';
  const [revision, setRevision] = useState(0);
  const [confirmation, setConfirmation] = useState('');
  return <section className="live-stack" aria-labelledby="account-roles-heading">
    <h3 id="account-roles-heading">Peran yang ditetapkan</h3>
    {confirmation && <p className="note success" role="status">{confirmation}</p>}
    <Data<Assignment[]> path={path} revision={revision}>{assigned => assigned.length ? (
      <ul className="account-role-list">{assigned.map(item => <li key={item.id}>
        <strong>{item.roleName}</strong>
        <span className="meta">{[scopes[item.scope], item.unitId ?? item.auditUnitId, !item.roleIsActive && 'Peran nonaktif']
          .filter(Boolean).join(' · ')}</span>
      </li>)}</ul>
    ) : <p className="meta">Belum ada peran untuk akun ini.</p>}</Data>
    <Data<Role[]> path="/roles">{roles => {
      const available = roles.filter(role => role.isActive && (account.userKind === 'EXTERNAL' || role.code !== 'EXT_AUDITOR'));
      return available.length ?
        <AssignRoleForm roles={available} path={path} mayListAuditUnits={mayListAuditUnits} close={close}
          onBusyChange={busy => {
            onBusyChange(busy);
            if (busy) setConfirmation('');
          }} saved={role => {
            setRevision(current => current + 1);
            setConfirmation('Peran ' + role.roleName + ' berhasil ditetapkan.');
          }} /> : <p className="note">Belum ada peran aktif yang tersedia untuk akun ini.</p>;
    }}</Data>
  </section>;
}

function AssignRoleForm({ roles, path, mayListAuditUnits, close, onBusyChange, saved }: {
  roles: Role[]; path: string; mayListAuditUnits: boolean; close: () => void; onBusyChange: (busy: boolean) => void;
  saved: (role: Assignment) => void;
}) {
  const [roleCode, setRoleCode] = useState('');
  const role = roles.find(item => item.code === roleCode);
  return <EditForm action="Simpan peran" close={close} onBusyChange={onBusyChange} onSubmit={async data => {
    if (!role) throw invalid('Pilih peran yang akan ditetapkan.');
    const context = role.scope === 'UNIT' ? 'unitId' : role.scope === 'AUDIT_UNIT' ? 'auditUnitId' : null;
    const id = context ? value(data, context) : '';
    if (context && !id) throw invalid('Isi konteks ' + scopes[role.scope] + ' untuk peran ini.');
    const assigned = await api.post<Assignment>(path, { roleCode: role.code, ...(context ? { [context]: id } : {}) });
    setRoleCode('');
    saved(assigned);
  }}>
    <legend>Tetapkan peran</legend>
    <label className="field"><strong>Peran</strong>
      <select value={roleCode} onChange={event => setRoleCode(event.target.value)} required>
        <option value="">Pilih peran</option>
        {roles.map(item => <option key={item.id} value={item.code}>{item.name} · {item.code}</option>)}
      </select>
    </label>
    {role?.scope === 'UNIT' && <CatalogSelect name="unitId" path="/units" label="Unit" required />}
    {role?.scope === 'AUDIT_UNIT' && <>
      {mayListAuditUnits ? <CatalogSelect name="auditUnitId" path="/audit-units" label="Audit Unit" required /> :
        <div className="field"><label htmlFor="account-audit-unit-id">ID Audit Unit</label>
          <input id="account-audit-unit-id" name="auditUnitId" pattern={uuid} maxLength={36}
            aria-describedby="account-audit-unit-help" required autoComplete="off" />
          <small className="meta" id="account-audit-unit-help">Gunakan UUID Audit Unit dari pengelola audit.</small>
        </div>}
      <p className="meta">Peran auditor biasanya ditetapkan lewat penyusunan tim audit.</p>
    </>}
  </EditForm>;
}
