import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useScope } from "../scope";
import {
  mainNetworkSheets,
  networkSheetOptions,
  useSheetBase,
} from "./networkSheetQuery";

// Only data is warmed here. SVG, menus, WebGL resources and detail drawers load on demand.
export default function NetworkSheetWarmup() {
  const { id, org, user, project_id, rights, mountRevision } = useScope();
  const normalizedRights = [...rights].sort().join("/");
  const client = useQueryClient();
  const base = useSheetBase({ id, org, user, project_id, rights }, true);
  const revision = base.data?.data;
  const authorized = !base.error;
  useEffect(() => {
    if (!revision || !authorized) return;
    const scope = {
      id,
      org,
      user,
      project_id,
      mountRevision,
      rights: normalizedRights ? normalizedRights.split("/") : [],
    };
    for (const selection of mainNetworkSheets) {
      void client.prefetchQuery(
        networkSheetOptions(scope, revision, selection),
      );
    }
  }, [
    client,
    revision,
    authorized,
    id,
    org,
    user,
    project_id,
    normalizedRights,
    mountRevision,
  ]);
  return null;
}
