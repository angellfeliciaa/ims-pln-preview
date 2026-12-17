import { useEffect, useRef, useState } from 'react';
import { api, ApiError, can } from '../lib/api';
import type { Principal } from '../lib/api';
import { Data, DataList, Panel } from './Data';
import { ErrorMessage } from './ErrorMessage';
import { AuditUnitForm, EditForm, Editor, ProgramForm, TeamForm, Warnings } from './Planning';
import type { TeamWarning } from './Planning';
import { Publish } from './Publish';

export interface Program {
  id: string; number: string; name: string; auditType: string; year: number;
  periodStart: string | null; periodEnd: string | null; status: string; versionNo: number;
  objectives: string | null; scopeText: string | null; scheme: string | null;
  unitIds?: string[]; standardIds?: string[];
}
export interface AuditUnit {
  id: string; programId: string; programNumber: string; unitName: string; unitCode: string; year: number;
  startDate: string | null; endDate: string | null; weekNo: number; isTentative: boolean; status: string;
  programStatus: string; remarks: string | null;
  standards: { id: string; code: string }[];
  leadAuditor: { userId: string; fullName: string } | null;
}
interface Member { memberId: string; userId: string; fullName: string; username: string; teamRole: string }
export interface Team { lead: Member | null; members: Member[] }
interface Plan {
  id: string; planNumber: string | null; versionNo: number; renderedFileId: string | null;
  header: { scope: string | null; objectives: string | null };
  agenda: { id: string; date: string | null; startTime: string | null; endTime: string | null; activity: string }[];
}
interface Letter {
  id: string; letterType: string; label: string; amsNumber: string | null; content: { subject?: string }; renderedFileId: string | null;
}
interface Job { status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED'; error: string | null }

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });
function dateLabel(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : value;
}
function schedule(unit: AuditUnit) {
  if (unit.isTentative) return 'Tentatif · Minggu ' + unit.weekNo + ', ' + unit.year;
  const start = dateLabel(unit.startDate);
  return unit.endDate && unit.endDate !== unit.startDate ? start + ' – ' + dateLabel(unit.endDate) : start;
}
const statuses: Record<string, string> = {
  DRAFT: 'Draf', ESTABLISHED: 'Ditetapkan', SCHEDULED: 'Terjadwal', IN_PROGRESS: 'Berlangsung',
  LKPK_FINALIZATION: 'Finalisasi LKPK', NEEDS_REVISION: 'Perlu revisi', FOLLOW_UP: 'Tindak lanjut',
  CANCELLED: 'Dibatalkan', POSTPONED: 'Ditunda', CLOSED: 'Selesai',
};
export const auditStatusLabel = (status: string) => statuses[status] || status;
const badge = (status: string) => <span className="badge">{auditStatusLabel(status)}</span>;
const resource = (id: string) => encodeURIComponent(id);

export function Programs({ open, principal, createDraft }: { open: (id: string) => void; principal: Principal; createDraft?: boolean }) {
  return <>
    <h1>Program Audit</h1>
    {can(principal, 'PROGRAM', 'write') && <Editor label="Buat Program Draf" initialOpen={createDraft}>
      {close => <Panel title="Perencanaan program"><div className="panel-body"><ProgramForm close={close} saved={open} /></div></Panel>}
    </Editor>}
    <DataList<Program> title="Daftar program" path="/programs" filter={{ name: 'q', label: 'Cari nomor atau nama program' }}>
      {row => <>
        <div><h3>{row.name}</h3><p className="meta">{row.number} · {row.year} · {row.auditType === 'EXTERNAL' ? 'Eksternal' : 'Internal'}</p></div>
        <div className="actions">{badge(row.status)}<button className="button small" onClick={() => open(row.id)}>Buka program</button></div>
      </>}
    </DataList>
  </>;
}

export function AuditUnits({ open, program, openPrograms }: {
  open: (id: string) => void; program?: string; openPrograms?: () => void;
}) {
  return <>
    {!program && <h1>Audit Unit</h1>}
    <DataList<AuditUnit> title="Daftar Audit Unit" path={program ? '/programs/' + resource(program) + '/audit-units' : '/audit-units'}
      filter={program ? undefined : { name: 'year', label: 'Tahun audit' }}
      empty={<div className="panel-body live-stack">
        <p className="meta">{program ? 'Belum ada Audit Unit di program ini.' : 'Belum ada Audit Unit dalam cakupan akses Anda.'}</p>
        {openPrograms && <>
          <p className="meta">Tambahkan Audit Unit dan jadwal dari halaman detail program.</p>
          <div><button type="button" className="button small" onClick={openPrograms}>Buka Program Audit</button></div>
        </>}
      </div>}>
      {row => <>
        <div><h3>{row.unitName}</h3><p className="meta">{row.unitCode} · {row.programNumber} · {schedule(row)}</p></div>
        <div className="actions">{badge(row.status)}<button className="button small" onClick={() => open(row.id)}>Buka Audit Unit</button></div>
      </>}
    </DataList>
  </>;
}

