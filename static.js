(() => {
  const prefix='pr1-pages:'+new URL('.',document.baseURI).pathname+':';
  const load=(key,fallback)=>{const raw=localStorage.getItem(prefix+key);return raw?JSON.parse(raw):fallback;};
  const save=(key,value)=>localStorage.setItem(prefix+key,JSON.stringify(value));
  const clone=value=>JSON.parse(JSON.stringify(value));
  const tasks=()=>load('tasks',clone(window.PR1_CATALOG.tasks));
  const starter=id=>load('template:'+id,clone(window.PR1_CATALOG.files[id]||{}));
  const files=id=>load('workspace:'+id,starter(id));
  let worker=null, next=0;
  const pending=new Map();
  function stopWorker(message) {
    if(worker)worker.terminate();
    worker=null;
    for(const entry of pending.values()){clearTimeout(entry.timer);entry.reject(Error(message));}
    pending.clear();
  }
  function compile(source) {
    if(!worker) {
      worker=new Worker(new URL('./compiler-worker.js',document.baseURI),{type:'module'});
      worker.onmessage=({data})=>{
        if(data.progress!==undefined) {
          window.dispatchEvent(new CustomEvent('compiler-progress',{detail:data.progress}));
          return;
        }
        const entry=pending.get(data.id);if(!entry)return;
        clearTimeout(entry.timer);pending.delete(data.id);
        if(data.error)entry.reject(Error(data.error));else entry.resolve(data.result);
      };
      worker.onerror=()=>stopWorker('The browser compiler could not start. Check the connection and reload.');
    }
    const id=++next;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>stopWorker('Compilation timed out. Try again.'),180000);
      pending.set(id,{resolve,reject,timer}); worker.postMessage({id,files:source});
    });
  }
  window.studioApi=async (url,options={})=>{
    const parsed=new URL(url,'https://local.invalid');
    const body=options.body?JSON.parse(options.body):{};
    let list=tasks();
    const id=body.task||body.id||parsed.searchParams.get('task');
    const task=list.find(t=>t.id===id);
    switch(parsed.pathname) {
      case '/api/tasks': {
        if(options.method!=='POST')return {tasks:list};
        const title=String(body.title||'').trim();if(!title)throw Error('Task name is required.');
        const base='custom-'+(title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'task');
        let id=base,i=2;while(list.some(t=>t.id===id))id=base+'-'+i++;
        const task={id,title,pdf:'',description:'Markdown',prompt:String(body.prompt||'')};
        const initial={
          'solution.h':'#ifndef SOLUTION_H\n#define SOLUTION_H\n\n#include <string>\n#include <stdexcept>\n#include <vector>\nusing namespace std;\n\n// Declare the classes here.\n\n#endif\n',
          'solution.cpp':'#include "solution.h"\n\n// Define the methods here.\n',
          'main.cpp':'#include "solution.h"\n#include <iostream>\nusing namespace std;\n\nint main() {\n    // Add [PASS] / [FAIL] tests here.\n    // BONUS 1\n    // BONUS 2\n    return 0;\n}\n'
        };
        save('template:'+id,initial);save('workspace:'+id,initial);
        list.push(task);save('tasks',list);return {task,tasks:list};
      }
      case '/api/status': return {compiler_ready:typeof WebAssembly==='object'&&typeof Worker==='function'};
      case '/api/files': if(!task)throw Error('Task not found.');return {files:files(id)};
      case '/api/save': if(!task)throw Error('Task not found.');save('workspace:'+id,body.files);return {saved:Object.keys(body.files)};
      case '/api/task/update':
        if(!task)throw Error('Task not found.');
        task.prompt=String(body.prompt??task.prompt);save('tasks',list);return {task,tasks:list};
      case '/api/progress':
        if(!task)throw Error('Task not found.');
        task.score=Number(body.score)||0;save('tasks',list);return {tasks:list};
      case '/api/reset': {
        if(!task)throw Error('Task not found.');
        save('backup:'+id,files(id));const initial=starter(id);save('workspace:'+id,initial);
        delete task.score;save('tasks',list);return {files:initial};
      }
      case '/api/run':
      case '/api/hand-in': {
        if(!task)throw Error('Task not found.');
        const result=await compile(body.files);
        if(parsed.pathname==='/api/hand-in') {
          save('submission:'+id,{time:new Date().toISOString(),files:body.files,result});
          list=tasks();const current=list.find(t=>t.id===id);
          if(current)current.score=result.ok?result.score:-1;
          save('tasks',list);result.tasks=list;
        }
        return result;
      }
      default: throw Error('Unknown operation.');
    }
  };
})();
