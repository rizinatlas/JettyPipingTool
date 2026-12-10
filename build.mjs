import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
let html = readFileSync('index.html', 'utf8');
function replace(oldText, newText) {
  if (html.split(oldText).length !== 2) throw new Error('Unexpected Jetty source: ' + oldText);
  html = html.replace(oldText, () => newText);
}
replace(
  '<small>2026-12-03</small></div>',
  '<small>2026-12-03</small><br><a href="https://github.com/rizinatlas/JettyPipingTool/releases/download/windows-v3.1.9/DONGIL_Jetty_Piping_Tool_3.1.9_Windows.zip">Windows 3.1.9 다운로드</a></div>'
);
if (html.includes('ticket=analysisTicket,maxPages=WEB_DRAWING_LIMIT')) {
  replace('ticket=analysisTicket,maxPages=WEB_DRAWING_LIMIT', 'ticket=analysisTicket');
  replace("if(pdf.numPages>maxPages)throw new Error(`도면은 PDF 페이지 기준으로 최대 5장까지 등록할 수 있습니다. 남은 자리: ${maxPages}장.`);", "if(pdf.numPages>300)throw new Error('PDF 한 파일은 최대 300페이지까지 분석할 수 있습니다.');");
  replace("const remaining=WEB_DRAWING_LIMIT-drawingPageCount(project.documents.filter(d=>d.id!==id));", "");
  replace("if(remaining<=0)throw Error('등록 도면이 5장입니다. Import Control에서 기존 도면을 해제한 뒤 추가하십시오.');", "if(project.documents.length>=WEB_DRAWING_LIMIT&&!project.documents.some(d=>d.id===id))throw Error('PDF 파일이 5개 등록되어 있습니다. 기존 파일을 해제한 뒤 추가하십시오.');");
  replace('++analysisTicket,remaining', '++analysisTicket');
  replace('drawingPageCount(next.documents)', 'next.documents.length');
  replace('웹 버전은 최대 5장의 도면만 복원할 수 있습니다.', '웹 버전은 PDF 파일을 최대 5개까지 복원할 수 있습니다.');
  replace('도면 업로드 (최대 5장)', '도면 업로드 (PDF 최대 5개)');
  replace('도면 최대 5장 · ALLJOINT는 이 브라우저에 저장됩니다.', '도면 PDF 최대 5개 · 여러 페이지 PDF 지원 · ALLJOINT는 이 브라우저에 저장됩니다.');
  html = html.replace(/function drawingPageCount\(documents\)\{[^}]*\}\r?\n/, '');
}
replace('JSON.stringify([r.cap1,r.cap2,r.dateState,r.date])','JSON.stringify([r.cap1,r.cap2,r.dateState,r.date,r.conflictGroup])');
replace('<button type="button" id="project-spool">', '<button type="button" id="shared-alljoint-refresh">공용 ALLJOINT 새로고침</button><button type="button" id="shared-alljoint-open">관리자 갱신</button><span id="shared-alljoint-status" role="status"></span><button type="button" id="project-spool">');
replace('</body>', `<dialog id="shared-alljoint-dialog" class="par-dialog"><header><strong>공용 ALLJOINT 갱신</strong><button id="shared-alljoint-close" type="button">닫기</button></header><form id="shared-alljoint-form" class="dialog-content"><p>이 파일에서 추출한 조인트 실적은 사이트 방문자 모두가 열람할 수 있습니다.</p><p><label>ALLJOINT 엑셀 <input type="file" name="file" accept=".xlsx" required></label></p><p><label>관리자 암호 <input type="password" name="password" minlength="16" maxlength="128" autocomplete="current-password" required></label></p><button type="submit">공용 실적 갱신</button><p id="shared-admin-status" role="status"></p></form></dialog><script>${readFileSync("shared-alljoint.js","utf8")}</script></body>`);
replace('  pickAt(x,y,touch=false){','  pickAt(x,y,touch=false){\n    if(window.JettyLineInspection?.pick(this,x,y,touch))return;\n    window.JettyLineInspection?.clear(this);');
replace('  clearSelection(redraw=true){','  clearSelection(redraw=true){\n    window.JettyLineInspection?.clear(this);');
replace('    this.drawSelectedOverlay();','    this.drawSelectedOverlay();\n    window.JettyLineInspection?.draw(this);');
replace('</body>', `<script>${readFileSync("line-inspection.js","utf8")}</script></body>`);
replace('</head>', `<style>
#shared-alljoint-dialog{box-sizing:border-box;width:min(31rem,calc(100vw - 2rem));max-width:none;border:1px solid #c5d3e1;border-radius:12px;box-shadow:0 18px 60px #17355538}
#shared-alljoint-dialog>header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 20px}
#shared-alljoint-dialog>header strong{font-size:16px;color:#173a5c}
#shared-alljoint-form.dialog-content{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:14px;padding:18px 20px 20px;font-size:14px}
#shared-alljoint-form p{margin:0;line-height:1.45}
#shared-alljoint-form label{display:grid;gap:6px;font-size:14px;font-weight:600}
#shared-alljoint-form input{box-sizing:border-box;display:block;width:100%;min-width:0;height:40px;margin:0;padding:6px 9px;border:1px solid #a8bed1;border-radius:6px;background:#fff;color:#173a5c;font:inherit;font-weight:400}
#shared-alljoint-form input::file-selector-button{height:26px;margin-right:8px;padding:0 7px;border:1px solid #a8bed1;border-radius:4px;background:#eef5fa;color:#173a5c;font:inherit}
#shared-alljoint-close,#shared-alljoint-form button[type=submit]{box-sizing:border-box;min-height:36px;margin:0;padding:0 12px;border:1px solid #a8bed1;border-radius:6px;font:600 13px Arial,Malgun Gothic,sans-serif}
#shared-alljoint-close{background:#f4f8fb;color:#173a5c}
#shared-alljoint-form button[type=submit]{justify-self:end;background:#19588c;border-color:#19588c;color:white}
#shared-alljoint-form button[type=submit]:disabled{opacity:.6;cursor:progress}
#shared-admin-status{min-height:1.45em;color:#345975;overflow-wrap:anywhere}
#shared-alljoint-status,#web-alljoint-name{box-sizing:border-box;display:inline-block;max-width:13rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 5px;color:#345975;font-size:12px;line-height:20px;vertical-align:middle}
#shared-alljoint-refresh,#shared-alljoint-open,#web-clear-alljoint{min-height:30px;flex-shrink:0}
</style></head>`);
replace("$('en-pdf-preview').onclick=launch;", "$('en-pdf-preview').onclick=async()=>{const button=$('en-pdf-preview'),status=$('en-pdf-status');button.disabled=true;status.textContent='PDF 파일 만드는 중…';try{const selected=options(),payload=build(sourceMap,selected);const screenshot=selected.scope==='CURRENT'&&selected.preset==='SCREEN'?sourceMap.canvas:null;await window.JettyDirectPDF.save(payload,screenshot);status.textContent=`PDF 다운로드 · ${payload.widthMm} × ${payload.heightMm} mm`;}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};");
replace("id=\"en-pdf-preview\">미리보기 / PDF 저장", "id=\"en-pdf-preview\">PDF 다운로드");
replace("<option value=\"A3\" selected>", "<option value=\"A3\">");
replace("<option value=\"ROLL\">초대형", "<option value=\"ROLL\" selected>최대");
replace("<option value=\"SCREEN\">화면의 표시 항목 따름", "<option value=\"SCREEN\" selected>화면의 표시 항목 따름");
replace("<option value=\"CLEAN\">용접 상태 중심 (기본)", "<option value=\"CLEAN\">용접 상태 중심");
replace("벡터 PDF로 출력하여 확대해도 선·문자·조인트가 선명합니다. A0 범위의 전체 맵도 A3 또는 A4로 출력할 수 있습니다. 도면명은 선택한 용지 기준으로 우측 상단에 표시됩니다.", "선택한 크기로 PDF 파일을 바로 다운로드합니다. 최대 용지는 5,000 × 3,535 mm입니다.");
replace("기본은 용접 기호·조인트 번호만 표시합니다. 지시선·스풀·치수·PAR 이름은 아래에서 선택할 수 있습니다. 화면의 설정은 변경하지 않습니다.", "현재 화면 또는 전체 E/N 맵을 선택하고 PDF를 다운로드하십시오.");
replace("const titles=wrapPrintText(title,leftWidth,17,'bold');", "const printScale=Math.max(.6,shortEdge/210),titleSize=17*printScale,detailSize=11*printScale;const titles=wrapPrintText(title,leftWidth,titleSize,'bold');");
replace("const labelY=m+11,nameStart", "const labelY=m+detailSize,nameStart");
replace("wrapPrintText(summary,leftWidth,11),summaryStart=m+16+titles.length*20;", "wrapPrintText(summary,leftWidth,detailSize),summaryStart=m+16*printScale+titles.length*20*printScale;");
replace("summaryRows.length-1)*14)+16;", "summaryRows.length-1)*14*printScale)+16*printScale;");
replace("txt(m,m+16+i*20,line,17,'bold')", "txt(m,m+(16+i*20)*printScale,line,titleSize,'bold')");
replace("txt(m,summaryStart+i*14,line,11)", "txt(m,summaryStart+i*14*printScale,line,detailSize)");
replace("txt(W-m,labelY,'도면명',11,'bold','end')", "txt(W-m,labelY,'도면명',detailSize,'bold','end')");
replace('</body>', `<script>${readFileSync("direct-en-pdf.js","utf8")}</script></body>`);

