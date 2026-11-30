import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
import { createReviewDatabase } from './review-db.mjs';
const root = process.cwd();
export default defineConfig({
  cacheDir: path.join(root,'node_modules/.vite-gastronomia-operacao'),
  plugins: [react(), { name: 'gastronomia-local-review', configureServer(server) {
    const setup=createReviewDatabase();
    setup.catch(error=>server.config.logger.error(String(error)));
    server.middlewares.use('/__gastro_review', async (req,res)=>{
      res.setHeader('Content-Type','application/json');
      try {
        if(req.method!=='POST' || req.headers.origin!=='http://127.0.0.1:4188') throw Error('Origem do teste inválida');
        const name=(req.url||'').slice(1);
        if(!/^gastro_[a-z_]+$/.test(name) && name!=='statement') throw Error('Operação desconhecida');
        const {db}=await setup;
        const parts=[];for await(const part of req) parts.push(part);
        const args=JSON.parse(Buffer.concat(parts).toString() || '{}');
        const keys=Object.keys(args);
        if(!keys.every(k=>/^p_[a-z_]+$/.test(k)) && name!=='statement') throw Error('Argumentos inválidos');
        const sql=name==='statement'?"SELECT jsonb_build_object('statement',statement) value FROM gastro_fin_statements WHERE project_id=$1 AND event_id=$2":
          'SELECT '+name+'('+keys.map((k,i)=>k+'=> $'+(i+1)).join(',')+') value';
        const values=name==='statement'?[args.project_id,args.event_id]:keys.map(k=>args[k]);
        const result=await db.query(sql,values);
        res.end(JSON.stringify({data:result.rows[0]?.value,error:null}));
      } catch(error) {res.end(JSON.stringify({data:null,error:{message:String(error)}}));}
    });
    server.middlewares.use((req, _, next) => {
      if (req.url?.startsWith('/comissoes/')) req.url = '/scripts/gastronomia-operacao/review.html';
      next();
    });
  } }],
  resolve: {alias: [
    {find:'@/integrations/supabase/client',replacement:path.join(root,'scripts/gastronomia-operacao/reviewClient.ts')},
    {find:'@/hooks/useCurrentOrg',replacement:path.join(root,'scripts/gastronomia-operacao/reviewOrg.ts')},
    {find:'@/hooks/useCapabilities',replacement:path.join(root,'scripts/gastronomia-operacao/reviewCaps.ts')},
    {find:'@/hooks/useAuth',replacement:path.join(root,'scripts/gastronomia-operacao/reviewAuth.ts')},
    {find:'@',replacement:path.join(root,'src')},
  ]},
  optimizeDeps: {entries:['scripts/gastronomia-operacao/review.html']},
  server: {host:'127.0.0.1',port:4188,strictPort:true},
});
