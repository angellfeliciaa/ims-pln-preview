import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import type { Program, AuditUnit, Team } from './Audit';
import type { Page } from './Data';
import { ErrorMessage } from './ErrorMessage';

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const choices = (data: FormData, key: string) => data.getAll(key).map(String).filter(Boolean);
const invalid = (message: string) => new ApiError(400, 'VALIDATION_FAILED', message);
const idPart = (value: string) => encodeURIComponent(value);

export function Editor({ label, children, initialOpen = false }: {
  label: string; children: (close: () => void) => ReactNode; initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  return open ? children(() => setOpen(false)) :
    <div><button className="button small" type="button" onClick={() => setOpen(true)}>{label}</button></div>;
}

export function EditForm({ action, onSubmit, onBusyChange, close, children }: {
  action: string; onSubmit: (data: FormData) => Promise<void>; close: () => void; children: ReactNode;
  onBusyChange?: (busy: boolean) => void;
}) {
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget);
    saving.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    try { await onSubmit(data); }
    catch (failure) { setError(failure); }
    finally {
      saving.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return <form className="live-stack write-form" onSubmit={submit} aria-label={action} aria-busy={busy}>
    <fieldset className="write-fields" disabled={busy}>{children}</fieldset>
    <ErrorMessage error={error} />
    <div className="actions">
      <button className="button primary" type="submit" disabled={busy}>{busy ? 'Memproses…' : action}</button>
      <button className="button quiet" type="button" onClick={close} disabled={busy}>Batal</button>
    </div>
  </form>;
}

type Option = { id: string; label: string };
type CatalogRow = { id: string; code: string; name: string };
type AuditorRow = { userId: string; fullName: string; username: string };

async function catalog<T>(path: string, signal: AbortSignal, map: (row: T) => Option) {
  const all: Option[] = [];
  const params = new URLSearchParams({ pageSize: '100' });
  if (path !== '/audit-units') params.set('isActive', 'true');
  let page = 1;
  let total: number;
  do {
    params.set('page', String(page));
    const batch = await api.get<Page<T>>(path + '?' + params, signal);
    all.push(...batch.items.map(map));
    total = batch.total;
    if (!batch.items.length) break;
    page++;
  } while (all.length < total);
  return all;
}

function useCatalog(path: string) {
  const [state, setState] = useState<{ items: Option[] | null; error?: unknown }>({ items: null });
  useEffect(() => {
    const task = new AbortController();
    const pending = path === '/auditors'
      ? catalog<AuditorRow>(path, task.signal, row => ({ id: row.userId, label: row.fullName + ' · ' + row.username }))
      : path === '/audit-units'
      ? catalog<AuditUnit>(path, task.signal, row => ({
        id: row.id, label: [row.programNumber, row.unitCode, row.unitName, 'Minggu ' + row.weekNo].filter(Boolean).join(' · '),
      }))
      : catalog<CatalogRow>(path, task.signal, row => ({ id: row.id, label: row.code + ' · ' + row.name }));
    void pending.then(items => { if (!task.signal.aborted) setState({ items }); })
      .catch(error => { if (!task.signal.aborted) setState({ items: null, error }); });
    return () => task.abort();
  }, [path]);
  return state;
}

function Options({ items, previous = [] }: { items: Option[]; previous?: Option[] }) {
  const present = new Set(items.map(item => item.id));
  return [...items, ...previous.filter(item => !present.has(item.id))].map(item =>
    <option value={item.id} key={item.id}>{item.label}</option>);
}

export function CatalogSelect({ path, name, label, required, multiple, previous = [], emptyMessage }: {
  path: string; name: string; label: string; required?: boolean; multiple?: boolean; previous?: Option[]; emptyMessage?: string;
}) {
  const { items, error } = useCatalog(path);
  if (!items) return <div className="field">
    <span>{label}</span>
    {error ? <ErrorMessage error={error} /> : <span role="status" className="meta">Memuat pilihan…</span>}
  </div>;
  return <label className="field"><strong>{label}</strong>
    <input type="hidden" name={name + 'Loaded'} value="yes" />
    <select name={name} required={required} multiple={multiple}
      defaultValue={multiple ? previous.map(item => item.id) : previous[0]?.id || ''}>
      {!multiple && <option value="">{required ? 'Pilih ' + label.toLowerCase() : 'Belum dipilih'}</option>}
      <Options items={items} previous={previous} />
    </select>
    {emptyMessage && !items.length && !previous.length && <small className="meta">{emptyMessage}</small>}
    {multiple && <small className="meta">Desktop · tahan Ctrl atau ⌘ untuk memilih lebih dari satu.</small>}
  </label>;
}

export function ProgramForm({ program, close, saved }: { program?: Program; close: () => void; saved: (id: string) => void }) {
  const [type, setType] = useState(program?.auditType || 'INTERNAL');
  const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date());
  const established = program?.status === 'ESTABLISHED';
  return <EditForm action={program ? 'Simpan perubahan program' : 'Simpan Program Draf'} close={close}
    onSubmit={async data => {
      const number = text(data, 'number'), name = text(data, 'name');
      const periodStart = text(data, 'periodStart') || null, periodEnd = text(data, 'periodEnd') || null;
      if (!number || !name) throw invalid('Isi nomor dan nama program.');
      if (periodStart && periodEnd && periodStart > periodEnd) throw invalid('Tanggal akhir tidak boleh mendahului tanggal mulai.');
      const values = { number, name, periodStart, periodEnd, objectives: text(data, 'objectives') || null,
        scopeText: text(data, 'scopeText') || null, scheme: text(data, 'scheme') || null };
      if (program) {
        const revisionReason = text(data, 'revisionReason');
        if (established && !revisionReason) throw invalid('Isi alasan revisi program.');
        const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
          program[key as keyof Program] !== value));
        const scopeChanges = Object.fromEntries((['unitIds', 'standardIds'] as const).flatMap(key => {
          if (!data.has(key + 'Loaded')) return [];
          const selected = choices(data, key);
          const prior = program[key] || [];
          return selected.length !== prior.length || selected.some(value => !prior.includes(value)) ? [[key, selected]] : [];
        }));
        if (Object.keys(changes).length || Object.keys(scopeChanges).length) await api.patch('/programs/' + idPart(program.id),
          { ...changes, ...scopeChanges, ...(established ? { revisionReason } : {}) });
        saved(program.id);
        return;
      }
      const auditYear = Number(text(data, 'year'));
      const certificationBodyId = text(data, 'certificationBodyId');
      if (!Number.isInteger(auditYear) || !auditYear || (type === 'EXTERNAL' && !certificationBodyId)) {
        throw invalid('Isi tahun dan pilih lembaga sertifikasi untuk audit eksternal.');
      }
      const result = await api.post<Program>('/programs', {
        ...values, auditType: type, year: auditYear, ...(type === 'EXTERNAL' ? { certificationBodyId } : {}),
        unitIds: choices(data, 'unitIds'), standardIds: choices(data, 'standardIds'),
      });
      saved(result.id);
    }}>
    <legend>{program ? 'Ubah program audit' : 'Buat program audit'}</legend>
    <label className="field"><strong>Nomor program</strong><input name="number" required defaultValue={program?.number} /></label>
    <label className="field"><strong>Nama program</strong><input name="name" required defaultValue={program?.name} /></label>
    {!program && <>
      <label className="field"><strong>Tahun audit</strong><input name="year" type="number" required defaultValue={year} /></label>
      <label className="field"><strong>Jenis audit</strong><select value={type} onChange={event => setType(event.target.value)}>
        <option value="INTERNAL">Internal</option><option value="EXTERNAL">Eksternal</option>
      </select></label>
      {type === 'EXTERNAL' && <CatalogSelect name="certificationBodyId" path="/certification-bodies" label="Lembaga sertifikasi" required />}
    </>}
    <CatalogSelect path="/units" name="unitIds" label="Unit dalam program (opsional)" multiple
      previous={program?.unitIds?.map(id => ({ id, label: 'Unit terpilih · ' + id.slice(-8) }))} />
    <CatalogSelect path="/standards" name="standardIds" label="Standar program (opsional)" multiple
      previous={program?.standardIds?.map(id => ({ id, label: 'Standar terpilih · ' + id.slice(-8) }))} />
    <label className="field"><strong>Tanggal mulai periode</strong><input name="periodStart" type="date" defaultValue={program?.periodStart || ''} /></label>
    <label className="field"><strong>Tanggal akhir periode</strong><input name="periodEnd" type="date" defaultValue={program?.periodEnd || ''} /></label>
    <label className="field"><strong>Skema</strong><input name="scheme" defaultValue={program?.scheme || ''} /></label>
    <label className="field"><strong>Sasaran audit</strong><textarea name="objectives" defaultValue={program?.objectives || ''} /></label>
    <label className="field"><strong>Lingkup audit</strong><textarea name="scopeText" defaultValue={program?.scopeText || ''} /></label>
    {established && <label className="field"><strong>Alasan revisi</strong><textarea name="revisionReason" required /></label>}
  </EditForm>;
}

