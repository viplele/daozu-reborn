// 本地静态服务器：所有响应带 Cache-Control: no-cache，
// 浏览器每次都会用 ETag 校验新鲜度（本地开发永不吃到旧缓存）。
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const root = __dirname;
const port = Number(process.env.PORT) || 8123;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};
http
  .createServer((req, res) => {
    let u = decodeURIComponent((req.url || '/').split('?')[0]);
    if (u === '/') u = '/index.html';
    const hadSlash = u.endsWith('/');
    if (hadSlash) u += 'index.html';
    const f = path.join(root, u);
    const listDir = () => {
      // 公开版只提供静态文件，不暴露目录列表。
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    };
    fs.stat(f, (e0, stt) => {
      // 大文件（>50MB）流式发送 + 长缓存。
      // 1.24GB 城市资产每次刷新重下不可接受；文件名含哈希/种子，内容不变直接 immutable
      if (!e0 && stt.size > 5e7) {
        res.writeHead(200, {
          'Content-Type': mime[path.extname(f).toLowerCase()] || 'application/octet-stream',
          'Content-Length': stt.size,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        fs.createReadStream(f).pipe(res);
        return;
      }
      fs.readFile(f, (e, d) => {
        if (!e) {
          res.writeHead(200, {
            'Content-Type': mime[path.extname(f).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-cache',
          });
          res.end(d);
          return;
        }
        // 目录（含尾斜杠形式）不列出内容，统一返回 404。
        if (hadSlash) return listDir(path.dirname(f));
        fs.stat(f, (e2, st) => {
          if (e2 || !st.isDirectory()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 Not Found');
            return;
          }
          listDir(f);
        });
      });
    });
  })
  .listen(port, () => console.log('道祖重修传 (Daozu Chongxiu) served on http://localhost:' + port + ' (no-cache)'));
