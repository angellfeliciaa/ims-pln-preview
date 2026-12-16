import { ApiError } from '../lib/api';

const indonesiaTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta',
});

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  const apiError = error instanceof ApiError ? error : null;
  const locked = apiError?.lockedUntil ? new Date(apiError.lockedUntil) : null;
  const conflicts = apiError?.code === 'SCHEDULE_CONFLICT' && Array.isArray(apiError.details.conflicts)
    ? apiError.details.conflicts.map((conflict: unknown) => {
      if (!conflict || typeof conflict !== 'object') return '';
      const row = conflict as Record<string, unknown>;
      return [row.fullName, row.unitCode, row.startDate, row.endDate].filter(value => typeof value === 'string').join(' · ');
    }).filter(Boolean) : [];
  return (
    <div className="signin-error" role="alert">
      <p>{apiError?.message || 'Terjadi gangguan. Silakan coba lagi.'}</p>
      {locked && Number.isFinite(locked.getTime()) && <p>Terkunci sampai {indonesiaTime.format(locked)} WIB.</p>}
      {!!apiError?.fields.length && <ul>{apiError.fields.map((field, index) => <li key={index}>{field}</li>)}</ul>}
      {!!conflicts.length && <ul>{conflicts.map((conflict, index) => <li key={index}>{conflict}</li>)}</ul>}
    </div>
  );
}
