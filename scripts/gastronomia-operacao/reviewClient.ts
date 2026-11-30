import { PostgrestClient } from '@supabase/postgrest-js';

// Run the Agenda selector through the actual PostgREST query builder with loopback-only fixtures.
const agenda = new PostgrestClient(window.location.origin, {fetch: (input) => {
 const url = new URL(input.toString());
 const stream = url.searchParams.get('start_time') === 'is.null' ? 'legacy' : 'scheduled';
 url.pathname = '/scripts/gastronomia-operacao/agenda-' + stream + '.data';
 return fetch(url, {headers:{Accept:'application/json'}});
}});
const url='/__gastro_review/';
async function request(path:string,body?:unknown) {
 const r=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{})});
 return r.json();
}
type Listener=()=>void;
const changes=window;
export const supabase={
 channel:()=>{let notify:Listener|undefined;const channel={on:(_event:string,_filter:unknown,callback:Listener)=>{notify=callback;return channel;},
   subscribe:()=>{if(notify) changes.addEventListener('gastro-review-map-revision',notify);return channel;},
   remove:()=>{if(notify) changes.removeEventListener('gastro-review-map-revision',notify);}};return channel;},
 removeChannel:(channel:{remove:()=>void})=>channel.remove(),
 rpc:(name:string,args:unknown)=>request(name,args),
 auth:{getUser:async()=>({data:{user:{id:'review-user'}},error:null})},
 from:(name:string)=>{if(name==='gastro_map_revisions'){
   const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:{revision:0},error:null})};return query;
 }if(name==='cronograma_eventos')return agenda.from(name);const filters:Record<string,string>={};const builder={select:()=>builder,eq:(k:string,v:string)=>{filters[k]=v;return builder;},single:()=>request('statement',filters)};return builder;},
};
