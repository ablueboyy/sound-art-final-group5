// 跨平台執行 Python：依序找 python3、python、py -3（Windows 常常只有後兩個）。
// 用法：node tools/py.js tools/make_sounds.py [參數…]
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const candidates = [['python3'], ['python'], ['py', '-3']];
// PYTHONUTF8：Windows 預設編碼不是 UTF-8，中文的輸出和檔案會壞掉
const env = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };

for (const [cmd, ...pre] of candidates) {
  const probe = spawnSync(cmd, [...pre, '-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)'], { stdio: 'ignore' });
  if (probe.status !== 0) continue;
  const r = spawnSync(cmd, [...pre, ...process.argv.slice(2)], { cwd: ROOT, env, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
console.error('找不到 Python 3（試過 python3、python、py）。請安裝 Python 3.8 以上，並 pip install numpy pillow');
process.exit(1);
