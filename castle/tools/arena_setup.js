// 一鍵建好 Arena 的圖層（說明見 server/arena-setup.js）
//   npm run arena -- wall  "C:\Users\...\wall\clips"          ← 路徑是 Arena 那台電腦上的
//   npm run arena -- floor "/Users/.../floor/clips" --dry     ← --dry：只印出會送什麼，不送
//   --host 192.168.2.101：不用 config.json 裡的 IP
'use strict';
const path = require('path');
const cfg = require(path.join(__dirname, '..', 'config.json'));
const { setup } = require('../server/arena-setup');
const a = process.argv.slice(2), flag = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, k === '--dry' ? 1 : 2)[k === '--dry' ? 0 : 1]; };
const dry = !!flag('--dry'), host = flag('--host');
const [which, dir] = a;
if (!['wall', 'floor'].includes(which) || !dir) {
  console.log('用法：npm run arena -- wall|floor "<Arena 那台電腦上 clips 資料夾的路徑>" [--host IP] [--dry]');
  process.exit(1);
}
const t = { ...cfg.targets[which], ...(host ? { host } : {}) };
setup(t, which, dir, { dry }).then(r => process.exit(r.fail.length ? 1 : 0));
