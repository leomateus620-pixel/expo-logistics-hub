import { ReactNode } from 'react';
import { useLocation } from '@/lib/app-router';

export default function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();

  return (
    <div key={pathname} className="animate-page-in">
      {children}
    </div>
  );
}
