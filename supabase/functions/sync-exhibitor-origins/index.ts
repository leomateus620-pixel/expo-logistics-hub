import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Acesso oficial verificado do Parque de Exposições Alfredo Leandro Carlson — Santa Rosa/RS.
const PARK_DESTINATION = {
  key: "PARQUE_FENASOJA_SANTA_ROSA",
  lat: -27.84502,
  lng: -54.47892,
} as const;

const FORBIDDEN_DEMO_HOSTS = ["router.project-osrm.org"];

interface RoadRouteGeometry {
  coordinates: [number, number][]; // [lng, lat]
  distanceMeters: number;
  durationSeconds: number | null;
  provider: string;
  datasetVersion: string;
  attribution: string;
}

/** Decode Google Encoded Polyline (precision 1e5) into [lng, lat][] coordinates. */
function decodePolyline(encoded: string): [number, number][] {
  const coords: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    coords.push([Number((lng / 1e5).toFixed(5)), Number((lat / 1e5).toFixed(5))]);
  }
  return coords;
}

/** Douglas-Peucker simplification in degrees to keep cached route geometries compact. */
function simplifyCoords(points: [number, number][], toleranceDeg = 0.0045): [number, number][] {
  if (points.length <= 2) return points;
  const sqTol = toleranceDeg * toleranceDeg;
  const first = points[0];
  const last = points[points.length - 1];
  let maxDistSq = -1;
  let maxIndex = 0;
  const dx = last[0] - first[0];
  const dy = last[1] - first[1];
  const denom = dx * dx + dy * dy;

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    let t = denom === 0 ? 0 : ((p[0] - first[0]) * dx + (p[1] - first[1]) * dy) / denom;
    t = Math.max(0, Math.min(1, t));
    const px = first[0] + t * dx;
    const py = first[1] + t * dy;
    const dSq = (p[0] - px) * (p[0] - px) + (p[1] - py) * (p[1] - py);
    if (dSq > maxDistSq) {
      maxDistSq = dSq;
      maxIndex = i;
    }
  }

  if (maxDistSq > sqTol) {
    const left = simplifyCoords(points.slice(0, maxIndex + 1), toleranceDeg);
    const right = simplifyCoords(points.slice(maxIndex), toleranceDeg);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function assertAuthorizedOsrmBaseUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (FORBIDDEN_DEMO_HOSTS.includes(parsed.hostname.toLowerCase())) {
    throw new Error("OSRM_DEMO_HOST_FORBIDDEN: configure uma instância autorizada em OSRM_BASE_URL.");
  }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error("OSRM_HTTPS_REQUIRED");
  }
  return rawUrl.replace(/\/+$/, "");
}

async function fetchRoadRouteFromOsrm(
  baseUrl: string,
  originLat: number,
  originLng: number,
): Promise<RoadRouteGeometry> {
  const safeBase = assertAuthorizedOsrmBaseUrl(baseUrl);
  const datasetVersion = Deno.env.get("OSRM_DATASET_VERSION") || `OSM-${new Date().toISOString().slice(0, 7)}`;
  const url = `${safeBase}/route/v1/driving/${originLng},${originLat};${PARK_DESTINATION.lng},${PARK_DESTINATION.lat}?overview=simplified&geometries=geojson`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`OSRM_HTTP_${response.status}`);
  }
  const payload = await response.json();
  const route = payload?.routes?.[0];
  if (!route?.geometry?.coordinates?.length) {
    throw new Error("OSRM_NO_ROUTE");
  }
  const coords = simplifyCoords(
    route.geometry.coordinates.map(([lng, lat]: [number, number]) => [
      Number(lng.toFixed(5)),
      Number(lat.toFixed(5)),
    ]),
  );
  return {
    coordinates: coords,
    distanceMeters: Math.round(Number(route.distance ?? 0)),
    durationSeconds: Number.isFinite(Number(route.duration)) ? Math.round(Number(route.duration)) : null,
    provider: "OSRM",
    datasetVersion,
    attribution: "© OpenStreetMap contributors · OSRM (perfil carro)",
  };
}

