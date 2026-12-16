import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import { ErrorMessage } from './ErrorMessage';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><div className="panel-head"><h2>{title}</h2></div>{children}</section>;
}

export function Data<T>({ path, children, emptyLabel, revision = 0, missing }: {
  path: string; children: (data: T) => ReactNode; emptyLabel?: string; revision?: number; missing?: ReactNode;
}) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ request: string; data: T } | { request: string; error: unknown }>();
  const request = path + '|' + attempt + '|' + revision;
  useEffect(() => {
    const controller = new AbortController();
    void api.get<T>(path, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ request, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ request, error }); });
    return () => controller.abort();
  }, [path, request]);
  if (result?.request !== request) return <p className="panel-body meta" role="status">Memuat data…</p>;
  if ('data' in result) return children(result.data);
  if (result.error instanceof ApiError && result.error.status === 404) {
    if (missing) return missing;
    if (emptyLabel) return <p className="panel-body meta">{emptyLabel}</p>;
  }
  return <div className="panel-body live-stack">
    <ErrorMessage error={result.error} />
    <div><button className="button small" onClick={() => retry(value => value + 1)}>Coba lagi</button></div>
  </div>;
}

export interface Page<T> { items: T[]; page: number; pageSize: number; total: number }
type Filter = { name: 'q' | 'year'; label: string };

export function DataList<T extends { id: string }>({ title, path, filter, children }: {
  title: string; path: string; filter?: Filter; children: (item: T) => ReactNode;
}) {
  const [page, goTo] = useState(1);
  const [query, setQuery] = useState('');
  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (filter && query) params.set(filter.name, query);
  return <Panel title={title}>
    {filter && <form className="panel-body live-filter" onSubmit={event => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get('filter');
      setQuery(String(value ?? '').trim());
      goTo(1);
    }}>
      <div className="field">
        <label htmlFor="live-filter">{filter.label}</label>
        <input name="filter" id="live-filter" type={filter.name === 'year' ? 'number' : 'search'} />
      </div>
      <button className="button">Terapkan</button>
    </form>}
    <Data<Page<T>> path={path + '?' + params}>
      {result => <>
        {result.items.length ? result.items.map(item => <article className="dash-item" key={item.id}>{children(item)}</article>) :
          <p className="panel-body meta">{query ? 'Tidak ada data yang cocok dengan filter.' : 'Belum ada data dalam cakupan akses Anda.'}</p>}
        <div className="panel-body actions live-pager">
          <button className="button small" disabled={page <= 1} onClick={() => goTo(page - 1)}>Sebelumnya</button>
          <span className="meta">Halaman {result.page} · {result.total} data</span>
          <button className="button small" disabled={page * result.pageSize >= result.total} onClick={() => goTo(page + 1)}>Berikutnya</button>
        </div>
      </>}
    </Data>
  </Panel>;
}
