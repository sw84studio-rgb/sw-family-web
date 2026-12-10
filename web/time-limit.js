// Same policy semantics as Android TimeLimitRules. Synthetic inputs only.
export function parseMinutes(raw){
 const value=raw==null?'':String(raw).trim();
 if(!value)return null;
 if(!/^[0-9]{1,4}$/.test(value))throw new RangeError('0~1440');
 const n=Number(value);validate(n);return n;
}
function validate(n){if(n!==null&&(!Number.isInteger(n)||n<0||n>1440))throw new RangeError('0~1440');}
export function evaluate(dailyLimit,dailyUsed,appLimit,appUsed,groupLimit,groupUsed,inGroup,exempt){
 [dailyLimit,dailyUsed,appLimit,appUsed,groupLimit,groupUsed].forEach(validate);
 const result=(status,remainingMinutes,reached=[false,false,false])=>({status,remainingMinutes,dailyReached:reached[0],appReached:reached[1],groupReached:reached[2]});
 if(exempt)return result('EXEMPT',null);
 const limits=[dailyLimit,appLimit,inGroup?groupLimit:null], used=[dailyUsed,appUsed,groupUsed], reached=[false,false,false];
 let unknown=false,active=false,remaining=null;
 for(let i=0;i<3;i++){
  if(limits[i]===null)continue;
  active=true;
  if(limits[i]===0){reached[i]=true;remaining=0;continue;}
  if(used[i]===null){unknown=true;continue;}
  const left=Math.max(0,limits[i]-used[i]);reached[i]=left===0;remaining=remaining===null?left:Math.min(remaining,left);
 }
 if(reached.some(Boolean))return result('LIMIT_REACHED',0,reached);
 if(unknown)return result('UNKNOWN',null);
 return result(active?'ALLOWED':'UNLIMITED',remaining);
}
