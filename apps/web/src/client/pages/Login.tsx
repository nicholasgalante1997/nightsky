import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { login } from '../api/auth';
import { storeToken, useAuth } from '../hooks/useAuth';

export function Login() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const username = (form.elements.namedItem('username') as HTMLInputElement).value;
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;

    setLoading(true);
    setError(null);

    try {
      const { token } = await login(username, password);
      storeToken(token);
      navigate('/', { replace: true });
    } catch {
      setError('Invalid username or password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <div className="login-logo__wordmark">Monologue</div>
          <p className="login-logo__sub">Your personal stream of thought</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="login-form__field">
            <label htmlFor="username" className="login-form__label">
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              className="login-form__input"
              autoComplete="username"
              placeholder="your-handle"
              required
            />
          </div>

          <div className="login-form__field">
            <label htmlFor="password" className="login-form__label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="login-form__input"
              autoComplete="current-password"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <p className="login-form__error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="login-form__submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}
