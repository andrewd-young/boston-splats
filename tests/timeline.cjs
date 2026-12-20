const src=require('fs').readFileSync('src/view.html','utf8');
const assert=require('node:assert/strict');
eval('let yr=1975, earliest, latest;'+src.slice(src.indexOf('const weights='),src.indexOf('const slider='))+`
const tower=()=>weights[1976-1849],church=()=>weights[1877-1849];
assert.equal(tower(),0);
advanceEvents(1978,.45);
assert(tower()>0 && tower()<1);
assert.equal(church(),1);
const mid=tower();
advanceEvents(1975,.1);
assert(tower()<mid);
advanceEvents(1978,1.1);
assert.equal(tower(),1);
for(let date=2025;date>=1850;date--){
 advanceEvents(date,1.2);
 for(let i=0;i<178;i++)assert.equal(weights[i],Number(date>=1849+i));
}
`);
