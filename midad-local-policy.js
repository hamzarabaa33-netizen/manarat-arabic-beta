/* Only loopback services may receive locally entered content. */
(function(root){
  'use strict';
  function isLocalEndpoint(value){
    try{
      const u=new URL(value);
      return (u.protocol==='http:'||u.protocol==='https:')&&
        ['localhost','127.0.0.1','[::1]'].includes(u.hostname)&&
        !u.username&&!u.password&&!u.search&&!u.hash;
    }catch{return false}
  }
  const policy={isLocalEndpoint};
  if(typeof module==='object'&&module.exports)module.exports=policy;
  else root.MidadLocalPolicy=policy;
})(typeof globalThis==='object'?globalThis:this);
