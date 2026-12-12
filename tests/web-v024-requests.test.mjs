import test from 'node:test';import assert from 'node:assert/strict';import {FamilyApi} from '../web/api.js';
const id='a2345678-1234-1234-1234-123456789abc', date='2026-12-11T00:00:00Z';
const row={id,device_id:id,app_package:null,created_at:date,expires_at:date,state:'approved',approved_minutes:15,decided_at:date};
test('approved results require a valid decision timestamp',async()=>{let result=[row];const api=new FamilyApi({url:'https://test.supabase.co',key:'sb_publishable_test'},async()=>({ok:true,status:200,text:async()=>JSON.stringify(result)}));api.access='parent';assert.deepEqual(await api.timeRequests(id),[row]);result=[{...row,decided_at:null}];await assert.rejects(api.timeRequests(id));});
