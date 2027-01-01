const test=require('node:test'),assert=require('node:assert/strict');
const {isLocalEndpoint}=require('../midad-local-policy.js');
test('only loopback HTTP endpoints are accepted',()=>{
  for(const url of ['http://localhost:8787','http://127.0.0.1:8000/api','https://[::1]:8443'])
    assert.equal(isLocalEndpoint(url),true,url);
  for(const url of ['','https://example.com','http://localhost.example.com','http://127.0.0.1@evil.test',
    'http://localhost:8000/?x=1','http://localhost/#x','file:///tmp/test','javascript:alert(1)'])
    assert.equal(isLocalEndpoint(url),false,url);
});
