import { vi } from "vitest";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/useEventCenterRestaurantConflicts", () => ({
  useEventCenterRestaurantConflicts: () => ({
    events: [],
    loading: false,
    error: false,
  }),
}));
vi.mock(
  "@/components/cronograma-eventos/useCronogramaRelationOptions",
  async () => {
    const actual = await vi.importActual<Record<string, unknown>>(
      "@/components/cronograma-eventos/useCronogramaRelationOptions",
    );
    return {
      ...actual,
      useCronogramaRelationOptions: () => ({
        units: [],
        commissions: [],
        members: [],
        loginMembers: [],
        responsibleOptions: [],
        commissionsLoading: false,
        commissionsError: null,
        membersLoading: false,
        membersError: null,
      }),
    };
  },
);
