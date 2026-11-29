// Local QA entry outside the application bundle. Every backend read is synthetic.
import React from 'react';
import { _roots } from '@react-three/fiber';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../src/contexts/AuthProvider';
import { CapabilitiesProvider } from '../../src/contexts/CapabilitiesProvider';
import { OFFICIAL_REFERENCE_DATA as map } from '../../src/features/commercial-map/data/officialReference2026';
import { TIMELINE_PROJECT } from '../../src/features/commercial-map/timeline/timeline';
import Page from '../../src/pages/CommercialMapPage';
import { syntheticHistory } from './fixture';
import '../../src/index.css';

if (location.hostname !== '127.0.0.1' || import.meta.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54329')
  throw Error('Local QA server required');
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated' },
  org = 'qa-org';
const session = {
  user,
  access_token: 'fixture',
  refresh_token: 'fixture',
  expires_in: 3600,
  expires_at: Date.now() / 1000 + 3600,
  token_type: 'bearer',
};
localStorage.setItem('sb-127-auth-token', JSON.stringify(session));
const client = new QueryClient();
client.setQueryData(['commercial-map', 'full', user.id, org], {
  ...map,
  source: 'database',
  revision: 'timeline-qa',
  project: { ...map.project, id: TIMELINE_PROJECT, orgId: org },
});
const history = syntheticHistory(),
  fetchLocal = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin === location.origin || url.protocol === 'blob:' || url.protocol === 'data:')
    return fetchLocal(input, init);
  if (url.origin !== 'http://127.0.0.1:54329') throw Error('External network blocked in local fixture');
  const path = url.pathname.split('/').pop();
  // The park-weather acceptance harness intercepts only this loopback request.
  if (path === 'park_weather_read' && new URLSearchParams(location.search).has('weather-qa'))
    return fetchLocal('/__park_weather_fixture', {method:'POST',body: init?.body});
  const response =
    path === 'commercial_map_timeline'
      ? history
      : path === 'commercial_map_revision'
        ? 'timeline-qa'
        : path === 'org_members'
          ? [{ user_id: user.id, org_id: org, role: 'consulta', organizations: { nome: 'Fenasoja' } }]
          : path === 'user_capabilities'
            ? (new URLSearchParams(location.search).has('seller')
                ? ['map.view', 'map.manage_sales']
                : ['map.view']
              ).map((capability) => ({ capability }))
            : [];
  return Response.json(response);
};
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <AuthProvider>
      <CapabilitiesProvider>
        <MemoryRouter>
          <Page />
        </MemoryRouter>
      </CapabilitiesProvider>
    </AuthProvider>
  </QueryClientProvider>,
);

Object.assign(window, {
  // Exercise the same query notification as a refreshed inventory. This entry
  // and its in-memory client are only used by the loopback browser fixture.
  refreshFixtureLot: () => {
    client.setQueryData<typeof map>(['commercial-map', 'full', user.id, org], (previous) => {
      if (!previous) throw Error('Fixture inventory missing');
      const lots = previous.lots.slice();
      lots[0] = { ...lots[0], status: lots[0].status === 'AVAILABLE' ? 'SALE_OPEN' : 'AVAILABLE' };
      return { ...previous, lots };
    });
  },
  timelineCameraPose: () => {
    const root = _roots.get(document.querySelector('canvas')!)?.store.getState();
    const orbit = root?.controls as unknown as { target: { toArray(): number[] } } | undefined;
    return root && orbit
      ? { position: root.camera.position.toArray(), target: orbit.target.toArray(), zoom: root.camera.zoom }
      : null;
  },
});
