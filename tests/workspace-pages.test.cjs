const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const root=require.resolve('../api/_session');
function handler(name, session) {
 require.cache[root]={id:root,filename:root,loaded:true,exports:{readSession:()=>session,readSessionChecked:async()=>session,canSee:(s,ws)=>!!s&&s.ws===ws}};
 delete require.cache[require.resolve('../api/'+name)];
 return require('../api/'+name);
}
async function call(name,session) {
 const res={statusCode:200,headers:{},body:'',setHeader(k,v){this.headers[k]=v},end(value){this.body=value||''}};
 await handler(name,session)({url:'/api/'+name+'?ws=cirques-experience'+(name==='gmail'?'&action=page':'')+(name==='room'?'&room=1':''),headers:{host:'preview.example'},method:'GET'},res);
 return res;
}
const session={ws:'cirques-experience',name:'Chris',email:'owner@example.test'};
for(const name of ['room','today','gmail','hub','start']) {
 test(name+' keeps authenticated navigation, theme, and valid page scripts',async()=>{
  const response=await call(name,session);
  assert.equal(response.statusCode,200);
  const html=response.body;
  assert.equal((html.match(/class="cuepa-header"/g)||[]).length,1);
  assert.match(html,/href="\/assets\/workspace.css"/);
  for(const route of ['/cirques-experience/today','/cirques-experience/inbox','/cirques-experience/hub#calendar','/cirques-experience/hub#timecards','/cirques-experience/hub#vendors','/cirques-experience/hub#meetings','/cirques-experience/start','/cirques-experience/hub#access']) assert.ok(html.includes('href="'+route+'"'),route);
  for(const script of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
  assert.doesNotMatch(html,/<a[^>]+href="https:\/\/app\.makingcuepa\.com/);
 });
 test(name+' still rejects signed-out access',async()=>{
  const r=await call(name,null);assert.equal(r.statusCode,302);assert.match(r.headers.Location,/^\//);
 });
}
test('shared navigation follows hub sections without leaving the preview origin',()=>{
 const listeners={}; const attrs={};const link={dataset:{cuepaView:'timecards'},setAttribute(k,v){attrs[k]=v},removeAttribute(k){delete attrs[k]}};
 const context={location:{hash:'#calendar'},window:{addEventListener(k,f){listeners[k]=f}},document:{body:{dataset:{workspacePage:'hub'}},querySelectorAll:selector=>selector==='[data-cuepa-view]'?[link]:[]}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/workspace-nav.js'),'utf8'),context);
 assert.equal(attrs['aria-current'],undefined);context.location.hash='#timecards';listeners.hashchange();assert.equal(attrs['aria-current'],'page');
});

test('The Room is the home page: /<ws> opens the Room, no redirect',async()=>{
 const res={statusCode:200,headers:{},body:'',setHeader(k,v){this.headers[k]=v},end(v){this.body=v||''}};
 await handler('room',session)({url:'/api/room?ws=cirques-experience',headers:{host:'preview.example'},method:'GET'},res);
 assert.equal(res.statusCode,200);assert.equal(res.headers.Location,undefined);assert.match(res.body,/The Room/);
});
test('The Room and Today are both in the menu',()=>{
 delete require.cache[require.resolve('../lib/workspace-ui')];
 const html=require('../lib/workspace-ui').header('cirques-experience','Cirques Experience','today');
 assert.match(html,/>The Room</);assert.match(html,/>Today</);
});

test('a real client hub starts empty: no prototype sample data, own logo kept',async()=>{
 const html=(await call('hub',session)).body;
 assert.match(html,/window\.CUEPA_BLANK=true;window\.CUEPA_KEEP_LOGO=true/);
 assert.match(html,/const KEY="cirques-experience-live-v1"/);
 assert.doesNotMatch(html,/Preview with sample data/);
 assert.match(html,/BLANK&&!window\.CUEPA_KEEP_LOGO\?html`<span class="hub-wsname">/);
});
test('every hub patch target still exists in the template (a missing one would silently skip)',()=>{
 delete require.cache[require.resolve('../api/hub.js')];
 const P=require('../api/hub.js').PATCHES(), t=fs.readFileSync(require.resolve('../_app/cirques-experience.html'),'utf8');
 for(const [k,v] of Object.entries(P)) assert.ok(t.includes(v),k+' not found in template');
});
