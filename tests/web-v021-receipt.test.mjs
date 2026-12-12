import test from 'node:test';import assert from 'node:assert/strict';import {reportReceipt,readReport} from '../web/report.js';
const t='2026-12-10T00:00:00Z',now=Date.parse(t)+1000;
const base={schema:1,captured_at:t,day:'2026-12-10',zone:'UTC',usage_available:true,baseline:false,apps:[{package:'a.b',label:'sample',system:false,minutes:0}],added:[],removed:[]};
const row=r=>readReport({report:r,updated_at:t});
test('basic report does not imply receipt of device extras',()=>{assert.deepEqual(reportReceipt(row(base),now),{apps:1,usage:true,icons:0,battery:false,device:false,location:false,stale:false});assert.equal(reportReceipt(null,now),null);});
test('receipt counts only normalized fields and rejects malformed extras',()=>{const r=reportReceipt(row({...base,battery:{level:49,charging:true},device_info:{manufacturer:'A',model:'B',android:'14',sdk:34,location_shared:false,location:{lat:35,lng:127}}}),now);assert.equal(r.battery,true);assert.equal(r.device,true);assert.equal(r.location,false);});
test('old and future timestamps are not treated as recent; no inference of online',()=>{assert.equal(reportReceipt(row(base),now+31*60000).stale,true);assert.equal(reportReceipt(row(base),now-6*60000).stale,true);assert.equal(reportReceipt(row(base),now).stale,false);});
