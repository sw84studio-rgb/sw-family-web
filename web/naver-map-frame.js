// This document is sandboxed with scripts only, no same-origin access to parent/session.
(()=>{
 const CLIENT_ID='hor01h38gh';
 const hostOrigin=location.origin;
 const note=document.getElementById('note'), controls=['normal','satellite','center'].map(id=>document.getElementById(id));
 let point=null,map=null,started=false,failed=false;
 const send=(type,extra={})=>parent.postMessage({type,...extra},hostOrigin);
 function fail(reason){if(failed)return;failed=true;controls.forEach(b=>b.disabled=true);note.textContent='지도 연결 실패';send('sw-map-error',{reason});}
 window.navermap_authFailure=()=>fail('auth');
 window.swFamilyInitMap=()=>{
  if(!point||failed)return;
  try{
   const m=window.naver.maps;const center=new m.LatLng(point.lat,point.lng);
   map=new m.Map('map',{center,zoom:16,zoomControl:true,mapTypeId:m.MapTypeId.NORMAL});
   new m.Marker({map,position:center});
   if(point.accuracy_m>0&&point.accuracy_m<=100000)new m.Circle({map,center,radius:point.accuracy_m,strokeColor:'#365d94',strokeOpacity:.55,strokeWeight:1,fillColor:'#527db6',fillOpacity:.12});
   controls[0].onclick=()=>map.setMapTypeId(m.MapTypeId.NORMAL);
   controls[1].onclick=()=>map.setMapTypeId(m.MapTypeId.SATELLITE);
   controls[2].onclick=()=>map.setCenter(center);
   controls.forEach(b=>b.disabled=false);note.textContent='마지막 위치 · 정확도 약 '+Math.round(point.accuracy_m)+'m · 실시간 아님';
   send('sw-map-initialized');
  }catch{fail('sdk');}
 };
 addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==hostOrigin||started||e.data?.type!=='sw-map-coordinate')return;
  const {lat,lng,accuracy_m}=e.data;
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180||!Number.isFinite(accuracy_m)||accuracy_m<0){fail('coordinate');return;}
  started=true;point={lat,lng,accuracy_m};const script=document.createElement('script');script.src='https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId='+encodeURIComponent(CLIENT_ID)+'&callback=swFamilyInitMap';script.referrerPolicy='origin';script.onerror=()=>fail('network');document.head.append(script);
 });
 if(parent!==window)send('sw-map-ready');
})();
