// Local Markdown rendering for headings, lists, paragraphs and fenced code.
window.marked = {
  parse(source) {
    const escape = s => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
    function inline(s) {
      const parts=s.split(/(`[^`]+`)/g);
      return parts.map(p=>p.startsWith('`') && p.endsWith('`')
        ? '<code>'+escape(p.slice(1,-1))+'</code>'
        : escape(p).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>')).join('');
    }
    const lines=String(source).replace(/\r/g,'').split('\n');
    let out='', list='', code=null, paragraph=[];
    const closeList=()=>{if(list){out+='</'+list+'>';list='';}};
    const flush=()=>{if(paragraph.length){out+='<p>'+paragraph.map(inline).join('<br>')+'</p>';paragraph=[];}};
    for(const line of lines) {
      if(/^\s*\`\`\`/.test(line)) {
        if(code!==null){out+='<pre><code>'+escape(code.join('\n'))+'</code></pre>';code=null;}
        else {flush();closeList();code=[];}
        continue;
      }
      if(code!==null){code.push(line);continue;}
      const h=line.match(/^(#{1,6})\s+(.+)$/);
      const li=line.match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/);
      if(h){flush();closeList();const n=h[1].length;out+='<h'+n+'>'+inline(h[2])+'</h'+n+'>';continue;}
      if(li){flush();const type=li[2]?'ol':'ul';if(list!==type){closeList();list=type;out+='<'+type+'>';}
        out+='<li>'+inline(li[3])+'</li>';continue;}
      if(!line.trim()){flush();closeList();continue;}
      closeList();paragraph.push(line);
    }
    flush();closeList();
    if(code!==null)out+='<pre><code>'+escape(code.join('\n'))+'</code></pre>';
    return out;
  }
};
