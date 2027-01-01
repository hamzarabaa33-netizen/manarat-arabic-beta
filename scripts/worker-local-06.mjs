// Local adapter for the existing Worker. No credentials or model access are supplied.
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import app from '../api/worker.mjs';

export function createLocalWorker(){
  return http.createServer(async(req,res)=>{
    try{
      const chunks=[];let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>24000){res.writeHead(413).end();return}
        chunks.push(chunk);
      }
      const body=Buffer.concat(chunks);
      const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,
        ...(body.length?{body}:{})});
      const reply=await app.fetch(request,{});
      res.writeHead(reply.status,Object.fromEntries(reply.headers));
      res.end(Buffer.from(await reply.arrayBuffer()));
    }catch{res.writeHead(500).end()}
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  createLocalWorker().listen(8787,'127.0.0.1',()=>console.log('MIDAD local Worker: http://127.0.0.1:8787/health'));
}
