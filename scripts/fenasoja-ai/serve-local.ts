// Only invoked by real-http.mts with disposable local credentials.
import { handler } from '../../supabase/functions/fenasoja-ai/app.ts';
if (Deno.env.get('SUPABASE_URL') !== 'http://127.0.0.1:55313') throw new Error('Somente banco local');
Deno.serve({ hostname: '127.0.0.1', port: 55314 }, handler);