replace('<nav class="main-tabs" aria-label="주 메뉴">','<div class="active-alljoint" role="status" aria-live="polite"><strong>적용 ALLJOINT</strong><span id="active-alljoint-file">미등록</span><span id="active-alljoint-date"></span></div><nav class="main-tabs" aria-label="주 메뉴">');
replace('root.JETTY_STATUS_RESULT=summary;', 'root.JETTY_STATUS_RESULT=summary;root.JettyAlljointHeader?.(sourceName,dataset);');
replace('sourceName:JettyWeldStatus.sourceName}:null;updateCache()', 'sourceName:JettyWeldStatus.sourceName,filename:JettyWeldStatus.data.filename,updatedAt:JettyWeldStatus.data.updatedAt}:null;updateCache()');
replace('</head>', '<style>.active-alljoint{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;min-height:28px;padding:5px 14px;box-sizing:border-box;background:#f0f6fb;border-bottom:1px solid #d5e3ef;color:#234b6a;font-size:13px;line-height:1.4}.active-alljoint strong{color:#164872}.active-alljoint span{min-width:0;overflow-wrap:anywhere}#active-alljoint-file{font-weight:600}#active-alljoint-date{color:#4a6277}#active-alljoint-date:empty{display:none}</style></head>');
const originalRouteEndpoints="  if(members.length!==2&&cut.from?.key&&cut.to?.key){\n   const from=members.filter(j=>jk(j)===cut.from.key),to=members.filter(j=>jk(j)===cut.to.key);\n   if(from.length===1&&to.length===1&&from[0]!==to[0])members=[from[0],to[0]];\n  }";
replace(originalRouteEndpoints.replaceAll('\n','\r\n')===originalRouteEndpoints||html.includes(originalRouteEndpoints)?originalRouteEndpoints:originalRouteEndpoints.replaceAll('\n','\r\n'), "  if(cut.from?.kind==='DATUM'||cut.to?.kind==='DATUM')continue;\n  const fromKey=cut.from?.key,toKey=cut.to?.key;\n  if(fromKey&&toKey){\n   const from=members.find(j=>jk(j)===fromKey),to=members.find(j=>jk(j)===toKey);\n   // A continuation endpoint is not a second weld on this sheet. Preserve\n   // the solver's route when a component number also occurs at the other end.\n   if(!from||!to||from===to)continue;\n   members=[from,to];\n  }");
replace('c.setLineDash(edge.review&&this.detailLevel>0?[7,4]:[])', 'c.setLineDash([])');
replace("c.strokeStyle=edge.review?'#a66b00':(window.ParTheme?.color('pipeLine','#1461b5')??('#1461b5'));","c.strokeStyle=window.ParTheme?.color('pipeLine','#1461b5')??'#1461b5';");
replace('      this.drawWeldMarkers(this.pipeWelds());','      window.JettyLineInspection?.drawHighlight(this);\n      this.drawWeldMarkers(this.pipeWelds());');
mkdirSync('dist', { recursive: true });
replace('active=new Map(),coverage=[],rows=[],packing=input.yandaPacking',
  'active=new Map(),coverage=[],rows=[],supports=[],packing=input.yandaPacking');
