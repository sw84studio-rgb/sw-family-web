export function validIcon(v){return typeof v==='string'&&v.length>=16&&v.length<=16000&&v.length%4===0&&/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(v);}
export function readDeviceInfo(d){
 if(!d||typeof d!=="object"||Array.isArray(d))return null;
 const validText=v=>typeof v==='string'&&v.length<=100;
 if(!validText(d.manufacturer)||!validText(d.model)||!validText(d.android)||!Number.isInteger(d.sdk)||d.sdk<29||d.sdk>200)return null;
 const flag=v=>typeof v==='boolean'?v:null;
 const raw=d.location;
 const location=d.location_shared===true&&d.location_permission===true&&d.background_location_permission===true&&raw&&Number.isFinite(raw.lat)&&Math.abs(raw.lat)<=90&&Number.isFinite(raw.lng)&&Math.abs(raw.lng)<=180&&Number.isFinite(raw.accuracy_m)&&raw.accuracy_m>=0&&typeof raw.measured_at==='string'&&Number.isFinite(Date.parse(raw.measured_at))?{lat:raw.lat,lng:raw.lng,accuracy_m:raw.accuracy_m,measured_at:raw.measured_at}:null;
 return {manufacturer:d.manufacturer,model:d.model,android:d.android,sdk:d.sdk,screen_interactive:flag(d.screen_interactive),usage_permission:flag(d.usage_permission),notification_permission:flag(d.notification_permission),location_shared:flag(d.location_shared),location_permission:flag(d.location_permission),background_location_permission:flag(d.background_location_permission),location};
}
export function isCountedApp(a){return !a.system&&a.package!=='kr.sw.family'&&a.package!=='kr.sw.family.admin';}
export function readReport(row){
 if(row===null)return null;
 const r=row?.report;
 if(!r||r.schema!==1||!Array.isArray(r.apps)||r.apps.length>2000||!Array.isArray(r.added)||!Array.isArray(r.removed)||r.added.length>2000||r.removed.length>2000||typeof r.baseline!=='boolean'||typeof r.usage_available!=='boolean'||typeof r.captured_at!=='string'||typeof r.day!=='string'||typeof r.zone!=='string'||!Number.isFinite(Date.parse(r.captured_at))||!Number.isFinite(Date.parse(row.updated_at)))throw Error('보고서 형식 오류');
 const pkg=p=>typeof p==='string'&&p.length>0&&p.length<=255;
 const seen=new Set();
 for(const a of r.apps){if(!a||!pkg(a.package)||seen.has(a.package)||typeof a.label!=='string'||Array.from(a.label).length>120||typeof a.system!=='boolean'||!(a.minutes===null||(Number.isInteger(a.minutes)&&a.minutes>=0&&a.minutes<=1440)))throw Error('앱 보고서 형식 오류');seen.add(a.package);}
 if(!r.added.every(pkg)||!r.removed.every(pkg))throw Error('변경 목록 형식 오류');
 const battery=r.battery&&Number.isInteger(r.battery.level)&&r.battery.level>=0&&r.battery.level<=100&&typeof r.battery.charging==='boolean'?{level:r.battery.level,charging:r.battery.charging}:null;
 return {...r,battery,device_info:readDeviceInfo(r.device_info),apps:r.apps.map(a=>({...a,icon_png:validIcon(a.icon_png)?a.icon_png:null})),updated_at:row.updated_at};
}
export function filterApps(apps,query,includeSystem){const q=String(query).trim().toLocaleLowerCase('ko-KR');return apps.filter(a=>(includeSystem||!a.system)&&(!q||`${a.label} ${a.package}`.toLocaleLowerCase('ko-KR').includes(q))).sort((a,b)=>a.label.localeCompare(b.label,'ko')||a.package.localeCompare(b.package));}
export function summarizeApps(report){if(!report)return null;const apps=report.apps.filter(a=>!a.system),known=apps.filter(a=>a.minutes!==null);return {total:apps.length,known:known.length,top:[...known].sort((a,b)=>b.minutes-a.minutes||a.package.localeCompare(b.package)).slice(0,3),added:report.baseline?report.added.length:null,removed:report.baseline?report.removed.length:null};}

// Receipt reflects the actual authenticated read-back, not the child upload acknowledgement.
export function reportReceipt(report, now=Date.now()) {
 if(!report)return null;
 const captured=Date.parse(report.captured_at),stored=Date.parse(report.updated_at);
 const age=Math.max(now-captured,now-stored);
 return {apps:report.apps.length,usage:report.usage_available&&report.apps.some(a=>isCountedApp(a)&&a.minutes!==null),icons:report.apps.filter(a=>a.icon_png).length,battery:report.battery!==null,device:report.device_info!==null,location:!!report.device_info?.location,stale:!Number.isFinite(age)||age>30*60*1000||captured>now+5*60*1000||stored>now+5*60*1000};
}

export function readUsageHistory(rows){
 if(!Array.isArray(rows)||rows.length>7)throw Error('날짜별 기록 응답 오류');
 const days=new Set();return rows.map(row=>{const r=readReport(row);if(!r||!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||r.day!==row.day||days.has(row.day))throw Error('날짜별 기록 형식 오류');days.add(row.day);
 const known=r.apps.filter(a=>isCountedApp(a)&&a.minutes!==null);
 return {day:r.day,total:r.usage_available&&known.length?known.reduce((n,a)=>n+a.minutes,0):null,apps:known.filter(a=>a.minutes>0).map(a=>({package:a.package,label:a.label,minutes:a.minutes})).sort((a,b)=>b.minutes-a.minutes),updated_at:r.updated_at};}).sort((a,b)=>b.day.localeCompare(a.day));
}
