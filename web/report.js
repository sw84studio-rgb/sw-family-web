export function validIcon(v){return typeof v==='string'&&v.length>=16&&v.length<=16000&&v.length%4===0&&/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(v);}
export function readReport(row){
 if(row===null)return null;
 const r=row?.report;
 if(!r||r.schema!==1||!Array.isArray(r.apps)||r.apps.length>2000||!Array.isArray(r.added)||!Array.isArray(r.removed)||r.added.length>2000||r.removed.length>2000||typeof r.baseline!=='boolean'||typeof r.usage_available!=='boolean'||typeof r.captured_at!=='string'||typeof r.day!=='string'||typeof r.zone!=='string'||!Number.isFinite(Date.parse(r.captured_at))||!Number.isFinite(Date.parse(row.updated_at)))throw Error('보고서 형식 오류');
 const pkg=p=>typeof p==='string'&&p.length>0&&p.length<=255;
 const seen=new Set();
 for(const a of r.apps){if(!a||!pkg(a.package)||seen.has(a.package)||typeof a.label!=='string'||Array.from(a.label).length>120||typeof a.system!=='boolean'||!(a.minutes===null||(Number.isInteger(a.minutes)&&a.minutes>=0&&a.minutes<=1440)))throw Error('앱 보고서 형식 오류');seen.add(a.package);}
 if(!r.added.every(pkg)||!r.removed.every(pkg))throw Error('변경 목록 형식 오류');
 const battery=r.battery&&Number.isInteger(r.battery.level)&&r.battery.level>=0&&r.battery.level<=100&&typeof r.battery.charging==='boolean'?{level:r.battery.level,charging:r.battery.charging}:null;
 return {...r,battery,apps:r.apps.map(a=>({...a,icon_png:validIcon(a.icon_png)?a.icon_png:null})),updated_at:row.updated_at};
}
export function filterApps(apps,query,includeSystem){const q=String(query).trim().toLocaleLowerCase('ko-KR');return apps.filter(a=>(includeSystem||!a.system)&&(!q||`${a.label} ${a.package}`.toLocaleLowerCase('ko-KR').includes(q))).sort((a,b)=>a.label.localeCompare(b.label,'ko')||a.package.localeCompare(b.package));}
export function summarizeApps(report){if(!report)return null;const apps=report.apps.filter(a=>!a.system),known=apps.filter(a=>a.minutes!==null);return {total:apps.length,known:known.length,top:[...known].sort((a,b)=>b.minutes-a.minutes||a.package.localeCompare(b.package)).slice(0,3),added:report.baseline?report.added.length:null,removed:report.baseline?report.removed.length:null};}
