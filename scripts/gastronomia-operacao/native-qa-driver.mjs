// Adapter for the operation report fixtures inside the native concurrency test's temporary cluster.
import assert from 'node:assert/strict';
import postgres from 'postgres';

export class PGlite {
  constructor() {
    const {GASTRO_NATIVE_QA_SOCKET:host, GASTRO_NATIVE_QA_DB:database} = process.env;
    assert.match(host || '', /^\/tmp\/gastro-db-[a-zA-Z0-9]+$/);
    assert.ok(['finance_qa','beverage_qa'].includes(database));
    this.db = postgres({host,port:55489,user:'postgres',database,max:1,onnotice:()=>{},
      types:{json:{to:114,from:[114,3802],serialize:value=>typeof value==='string'?value:JSON.stringify(value),parse:JSON.parse}}
    });
  }
  exec(sql) {
    // PostgreSQL roles are shared cluster-wide, while each PGlite test starts a fresh cluster.
    if (sql.includes('CREATE SCHEMA auth;')) sql=sql.replace(/CREATE ROLE (anon|authenticated);/g,'');
    return this.db.unsafe(sql);
  }
  async query(sql,params=[]) {return {rows:await this.db.unsafe(sql,params)};}
  close() {return this.db.end({timeout:5});}
}