export function AuditUnitDetail({ id, back, principal }: { id: string; back: () => void; principal: Principal }) {
  const path = '/audit-units/' + resource(id);
  const write = can(principal, 'PROGRAM', 'write');
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [warnings, setWarnings] = useState<TeamWarning[]>([]);
  function updated(message: string) {
    setNotice(message);
    setRevision(value => value + 1);
  }
  return <>
    <div className="heading"><h1>Audit Unit</h1><button className="button small" onClick={back}>Kembali</button></div>
    {notice && <p className="note success" role="status">{notice}</p>}
    <Panel title="Informasi Audit Unit"><Data<AuditUnit> path={path} revision={revision}>{unit => <div className="panel-body live-stack">
      <div className="actions"><h3>{unit.unitName}</h3>{badge(unit.status)}</div>
      <p>{unit.unitCode} · {unit.programNumber} · {schedule(unit)}</p>
      <p>Standar {unit.standards.map(item => item.code).join(', ') || 'belum ditetapkan'}.</p>
      <p>Lead Auditor {unit.leadAuditor?.fullName || 'belum ditetapkan'}.</p>
      {write && ['SCHEDULED', 'POSTPONED', 'CANCELLED'].includes(unit.status) &&
        <Editor label={unit.status === 'SCHEDULED' ? 'Ubah jadwal' : 'Jadwalkan ulang'}>
          {close => <AuditUnitForm unit={unit} close={close} saved={() => updated('Jadwal Audit Unit tersimpan.')} />}
        </Editor>}
    </div>}</Data></Panel>
    <Panel title="Tim Auditor"><Data<Team> path={path + '/team'} revision={revision}>{team => <>
      {team.members.length ? team.members.map(member =>
      <article className="dash-item" key={member.memberId}><div><h3>{member.fullName}</h3><p className="meta">{member.username}</p></div>
        <span className="badge">{member.teamRole === 'LEAD' ? 'Lead Auditor' : 'Anggota'}</span></article>) :
      <p className="panel-body meta">Belum ada auditor yang ditugaskan.</p>}
      {(warnings.length > 0 || write) && <div className="panel-body live-stack">
        <Warnings items={warnings} />
        {write && <Editor label="Atur tim auditor">{close => <TeamForm unitId={id} team={team} close={close} saved={items => {
          setWarnings(items);
          updated('Tim auditor tersimpan.');
        }} />}</Editor>}
      </div>}
    </>}</Data></Panel>
  </>;
}

function PdfActions({ path, ready, write, filename }: { path: string; ready: boolean; write: boolean; filename: string }) {
  const [available, setAvailable] = useState(ready);
  const [operation, setOperation] = useState<'render' | 'download' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  async function render() {
    if (operation || !write) return;
    const controller = new AbortController();
    job.current = controller;
    setError(null);
    setOperation('render');
    try {
      const result = await api.post<{ jobId: string }>(path + '/render', { format: 'PDF' }, controller.signal);
      const stopAt = Date.now() + 120_000;
      while (!controller.signal.aborted && Date.now() < stopAt) {
        const progress = await api.get<Job>('/jobs/' + resource(result.jobId), controller.signal);
        if (progress.status === 'FAILED') throw new ApiError(409, 'RENDER_FAILED', progress.error || 'PDF gagal dibuat.');
        if (progress.status === 'DONE') {
          setAvailable(true);
          return;
        }
        await new Promise(resolve => window.setTimeout(resolve, 2500));
      }
      if (!controller.signal.aborted) throw new ApiError(408, 'RENDER_PENDING', 'Pembuatan PDF belum selesai. Muat ulang detail beberapa saat lagi.');
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setOperation(null);
    }
  }
  async function download() {
    if (operation) return;
    setError(null);
    setOperation('download');
    try { await api.download(path + '/download', filename); }
    catch (failure) {
      if (failure instanceof ApiError && failure.code === 'NOT_RENDERED') setAvailable(false);
      setError(failure);
    } finally { setOperation(null); }
  }
  return <div className="live-stack">
    <div className="actions">
      {available && <button className="button small" disabled={Boolean(operation)} onClick={download}>
        {operation === 'download' ? 'Mengunduh…' : 'Unduh PDF'}</button>}
      {write && <button className="button small" disabled={Boolean(operation)} onClick={render}>
        {operation === 'render' ? 'Membuat PDF…' : available ? 'Render ulang PDF' : 'Buat PDF'}</button>}
      {!available && !write && <p className="meta">PDF belum tersedia.</p>}
    </div>
    <ErrorMessage error={error} />
  </div>;
}

