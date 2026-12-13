import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {
  '.js':'text/javascript', '.html':'text/html', '.css':'text/css',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png'
};
const port = Number(process.argv[2] || 4173);
createServer(async (req,res)=>{
  const path = req.url.split('?')[0];
  const file = path==='/' ? '/index.html' : path;
  try {
    if (!/^\/(index\.html|style\.css|(?:src|assets|vendor)\/[\w./-]+)$/.test(file) || file.includes('..')) throw Error();
    const type = types[extname(file)];
    if (!type) throw Error();
    const data = await readFile(new URL('.'+file, import.meta.url));
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'}).end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
