export function contactNumber(value){
 if(value===null)return null;
 if(typeof value!=='string'||!/^\+?[0-9]{7,15}$/.test(value)||/[^+0-9]/.test(value))throw Error('전화번호는 숫자 7~15자리 또는 국제번호로 입력하세요.');
 return value;
}
export function contactInput(value){const n=value.trim().replace(/[ -]/g,'');return n?contactNumber(n):null;}
export function readContacts(rows,id){if(!Array.isArray(rows)||rows.length>1)throw Error('연락처 응답 오류');if(!rows.length)return {contact1:null,contact2:null};const r=rows[0];if(!r||r.device_id!==id)throw Error('연락처 기기 오류');return {contact1:contactNumber(r.contact1),contact2:contactNumber(r.contact2)};}
