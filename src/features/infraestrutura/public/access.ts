import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { external, errorText, InfraError } from "../api";
import { fingerprint, keyMaterial, type Params, type Receipt } from "../domain";
import { prepareFile } from "../files";
export async function exchange(secret: string) {
  const session = keyMaterial();
  const { purpose } = await external("exchange", secret, {
    fingerprint: await fingerprint(session),
  });
  return { session, purpose };
}
export interface RestrictedSession {
  session: string;
  scope: number;
  revision: number;
  current: () => boolean;
}
type FormView = "load_form" | "submission_form";
export function useRestrictedLink<T = undefined>(view?: FormView) {
  const [state, setState] = useState<
    RestrictedSession & { purpose?: string; form?: T }
  >();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [canRetry, retry] = useState(false);
  const mounted = useRef(false),
    original = useRef<{ secret: string; scope: number }>(undefined),
    sequence = useRef(0);
  const open = useCallback(
    async (raw: string) => {
      const id = ++sequence.current;
      const secret = raw.slice(raw.lastIndexOf("#") + 1).trim();
      // A new invitation drops every input and pending file. For the same one,
      // replace the short lease AND its authorized projection in one render.
      const same =
        view && original.current?.secret === secret
          ? original.current
          : undefined;
      if (!same) setState(undefined);
      setError(undefined);
      original.current = undefined;
      retry(false);
      if (!/^[0-9a-f]{64}$/.test(secret)) {
        setLoading(false);
        setError("Confira o link privado recebido da central.");
        return;
      }
      const scope = same?.scope ?? id;
      original.current = { secret, scope };
      setLoading(true);
      try {
        const restricted = await exchange(secret);
        const current = () => mounted.current && id === sequence.current;
        if (!current()) return;
        const form = view
          ? await external<T>(view, restricted.session)
          : undefined;
        if (current())
          setState({ ...restricted, form, scope, revision: id, current });
      } catch (e) {
        if (id === sequence.current) {
          // A denial (revocation, obsolete operator, invalid link) clears
          // private data. A transient network failure only suspends the form.
          if (e instanceof InfraError && ["42501", "P0001"].includes(e.code))
            setState(undefined);
          setError(errorText(e));
          retry(true);
        }
      } finally {
        if (id === sequence.current) setLoading(false);
      }
    },
    [view],
  );
  useLayoutEffect(() => {
    // Opening a second private link can be a same-document navigation.
    // Clear its fragment immediately, discard the previous card and ignore
    // responses that belonged to an older session.
    const readFragment = () => {
      const secret = window.location.hash.slice(1);
      if (!secret) return;
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
      void open(secret);
    };
    const restore = (event: PageTransitionEvent) => {
      if (window.location.hash) readFragment();
      else if (event.persisted && original.current)
        void open(original.current.secret);
    };
    mounted.current = true;
    readFragment();
    window.addEventListener("hashchange", readFragment);
    window.addEventListener("pageshow", restore);
    return () => {
      mounted.current = false;
      window.removeEventListener("hashchange", readFragment);
      window.removeEventListener("pageshow", restore);
    };
  }, [open]);
  return {
    state,
    error,
    loading,
    open,
    canRetry,
    renew: () => open(original.current?.secret ?? ""),
  };
}
export function usePublicAction(invitation?: RestrictedSession) {
  const last = useRef<{ payload: string; key: string } | null>(null);
  const lock = useRef(false);
  const [pending, setPending] = useState(false),
    [lastError, setError] = useState<{ revision?: number; value: unknown }>();
  const failure =
    lastError?.revision === invitation?.revision ? lastError?.value : undefined;
  const run = async <T = Receipt>(
    action: string,
    session: string,
    data: Params,
  ) => {
    if (lock.current || (invitation && !invitation.current())) return;
    lock.current = true;
    setPending(true);
    setError(undefined);
    // The database owns retries by invitation, not by short-lived session.
    const payload = JSON.stringify([
      invitation?.scope ?? session,
      action,
      data,
    ]);
    if (!last.current || last.current.payload !== payload)
      last.current = { payload, key: crypto.randomUUID() };
    try {
      const result = await external<T>(action, session, data, last.current.key);
      last.current = null;
      return result;
    } catch (e) {
      setError({ revision: invitation?.revision, value: e });
    } finally {
      setPending(false);
      lock.current = false;
    }
  };
  return {
    pending,
    failure,
    error: failure == null ? undefined : errorText(failure),
    run,
  };
}
export async function publicFile(
  session: string,
  file: File,
  caption: string,
  keys: string[],
  progress?: (n: number) => void,
) {
  const data = await prepareFile(file, "public", caption, progress);
  const staged = await external("public_file", session, data, keys[0]);
  await external("confirm_file", session, { id: staged.id }, keys[1]);
  return staged.id;
}
