import { useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { Panel } from './Data';
import { ErrorMessage } from './ErrorMessage';
import { EditForm } from './Planning';

type Issue = { code: string; message: string };
interface Readiness {
  ready: boolean;
  programIssues: Issue[];
  auditUnits: { id: string; unitCode: string; weekNo: number; issues: Issue[] }[];
}

export function Publish({ path, saved, openUnit }: { path: string; saved: () => void; openUnit: (id: string) => void }) {
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [checking, setChecking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const checkRunning = useRef(false);
  async function check() {
    if (checkRunning.current || confirming) return;
    checkRunning.current = true;
    setChecking(true);
    setError(null);
    setReadiness(null);
    try { setReadiness(await api.get<Readiness>(path + '/readiness')); }
    catch (failure) { setError(failure); }
    finally {
      checkRunning.current = false;
      setChecking(false);
    }
  }
  return <Panel title="Kesiapan penetapan">
    <div className="panel-body live-stack">
      <div className="actions"><button className="button small" onClick={check} disabled={checking || confirming}>
        {checking ? 'Memeriksa…' : 'Periksa kesiapan'}</button>
      </div>
      <ErrorMessage error={error} />
      {readiness?.ready && <>
        <p className="note success" role="status">Program siap ditetapkan.</p>
        {confirming ?
          <EditForm action="Konfirmasi penetapan program" close={() => setConfirming(false)} onSubmit={async () => {
            try { await api.post(path + '/publish'); }
            catch (error) {
              if (error instanceof ApiError && error.code === 'PROGRAM_NOT_READY') {
                const { programIssues, auditUnits } = error.details;
                if (Array.isArray(programIssues) && Array.isArray(auditUnits)) {
                  setReadiness({ ready: false, programIssues, auditUnits });
                  setError(error);
                  setConfirming(false);
                  return;
                }
              }
              throw error;
            }
            saved();
          }}>
            <legend>Tetapkan dan Kirim</legend>
            <p>Backend akan menetapkan program, membuat checklist dan LKPK, serta mengirim notifikasi penetapan.</p>
          </EditForm> : <div><button className="button primary" type="button" onClick={() => setConfirming(true)}>Tetapkan dan Kirim</button></div>}
      </>}
      {readiness && !readiness.ready && <>
        <p className="note warning" role="status">Program belum siap ditetapkan.</p>
        {!!readiness.programIssues.length && <ul className="write-issues">
          {readiness.programIssues.map((issue, index) => <li key={index}>{issue.message}</li>)}
        </ul>}
        {readiness.auditUnits.filter(unit => unit.issues.length).map(unit => <div className="write-issue" key={unit.id}>
          <strong>{unit.unitCode} · Minggu {unit.weekNo}</strong>
          <ul>{unit.issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>
          <button className="button small" onClick={() => openUnit(unit.id)}>Buka Audit Unit {unit.unitCode}</button>
        </div>)}
      </>}
    </div>
  </Panel>;
}
