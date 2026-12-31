import {runClang} from './vendor/clang/bundle.js';
import {WASI,File,OpenFile,ConsoleStdout,WASIProcExit} from './vendor/wasi/index.js';

let libraries;
async function getLibraries() {
  if (!libraries) libraries=Promise.all(['libc++.a','libc++abi.a','libunwind.a'].map(async name=>{
    const response=await fetch(new URL('./vendor/eh/'+name,import.meta.url));
    if(!response.ok) throw Error('C++ library download failed.');
    return [name,new Uint8Array(await response.arrayBuffer())];
  })).then(Object.fromEntries);
  return libraries;
}
function instrument(source) {
  const lines=source.split('\n');
  for(let i=lines.length-1;i>=0;i--) {
    const marker=lines[i].match(/^\s*\/\/\s*BONUS ([12])\s*$/);
    if(!marker)continue;
    let end=i+1;
    while(end<lines.length && !/BONUS [12]|return\s+test\.finish\s*\(/.test(lines[end]))end++;
    if(lines.slice(i+1,end).some(l=>l.trim()&&!l.trim().startsWith('//')))
      lines.splice(i+1,0,'    cout << "\\n[STAGE:'+(marker[1]==='1'?10:15)+']\\n";');
  }
  return lines.join('\n');
}
function score(output) {
  const groups={30:[],10:[],15:[]}; let stage=30;
  for(const line of output.split('\n')) {
    const marker=line.match(/\[STAGE:(10|15)\]/);
    if(marker)stage=Number(marker[1]);
    else if(/\[(PASS|FAIL)\]/.test(line))groups[stage].push(!line.includes('[FAIL]'));
  }
  const passed=p=>groups[p].length>0&&groups[p].every(Boolean);
  return passed(30)?[30,10,15].reduce((n,p)=>n+(passed(p)?p:0),0):0;
}
async function compile(files) {
  let diagnostics='';
  try {
    const eh=await getLibraries();
    const input={...files,'main.cpp':instrument(files['main.cpp']||''),eh};
    const sources=Object.keys(files).filter(n=>n.endsWith('.cpp'));
    const result=await runClang(['clang++','-std=c++20','-fwasm-exceptions','-mllvm',
      '-wasm-use-legacy-eh=false','-L/eh',...sources,'-lc++abi','-lunwind','-o','program.wasm'],input,{
      stdout:()=>{},
      stderr:bytes=>{if(bytes)diagnostics+=new TextDecoder().decode(bytes);},
      fetchProgress:p=>self.postMessage({progress:Math.round(100*p.doneLength/p.totalLength)})
    });
    if(!(result['program.wasm'] instanceof Uint8Array)) throw Error('Compiler produced no WebAssembly program.');
    let output='';
    const wasi=new WASI(['program'],[],[
      new OpenFile(new File([])),
      ConsoleStdout.lineBuffered(s=>output+=s+'\n'),
      ConsoleStdout.lineBuffered(s=>output+=s+'\n')
    ]);
    try {
      const module=await WebAssembly.compile(result['program.wasm']);
      const instance=await WebAssembly.instantiate(module,{wasi_snapshot_preview1:wasi.wasiImport});
      wasi.start(instance);
      return {ok:true,stage:'done',output:diagnostics+output,score:score(output)};
    } catch(e) {
      if(e instanceof WASIProcExit) return {ok:e.code===0,stage:'done',output:diagnostics+output,score:score(output)};
      return {ok:false,stage:'done',output:diagnostics+output+'\n'+e.message,score:score(output)};
    }
  } catch(e) {
    return {ok:false,stage:'compile',score:0,output:'Compilation failed.\n'+(diagnostics||e.message)};
  }
}
let queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(async()=>self.postMessage({id:data.id,result:await compile(data.files)}))
    .catch(e=>self.postMessage({id:data.id,error:e.message}));
};
