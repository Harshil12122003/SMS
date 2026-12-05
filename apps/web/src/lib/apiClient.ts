import { publicEnv } from './env';

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export interface ApiFetchOptions extends RequestInit {
  accessToken?: string;
  mandalId?: string;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { accessToken, mandalId, headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  requestHeaders.set('Content-Type', 'application/json');

  if (accessToken) {
    requestHeaders.set('Authorization', `Bearer ${accessToken}`);
  }
  if (mandalId) {
    requestHeaders.set('X-Mandal-Id', mandalId);
  }

  const url =
    typeof window === 'undefined' && process.env.API_URL
      ? new URL(path, process.env.API_URL).toString()
      : `${publicEnv.apiUrl}${path}`;

  const response = await fetch(url, {
    ...rest,
    headers: requestHeaders,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const code = payload?.error?.code ?? 'REQUEST_FAILED';
    const message = payload?.error?.message ?? `Request failed with status ${response.status}`;
    throw new ApiRequestError(response.status, code, message);
  }

  return payload as T;
}
