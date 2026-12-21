import { request } from './client';

export interface AuthStatus {
  auth_enabled: boolean;
  authenticated: boolean;
}

const AUTH_CACHE_KEY = 'homecart_auth_ok';

export function getCachedAuthOk(): boolean {
  try {
    return localStorage.getItem(AUTH_CACHE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCachedAuthOk(ok: boolean): void {
  try {
    if (ok) {
      localStorage.setItem(AUTH_CACHE_KEY, '1');
    } else {
      localStorage.removeItem(AUTH_CACHE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  return request<AuthStatus>('/auth/status');
}

export async function login(password: string): Promise<{ authenticated: boolean }> {
  return request<{ authenticated: boolean }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function logout(): Promise<{ authenticated: boolean }> {
  return request<{ authenticated: boolean }>('/auth/logout', {
    method: 'POST',
  });
}