replace("  const table=items.filter(j=>['MAIN_WELD','SUPPORT_WELD','THREADED_JOINT','BOLTED_JOINT'].includes(j.pointRole));",
  `  const table=items.filter(j=>['MAIN_WELD','SUPPORT_WELD','THREADED_JOINT','BOLTED_JOINT'].includes(j.pointRole));
  for(const material of d.result.materials||[]){
   if(Number(material.page)!==Number(page)||!/^SUPPORTS?$/i.test(String(material.section||'').trim()))continue;
   supports.push({iso,sheet,rev,area:area(iso,d.name),service,line,file:d.name,page,material});
  }`);
replace("let work=yanda?'YANDA 기제작':role==='SUPPORT_WELD'?'SUPPORT WELD':",
  "let work=role==='SUPPORT_WELD'||/^S\\d+[A-Z]*$/i.test(String(j.label||'').trim())?'SUPPORT WELD':yanda?'YANDA 기제작':");
replace('coverage.sort(order);return {rows,coverage};','coverage.sort(order);supports.sort(order);return {rows,coverage,supports};');
replace('if(!p)return {rows:[],coverage:[]};const stamp=', 'if(!p)return {rows:[],coverage:[],supports:[]};const stamp=');
replace("function filtered(){return data().rows.filter(r=>(!options.iso||r.iso===options.iso)&&(!options.area||r.area===options.area)&&(!options.scope||r.scope===options.scope)&&(!options.review||r.issues.length));}",
  `function inDrawingScope(r){return (!options.iso||r.iso===options.iso)&&(!options.area||r.area===options.area);}
function volumeScope(r){return inDrawingScope(r)&&(!options.scope||r.scope===options.scope)&&(!options.review||r.issues.length);}
function filtered(){return data().rows.filter(r=>r.work!=='SUPPORT WELD'&&volumeScope(r));}
function supportWeldRows(){return data().rows.filter(r=>r.work==='SUPPORT WELD'&&inDrawingScope(r));}
function supportLogRows(){return data().supports.filter(inDrawingScope).map(({iso,sheet,rev,area,service,line,file,page,material:m})=>[
 iso,sheet,rev,area,service,line,m.category,m.pt_no,m.item_code,m.description,m.nps,
 m.quantity===''||m.quantity==null||!Number.isFinite(Number(m.quantity))?m.quantity:Number(m.quantity),m.unit,file,page
]);}`);
replace(" {name:'Drawing Register',headers:",
  ` {name:'Support Log',headers:['도면번호','SHT No.','Rev','Area','Line Service','Line No.','자재 구분','PT No.','Item Code','서포트 설명','구경 (in)','수량','단위','원본 PDF','PDF Page'],rows:supportLogRows(),options:{frozenCols:4,widths:[28,12,10,10,14,31,16,12,23,55,14,12,10,65,12]}},
 {name:'Support Weld List',headers:C.headers,rows:supportWeldRows().map(C.values),options:{frozenCols:4,dateCols:[15],widths:C.headers.map((_,i)=>[0,6,23].includes(i)?55:23)}},
 {name:'Drawing Register',headers:`);
replace("['기타 작업','서포트·나사 연결·볼팅은 상세표에 남기고 배관 용접 합계에서 분리']",
  "['서포트','Support Log는 도면 BOM의 SUPPORTS 항목과 수량, Support Weld List는 서포트 용접 번호. 두 시트에 Area·도면 필터 적용'],['기타 작업','나사 연결·볼팅은 상세표에 남기고 배관 용접 합계에서 분리']");

writeFileSync('dist/index.html', html);
copyFileSync('_headers', 'dist/_headers');


