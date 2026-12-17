import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorkersLauncher from '../WorkersLauncher';

const mock = vi.hoisted(() => ({ eligible: false, runner: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/useCurrentOrg', () => ({ useCurrentOrg: () => ({ orgId: 'org-1' }) }));
vi.mock('@/lib/app-router', () => ({ useLocation: () => ({ pathname: '/portal' }) }));
vi.mock('@/lib/isInternalScreen', () => ({ isInternalScreen: () => true }));
vi.mock('@/features/workers/useWorkersEligibility', () => ({ useWorkersEligibility: () => ({ eligible: mock.eligible, isLoading: false }) }));
vi.mock('@/lib/lazyWithRetry', () => ({
  lazyWithRetry: () => (props: { orgId: string; userId: string }) => { mock.runner(props); return null; },
}));

afterEach(() => { cleanup(); mock.runner.mockClear(); });

describe('WorkersLauncher', () => {
  it('never starts the routines poll for an account the database does not approve', () => {
    mock.eligible = false;
    render(<WorkersLauncher />);
    expect(mock.runner).not.toHaveBeenCalled();
  });
  it('starts the routines poll for an approved account', () => {
    mock.eligible = true;
    render(<WorkersLauncher />);
    expect(mock.runner).toHaveBeenCalledWith({ orgId: 'org-1', userId: 'user-1' });
  });
});
