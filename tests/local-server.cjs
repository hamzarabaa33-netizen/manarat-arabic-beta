const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
function serve(port=0){
  const server=http.createServer((req,res)=>{
    let url;try{url=new URL(req.url,'http://localhost')}catch{res.writeHead(400).end();return}
    let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
    if(file===root)file=path.join(root,'index.html');
    fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(data)});
  });
  return new Promise(resolve=>server.listen(port,'127.0.0.1',()=>resolve({server,url:'http://127.0.0.1:'+server.address().port})));
}
module.exports={serve};
