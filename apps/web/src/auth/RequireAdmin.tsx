import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Splash } from '../components/Splash';
import { useAuth } from '.';
import { GARAGE_PATH } from '../lib/paths';

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status, isAdmin, ready } = useAuth();
  if (status === 'loading' || (status === 'authenticated' && isAdmin && !ready)) {
    return <Splash />;
  }
  if (status === 'unauthenticated') return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to={GARAGE_PATH} replace />;
  return <>{children}</>;
}