import {parseMinutes,evaluate} from './time-limit.js';
const form=document.getElementById('time-preview');
const result=document.getElementById('time-preview-result');
const fields=['daily-limit','daily-used','app-limit','app-used','group-limit','group-used'];
const $=id=>document.getElementById(id);
form.addEventListener('input',()=>{result.textContent='값 변경됨 · 다시 계산하세요.';});
form.addEventListener('submit',e=>{
 e.preventDefault();
 try{
  const values=fields.map(id=>parseMinutes($(id).value));
  const r=evaluate(...values,$('time-in-group').checked,$('time-exempt').checked);
  const labels={ALLOWED:`허용 판정 · 남은 ${r.remainingMinutes}분`,LIMIT_REACHED:'제한 판정 · 남은 0분',UNKNOWN:'판정 불가 · 필요한 사용량 확인 불가',EXEMPT:'항상 허용 예외 판정',UNLIMITED:'적용할 한도 없음'};
  const reasons=[r.dailyReached?'하루 전체 한도 도달':'',r.appReached?'앱 한도 도달':'',r.groupReached?'그룹 한도 도달':''].filter(Boolean);
  result.textContent=[labels[r.status],...reasons,'실제 기기에는 적용되지 않습니다.'].join(' · ');
 }catch(e){result.textContent='0~1440 사이 정수 또는 공란만 입력하세요.';}
});
