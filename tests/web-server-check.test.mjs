import assert from 'node:assert/strict';
import {FamilyApi,validateConfig} from '../web/api.js';
import {config} from '../web/config.js';

const health={version:'v2.60.7',name:'GoTrue',description:'GoTrue is a user registration and authentication API'};
const ok=new FamilyApi(config,async (url,options)=>{
  assert.equal(url,config.url+'/auth/v1/health');
  assert.equal(options.method,'GET');
  assert.equal(options.headers.apikey,config.key);
  assert.equal(options.headers.Authorization,undefined);
  return new Response(JSON.stringify(health));
});
assert.deepEqual(validateConfig(config),config);
assert.deepEqual(await ok.checkServer(),health);

const malformed=new FamilyApi(config,async()=>new Response(JSON.stringify({name:'PostgREST',version:'1'})));
await assert.rejects(()=>malformed.checkServer(),/Health 응답 형식 오류/);

const unavailable=new FamilyApi(config,async()=>new Response(JSON.stringify({message:'unavailable'}),{status:503}));
await assert.rejects(()=>unavailable.checkServer(),/HTTP 503/);

const db=new FamilyApi(config,async(url,options)=>{
  assert.equal(url,config.url+'/rest/v1/sw_family_devices?select=id&limit=0');
  assert.equal(options.method,'GET');
  assert.equal(options.headers.apikey,config.key);
  assert.equal(options.headers.Authorization,'Bearer parent-token');
  assert.equal(options.body,undefined);
  return new Response('[]');
});
db.access='parent-token';
assert.deepEqual(await db.checkDatabase(),{table:'sw_family_devices',rowsReturned:0});

const dbDenied=new FamilyApi(config,async()=>new Response(JSON.stringify({message:'permission denied'}),{status:403}));
dbDenied.access='parent-token';
await assert.rejects(()=>dbDenied.checkDatabase(),/HTTP 403/);

console.log('server check: Auth Health + authenticated zero-row Data API probe passed (mock only)');
