const assert=require('node:assert/strict'),fs=require('fs');
const src=fs.readFileSync('src/view.html','utf8');
const html=fs.readFileSync('Boston Unbuilt.html','utf8');
const bytes=Buffer.from(html.match(/atob\('([^']+)'/)[1],'base64');
WebAssembly.instantiate(bytes).then(({instance:{exports:w}})=>{
 const world=w.generate(), count=Number(world>>32n);
 const points=new Uint8Array(w.memory.buffer,Number(world&0xffffffffn),count*24);
 assert.ok(count>1000000 && w.memory.buffer.byteLength<45*1024**2);
 const canvas={width:1440,height:900},x=0,z=-19;
 let submitted=0,earliest,latest;
 const g={drawArrays(mode,start,length){submitted+=length}};
 eval(src.slice(src.indexOf('function partition'),src.indexOf('const buf='))+
 'const groups=partition(points,count);'+src.slice(src.indexOf('function drawCloud'),src.indexOf('const common='))+`
 for(const date of [1895,2025]){
    earliest=latest=date;submitted=0;
    drawCloud(0,1,Math.sin(.175),Math.cos(.175));
    assert.ok(submitted>100000 && submitted<count);
    console.log({date,count,submitted,bytes:w.memory.buffer.byteLength});
 }`);
});
