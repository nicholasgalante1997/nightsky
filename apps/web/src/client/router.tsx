import { createBrowserRouter } from 'react-router';

export const router = createBrowserRouter([
  {
    path: '/login',
    lazy: () => import('./pages/Login').then((m) => ({ Component: m.Login }))
  },
  {
    path: '/',
    lazy: () => import('./pages/Stream').then((m) => ({ Component: m.Stream }))
  },
  {
    path: '/cast/:id',
    lazy: () => import('./pages/SingleCast').then((m) => ({ Component: m.SingleCast }))
  }
]);
