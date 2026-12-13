// 產生老師網站（zaistudio.tw/labs/game）group5_final 模組要貼的兩個檔案：
//   dist/teacher/mobile.js  ← 從 web/phone.html 轉出來（手機畫面和現場版一模一樣）
//   dist/teacher/display.js ← teacher/display.js 原樣複製
// 改了 phone.html 之後跑：npm run teacher，再把兩個檔案貼回模組編輯器
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), out = path.join(ROOT, 'dist', 'teacher');
const html = fs.readFileSync(path.join(ROOT, 'web', 'phone.html'), 'utf8').replace(/\r/g, '');
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1]
  .replace(/^html,body\{height:100%\}$/m, '')
  .replace(/^:root\{/m, '.castle{').replace(/^\*\{/m, '.castle,.castle *{')   // 不要動到網站本身的樣式
  .replace(/\bbody\{/g, '.castle{').replace(/\bbody\.scare/g, '.castle.scare')
  .replace(/#(gate|net)\{position:fixed/g, '#$1{position:absolute')
  .replace(/(^|\})\s*\.(tremble|out|big|dim) #/gm, '$1.castle.$2 #');
const body = html.match(/<body>([\s\S]*?)<script>/)[1].trim();
let js = html.match(/<script>\s*\{([\s\S]*)\}\s*<\/script>/)[1];
js = js.replace(/const root=document\.body,/, 'const root=box,');
js = js.replace(/\/\*NET\*\/[\s\S]*\/\*NET-END\*\//, fs.readFileSync(path.join(ROOT, 'teacher', 'mobile-net.js'), 'utf8'));
const mobile = `// ===== 午夜鬼堡：觀眾手機（由 npm run teacher 從 web/phone.html 產生，不要手改）=====
const box = document.createElement('div'); box.className = 'castle';
box.style.cssText = 'position:absolute;inset:0;height:100%;overflow-x:hidden;overflow-y:auto';
const st = document.createElement('style'); st.textContent = ${JSON.stringify(css)};
box.innerHTML = ${JSON.stringify(body)};
if (GameAPI.canvas) GameAPI.canvas.style.display = 'none';
GameAPI.container.style.position = GameAPI.container.style.position || 'relative';
GameAPI.container.append(st, box);
GameAPI.onEnd(() => { box.remove(); st.remove(); });
{
${js}
}
`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'mobile.js'), mobile);
fs.copyFileSync(path.join(ROOT, 'teacher', 'display.js'), path.join(out, 'display.js'));
new Function('GameAPI', mobile); new Function('GameAPI', fs.readFileSync(path.join(out, 'display.js'), 'utf8'));   // 語法檢查
console.log('寫好了：dist/teacher/mobile.js（' + mobile.length + ' 字）、dist/teacher/display.js');
