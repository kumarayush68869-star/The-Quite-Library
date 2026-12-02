// Persistent Bearer token holder backed by localStorage
let activeBearerToken: string | null = (() => {
  try {
    return localStorage.getItem('libroflow_auth_token');
  } catch {
    return null;
  }
})();

export function setAuthToken(token: string | null) {
  activeBearerToken = token;
  try {
    if (token) {
      localStorage.setItem('libroflow_auth_token', token);
    } else {
      localStorage.removeItem('libroflow_auth_token');
    }
  } catch {}
}

export function getAuthToken(): string | null {
  return activeBearerToken;
}


export class ApiError extends Error {
  status: number;
  errors?: Record<string, string>;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    if (data && typeof data === 'object' && 'errors' in data) {
      this.errors = (data as { errors?: Record<string, string> }).errors;
    }
  }
}

export async function apiRequest<T = unknown>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (activeBearerToken) {
    headers['Authorization'] = `Bearer ${activeBearerToken}`;
  }

  const res = await fetch(url, {
    method: options.method || (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      setAuthToken(null);
      try {
        window.dispatchEvent(new CustomEvent('libroflow-unauthorized'));
      } catch {}
    }
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(errMsg, res.status, parsed);
  }

  return parsed as T;
}
