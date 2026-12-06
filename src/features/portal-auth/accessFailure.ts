type AccessFailure = { status?: number; code?: string; message?: string };

function jwtExpired(error: AccessFailure) {
  return /^PGRST30[13]$/.test(error.code ?? '') && /expir/i.test(error.message ?? '');
}

export function isAccessRejection(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const failure = error as AccessFailure;
  if (jwtExpired(failure)) return false;
  return failure.status === 403 || ['42501', 'PT401', 'PT403', 'PGRST301', 'PGRST303'].includes(failure.code ?? '');
}

/** Keep a confirmed, in-memory scope during transport errors and SDK renewal. */
export function isTemporaryAccessFailure(error: unknown) {
  if (!error || typeof error !== 'object' || isAccessRejection(error)) return false;
  const { status, code, message } = error as AccessFailure;
  if (jwtExpired(error as AccessFailure)) return true;
  if (status === 401 || status === 403) return false;
  return code === 'PT408' || code === 'PT429' || status === 0 || status === 408 || status === 429
    || (status !== undefined && status >= 500) || /^(08|PGRST00|57014|53|57P0|5\d\d$)/.test(code ?? '')
    || /failed to fetch|fetch failed|network|load failed|timed? ?out|gateway|temporarily unavailable/i.test(message ?? '');
}
