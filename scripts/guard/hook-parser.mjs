import vm from 'node:vm';
// A restricted expression parser, not a general JS parser. Unknown syntax fails
// closed; in particular there is no grammar for assignment, functions or loops.
export function tokenize(code) {
  const out=[]; let i=0;
  while(i<code.length) {
    if(/\s/.test(code[i])) { i++; continue; }
    const start=i, tail=code.slice(i);
    if(tail.startsWith('//')) { const end=code.indexOf('\n',i); i=end<0?code.length:end; continue; }
    if(tail.startsWith('/*')) { const end=code.indexOf('*/',i+2); if(end<0) throw Error('comment'); i=end+2; continue; }
    const string=tail.match(/^(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*')/);
    const number=tail.match(/^(?:0[xX][\da-fA-F]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/);
    const id=tail.match(/^[A-Za-z_$][\w$]*/);
    const op=tail.match(/^(?:===|!==|>>>|\*\*|&&|\|\||\?\?|\?\.|\.\.\.|==|!=|<=|>=|<<|>>|\+\+|--|=>|[{}()[\].,:;?!~+*/%<>&|^=-])/);
    const m=string || number || id || op;
    if(!m) throw Error('unsupported token');
    i+=m[0].length; out.push({value:m[0],kind:string?'string':number?'number':id?'id':'op',start,end:i});
  }
  return out;
}
const forbidden=new Set('new delete await yield function class import return throw break continue var let const super async constructor prototype __proto__ eval call apply bind'.split(' '));
const precedence={ '??':1,'||':1,'&&':2,'|':3,'^':4,'&':5,'==':6,'!=':6,'===':6,'!==':6,'<':7,'>':7,'<=':7,'>=':7,'in':7,'instanceof':7,'<<':8,'>>':8,'>>>':8,'+':9,'-':9,'*':10,'/':10,'%':10,'**':11 };
export function parseHook(line) {
  const marker=line.match(/\/\/\s*\[(site-kit|shell)\]\s*$/);
  if(!marker || /[\r\n]/.test(line)) throw Error('one marked line required');
  const tokens=tokenize(line.slice(0,marker.index)); let i=0;
  const peek=()=>tokens[i]?.value;
  const take=v=>{if(peek()!==v) throw Error('expected '+v);i++;};
  const id=()=>{const t=tokens[i++];if(t?.kind!=='id' || forbidden.has(t.value)) throw Error('identifier');return t.value;};
  function atom() {
    let n;
    if(['!','~','+','-','typeof','void'].includes(peek())) { const op=tokens[i++].value; return {type:'unary',op,value:expr(12)}; }
    if(peek()==='(') {i++; n=expr();take(')');}
    else if(peek()==='{') {
      i++; const values=[];
      while(peek()!=='}') {
        if(peek()==='...') {i++;values.push(expr());}
        else {
          const key=tokens[i++];
          if(!key || !['id','string','number'].includes(key.kind) || forbidden.has(key.value.replace(/^['"]|['"]$/g,''))) throw Error('object key');
          if(peek()===':') {i++;values.push(expr());}
          else {if(key.kind!=='id') throw Error('shorthand');values.push({type:'read',path:[key.value]});}
        }
        if(peek()!==',') break;i++;
      }
      take('}'); n={type:'data',values};
    } else if(peek()==='[') {
      i++;const values=[];
      while(peek()!==']') { if(peek()==='...') i++; values.push(expr()); if(peek()!==',') break; i++; }
      take(']');n={type:'data',values};
    } else if(['string','number'].includes(tokens[i]?.kind)) { n={type:'literal',value:tokens[i++].value}; }
    else n={type:'read',path:[id()]};
    while(true) {
      if(peek()==='.' || peek()==='?.') {
        i++;const name=id(); n={type:'member',object:n,name,path:n.path?[...n.path,name]:null};
      } else if(peek()==='[') {i++; const key=expr();take(']');n={type:'index',object:n,key};}
      else if(peek()==='(') {
        i++;const args=[];
        while(peek()!==')') { args.push(expr()); if(peek()!==',') break; i++; }
        take(')');n={type:'call',callee:n,args};
      } else break;
    }
    return n;
  }
  function expr(min=0) {
    let left=atom();
    while(precedence[peek()]>=min) {
      const op=tokens[i++].value, right=expr(precedence[op]+(op==='**'?0:1));
      left={type:'binary',op,left,right};
    }
    if(min===0 && peek()==='?') {i++;const yes=expr();take(':');left={type:'conditional',test:left,yes,no:expr()};}
    return left;
  }
  take('try');take('{');const expression=expr();take(';');take('}');take('catch');
  if(peek()==='(') {i++;id();take(')');} take('{');take('}');
  if(i!==tokens.length) throw Error('extra statement');
  // Syntax validation complements the restricted grammar (e.g. ?? mixed with ||).
  new vm.Script(line);
  return {expression,target:marker[1]==='site-kit'?'OrpheSite':'OrpheShell'};
}
export function safeHook(line) {
  try {
    const {expression,target}=parseHook(line.trim()); let calls=0;
    const rootPath=n=>n.path?.join('.');
    let guard=expression;
    while(guard.type==='binary' && guard.op==='&&') guard=guard.left;
    if(![target,'window.'+target].includes(rootPath(guard))) return false;
    if(expression.type!=='binary' || expression.op!=='&&') return false;
    function check(n) {
      if(!n || typeof n!=='object') return true;
      if(n.type==='call') {
        const path=n.callee.path?.filter((p,i)=>!(i===0 && p==='window'));
        if(!path || path[0]!==target || path.length<2) return false;
        calls++;
      }
      return Object.values(n).every(v=>Array.isArray(v)?v.every(check):check(v));
    }
    return check(expression) && calls>0;
  } catch { return false; }
}
