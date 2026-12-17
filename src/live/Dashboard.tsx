import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../lib/api';
import { auditStatusLabel } from './Audit';
import type { AuditUnit, Program } from './Audit';
import { Panel } from './Data';
import type { Page } from './Data';
import { ErrorMessage } from './ErrorMessage';
import './dashboard.css';

type RecentProgram = Pick<Program, 'id' | 'number' | 'name' | 'status'> & { createdAt: string };
type ScheduledUnit = Pick<AuditUnit, 'id' | 'unitName' | 'startDate' | 'endDate' | 'isTentative' | 'standards'>;
type UpcomingUnit = ScheduledUnit & { startDate: string };
type RequestState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; error: unknown };

const jakartaDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
const monthLabel = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', month: 'short' });
const fullDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' });
const numbers = new Intl.NumberFormat('id-ID');
const dateKey = /^\d{4}-\d{2}-\d{2}$/;

// These endpoints sort by program number or week, so take the dashboard's
// most recent and nearest dates only after reading the matching pages.
async function readPages<T extends { id: string }>(path: string, signal: AbortSignal, filters?: Record<string, string>) {
  const params = new URLSearchParams({ auditType: 'INTERNAL', pageSize: '100', ...filters });
  const rows = new Map<string, T>();
  for (let page = 1; ; page++) {
    params.set('page', String(page));
    const result = await api.get<Page<T>>(path + '?' + params, signal);
    for (const row of result.items) rows.set(row.id, row);
    if (!result.items.length || page * result.pageSize >= result.total) {
      return { items: [...rows.values()], total: result.total };
    }
  }
}

async function loadPrograms(signal: AbortSignal) {
  const { items, total } = await readPages<RecentProgram>('/programs', signal);
  const drafts = items.filter(program => program.status === 'DRAFT').length;
  const recent = items.sort((first, second) =>
    (second.createdAt || '').localeCompare(first.createdAt || '') || first.number.localeCompare(second.number)
  ).slice(0, 3);
  return { total, drafts, recent };
}

async function loadScheduledUnits(signal: AbortSignal) {
  const { items, total } = await readPages<ScheduledUnit>('/audit-units', signal, { status: 'SCHEDULED' });
  const today = jakartaDay.format(new Date());
  const upcoming = items.filter((unit): unit is UpcomingUnit =>
    !unit.isTentative && Boolean(unit.startDate && dateKey.test(unit.startDate) && unit.startDate >= today)
  ).sort((first, second) =>
    first.startDate.localeCompare(second.startDate) || first.unitName.localeCompare(second.unitName, 'id')
  ).slice(0, 3);
  return { total, upcoming };
}

function useDashboardRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<RequestState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ status: 'ready', data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ status: 'error', error });
    });
    return () => controller.abort();
  }, [load, attempt]);
  function retry() {
    setState({ status: 'loading' });
    setAttempt(current => current + 1);
  }
  return { state, retry };
}

function DashboardData<T>({ state, retry, pending, children }: {
  state: RequestState<T>; retry: () => void; pending: string; children: (data: T) => ReactNode;
}) {
  if (state.status === 'loading') return <p className="panel-body meta" role="status">{pending}</p>;
  if (state.status === 'error') return <div className="panel-body live-stack">
    <ErrorMessage error={state.error} />
    <div><button type="button" className="button small" onClick={retry}>Coba lagi</button></div>
  </div>;
  return children(state.data);
}

