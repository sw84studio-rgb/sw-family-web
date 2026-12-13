import test from 'node:test';
import assert from 'node:assert/strict';
import {FamilyApi} from '../web/api.js';
const config={url:'https://test-project.supabase.co',key:'sb_publishable_TEST'};
const id='8c23db81-377b-4af0-9e69-1234567890ab';
test('default transport preserves native fetch receiver across auth and data calls',async()=>{
 const original=globalThis.fetch;
 const calls=[];
 const replies=[{name:'GoTrue',version:'v2.test'}, {id}, {access_token:'test-token',refresh_token:'test-refresh',expires_in:3600,user:{is_anonymous:false}}, [], [], id, null];
 try{
  globalThis.fetch=function(url,options){
   'use strict';
   assert.equal(this,globalThis,'native fetch requires global receiver');
   calls.push({url,options});assert.ok(replies.length);
   const value=replies.shift();return Promise.resolve(new Response(value===null?null:JSON.stringify(value),{status:value===null?204:200}));
  };
  const api=new FamilyApi(config);
  assert.equal((await api.checkServer()).name,'GoTrue');
  await api.register('test@example.invalid','test-password');
  await api.login('test@example.invalid','test-password');
  assert.deepEqual(await api.devices(),[]);
  assert.deepEqual(await api.checkDatabase(),{table:'sw_family_devices',rowsReturned:0});
  assert.equal(await api.createCode('시험 기기'),id);
  await api.logout();assert.equal(api.access,null);
  assert.equal(calls.length,7);assert.equal(replies.length,0);
  for(const call of calls)assert.equal(call.options.headers.apikey,config.key);
  for(const call of calls.slice(0,3))assert.equal(call.options.headers.Authorization,undefined);
  for(const call of calls.slice(3))assert.equal(call.options.headers.Authorization,'Bearer test-token');
  assert.equal(calls[0].url,config.url+'/auth/v1/health');
  assert.equal(calls[4].url,config.url+'/rest/v1/sw_family_devices?select=id&limit=0');
 }finally{globalThis.fetch=original;}
});
