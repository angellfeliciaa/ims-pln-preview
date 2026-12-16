type Action = 'read' | 'write' | 'comment' | 'approve';

export interface Principal {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  positionTitle: string | null;
  unitId: string | null;
  userKind: 'INTERNAL' | 'EXTERNAL';
  certificationBodyId: string | null;
  accountType: 'LDAP' | 'LOCAL';
  mustChangePassword: boolean;
  roles: { roleCode: string; roleName: string; scope: 'GLOBAL' | 'UNIT' | 'AUDIT_UNIT'; unitId: string | null;
    auditUnitId: string | null; validFrom: string | null; validUntil: string | null }[];
  permissions: Record<string, Record<Action, boolean> & { writeOnlyAsPic: boolean; readScopeLimited: boolean }>;
}

interface LoginResult {
  accessToken: string;
  refreshToken: string;
  mustChangePassword: boolean;
  user: Principal;
}

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string,
    public readonly fields: string[] = [], public readonly lockedUntil: string | null = null,
    public readonly details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
  }
}

const base = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '');
const refreshKey = 'ims.refreshToken';
const listeners = new Set<() => void>();
let user: Principal | null = null;
let access: string | null = null;
let inMemoryRefresh: string | null = null;
let pendingRefresh: Promise<Principal> | null = null;
let generation = 0;

function publish(principal: Principal | null) {
  user = principal;
  listeners.forEach(listener => listener());
}

function getRefresh() {
  try { return localStorage.getItem(refreshKey); }
  catch { return inMemoryRefresh; }
}

function setRefresh(token: string | null) {
  inMemoryRefresh = token;
  try {
    if (token) localStorage.setItem(refreshKey, token);
    else localStorage.removeItem(refreshKey);
  } catch {
    // Storage can be blocked by browser preferences.
  }
}

function store(result: LoginResult) {
  if (!result?.accessToken || !result.refreshToken || !result.user?.permissions) {
    throw new ApiError(502, 'INVALID_RESPONSE', 'Respons sesi dari server belum dapat dibaca.');
  }
  access = result.accessToken;
  setRefresh(result.refreshToken);
  const principal = { ...result.user, mustChangePassword: result.mustChangePassword || result.user.mustChangePassword };
  publish(principal);
  return principal;
}

function endSession() {
  generation++;
  pendingRefresh = null;
  access = null;
  setRefresh(null);
  publish(null);
}

window.addEventListener('storage', event => {
  if (event.key === refreshKey && event.newValue === null && !getRefresh()) endSession();
});

const expired = () => new ApiError(401, 'SESSION_EXPIRED', 'Sesi berakhir. Silakan masuk kembali.');
const body = (value: object): RequestInit => ({ method: 'POST', body: JSON.stringify(value) });
async function lock<T>(run: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return run();
  return await navigator.locks.request('ims-api-session', run);
}

async function send(path: string, init: RequestInit = {}, token: string | null = null) {
  if (!base || !/^https?:\/\//i.test(base)) throw new ApiError(0, 'CONFIG', 'Alamat API IMS belum dikonfigurasi.');
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', 'Bearer ' + token);
  try { return await fetch(base + path, { ...init, headers, credentials: 'omit' }); }
  catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(0, 'NETWORK', 'API IMS belum bisa dijangkau dari halaman ini. Silakan coba lagi.');
  }
}

async function errorFrom(response: Response) {
  const payload = await response.json().catch(() => null);
  const code = typeof payload?.code === 'string' ? payload.code : 'HTTP_ERROR';
  const fallback = response.status === 403 ? 'Anda tidak memiliki akses untuk tindakan ini.' :
    response.status === 404 ? 'Data tidak ditemukan.' : 'Permintaan belum berhasil. Silakan coba lagi.';
  const message = response.status >= 500 ? 'Layanan IMS mengalami gangguan. Silakan coba lagi.' :
    typeof payload?.message === 'string' && payload.message ? payload.message : fallback;
  const fields = Array.isArray(payload?.errors) ? payload.errors.filter((item: unknown): item is string => typeof item === 'string') : [];
  return new ApiError(response.status, code, message, fields, typeof payload?.lockedUntil === 'string' ? payload.lockedUntil : null,
    payload && typeof payload === 'object' ? payload : {});
}