async function fetchRoadRouteFromGoogleRoutes(
  apiKey: string,
  originLat: number,
  originLng: number,
): Promise<RoadRouteGeometry> {
  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
      destination: { location: { latLng: { latitude: PARK_DESTINATION.lat, longitude: PARK_DESTINATION.lng } } },
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
      computeAlternativeRoutes: false,
    }),
  });
  const payload = await response.json();
  const route = payload?.routes?.[0];
  if (!response.ok || !route?.polyline?.encodedPolyline) {
    throw new Error(payload?.error?.message || `GOOGLE_ROUTES_HTTP_${response.status}`);
  }
  const coords = simplifyCoords(decodePolyline(route.polyline.encodedPolyline));
  const durationSeconds = typeof route.duration === "string"
    ? parseInt(route.duration.replace(/s$/i, ""), 10)
    : null;
  return {
    coordinates: coords,
    distanceMeters: Math.round(Number(route.distanceMeters ?? 0)),
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    provider: "Google Routes API",
    datasetVersion: `google-routes-v2-${new Date().toISOString().slice(0, 7)}`,
    attribution: "Rotas rodoviárias · Google Routes API (perfil carro)",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "AUTH_REQUIRED" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "AUTH_REQUIRED" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action, projectId } = body as { action?: string; projectId?: string };

    if (!projectId) {
      return new Response(JSON.stringify({ error: "PROJECT_ID_REQUIRED" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Revalida autorização comercial usando a sessão do usuário (sem ampliar papéis).
    const { data: summaryCheck, error: accessError } = await userClient.rpc(
      "get_commercial_exhibitor_origins_summary",
      { p_project_id: projectId },
    );
    if (accessError || !summaryCheck?.capabilities?.canOpenSaleLinks) {
      return new Response(JSON.stringify({ error: "MAP_PERMISSION_DENIED" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    if (action === "sync_road_routes") {
      const osrmUrl = Deno.env.get("OSRM_BASE_URL")?.trim() || "";
      const googleKey = Deno.env.get("GOOGLE_MAPS_API_KEY")?.trim() || "";
      if (!osrmUrl && !googleKey) {
        return new Response(
          JSON.stringify({
            error: "ROUTING_PROVIDER_NOT_CONFIGURED",
            message: "Configure OSRM_BASE_URL (instância autorizada) ou GOOGLE_MAPS_API_KEY no ambiente.",
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const municipalities = (summaryCheck.municipalities ?? []) as Array<{
        ibgeCode: string;
        name: string;
        uf: string;
        lat: number;
        lng: number;
        isHeadquarters: boolean;
        hasRoadRoute: boolean;
      }>;

      const missing = municipalities.filter((m) => !m.isHeadquarters && !m.hasRoadRoute);
      const synced: string[] = [];
      const failed: Array<{ ibgeCode: string; reason: string }> = [];

      // Envia APENAS coordenadas públicas da sede municipal e perfil carro — nunca CNPJs.
      for (const mun of missing) {
        try {
          const computed = osrmUrl
            ? await fetchRoadRouteFromOsrm(osrmUrl, mun.lat, mun.lng)
            : await fetchRoadRouteFromGoogleRoutes(googleKey, mun.lat, mun.lng);

          const { error: upsertErr } = await serviceClient.from("origin_road_routes").upsert({
            origin_ibge_code: mun.ibgeCode,
            destination_key: PARK_DESTINATION.key,
            profile: "driving",
            provider: computed.provider,
            dataset_version: computed.datasetVersion,
            distance_meters: computed.distanceMeters,
            duration_seconds: computed.durationSeconds,
            geometry_geojson: { type: "LineString", coordinates: computed.coordinates },
            attribution: computed.attribution,
            computed_at: new Date().toISOString(),
          });
          if (upsertErr) throw upsertErr;
          synced.push(mun.ibgeCode);
        } catch (err) {
          failed.push({
            ibgeCode: mun.ibgeCode,
            reason: err instanceof Error ? err.message : "ROUTE_COMPUTE_FAILED",
          });
        }
      }

      return new Response(
        JSON.stringify({
          syncedCount: synced.length,
          failedCount: failed.length,
          synced,
          failed,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ error: "UNSUPPORTED_ACTION" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "INTERNAL_ERROR" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