export function AuditUnitForm({ program, unit, close, saved }: {
  program?: Program; unit?: AuditUnit; close: () => void; saved: (id: string) => void;
}) {
  const [tentative, setTentative] = useState(unit?.isTentative ?? false);
  const reschedule = unit?.status === 'POSTPONED' || unit?.status === 'CANCELLED';
  const reasonRequired = reschedule || unit?.programStatus === 'ESTABLISHED' || program?.status === 'ESTABLISHED';
  const create = !unit && program;
  return <EditForm action={create ? 'Simpan Audit Unit' : 'Simpan jadwal'} close={close} onSubmit={async data => {
    const weekNo = Number(text(data, 'weekNo'));
    const startDate = tentative ? null : text(data, 'startDate') || null;
    const endDate = tentative ? null : text(data, 'endDate') || null;
    const reason = text(data, 'reason');
    if (!Number.isInteger(weekNo) || weekNo < 1 || weekNo > 52) throw invalid('Isi minggu audit antara 1 dan 52.');
    if (!tentative && !startDate) throw invalid('Isi tanggal mulai atau pilih jadwal tentatif.');
    if (startDate && endDate && startDate > endDate) throw invalid('Tanggal selesai tidak boleh mendahului tanggal mulai.');
    if (reasonRequired && !reason) throw invalid('Isi alasan perubahan.');
    const schedule = { isTentative: tentative, startDate, endDate, weekNo };
    if (create) {
      const unitId = text(data, 'unitId');
      const standardIds = choices(data, 'standardIds');
      if (!unitId || !standardIds.length) throw invalid('Pilih unit dan minimal satu standar audit.');
      const cycleTypeId = text(data, 'cycleTypeId'), remarks = text(data, 'remarks'), approvalArea = text(data, 'approvalArea');
      const made = await api.post<AuditUnit>('/programs/' + idPart(create.id) + '/audit-units', {
        unitId, standardIds, ...schedule, ...(reason ? { reason } : {}), ...(remarks ? { remarks } : {}),
        ...(cycleTypeId ? { cycleTypeId } : {}), ...(approvalArea ? { approvalArea } : {}),
      });
      saved(made.id);
    } else if (unit) {
      const path = '/audit-units/' + idPart(unit.id);
      if (reschedule) await api.post(path + '/reschedule', { ...schedule, reason });
      else {
        const remarks = text(data, 'remarks') || null;
        const changes = Object.fromEntries(Object.entries({ ...schedule, remarks }).filter(([key, value]) =>
          (unit[key as keyof AuditUnit] ?? null) !== value));
        if (Object.keys(changes).length) await api.patch(path, { ...changes, ...(reason ? { reason } : {}) });
      }
      saved(unit.id);
    }
  }}>
    <legend>{create ? 'Tambah Audit Unit' : reschedule ? 'Jadwalkan ulang Audit Unit' : 'Ubah jadwal Audit Unit'}</legend>
    {create && <>
      <CatalogSelect path="/units" name="unitId" label="Unit" required
        emptyMessage="Belum ada Unit aktif. Hubungi Admin Sistem untuk menyiapkan Master Unit sebelum menyimpan jadwal." />
      <CatalogSelect path="/standards" name="standardIds" label="Standar audit" multiple required />
      <CatalogSelect path="/cycle-types" name="cycleTypeId" label="Jenis siklus" />
      <label className="field"><strong>Cakupan persetujuan LKPK</strong><select name="approvalArea">
        <option value="">Ikuti jenis unit</option><option value="UNIT">Unit</option><option value="HO">Head Office</option>
      </select></label>
    </>}
    <label className="field"><strong>Minggu audit</strong><input name="weekNo" type="number" min={1} max={52} required defaultValue={unit?.weekNo} /></label>
    <label className="actions"><input type="checkbox" checked={tentative} onChange={event => setTentative(event.target.checked)} /> Jadwal tentatif</label>
    <label className="field" hidden={tentative}><strong>Tanggal mulai</strong>
      <input name="startDate" type="date" required={!tentative} disabled={tentative} defaultValue={unit?.startDate || ''} /></label>
    <label className="field" hidden={tentative}><strong>Tanggal selesai</strong>
      <input name="endDate" type="date" disabled={tentative} defaultValue={unit?.endDate || ''} /></label>
    {!reschedule && <label className="field"><strong>Keterangan</strong><input name="remarks" defaultValue={unit?.remarks || ''} /></label>}
    {reasonRequired && <label className="field"><strong>Alasan perubahan</strong><textarea name="reason" required /></label>}
  </EditForm>;
}

