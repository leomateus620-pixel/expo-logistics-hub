// Serve one verified thumbnail. Storage keys and signed URLs stay on the server.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const headers = { ...corsHeaders, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const unavailable = () => new Response(null, { status: 404, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return unavailable();
  try {
    const { scope, lot } = await req.json();
    if (
      typeof scope !== 'string' ||
      !/^[a-z0-9-]{1,64}$/.test(scope) ||
      typeof lot !== 'string' ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(lot)
    )
      return unavailable();
    const storage = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    const result = await storage.rpc('public_park_logo_object', { _view: scope, _lot: lot });
    if (result.error || typeof result.data !== 'string' || !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/i.test(result.data))
      return unavailable();
    const image = await storage.storage.from('commercial-sale-logos').download(result.data);
    if (image.error || image.data.type !== 'image/webp') return unavailable();
    return new Response(image.data, { headers: { ...headers, 'Content-Type': 'image/webp' } });
  } catch {
    return unavailable();
  }
});
