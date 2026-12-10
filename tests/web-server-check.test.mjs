import assert from 'node:assert/strict';
import {FamilyApi,validateConfig} from '../web/api.js';
import {config} from '../web/config.js';
assert.deepEqual(validateConfig(config),config);
const ok=new FamilyApi(config,async (url,options)=>{assert.equal(url,config.url+'/auth/v1/settings');assert.equal(options.method,'GET');assert.equal(options.headers.apikey,config.key);assert.equal(options.headers.Authorization,undefined);return new Response('{}');});
assert.equal(await ok.checkServer(),true);
const bad=new FamilyApi(config,async()=>new Response('[]'));await assert.rejects(()=>bad.checkServer());
const fail=new FamilyApi(config,async()=>new Response('{}',{status:403}));await assert.rejects(()=>fail.checkServer());
console.log('server check: 4 scenarios passed (mock only)');
