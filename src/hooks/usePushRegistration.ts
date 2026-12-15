import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
} from "firebase/messaging";
import { supabase } from "@/integrations/supabase/client";
import {
  ensurePushWorker,
  hasPushWorker,
  pushWorkerPath,
} from "@/lib/pushWorker";
import { useAuth } from "./useAuth";
import { useCurrentOrg } from "./useCurrentOrg";

export type PushStatus =
  | "idle"
  | "registered"
  | "not-configured"
  | "unsupported"
  | "open-in-new-tab"
  | "denied"
  | "error";

// Chaves públicas do app web (não são segredos; o segredo é a conta de serviço,
// que fica só no backend através do conector).
const FALLBACK = {
  apiKey: "AIzaSyD8BShDWYKIieTHXdV69QSPBIwATbHC_qU",
  projectId: "fenasoja-gestao-ee7a7",
  appId: "1:625830962993:web:5c755c0bb534a3fefbf210",
  vapidKey:
    "BCp58T0hsGhrodXi64MIAweeqo14RBxdUgUIWrV3bZCncDdbvBQ-cPOSZ_DE7pw77HQf4kaRQNknVOl3XvD7XWI",
};

const appId =
  (import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID as
    string | undefined) || FALLBACK.appId;
const vapidKey =
  (import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY as
    string | undefined) || FALLBACK.vapidKey;

const firebaseConfig = {
  apiKey:
    (import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY as
      string | undefined) || FALLBACK.apiKey,
  projectId:
    (import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID as
      string | undefined) || FALLBACK.projectId,
  appId,
  messagingSenderId: appId?.split(":")[1] ?? "",
};

export function isPushConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    appId &&
    vapidKey &&
    firebaseConfig.messagingSenderId,
  );
}

function messaging() {
  return getMessaging(
    getApps().length ? getApp() : initializeApp(firebaseConfig),
  );
}

// Inspect only an existing subscription. A page visit must never request permission.
async function findDevice(userId: string, orgId: string, signal: AbortSignal) {
  if (
    !("Notification" in window) ||
    Notification.permission !== "granted" ||
    !("serviceWorker" in navigator) ||
    !(await isSupported())
  )
    return null;

  const registration = await navigator.serviceWorker.getRegistration("/");
  if (
    !registration ||
    !hasPushWorker(registration) ||
    !(await registration.pushManager.getSubscription())
  )
    return null;
  await ensurePushWorker(registration);
  if (signal.aborted || Notification.permission !== "granted") return null;
  const token = await getToken(messaging(), {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) return null;
  // Never put the FCM token in a URL, persisted query, or diagnostic.
  const { data, error } = await supabase
    .from("push_devices")
    .select("id, fcm_token")
    .eq("user_id", userId)
    .eq("org_id", orgId)
    .is("revoked_at", null)
    .abortSignal(signal);
  if (error) throw error;
  return data.find((device) => device.fcm_token === token)?.id ?? null;
}

async function registerDevice(userId: string, orgId: string) {
  const query = new URLSearchParams(firebaseConfig).toString();
  const registration = await navigator.serviceWorker.register(
    `${pushWorkerPath}?${query}`,
  );
  await ensurePushWorker(registration);
  const client = messaging();
  const subscribe = async () => {
    const token = await getToken(client, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) throw new Error("push_token_unavailable");
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== userId)
      throw new Error("push_session_changed");
    return supabase
      .from("push_devices")
      .upsert(
        {
          user_id: userId,
          org_id: orgId,
          fcm_token: token,
          platform: "web",
          user_agent: navigator.userAgent.slice(0, 300),
          last_seen_at: new Date().toISOString(),
          revoked_at: null,
        },
        { onConflict: "fcm_token" },
      )
      .select("id")
      .single();
  };
  let result = await subscribe();
  // A shared browser can still hold the previous user's token. Owner-only RLS
  // forbids taking over their row. Rotate this browser's token on explicit opt-in.
  if (result.error?.code === "42501" || result.error?.code === "23505") {
    await deleteToken(client);
    result = await subscribe();
  }
  if (result.error) throw result.error;
  return result.data.id;
}

export function usePushRegistration() {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const client = useQueryClient();
  const userId = user?.id;
  const configured = isPushConfigured();
  const key = ["push-device", userId, orgId] as const;
  const device = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => findDevice(userId!, orgId!, signal),
    enabled: !!userId && !!orgId && configured,
    meta: { persist: false },
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: "always",
  });
  const update = useMutation({
    mutationKey: key,
    mutationFn: async (action: "enable" | "disable"): Promise<PushStatus> => {
      if (!userId || !orgId) return "error";
      if (action === "disable") {
        if (!device.data) return "error";
        const { error } = await supabase
          .from("push_devices")
          .update({ revoked_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("org_id", orgId)
          .eq("id", device.data)
          .is("revoked_at", null)
          .select("id")
          .single();
        if (error) throw error;
        await client.cancelQueries({ queryKey: key });
        client.setQueryData(key, null);
        return "idle";
      }
      if (!configured) return "not-configured";
      if (window.top !== window.self) return "open-in-new-tab";
      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      )
        return "unsupported";
      // Keep the permission prompt inside the user's activation gesture.
      const permission =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;
      if (permission !== "granted") return "denied";
      if (!(await isSupported())) return "unsupported";
      const id = await registerDevice(userId, orgId);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, id);
      return "registered";
    },
    retry: false,
  });

  const hasDevice = !!device.data && !device.isError;
  const status: PushStatus =
    update.isError || device.isError
      ? "error"
      : hasDevice
        ? "registered"
        : update.data === "registered"
          ? "idle"
          : (update.data ?? "idle");
  return {
    status,
    hasDevice,
    configured,
    busy: update.isPending || device.isLoading,
    enable: () => update.mutateAsync("enable").catch((): PushStatus => "error"),
    disable: () =>
      update.mutateAsync("disable").then(
        (result) => result === "idle",
        () => false,
      ),
  };
}
