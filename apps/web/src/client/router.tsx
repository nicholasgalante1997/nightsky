import { createBrowserRouter, redirect } from 'react-router';

import { getStoredToken, isTokenExpired } from './hooks/useAuth';

function requireToken() {
  const token = getStoredToken();
  if (!token || isTokenExpired(token)) {
    return redirect('/login');
  }
  return null;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    lazy: () => import('./pages/Login').then((m) => ({ Component: m.Login }))
  },
  {
    path: '/',
    loader: requireToken,
    lazy: () => import('./pages/Stream').then((m) => ({ Component: m.Stream }))
  },
  {
    path: '/cast/:id',
    loader: requireToken,
    lazy: () => import('./pages/SingleCast').then((m) => ({ Component: m.SingleCast }))
  }
]);
