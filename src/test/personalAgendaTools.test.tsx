import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type ReactNode } from "react";
import { PersonalAgendaTools } from "@/components/commissions/PersonalAgendaTools";
import { usePushRegistration } from "@/hooks/usePushRegistration";
import { hasPushWorker } from "@/lib/pushWorker";

const f = vi.hoisted(() => ({
  user: "ana",
  org: "fair",
  session: "ana",
  token: vi.fn(),
  rotate: vi.fn(),
  query: vi.fn(),
  write: vi.fn(),
  filter: vi.fn(),
  save: vi.fn(),
  invoke: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: f.user ? { id: f.user } : null }),
}));
vi.mock("@/hooks/useCurrentOrg", () => ({
  useCurrentOrg: () => ({ orgId: f.org }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("firebase/messaging", () => ({
  getMessaging: () => ({}),
  getToken: f.token,
  deleteToken: f.rotate,
  isSupported: async () => true,
}));
vi.mock("firebase/app", () => ({
  getApps: () => [],
  initializeApp: () => ({}),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: f.session }, access_token: "test" } },
      }),
      getUser: async () => ({ data: { user: { id: f.session } } }),
    },
    functions: { invoke: f.invoke },
    from: () => ({
      select() {
        return this;
      },
      eq(k: string, v: string) {
        f.filter(k, v);
        return this;
      },
      is() {
        return this;
      },
      abortSignal: f.query,
      update() {
        return this;
      },
      upsert(values: unknown) {
        f.save(values);
        return this;
      },
      single: f.write,
    }),
  },
}));
function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
const browser = {
  active: {
    scriptURL: "https://example.test/firebase-messaging-sw.js?x=1",
    state: "activated",
  },
  pushManager: { getSubscription: async () => ({}) },
};
const permission = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  f.user = "ana";
  f.session = "ana";
  f.org = "fair";
  f.token.mockResolvedValue("local");
  f.query.mockResolvedValue({ data: [{ id: "phone", fcm_token: "other" }] });
  f.write.mockResolvedValue({ data: { id: "desktop" } });
  f.invoke.mockResolvedValue({ data: { connection: null, pending: 0 } });
  vi.stubGlobal("Notification", {
    permission: "granted",
    requestPermission: permission,
  });
  vi.stubGlobal("PushManager", {});
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: async () => browser,
      register: async () => browser,
    },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});