async function read<T>(response: Response): Promise<T> {
  if (!response.ok) throw await errorFrom(response);
  if (response.status === 204) return undefined as T;
  return response.json().catch(() => {
    throw new ApiError(502, 'INVALID_RESPONSE', 'Respons API IMS belum dapat dibaca.');
  }) as Promise<T>;
}

function refresh() {
  if (pendingRefresh) return pendingRefresh;
  const started = generation;
  const pending = lock(async () => {
    const token = getRefresh();
    if (!token || started !== generation) throw expired();
    try {
      const result = await read<LoginResult>(await send('/auth/refresh', body({ refreshToken: token })));
      if (started !== generation || getRefresh() !== token) throw expired();
      return store(result);
    } catch (error) {
      if (started === generation && getRefresh() === token) endSession();
      if (error instanceof ApiError && error.status === 401) throw expired();
      throw error;
    }
  });
  pendingRefresh = pending;
  const release = () => { if (pendingRefresh === pending) pendingRefresh = null; };
  void pending.then(release, release);
  return pending;
}

async function authorized(path: string, init: RequestInit = {}) {
  const started = generation;
  if (!access) await refresh();
  const original = access;
  let response = await send(path, init, original);
  if (response.status === 401) {
    if (started !== generation) throw expired();
    if (!access || access === original) await refresh();
    response = await send(path, init, access);
    if (response.status === 401 && started === generation) {
      endSession();
      throw expired();
    }
  }
  if (started !== generation) throw expired();
  if (response.status === 403) {
    const error = await errorFrom(response);
    if (error.code === 'PASSWORD_CHANGE_REQUIRED' && user) publish({ ...user, mustChangePassword: true });
    throw error;
  }
  return response;
}

export const can = (principal: Principal, resource: string, action: Action = 'read') =>
  principal.permissions[resource]?.[action] === true;

export const api = {
  async get<T>(path: string, signal?: AbortSignal) {
    return read<T>(await authorized(path, { signal }));
  },
  async post<T>(path: string, data?: object, signal?: AbortSignal) {
    return read<T>(await authorized(path, { ...(data ? body(data) : { method: 'POST' }), signal }));
  },
  async patch<T>(path: string, data: object) {
    return read<T>(await authorized(path, { ...body(data), method: 'PATCH' }));
  },
  async put<T>(path: string, data: object) {
    return read<T>(await authorized(path, { ...body(data), method: 'PUT' }));
  },
  async download(path: string, fallbackName: string) {
    const response = await authorized(path);
    if (!response.ok) throw await errorFrom(response);
    const header = response.headers.get('Content-Disposition') || '';
    let name = /filename="?([^";]+)"?/i.exec(header)?.[1] || fallbackName;
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
    if (encoded) {
      try { name = decodeURIComponent(encoded); } catch { /* Keep the ordinary filename. */ }
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = name.replace(/[/\\\u0000-\u001f]/g, '_');
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

export const session = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  current: () => user,
  hasRefresh: () => Boolean(getRefresh()),
  restore: refresh,
  async login(username: string, password: string) {
    await lock(async () => {
      const result = await read<LoginResult>(await send('/auth/login', body({ username, password })));
      generation++;
      store(result);
    });
  },
  async me() {
    publish(await api.get<Principal>('/auth/me'));
  },
  async changePassword(currentPassword: string, newPassword: string) {
    const result = await read<LoginResult>(await authorized('/auth/change-password', body({ currentPassword, newPassword })));
    generation++;
    store(result);
  },
  async confirmReset(token: string, newPassword: string) {
    await read<void>(await send('/auth/password-reset/confirm', body({ token, newPassword })));
    endSession();
  },
  async logout() {
    await lock(async () => {
      const token = getRefresh();
      endSession();
      if (token) await read<void>(await send('/auth/logout', body({ refreshToken: token })));
    });
  },
};
