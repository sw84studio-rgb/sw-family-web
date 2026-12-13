import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FamilyApi} from '../web/api.js';
const config={url:'https://test-project.supabase.co',key:'sb_publishable_TEST'};
const response=(value,status=200)=>({ok:status>=200&&status<300,status,text:async()=>value===null?'':JSON.stringify(value)});
class MemoryStorage{
 constructor(){this.data=new Map();}
 getItem(k){return this.data.has(k)?this.data.get(k):null;}
 setItem(k,v){this.data.set(k,String(v));}
 removeItem(k){this.data.delete(k);}
}
const storageKey='sw-family-parent-session-v1:https://test-project.supabase.co';
test('login stores only the rotating refresh token, never the password or access token',async()=>{
 const storage=new MemoryStorage();
 const api=new FamilyApi(config,async()=>response({access_token:'access-secret',refresh_token:'refresh-secret',expires_in:3600,user:{is_anonymous:false}}),storage);
 await api.login('parent@example.com','password-not-stored');
 const stored=storage.getItem(storageKey);
 assert.ok(stored.includes('refresh-secret'));
 assert.ok(!stored.includes('access-secret'));
 assert.ok(!stored.includes('password-not-stored'));
 assert.equal(api.sessionPersisted,true);
});
test('stored session restores on a new page load and saves rotated refresh token',async()=>{
 const storage=new MemoryStorage();storage.setItem(storageKey,JSON.stringify({refresh_token:'old-refresh'}));
 const calls=[];
 const api=new FamilyApi(config,async(url,options)=>{calls.push({url,options});return response({access_token:'restored-access',refresh_token:'rotated-refresh',expires_in:3600,user:{is_anonymous:false}});},storage);
 assert.equal(await api.restoreSession(),true);
 assert.equal(api.access,'restored-access');
 assert.equal(JSON.parse(storage.getItem(storageKey)).refresh_token,'rotated-refresh');
 assert.match(calls[0].url,/grant_type=refresh_token/);
});
test('expired access token refreshes automatically before the next request',async()=>{
 const storage=new MemoryStorage();storage.setItem(storageKey,JSON.stringify({refresh_token:'old-refresh'}));
 const calls=[];
 const api=new FamilyApi(config,async(url,options)=>{
  calls.push({url,options});
  if(url.includes('/auth/v1/token?grant_type=refresh_token'))return response({access_token:'fresh-access',refresh_token:'next-refresh',expires_in:3600,user:{is_anonymous:false}});
  return response([]);
 },storage);
 api.access='expired-access';api.refreshToken='old-refresh';api.expiresAt=Date.now()-1000;
 assert.deepEqual(await api.devices(),[]);
 assert.equal(calls[1].options.headers.Authorization,'Bearer fresh-access');
});
test('a 401 transparently refreshes once and retries the original request',async()=>{
 const storage=new MemoryStorage();storage.setItem(storageKey,JSON.stringify({refresh_token:'old-refresh'}));
 const calls=[];let first=true;
 const api=new FamilyApi(config,async(url,options)=>{
  calls.push({url,options});
  if(url.includes('/auth/v1/token?grant_type=refresh_token'))return response({access_token:'fresh-access',refresh_token:'next-refresh',expires_in:3600,user:{is_anonymous:false}});
  if(first){first=false;return response({message:'expired'},401);}
  return response([]);
 },storage);
 api.access='old-access';api.refreshToken='old-refresh';
 assert.deepEqual(await api.devices(),[]);
 assert.equal(calls.length,3);
 assert.equal(calls[2].options.headers.Authorization,'Bearer fresh-access');
});
test('logout clears the persisted refresh token even when the server is unavailable',async()=>{
 const storage=new MemoryStorage();storage.setItem(storageKey,JSON.stringify({refresh_token:'old-refresh'}));
 const api=new FamilyApi(config,async()=>response({message:'offline'},500),storage);
 api.access='access';api.refreshToken='old-refresh';
 await assert.rejects(api.logout());
 assert.equal(storage.getItem(storageKey),null);
 assert.equal(api.access,null);
});
test('temporary network failure during session restore does not erase the saved token',async()=>{
 const storage=new MemoryStorage();storage.setItem(storageKey,JSON.stringify({refresh_token:'keep-this'}));
 const api=new FamilyApi(config,async()=>{throw new TypeError('Failed to fetch');},storage);
 await assert.rejects(api.restoreSession());
 assert.equal(JSON.parse(storage.getItem(storageKey)).refresh_token,'keep-this');
});
