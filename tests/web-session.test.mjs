import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FamilyApi} from '../web/api.js';
const config={url:'https://test-project.supabase.co',key:'sb_publishable_TEST'};
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};}
test('session expiration notifies UI exactly once for parallel failures',async()=>{
 const pending=deferred(),api=new FamilyApi(config,()=>pending.promise);let cleared=0;api.access='old';api.onSessionExpired=()=>cleared++;
 const a=api.devices(),b=api.devices(),all=Promise.allSettled([a,b]);pending.resolve(new Response('{}',{status:401}));
 assert.ok((await all).every(r=>r.status==='rejected'));assert.equal(cleared,1);assert.equal(api.access,null);
});
test('old 401 cannot clear a new login',async()=>{
 const pending=deferred(),api=new FamilyApi(config,()=>pending.promise);let cleared=0;api.access='old';api.onSessionExpired=()=>cleared++;
 const result=assert.rejects(api.devices());api.access='new';pending.resolve(new Response('{}',{status:401}));await result;assert.equal(api.access,'new');assert.equal(cleared,0);
});
test('late success after logout is discarded',async()=>{
 const pending=deferred(),api=new FamilyApi(config,()=>pending.promise);api.access='old';const result=assert.rejects(api.devices());api.access=null;pending.resolve(new Response('[{"label":"old"}]'));await result;
});
test('session change during response body read discards old data',async()=>{
 const body=deferred(),started=deferred(),api=new FamilyApi(config,async()=>({ok:true,status:200,text:()=>{started.resolve();return body.promise;}}));api.access='old';const result=assert.rejects(api.devices());await started.promise;api.access='new';body.resolve('[]');await result;
});