export type TeamWarning = { code: string; message: string; blocking?: boolean };
export function Warnings({ items }: { items: TeamWarning[] }) {
  if (!items.length) return null;
  return <div className="note warning" role="status"><div><strong>Peringatan penugasan</strong>
    <ul>{items.map((item, index) => <li key={index}>{item.message}</li>)}</ul></div></div>;
}

export function TeamForm({ unitId, team, close, saved }: {
  unitId: string; team: Team; close: () => void; saved: (warnings: TeamWarning[]) => void;
}) {
  const { items, error } = useCatalog('/auditors');
  const [lead, setLead] = useState(team.lead?.userId || '');
  const [members, setMembers] = useState(team.members.map(member => member.userId));
  const path = '/audit-units/' + idPart(unitId) + '/team';
  if (error) return <div className="live-stack"><ErrorMessage error={error} />
    <div><button className="button small" onClick={close}>Tutup</button></div></div>;
  if (!items) return <p role="status">Memuat auditor…</p>;
  const previous = team.members.map(member => ({ id: member.userId, label: member.fullName + ' · ' + member.username }));
  return <EditForm action="Validasi dan simpan tim" close={close} onSubmit={async data => {
    const leadUserId = text(data, 'leadUserId');
    if (!leadUserId) throw invalid('Pilih Lead Auditor.');
    const input = { leadUserId, memberUserIds: [...new Set(choices(data, 'members'))].filter(id => id !== leadUserId) };
    const checked = await api.post<{ warnings: TeamWarning[] }>(path + '/validate', input);
    const blocked = checked.warnings.filter(warning => warning.blocking || warning.code === 'SCHEDULE_CONFLICT');
    if (blocked.length) throw new ApiError(409, 'SCHEDULE_CONFLICT', 'Tim belum dapat disimpan.', blocked.map(warning => warning.message));
    const result = await api.put<{ warnings: TeamWarning[] }>(path, input);
    saved(result.warnings);
  }}>
    <legend>Penugasan tim auditor</legend>
    <label className="field"><strong>Lead Auditor</strong><select name="leadUserId" value={lead} onChange={event => setLead(event.target.value)} required>
      <option value="">Pilih Lead Auditor</option><Options items={items} previous={previous} />
    </select></label>
    <label className="field"><strong>Anggota selain Lead Auditor</strong>
      <select name="members" multiple value={members.filter(member => member !== lead)}
        onChange={event => setMembers([...Array.from(event.target.selectedOptions, option => option.value), lead].filter(Boolean))}>
        <Options items={items.filter(item => item.id !== lead)} previous={previous.filter(item => item.id !== lead)} />
      </select>
      <small className="meta">Desktop · tahan Ctrl atau ⌘ untuk memilih lebih dari satu.</small>
    </label>
  </EditForm>;
}