const legacy = { scriptURL: "https://example.test/sw.js", state: "activated" };
function pendingWorker() {
  const pending = Object.assign(new EventTarget(), {
    scriptURL: browser.active.scriptURL,
    state: "installed",
  });
  const registration = {
    ...browser,
    active: legacy,
    waiting: pending,
    update: vi.fn(async () => {}),
  };
  vi.spyOn(navigator.serviceWorker, "getRegistration").mockResolvedValue(
    registration as unknown as ServiceWorkerRegistration,
  );
  return { pending, registration };
}
it("recovers a previously subscribed browser with an old worker and retains the status after reload", async () => {
  const { pending, registration } = pendingWorker();
  f.query.mockResolvedValue({ data: [{ id: "desktop", fcm_token: "local" }] });
  expect(
    hasPushWorker(registration as unknown as ServiceWorkerRegistration),
  ).toBe(true);
  const view = renderHook(usePushRegistration, { wrapper: wrapper() });
  await waitFor(() => expect(registration.update).toHaveBeenCalledOnce());
  expect(view.result.current.hasDevice).toBe(false);
  expect(f.token).not.toHaveBeenCalled();
  registration.active = pending;
  pending.state = "activated";
  pending.dispatchEvent(new Event("statechange"));
  await waitFor(() => expect(view.result.current.hasDevice).toBe(true));
  view.unmount();
  const reload = renderHook(usePushRegistration, { wrapper: wrapper() });
  await waitFor(() => expect(reload.result.current.hasDevice).toBe(true));
  expect(registration.update).toHaveBeenCalledOnce();
  expect(permission).not.toHaveBeenCalled();
  expect(f.save).not.toHaveBeenCalled();
});
it("does not activate a browser without an existing subscription on page load", async () => {
  const { registration } = pendingWorker();
  registration.pushManager = {
    getSubscription: vi.fn().mockResolvedValue(null),
  };
  const view = renderHook(usePushRegistration, { wrapper: wrapper() });
  await waitFor(() => expect(view.result.current.busy).toBe(false));
  expect(view.result.current.hasDevice).toBe(false);
  expect(registration.update).not.toHaveBeenCalled();
  expect(permission).not.toHaveBeenCalled();
  expect(f.token).not.toHaveBeenCalled();
});
it("does not confirm or save a token if the worker fails during activation", async () => {
  const { pending, registration } = pendingWorker();
  registration.pushManager = {
    getSubscription: vi.fn().mockResolvedValue(null),
  };
  vi.spyOn(navigator.serviceWorker, "register").mockResolvedValue(
    registration as unknown as ServiceWorkerRegistration,
  );
  const view = renderHook(usePushRegistration, { wrapper: wrapper() });
  await waitFor(() => expect(view.result.current.busy).toBe(false));
  await act(async () => {
    const result = view.result.current.enable();
    await vi.waitFor(() => expect(registration.update).toHaveBeenCalledOnce());
    pending.state = "redundant";
    pending.dispatchEvent(new Event("statechange"));
    expect(await result).toBe("error");
  });
  expect(view.result.current.hasDevice).toBe(false);
  expect(f.save).not.toHaveBeenCalled();
});
it("does not treat a different browser as active and shares state after explicit registration", async () => {
  const view = renderHook(
    () => [usePushRegistration(), usePushRegistration()],
    { wrapper: wrapper() },
  );
  await waitFor(() => expect(view.result.current[0].busy).toBe(false));
  expect(view.result.current[0].hasDevice).toBe(false);
  expect(f.filter).toHaveBeenCalledWith("org_id", "fair");
  expect(f.filter).toHaveBeenCalledWith("user_id", "ana");
  expect(f.save).not.toHaveBeenCalled();
  await act(async () => {
    expect(await view.result.current[0].enable()).toBe("registered");
  });
  expect(f.save).toHaveBeenCalledWith(
    expect.objectContaining({
      user_id: "ana",
      org_id: "fair",
      fcm_token: "local",
    }),
  );
  await waitFor(() => expect(view.result.current[1].hasDevice).toBe(true));
  f.user = "bea";
  f.session = "bea";
  view.rerender();
  expect(view.result.current[0].hasDevice).toBe(false);
});
it("revokes only the current device and does not report success if the update fails", async () => {
  f.query.mockResolvedValue({
    data: [
      { id: "phone", fcm_token: "other" },
      { id: "desktop", fcm_token: "local" },
    ],
  });
  const view = renderHook(usePushRegistration, { wrapper: wrapper() });
  await waitFor(() => expect(view.result.current.hasDevice).toBe(true));
  f.filter.mockClear();
  f.write.mockResolvedValueOnce({ error: { code: "denied" } });
  await act(async () => {
    expect(await view.result.current.disable()).toBe(false);
  });
  expect(view.result.current.hasDevice).toBe(true);
  expect(f.filter.mock.calls).toEqual([
    ["user_id", "ana"],
    ["org_id", "fair"],
    ["id", "desktop"],
  ]);
  await act(async () => {
    expect(await view.result.current.disable()).toBe(true);
  });
  await waitFor(() => expect(view.result.current.hasDevice).toBe(false));
});
it("rotates a stale registration only on explicit enable after an owner conflict", async () => {
  f.write.mockResolvedValueOnce({ error: { code: "42501" } });
  const view = renderHook(usePushRegistration, { wrapper: wrapper() });
  await waitFor(() => expect(view.result.current.busy).toBe(false));
  expect(f.rotate).not.toHaveBeenCalled();
  await act(async () => {
    expect(await view.result.current.enable()).toBe("registered");
  });
  expect(f.rotate).toHaveBeenCalledOnce();
  expect(f.save).toHaveBeenCalledTimes(2);
});
it("ignores blocked permission and does not send a registration after account switch", async () => {
  vi.stubGlobal("Notification", {
    permission: "denied",
    requestPermission: permission,
  });
  const view = renderHook(usePushRegistration, { wrapper: wrapper() });
  await act(async () => {
    expect(await view.result.current.enable()).toBe("denied");
  });
  expect(permission).not.toHaveBeenCalled();
  f.session = "bea";
  vi.stubGlobal("Notification", { permission: "granted" });
  await act(async () => {
    expect(await view.result.current.enable()).toBe("error");
  });
  expect(f.save).not.toHaveBeenCalled();
});
it("does not show or query integrations without authenticated membership", () => {
  f.org = "";
  render(<PersonalAgendaTools />, { wrapper: wrapper() });
  expect(screen.queryByRole("group")).toBeNull();
  expect(f.query).not.toHaveBeenCalled();
  expect(f.invoke).not.toHaveBeenCalled();
});
it("shows both controls with their actual actions and closes the old panel on account switch", async () => {
  const view = render(<PersonalAgendaTools />, { wrapper: wrapper() });
  const google = await screen.findByRole("button", {
    name: /Google Agenda: Conecte sua agenda/,
  });
  expect(f.invoke).toHaveBeenCalledWith(
    "google-calendar-oauth",
    expect.objectContaining({ body: { action: "status", orgId: "fair" } }),
  );
  expect(google).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(google);
  expect(
    await screen.findByRole("button", { name: "Conectar Google Agenda" }),
  ).toBeEnabled();
  expect(google).toHaveAttribute("aria-expanded", "true");
  f.session = "bea";
  f.user = "bea";
  view.rerender(<PersonalAgendaTools />);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(
    await screen.findByRole("button", { name: /Notificações no celular/ }),
  );
  const enable = await screen.findByRole("button", { name: "Ativar avisos" });
  await waitFor(() => expect(enable).toBeEnabled());
  fireEvent.click(enable);
  expect(
    await screen.findByText("Avisos ativos neste aparelho", {
      selector: "p[aria-live]",
    }),
  ).toBeVisible();
  expect(f.save).toHaveBeenCalledWith(
    expect.objectContaining({ user_id: "bea" }),
  );
});

it("explains how to connect without starting OAuth or registering a device", async () => {
  render(<PersonalAgendaTools />, { wrapper: wrapper() });
  fireEvent.click(
    await screen.findByRole("button", {
      name: /Google Agenda: Conecte sua agenda/,
    }),
  );
  const intro = await screen.findByText("Como conectar pela primeira vez");
  expect(intro.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(intro);
  expect(screen.getByText("Google Agenda conectado")).toBeVisible();
  expect(
    f.invoke.mock.calls.every(
      ([, options]) => options.body.action === "status",
    ),
  ).toBe(true);
  expect(f.save).not.toHaveBeenCalled();
  expect(permission).not.toHaveBeenCalled();
});
