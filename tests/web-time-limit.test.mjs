import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseMinutes,evaluate} from '../web/time-limit.js';
test('minutes parse and validate',()=>{assert.equal(parseMinutes(''),null);assert.equal(parseMinutes('  '),null);assert.equal(parseMinutes('0000'),0);assert.equal(parseMinutes('1440'),1440);for(const s of ['1441','-1','1.5','1e2','+2','00000','가'])assert.throws(()=>parseMinutes(s));assert.throws(()=>evaluate(-1,0,null,null,null,null,false,true));assert.throws(()=>evaluate(null,null,null,null,null,1441,false,false));});
test('all 186624 combinations match policy invariants',()=>{
 const nums=[null,0,1,30,60,1440];let checks=0;
 for(const l of nums)for(const u of nums)for(const a of nums)for(const v of nums)for(const g of nums)for(const w of nums)for(const i of [false,true])for(const e of [false,true]){
  const r=evaluate(l,u,a,v,g,w,i,e);checks++;
  const eq=(status,remainingMinutes,dailyReached=false,appReached=false,groupReached=false)=>assert.deepEqual(r,{status,remainingMinutes,dailyReached,appReached,groupReached});
  if(e){eq('EXEMPT',null);continue;}
  const d=l!==null&&(l===0||(u!==null&&u>=l)),p=a!==null&&(a===0||(v!==null&&v>=a)),q=i&&g!==null&&(g===0||(w!==null&&w>=g));
  if(d||p||q){eq('LIMIT_REACHED',0,d,p,q);continue;}
  if((l!==null&&u===null)||(a!==null&&v===null)||(i&&g!==null&&w===null)){eq('UNKNOWN',null);continue;}
  if(l===null&&a===null&&(!i||g===null)){eq('UNLIMITED',null);continue;}
  eq('ALLOWED',Math.min(l===null?1441:l-u,a===null?1441:a-v,!i||g===null?1441:g-w));
 }
 assert.equal(checks,186624);
});
