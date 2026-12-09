import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
let html = readFileSync('index.html', 'utf8');
function replace(oldText, newText) {
  if (html.split(oldText).length !== 2) throw new Error('Unexpected Jetty source: ' + oldText);
  html = html.replace(oldText, () => newText);
}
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
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
copyFileSync('_headers', 'dist/_headers');


