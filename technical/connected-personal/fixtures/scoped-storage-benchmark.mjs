// Disposable PostgreSQL benchmark only. No persistent tables or hosted access.
// Use identical layouts, keys, indexes and payload types for both variants.
// Replicate verified fixture histories across synthetic keys; not user traffic.
import assert from "node:assert/strict";
import {replayScopedDeltaHistory} from "../scoped-delta-storage.mjs";
const bytes=s=>new TextEncoder().encode(s).byteLength;
export async function benchmarkScopedStorage({sql,datasets,accounts=256}={}){
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 assert.equal(typeof sql,"function");assert.equal(accounts,256);
 assert(Array.isArray(datasets)&&datasets.length===2);
 assert.deepEqual(datasets.map(x=>x.domain),["training","nutrition"]);
 const full=[],candidate=[];
 for(const {scope,domain,chain,records} of datasets){
  assert(chain.length>=1&&chain.length<=64);assert.deepEqual(await replayScopedDeltaHistory({scope,domain,records}),chain);
  for(const e of chain)full.push({domain,revision:e.revision,encoded:JSON.stringify({revision:e.revision,baseDigest:e.baseDigest,digest:e.digest,kind:"snapshot",raw:e.raw})});
  for(const e of records)candidate.push({domain,revision:e.revision,encoded:JSON.stringify(e)});
 }
 const payload=rows=>{const s=JSON.stringify(rows);assert(bytes(s)<=1000000);return Buffer.from(s,"utf8").toString("hex");};
 const literal=rows=>"convert_from(decode('"+payload(rows)+"','hex'),'UTF8')::jsonb";
 const setup=(name,rows)=>"CREATE TEMP TABLE "+name+"(account_id uuid NOT NULL,domain text NOT NULL,revision integer NOT NULL,payload text NOT NULL,PRIMARY KEY(account_id,domain,revision)) ON COMMIT DROP; INSERT INTO "+name+" SELECT md5(g::text)::uuid,r->>'domain',(r->>'revision')::integer,r->>'encoded' FROM generate_series(1,256) g CROSS JOIN jsonb_array_elements("+literal(rows)+") r; ANALYZE "+name+";";
 const stats=name=>"(SELECT json_build_object('rows',count(*),'logicalBytes',sum(octet_length(payload)),'columnBytes',sum(pg_column_size(payload)),'relationBytes',pg_relation_size('pg_temp."+name+"'::regclass),'indexBytes',pg_indexes_size('pg_temp."+name+"'::regclass),'totalBytes',pg_total_relation_size('pg_temp."+name+"'::regclass)) FROM "+name+")";
 const sample=name=>"(SELECT json_agg(json_build_object('domain',domain,'revision',revision,'encoded',payload) ORDER BY domain,revision) FROM "+name+" WHERE account_id=md5('1')::uuid)";
 const statement="BEGIN; "+setup("bfit_bench_full",full)+setup("bfit_bench_delta",candidate)+" SELECT json_build_object('baseline',"+stats("bfit_bench_full")+",'candidate',"+stats("bfit_bench_delta")+",'fullReadback',"+sample("bfit_bench_full")+",'deltaReadback',"+sample("bfit_bench_delta")+"); ROLLBACK;";
 const result=JSON.parse(sql(statement));
 for(const [key,rows] of [["baseline",full],["candidate",candidate]]){
  const m=result[key];assert.equal(m.rows,accounts*rows.length);assert.equal(m.logicalBytes,accounts*rows.reduce((n,e)=>n+bytes(e.encoded),0));assert(m.columnBytes>0&&m.relationBytes>0&&m.indexBytes>0&&m.totalBytes>=m.relationBytes+m.indexBytes);
 }
 const order=rows=>[...rows].sort((a,b)=>a.domain.localeCompare(b.domain)||a.revision-b.revision);
 assert.deepEqual(result.fullReadback,order(full));assert.deepEqual(result.deltaReadback,order(candidate));
 for(const {scope,domain,chain} of datasets){
  const records=result.deltaReadback.filter(e=>e.domain===domain).map(e=>JSON.parse(e.encoded));
  assert.deepEqual(await replayScopedDeltaHistory({scope,domain,records}),chain);
 }
 assert.equal(sql("SELECT to_regclass('pg_temp.bfit_bench_full') IS NULL AND to_regclass('pg_temp.bfit_bench_delta') IS NULL"),"t");
 return {accounts,baseline:result.baseline,candidate:result.candidate};
}
