// 不靠系統 zip 指令的打包（Windows 沒有 zip）。檔名用 UTF-8 標記，中文檔名在 Windows／macOS／Linux 解壓都正常。
// zipDir('dist/sound', 'dist/sound.zip')：zip 裡的路徑以資料夾名稱開頭（sound/...），和 `zip -r sound.zip sound` 一樣。
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = buf => { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
           date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

function walk(dir, rel, out) {
  out.push({ name: rel + '/', dir: true, mtime: fs.statSync(dir).mtime });
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f), st = fs.statSync(p);
    if (st.isDirectory()) walk(p, rel + '/' + f, out);
    else out.push({ name: rel + '/' + f, file: p, mtime: st.mtime });
  }
  return out;
}

function zipDir(srcDir, zipPath) {
  const entries = walk(srcDir, path.basename(srcDir), []);
  const fd = fs.openSync(zipPath, 'w');
  const central = [];
  let offset = 0;
  const write = buf => { fs.writeSync(fd, buf); offset += buf.length; };
  try {
    for (const e of entries) {
      const name = Buffer.from(e.name, 'utf8');
      const raw = e.dir ? Buffer.alloc(0) : fs.readFileSync(e.file);
      const deflated = e.dir ? raw : zlib.deflateRawSync(raw, { level: 6 });
      const stored = e.dir || deflated.length >= raw.length;   // 音檔、PNG 壓不太動就直接存
      const data = stored ? raw : deflated;
      const crc = crc32(raw), { time, date } = dosTime(e.mtime);
      if (offset > 0xFFFFFFFF || data.length > 0xFFFFFFFF) throw new Error('zip 超過 4 GB，請改用其他方式打包');
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6);   // 0x0800：檔名是 UTF-8
      h.writeUInt16LE(stored ? 0 : 8, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12);
      h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22);
      h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4);   // 3＝Unix：保留執行權限（Mac／Linux 的 .sh）
      c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
      c.writeUInt16LE(stored ? 0 : 8, 10); c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14);
      c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24);
      c.writeUInt16LE(name.length, 28); c.writeUInt32LE(e.dir ? ((0o40755 << 16) | 0x10) >>> 0 : ((0o100000 | (/\.(sh|command)$/.test(e.name) ? 0o755 : 0o644)) << 16) >>> 0, 38); c.writeUInt32LE(offset, 42);
      central.push(Buffer.concat([c, name]));
      write(h); write(name); write(data);
    }
    const cd = Buffer.concat(central), cdOffset = offset;
    if (central.length > 0xFFFF) throw new Error('zip 檔案數超過 65535');
    write(cd);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(cdOffset, 16);
    write(end);
  } finally { fs.closeSync(fd); }
}

module.exports = { zipDir };