const metrics = [
  { key: 'total', label: 'Total program', icon: <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" /> },
  { key: 'drafts', label: 'Program draf', icon: <><path d="M7 3h8l4 4v14H5V3h2Zm8 0v5h4" /><path d="M8 12h8m-8 4h6" /></> },
  { key: 'scheduled', label: 'Audit Unit terjadwal', icon: <><rect x="3.5" y="5.5" width="17" height="15" rx="2" /><path d="M7.5 3v5m9-5v5m-13 2h17" /></> },
] as const;

function UpcomingDate({ unit }: { unit: UpcomingUnit }) {
  const start = new Date(unit.startDate + 'T00:00:00Z');
  const end = unit.endDate && dateKey.test(unit.endDate) && unit.endDate > unit.startDate
    ? new Date(unit.endDate + 'T00:00:00Z') : null;
  const sameMonth = end && unit.endDate?.slice(0, 7) === unit.startDate.slice(0, 7);
  const fullLabel = end ? fullDate.formatRange(start, end) : fullDate.format(start);
  return <time className="planner-date" dateTime={unit.startDate} aria-label={fullLabel} title={fullLabel}>
    <strong>{start.getUTCDate()}{sameMonth && '–' + end.getUTCDate()}</strong>
    <span>{monthLabel.format(start)}</span>
  </time>;
}

export function PlanningDashboard({ createProgram, showPrograms, showUnits, openProgram, openUnit }: {
  createProgram: () => void; showPrograms: () => void; showUnits: () => void;
  openProgram: (id: string) => void; openUnit: (id: string) => void;
}) {
  const programs = useDashboardRequest(loadPrograms);
  const units = useDashboardRequest(loadScheduledUnits);
  const counts = {
    total: programs.state.status === 'ready' ? programs.state.data.total : null,
    drafts: programs.state.status === 'ready' ? programs.state.data.drafts : null,
    scheduled: units.state.status === 'ready' ? units.state.data.total : null,
  };
  return <div className="live-planning-dashboard">
    <div className="planner-heading">
      <div><h1>Dasbor Audit Internal</h1><p>Pantau program dan jadwal audit dari satu tempat.</p></div>
      <button type="button" className="button primary planner-create" onClick={createProgram}>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        Buat program draf
      </button>
    </div>
    <ul className="planner-metrics" aria-label="Ringkasan audit">
      {metrics.map(metric => {
        const count = counts[metric.key];
        return <li key={metric.key}>
          <span className="planner-metric-icon"><svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{metric.icon}</svg></span>
          <div><p>{metric.label}</p><strong>{count === null ? '—' : numbers.format(count)}</strong></div>
        </li>;
      })}
    </ul>
    <div className="planner-board">
      <Panel title="Program audit terbaru" tools={<button type="button" className="planner-link" onClick={showPrograms}>Lihat semua</button>}>
        <DashboardData {...programs} pending="Memuat program audit terbaru…">{({ recent }) =>
          recent.length ? <div className="planner-panel-body">
            <table className="planner-programs">
              <thead><tr><th scope="col">Program</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
              <tbody>{recent.map(program => <tr key={program.id}>
                <th scope="row"><strong>{program.name}</strong><span>{program.number}</span></th>
                <td><span className={'badge ' + (program.status === 'ESTABLISHED' ? 'success' : 'neutral')}>
                  {auditStatusLabel(program.status)}
                </span></td>
                <td><button type="button" className="planner-open" aria-label={'Buka program ' + program.name}
                  onClick={() => openProgram(program.id)} /></td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="panel-body meta">Belum ada program Audit Internal dalam cakupan akses Anda.</p>
        }</DashboardData>
      </Panel>
      <Panel title="Jadwal audit terdekat" tools={<button type="button" className="planner-link" onClick={showUnits}>Lihat Audit Unit</button>}>
        <DashboardData {...units} pending="Memuat jadwal audit terdekat…">{({ upcoming }) =>
          upcoming.length ? <ul className="planner-upcoming planner-panel-body">
            {upcoming.map(unit => <li key={unit.id}>
              <button type="button" className="planner-upcoming-entry" onClick={() => openUnit(unit.id)}>
                <UpcomingDate unit={unit} />
                <span><strong>{unit.unitName}</strong><span>{unit.standards.map(standard => standard.code).join(', ')}</span></span>
              </button>
            </li>)}
          </ul> : <p className="panel-body meta">Belum ada jadwal Audit Internal mendatang.</p>
        }</DashboardData>
      </Panel>
    </div>
  </div>;
}
