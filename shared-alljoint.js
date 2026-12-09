(() => {
 const endpoint = '/api/shared-alljoint';
 const sharedFields = ['key','iso','sheet','joint','date','dateState','done','parRemark','groundWeldReference','jointStatus','nps','line','scope','spool1','spool2','row'];
 let lastVersion = '', refreshing = false;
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
  if (!/\.xlsx$/i.test(file.name) || file.size > 150*1024*1024) throw new Error('150 MB 이하 ALLJOINT .xlsx를 선택하십시오.');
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
   error.textContent='공용 ALLJOINT 저장 중…';
   const response=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+password.value},body:JSON.stringify({records})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'갱신 실패');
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