export function ProgramDetail({ id, principal, back, openUnit }: {
  id: string; principal: Principal; back: () => void; openUnit: (id: string) => void;
}) {
  const path = '/programs/' + resource(id);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const write = can(principal, 'PROGRAM', 'write');
  function updated(message: string) {
    setNotice(message);
    setRevision(value => value + 1);
  }
  const planWrite = can(principal, 'AUDIT_PLAN', 'write');
  const letterWrite = can(principal, 'LETTERS', 'write');
  return <>
    <div className="heading"><h1>Detail Program Audit</h1><button className="button small" onClick={back}>Kembali ke daftar</button></div>
    {notice && <p className="note success" role="status">{notice}</p>}
    <Data<Program> path={path} revision={revision}>{program => <>
      <Panel title="Informasi program"><div className="panel-body live-stack">
        <div className="actions"><h3>{program.name}</h3>{badge(program.status)}</div>
        <p>{program.number} · Versi {program.versionNo} · {dateLabel(program.periodStart)} – {dateLabel(program.periodEnd)}</p>
        {program.objectives && <p>Sasaran · {program.objectives}</p>}
        {program.scopeText && <p>Lingkup · {program.scopeText}</p>}
        {write && <Editor label="Ubah program">{close => <ProgramForm program={program} close={close}
          saved={() => updated('Program audit tersimpan.')} />}</Editor>}
      </div></Panel>
      {program.status === 'DRAFT' && can(principal, 'PUBLISH', 'write') && <Publish path={path}
        saved={() => updated('Program berhasil ditetapkan dan dikirim.')} openUnit={openUnit} />}
      {write && <Editor label="Tambah Audit Unit">
        {close => <Panel title="Jadwal Audit Unit"><div className="panel-body"><AuditUnitForm program={program}
          close={close} saved={openUnit} /></div></Panel>}
      </Editor>}
      <AuditUnits program={id} open={openUnit} />
      {can(principal, 'AUDIT_PLAN') && <Panel title="Audit Plan">
      <Data<Plan | null> path={path + '/audit-plan'} missing={<PreparePlan path={path} write={planWrite}
        updated={updated} />}>{plan => plan ?
        <div className="panel-body live-stack">
          <h3>{plan.planNumber || 'Audit Plan'} · Versi {plan.versionNo}</h3>
          {plan.header.scope && <p>Lingkup · {plan.header.scope}</p>}
          {!!plan.agenda.length && <ul className="plain-list">{plan.agenda.map(item =>
            <li key={item.id}><strong>{dateLabel(item.date)} {item.startTime} {item.endTime && '– ' + item.endTime}</strong><span>{item.activity}</span></li>)}</ul>}
          <PdfActions path={'/audit-plan/' + resource(plan.id)} filename="Audit-Plan.pdf"
            ready={Boolean(plan.renderedFileId)} write={planWrite} />
          {planWrite && <Editor label={program.status === 'DRAFT' ? 'Ubah Audit Plan' : 'Buat revisi Audit Plan'}>
            {close => <PlanChanges plan={plan} path={path} draft={program.status === 'DRAFT'} close={close} updated={updated} />}
          </Editor>}
        </div> : <PreparePlan path={path} write={planWrite} updated={updated} />}</Data>
    </Panel>}
    {can(principal, 'LETTERS') && <Panel title="Surat program"><Data<Letter[]> path={path + '/letters'}>
      {letters => <>
        {letters.length ? letters.map(letter => <article className="dash-item" key={letter.id}>
        <div className="live-stack"><div><h3>{letter.label}</h3><p className="meta">{[letter.amsNumber || 'Nomor AMS belum diisi', letter.content?.subject].filter(Boolean).join(' · ')}</p></div>
          {letterWrite && <Editor label={'Isi nomor AMS · ' + letter.label}>{close =>
            <EditForm action="Simpan nomor AMS" close={close} onSubmit={async data => {
              const amsNumber = String(data.get('amsNumber') || '').trim();
              if (!amsNumber) throw new ApiError(400, 'VALIDATION_FAILED', 'Isi nomor surat dari AMS.');
              const refreshAttachment = data.has('refreshAttachment');
              if (amsNumber !== letter.amsNumber || refreshAttachment) await api.patch('/letters/' + resource(letter.id), {
                ...(amsNumber !== letter.amsNumber ? { amsNumber } : {}), ...(refreshAttachment ? { refreshAttachment } : {}),
              });
              updated('Nomor surat AMS tersimpan.');
            }}>
              <legend>{letter.label}</legend>
              <label className="field"><strong>Nomor AMS</strong><input name="amsNumber" required defaultValue={letter.amsNumber || ''} /></label>
              <label className="actions"><input type="checkbox" name="refreshAttachment" /> Perbarui lampiran dengan tim dan jadwal terkini</label>
            </EditForm>}
          </Editor>}
        </div>
        <PdfActions path={'/letters/' + resource(letter.id)} filename="Surat-Audit.pdf" ready={Boolean(letter.renderedFileId)}
          write={letterWrite} />
      </article>) : <p className="panel-body meta">Belum ada surat untuk program ini.</p>}
      {letterWrite && <LetterSetup path={path} letters={letters} updated={updated} />}
      </>}
    </Data></Panel>}
    </>}</Data>
  </>;
}

