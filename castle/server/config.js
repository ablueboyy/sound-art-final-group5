// 讀 config.json；同一個資料夾有 config.local.json 的話，用它蓋過對應的設定（深層合併）。
// config.local.json 不會進 git：放本機測試用的 IP（例如自己電腦上的 Arena），不怕不小心 commit。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? merge(a[k], v) : v; return a; };
function load() {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
  const local = path.join(ROOT, 'config.local.json');
  if (fs.existsSync(local)) { merge(cfg, JSON.parse(fs.readFileSync(local, 'utf8'))); cfg._local = true; }
  return cfg;
}
module.exports = { load };
