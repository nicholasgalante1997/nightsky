const TOKEN_KEY = 'monologue_token';

export function getStoredToken(): string | null {
  return typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
}

export function storeToken(token: string): void {
  if (typeof window !== "undefined") window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window !== "undefined") window.localStorage.removeItem(TOKEN_KEY);
}

export function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1] ?? ''));
    return (payload.exp as number) * 1000 < Date.now();
  } catch {
    return true;
  }
}

export function useAuth() {
  const token = getStoredToken();
  const isAuthenticated = token !== null && !isTokenExpired(token);
  return { token, isAuthenticated };
}