function PreparePlan({ path, write, updated }: { path: string; write: boolean; updated: (message: string) => void }) {
  return <div className="panel-body live-stack">
    <p className="meta">Audit Plan belum tersedia untuk program ini.</p>
    {write && <Editor label="Buat Audit Plan">{close =>
      <EditForm action="Generate Audit Plan" close={close} onSubmit={async data => {
        const planNumber = String(data.get('planNumber') || '').trim();
        await api.post(path + '/audit-plan/generate', planNumber ? { planNumber } : {});
        updated('Audit Plan berhasil dibuat.');
      }}>
        <legend>Buat Audit Plan</legend>
        <label className="field"><strong>Nomor Audit Plan (opsional)</strong><input name="planNumber" /></label>
        <p className="meta">Template aktif dan agenda bawaan akan dipakai.</p>
      </EditForm>}</Editor>}
  </div>;
}

function PlanChanges({ plan, path, draft, close, updated }: {
  plan: Plan; path: string; draft: boolean; close: () => void; updated: (message: string) => void;
}) {
  return <EditForm action={draft ? 'Simpan Audit Plan' : 'Simpan revisi Audit Plan'} close={close}
    onSubmit={async data => {
      const planNumber = String(data.get('planNumber') || '').trim() || null;
      const scope = String(data.get('scope') || '').trim() || null;
      const objectives = String(data.get('objectives') || '').trim() || null;
      const revisionNote = String(data.get('revisionNote') || '').trim();
      const header = { ...(scope !== plan.header.scope ? { scope } : {}), ...(objectives !== plan.header.objectives ? { objectives } : {}) };
      const changes = { ...(planNumber !== plan.planNumber ? { planNumber } : {}),
        ...(Object.keys(header).length ? { header } : {}), ...(data.has('refreshSnapshot') ? { refreshSnapshot: true } : {}) };
      if (draft) {
        if (Object.keys(changes).length) await api.patch(path + '/audit-plan', changes);
      } else {
        if (!revisionNote) throw new ApiError(400, 'VALIDATION_FAILED', 'Isi catatan revisi.');
        await api.post(path + '/audit-plan/revisions', { ...changes, revisionNote });
      }
      updated(draft ? 'Audit Plan tersimpan.' : 'Revisi Audit Plan tersimpan.');
    }}>
    <legend>{draft ? 'Ubah header Audit Plan' : 'Buat revisi header Audit Plan'}</legend>
    <label className="field"><strong>Nomor Audit Plan</strong><input name="planNumber" defaultValue={plan.planNumber || ''} /></label>
    <label className="field"><strong>Lingkup</strong><textarea name="scope" defaultValue={plan.header.scope || ''} /></label>
    <label className="field"><strong>Sasaran</strong><textarea name="objectives" defaultValue={plan.header.objectives || ''} /></label>
    <label className="actions"><input type="checkbox" name="refreshSnapshot" /> Perbarui salinan program, Audit Unit, dan tim</label>
    {!draft && <label className="field"><strong>Catatan revisi</strong><textarea name="revisionNote" required /></label>}
  </EditForm>;
}

function LetterSetup({ path, letters, updated }: { path: string; letters: Letter[]; updated: (message: string) => void }) {
  const types = [['NOTIFICATION', 'Surat Pemberitahuan'], ['ASSIGNMENT', 'Surat Tugas']].filter(([type]) => !letters.some(letter => letter.letterType === type));
  if (!types.length) return null;
  return <div className="panel-body"><Editor label="Buat surat">
    {close => <EditForm action="Generate surat" close={close} onSubmit={async data => {
      const letterType = String(data.get('letterType') || '');
      const amsNumber = String(data.get('amsNumber') || '').trim();
      if (!types.some(([type]) => type === letterType)) throw new ApiError(400, 'VALIDATION_FAILED', 'Pilih jenis surat yang tersedia.');
      await api.post(path + '/letters', { letterType, ...(amsNumber ? { amsNumber } : {}) });
      updated('Surat program berhasil dibuat.');
    }}>
      <legend>Buat surat program</legend>
      <label className="field"><strong>Jenis surat</strong><select name="letterType" defaultValue="" required>
        <option value="">Pilih jenis surat</option>{types.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
      </select></label>
      <label className="field"><strong>Nomor AMS (bisa diisi nanti)</strong><input name="amsNumber" /></label>
    </EditForm>}
  </Editor></div>;
}
