(() => {
 const endpoint = '/api/shared-alljoint';
 const maxBytes = 50 * 1024 * 1024;
 const partBytes = 384 * 1024;
 const encoder = new TextEncoder();
 const sharedFields = ['key','iso','sheet','joint','date','dateState','done','parRemark','groundWeldReference','jointStatus','nps','line','scope','spool1','spool2','row'];
 let lastVersion = '', refreshing = false;
 function fileDate(name) {
  const match=String(name||'').match(/(?:^|[^\d])((?:19|20)\d{2})[._-]?(\d{2})[._-]?(\d{2})/u);
  if(!match)return '';
  const date=match.slice(1,4).join('-'), check=new Date(date+'T00:00:00Z');
  return Number.isFinite(check.valueOf()) && check.toISOString().slice(0,10)===date?date:'';
 }
 window.JettyAlljointHeader=(source,data)=>{
  const label=document.getElementById('active-alljoint-file'), date=document.getElementById('active-alljoint-date');
  if(!label||!date)return;
  const shared=source==='공용 ALLJOINT';
  const file=shared?data?.filename:source;
  const updated=shared&&data?.updatedAt?new Date(data.updatedAt):null;
  const info=[];
  const basis=fileDate(file);
  if(basis)info.push('파일 기준일 '+basis);
  if(updated&&Number.isFinite(updated.valueOf()))info.push('공용 갱신 '+updated.toLocaleString('ko-KR'));
  if(!info.length&&source)info.push('파일 기준일 미확인');
  label.textContent=source?(shared?'공용 · ':'직접 로드 · ')+(file||'파일명 미기록'):'미등록';
  label.title=file||'';
  date.textContent=info.join(' · ');
 };

 async function refresh() {
  if (refreshing || !window.ParApp?.project || ParApp.busy || JettyWeldStatus.loading) return;
  refreshing = true;
  const status = document.getElementById('shared-alljoint-status');
  try {
   const response = await fetch(endpoint, {cache:'no-store', signal:AbortSignal.timeout(15000)});
   if (response.status === 404) {status.textContent='공용 ALLJOINT 미등록'; return;}
   if (!response.ok) throw new Error('공용 ALLJOINT 연결 실패');
   const data = await response.json();
   if (ParApp.busy || JettyWeldStatus.loading) return;
   if (data.updatedAt !== lastVersion || JettyWeldStatus.sourceName !== data.sourceName) {
    if(data.version){
     data.records=[];
     for(let i=0;i<data.parts;i+=4){
      const chunks=await Promise.all(Array.from({length:Math.min(4,data.parts-i)},(_,offset)=>
       fetch(endpoint+'?version='+data.version+'&part='+(i+offset),{signal:AbortSignal.timeout(20000)})
        .then(response=>{if(!response.ok)throw new Error('공용 ALLJOINT를 동기화하지 못했습니다. 다시 시도하십시오.');return response.json();})
      ));
      for(const chunk of chunks)for(const row of chunk)data.records.push(row);
     }
    }
    if (ParApp.busy || JettyWeldStatus.loading) return;
    JettyWeldStatus.restore(data);
    JettyWeldStatus.repaint();
    lastVersion = data.updatedAt;
   }
   status.textContent = '공용 ALLJOINT · ' + new Date(data.updatedAt).toLocaleString();
  } catch (error) {
   status.textContent = error.message;
  } finally {refreshing = false;}
 }
 function parse(file) {
  if (!/\.xlsx$/i.test(file.name) || file.size > maxBytes) throw new Error('50 MiB 이하 ALLJOINT .xlsx를 선택하십시오.');
  const blob = new Blob(['const Core=('+JettyStatusCoreFactory.toString()+')();self.onmessage=async e=>{try{postMessage({data:await Core.parseXlsx(e.data)});}catch(error){postMessage({error:error.message});}};'],{type:'text/javascript'});
  const url = URL.createObjectURL(blob);
  return new Promise((resolve,reject)=>{
   let worker;
   function finish(callback,value){worker?.terminate();URL.revokeObjectURL(url);callback(value);}
   try {worker = new Worker(url);} catch (error) {finish(reject,error);return;}
   worker.onmessage = e => e.data.error ? finish(reject,new Error(e.data.error)) : finish(resolve,e.data.data);
   worker.onerror = e => finish(reject,new Error(e.message||'ALLJOINT 읽기 실패'));
   file.arrayBuffer().then(buffer=>worker.postMessage(buffer,[buffer])).catch(error=>finish(reject,error));
  });
 }
 async function upload(event) {
  event.preventDefault();
  const form = event.currentTarget, button = form.querySelector('button[type=submit]'), error = document.getElementById('shared-admin-status');
  const file = form.elements.namedItem('file').files[0], password = form.elements.namedItem('password');
  button.disabled=true;
  try {
   error.textContent='ALLJOINT 양식 확인 중…';
   const parsed=await parse(file), groups=new Map();
   const records=parsed.records.map(row=>{
    const result=Object.fromEntries(sharedFields.filter(field=>row[field]!=null).map(field=>[field,row[field]]));
    if(!row.done)result.date='';
    const values=JSON.stringify([row.cap1,row.cap2,row.dateState,row.date]);
    let group=groups.get(row.key);
    if(!group){group=new Map();groups.set(row.key,group);}
    if(!group.has(values))group.set(values,group.size);
    result.conflictGroup=group.get(values);
    return result;
   });
   const parts=[];
   let lines=[],size=2,total=0;
   function flush(){
    if(!lines.length)return;
    parts.push('['+lines.join(',')+']');
    total+=size;
    lines=[];size=2;
   }
   for(const record of records){
    const line=JSON.stringify(record),bytes=encoder.encode(line).byteLength;
    if(lines.length && (size+bytes+1>partBytes||lines.length>=1500))flush();
    size+=bytes+(lines.length?1:0);lines.push(line);
   }
   flush();
   if(!parts.length)throw new Error('공용 ALLJOINT에 등록할 유효한 조인트가 없습니다.');
   if(total>maxBytes)throw new Error('추출한 공용 데이터가 50 MiB를 초과했습니다.');
   const id=crypto.randomUUID(), url=endpoint+'?version='+id;
   const headers={'Content-Type':'application/json',Authorization:'Bearer '+password.value,'X-Alljoint-Filename':encodeURIComponent(file.name)};
   async function send(method,suffix,body) {
    const response=await fetch(url+suffix,{method,headers,body,signal:AbortSignal.timeout(20000)});
    if(response.status===409)return null;
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||'공용 갱신 실패 ('+response.status+')');
    return result;
   }
   let result;
   try {
    for(let i=0;i<parts.length;i+=4){
     error.textContent='공용 ALLJOINT 저장 중 · '+Math.floor(i*100/parts.length)+'%';
     const batch=await Promise.allSettled(parts.slice(i,i+4).map((body,offset)=>send('PUT','&part='+(i+offset),body)));
     const failed=batch.find(item=>item.status==='rejected');
     if(failed)throw failed.reason;
    }
    error.textContent='공용 최신본 적용 중…';
    for(const delay of [0,1000,3000,6000,12000]){
     if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
     result=await send('POST','&parts='+parts.length);
     if(result)break;
    }
    if(!result)throw new Error('공용 조각 확인이 지연되고 있습니다. 다시 시도하십시오.');
   }catch(failure){
    await send('DELETE','').catch(()=>{});
    throw failure;
   }
   form.reset();
   error.textContent='갱신 완료 · '+result.rows.toLocaleString()+'행';
   await refresh();
  }catch(e){error.textContent=e.message;}
  finally{password.value='';button.disabled=false;}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  if(location.hash.startsWith('#'))return;
  document.getElementById('shared-alljoint-open').onclick=()=>document.getElementById('shared-alljoint-dialog').showModal();
  document.getElementById('shared-alljoint-close').onclick=()=>document.getElementById('shared-alljoint-dialog').close();
  document.getElementById('shared-alljoint-refresh').onclick=refresh;
  document.getElementById('shared-alljoint-form').onsubmit=upload;
  const startup=setInterval(()=>{if(window.ParApp?.project){clearInterval(startup);refresh();}},250);
  setInterval(()=>{if(!document.hidden)refresh();},300000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 });
})();
