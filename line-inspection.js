(() => {
 const selections = new WeakMap();
 const option = (id) => document.getElementById(id);
 function nearest(map, points, x, y) {
  let best;
  for (let i=1;i<points.length;i++) {
   const p=points[i-1], q=points[i];
   if (![p.e,p.n,q.e,q.n].every(Number.isFinite)) continue;
   const a=map.screen(p), b=map.screen(q), dx=b.x-a.x, dy=b.y-a.y;
   const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
   const hit={t,i,d:Math.hypot(x-a.x-t*dx,y-a.y-t*dy)};
   if (!best || hit.d<best.d) best=hit;
  }
  return best;
 }
 function visible(map,edge) {
  return map.mode==='model' && (map.canvas.id==='route-canvas' || option('show-nav-joints')?.checked!==false) &&
   (!window.ParApp || ParApp.edgeVisible(edge)) && (!edge.review || option('show-review')?.checked!==false);
 }
 function pick(map,x,y,touch) {
  if (map.mode!=='model' || map.hitsAt(x,y,touch).length) return false;
  const hits=state.routeEdges.filter(edge=>visible(map,edge)).map(edge=>({edge,hit:nearest(map,edge.points||[],x,y)}))
    .filter(item=>item.hit && item.hit.d<=(touch?17:10)).sort((a,b)=>a.hit.d-b.hit.d);
  if (!hits.length) return false;
  const candidates=new Map();
  for (const item of hits) if(!candidates.has(item.edge.page)) candidates.set(item.edge.page,item);
  const items=[...candidates.values()];
  const previous=selections.get(map);
  const index=previous&&Math.hypot(previous.x-x,previous.y-y)<8&&previous.items.map(item=>item.edge.page).join()===items.map(item=>item.edge.page).join()?(previous.index+1)%items.length:0;
  map.clearSelection(false);
  selections.set(map,{x,y,items,index});
  map.draw();
  return true;
 }
 function draw(map) {
  if(map._pdfLayers)return;
  const selection=selections.get(map);
  if (!selection) return;
  const {edge,hit}=selection.items[selection.index];
  if (!state.routeEdges.includes(edge)||!visible(map,edge)) {selections.delete(map);return;}
  const a=map.screen(edge.points[hit.i-1]),b=map.screen(edge.points[hit.i]);
  const x=a.x+(b.x-a.x)*hit.t,y=a.y+(b.y-a.y)*hit.t,W=map.width,H=map.height;
  if(x<0||x>W||y<0||y>H||W<100||H<95)return;
  const identity=state.pageIdentities.find(id=>id.pdfPage===edge.page);
  const drawing=identity?.drawingInfo?.values?.dwg||identity?.isoNo||edge.isoNo||edge.sourceDocument||'도면번호 미확인';
  const iso=identity?.isoNo;
  const sheet=identity?.sheetNo==null?'SHT 미확인':'SHT '+String(identity.sheetNo).padStart(2,'0');
  const labels=[String(drawing), (iso&&iso!==drawing?iso+'  ·  ':'')+sheet];
  if(selection.items.length>1)labels.push((selection.index+1)+' / '+selection.items.length+' 겹친 도면 · 다시 클릭');
  const c=map.ctx,size=Math.max(15,Math.min(22,W*.018)),pad=11,maxWidth=Math.min(W-20,Math.max(268,W*.52));
  c.save();c.font='bold '+size+'px Arial, Malgun Gothic, sans-serif';
  const capWidth=(str)=>{if(c.measureText(str).width<=maxWidth-pad*2)return str;while(str.length>1&&c.measureText(str+'…').width>maxWidth-pad*2)str=str.slice(0,-1);return str+'…';};
  const lines=labels.map(capWidth),w=Math.min(maxWidth,Math.max(...lines.map(str=>c.measureText(str).width))+pad*2),lineHeight=size*1.32,h=pad*2+lines.length*lineHeight;
  const span=Math.min(130,Math.max(58,W*.12)),left=Math.min(W-w-10,Math.max(10,x<W/2?x+span:x-span-w)),top=Math.min(H-h-8,Math.max(8,y+(y<H*.48?span*.62:-span*.62-h)));
  c.lineJoin='round';c.lineCap='round';c.strokeStyle='#ef8f19';c.lineWidth=5;
  c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
  c.strokeStyle='#183f64';c.lineWidth=2.5;c.beginPath();c.moveTo(x,y);c.lineTo(left<x?left+w:left,top+h/2);c.stroke();
  c.fillStyle='#fff';c.fillRect(left,top,w,h);c.strokeRect(left,top,w,h);
  c.fillStyle='#173a5c';c.textBaseline='top';lines.forEach((str,i)=>c.fillText(str,left+pad,top+pad+i*lineHeight));c.restore();
 }
 window.JettyLineInspection={pick,draw,clear:map=>selections.delete(map)};
})();
