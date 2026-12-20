// Uses only synthetic HTTP responses. Never connects to a configured gateway.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { transformWithEsbuild } from 'vite';
import ts from 'typescript';
import { checkCompactUI } from './compact-ui-check.mjs';
import { financeFixture } from './finance-fixtures.mjs';
import { integrationFixture, syntheticToken } from './integration-fixtures.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const translationSource=await readFile(path.join(root,'src/lib/enterprise-i18n.ts'),'utf8');
const translationModule=await transformWithEsbuild(translationSource,'enterprise-i18n.ts',{loader:'ts'});
const {enterpriseZhCN}=await import('data:text/javascript;base64,'+Buffer.from(translationModule.code).toString('base64'));
const integrationModule=await transformWithEsbuild(await readFile(path.join(root,'src/lib/integration.ts'),'utf8'),'integration.ts',{loader:'ts'});
const integrationValues=await import('data:text/javascript;base64,'+Buffer.from(integrationModule.code).toString('base64'));
assert.deepEqual(integrationValues.auditChanges('"default"','"custom"'),[{field:'value',before:'default',after:'custom'}]);
assert.deepEqual(integrationValues.auditChanges('{"name":"same","enabled":true}','{"name":"same","enabled":false}'),[{field:'enabled',before:true,after:false}]);
assert.equal(integrationValues.validDay('2026-02-31'),false);
assert.equal(integrationValues.tokenStatus({revoked_at:'2026-01-01',expires_at:'2026-01-02'}),'Revoked');

const baseSource=ts.createSourceFile('i18n.tsx',await readFile(path.join(root,'src/lib/i18n.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const baseTranslations={};
function readBase(node){if(ts.isVariableDeclaration(node)&&node.name.getText(baseSource)==='zhCN'){for(const property of node.initializer.properties)baseTranslations[property.name.text]=property.initializer.text;}ts.forEachChild(node,readBase)}readBase(baseSource);
const messages={...baseTranslations,...enterpriseZhCN};
const output=process.env.UI_SCREENSHOT_DIR || '/private/tmp/transit-hub-ui-review';
await mkdir(output,{recursive:true});
const org={id:'vo_demo',code:'platform',name:'平台研发组',org_type:'project',status:'active',revision:1,description:'',source_department_id:'',weekly_quota_microcredits:'1000000000',five_hour_quota_microcredits:'0',default_member_weekly_cap_microcredits:'100000000',default_member_five_hour_cap_microcredits:'0',models_mode:'member',allowed_models:[],alert_thresholds:[80,100],webhook_url:''};
const yaml='name: demo\nprotocol: openai\nbase_url: https://example.invalid\ndata_region: domestic\nmodels:\n  - public: demo-model\n    upstream: upstream-demo\npools:\n  - name: primary\n    accounts:\n      - name: main\n        api_key: "[redacted]"\n';
const model={protocol:'openai',public_model:'demo-model',display_name:'演示模型',type:'chat',enabled:true,provider:'demo',upstream_model:'upstream-demo',provider_base_url:'https://example.invalid',owned_by:'demo',created_at:'2026-11-11T00:00:00Z',default_pool:'primary',configured_pool:'primary',effective_pool:'primary',override_valid:true,gateway_path:'/v1/chat/completions',upstream_path:'/v1/chat/completions',upstream_url:'https://example.invalid/v1/chat/completions',candidates:[{provider:'demo',pool:'primary',upstream_model:'upstream-demo',priority:0,weight:1,data_region:'domestic',enabled_accounts:2,enabled:true}]};
const trafficBucket={bucket:'2026-11-15T00:00:00Z',requests:30,unique_api_keys:4,request_tokens:12000,response_tokens:8000,total_tokens:20000,cache_hit_tokens:3000,cache_miss_tokens:9000,cache_total_tokens:12000,cache_hit_rate:0.25,charged_microcredits:'2500000',error_requests:1,average_latency_ms:450,models:[{model:'demo-model',requests:30,total_tokens:20000}]};
const successfulTraffic={bucket:'2026-11-15',requests:29,total_tokens:20000,models:[{model:'demo-model',requests:29,total_tokens:20000}]};
const otherModel={...model,protocol:'anthropic',display_name:'备用模型',provider:'other-channel',candidates:[{...model.candidates[0],provider:'other-channel',upstream_model:'other-upstream'}]};
const models=[model,otherModel,
 {...model,protocol:'dashscope_asr',type:'asr',public_model:'voice',display_name:'Voice',gateway_path:'/bailian/api-ws/v1/inference'},
 {...model,protocol:'minimax_video_v2',type:'video',public_model:'movie',display_name:'Movie',gateway_path:'/v2/video_generation'},
];
const modelRoute='/models/openai/demo-model/routing';
const employee={issuer:'test',subject_claim:'sub',subject:'staff-01',name:'演示员工',department_id:'team',department_path:'/示例公司/研发部/平台组',principal_id:'key_demo',virtual_org_id:'vo_demo',virtual_org_name:org.name,policy_mode:'default',status:'active'};
const personal={id:'key_demo',name:'演示员工',source:'employee',status:'active',quota_microcredits:'1000000000',used_microcredits:'1000',allowed_models:['*'],rate_limits:[]};
const sortKeys=Array.from({length:52},(_,index)=>({
 ...personal,id:`key_sort_${index}`,name:`sort-key-${index}`,source:'admin',key_prefix:'th_sort',created_at:'2026-11-11T00:00:00Z',
 request_quota:0,token_quota:0,used_requests:index,used_tokens:index*100,used_microcredits:String(index*1_000_000),
}));
const pagedKeys=Array.from({length:206},(_,index)=>({
 ...sortKeys[0],id:`key_paged_${index}`,name:`paged-${index}`,status:index===205?'disabled':'active',
}));
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const target=path.extname(url.pathname)?path.join(root,'dist',url.pathname):path.join(root,'dist/index.html');
 try {const body=await readFile(target);res.setHeader('Content-Type',target.endsWith('.js')?'text/javascript':target.endsWith('.css')?'text/css':'text/html');res.end(body)}catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=`http://127.0.0.1:${server.address().port}`;
let executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
if(!executablePath && process.platform==='darwin') {const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';try{await access(chrome);executablePath=chrome}catch{}}
const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
let checked=0;let latestPage;
try{
 for(const locale of ['zh-CN','en-US']) for(const role of ['super_admin','platform_admin','user']) {
  const msg=(key,values={})=>(locale==='zh-CN'?(messages[key]??key):key).replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addInitScript(locale=>{
   localStorage.setItem('transit-hub.locale',locale);
   // Keep dated fixtures and expiry states deterministic across future runs.
   const NativeDate=Date,instant=NativeDate.parse('2026-11-16T04:00:00Z');
   class FixtureDate extends NativeDate {constructor(...values){super(...(values.length?values:[instant]));}static now(){return instant;}}
   window.Date=FixtureDate;
  },locale);
  const errors=[];const writes=[];const reads=[];
  const demoAccount={name:'main',weight:1,enabled:false,disabled_reason:'billing_error',failure_count:3,next_recovery_check_at:'2026-11-16T04:05:00Z',circuit:{state:'closed'}};
  let releaseTrafficOptions, releaseOverview, releaseCharts;
  const overviewReady = new Promise(resolve => {releaseOverview=resolve;});
  const chartsReady = new Promise(resolve => {releaseCharts=resolve;});
  if(role!=='user') await context.route('**/assets/DashboardCharts-*.js', async route=>{
   await chartsReady;
   await route.continue();
  });
  const trafficOptionsReady=new Promise(resolve=>{releaseTrafficOptions=resolve;});
  const issue={id:'a'.repeat(32),brand:'zenmind',module:'shell',action:'render',code:'RENDER_FAILED',errorType:'TypeError',
    severity:'error',status:'regressed',version:'0.5.89',platform:'darwin',firstSeen:1794791000000,lastSeen:1794791000000,devices:1,events:1};
  const desktopEvent={...issue,schemaVersion:1,eventId:'b'.repeat(32),process:'renderer',arch:'arm64',occurredAt:issue.lastSeen,
    buildId:'test-build',frames:[{file:'ui.js',line:1,column:80,sourceFile:'src/Main.tsx',sourceLine:73,sourceColumn:9}],breadcrumbs:['navigate','render']};
  let desktopDenied=false;
  let employeeKey={...personal,id:'key_employee_demo',employee_identity:{subject:employee.subject},last_used_at:'2026-11-15T03:00:00Z'};
  await context.route('**/admin/**',async route=>{
   const request=route.request(),url=new URL(request.url()),p=url.pathname;
   if(request.method()==='GET')reads.push({p,query:Object.fromEntries(url.searchParams)});
   let data={items:[]};
   if(p==='/admin/auth/me')data={user:{id:'usr_demo',username:'reviewer',role,status:'active'},role,managed_orgs:role==='user'?['vo_demo']:[],managed_principals:role==='user'?['key_demo']:[]};
   else if(p==='/admin/dashboard'){
    await overviewReady;
    const dashboardTraffic={...trafficBucket,bucket:successfulTraffic.bucket,
      models:[...successfulTraffic.models,{model:'',requests:1,total_tokens:0}]};
    data={total_requests:30,total_tokens:20000,total_microcredits:'2500000',active_devices:4,error_requests:1,api_keys:{total:5,active:4,disabled:1,deleted:0},
      recent_traffic:[dashboardTraffic],successful_traffic:[successfulTraffic],risk_keys:[]};
   }
   else if(p.startsWith('/admin/desktop-errors')){
    assert.notEqual(role,'user');
    if(desktopDenied)return route.fulfill({status:403,json:{error:'denied'}});
    if(request.method()==='PUT'){
     assert.equal(p,'/admin/desktop-errors/'+issue.id);
     issue.status=request.postDataJSON().status;
     return route.fulfill({json:{status:issue.status}});
    }else if(p==='/admin/desktop-errors'){
     const status=url.searchParams.get('status'),page=Number(url.searchParams.get('page'));
     const total=status&&status!==issue.status?0:url.searchParams.has('version')?21:1;
     const items=total===21?Array.from({length:total},(_,i)=>({...issue,id:String(i).padStart(32,'0')})):total?[issue]:[];
     data={items:items.slice((page-1)*20,page*20),page,pageSize:20,total,summary:{issues:total,events:total,devices:total,fatal:0},
      trend:total?[{day:'2026-11-16',events:total}]:[]};
    }else data={issue,events:[desktopEvent]};
   }
   else if(p==='/admin/devices'){
    const devices=[{api_key_id:'key_demo',name:'演示员工',subject:'staff-01',device_id:'290d48b0-28dd-4835-b6ac-6f9613d44664',client_type:'desktop',client_version:'0.5.87',os:'darwin',arch:'arm64',first_reported_at:'2026-11-11T00:00:00Z',last_reported_at:'2026-11-15T05:00:00Z',version_changed_at:'2026-11-13T04:00:00Z'}];
    const items=devices.filter(d=>d.client_version.includes(url.searchParams.get('search')||''));
    data={items,total:items.length};
   }
   else if(p==='/admin/reports'){
    const type=url.searchParams.get('type');
    const event=type==='feedback'?{message:'Please support <offline> mode.'}:
      {client_version:'0.5.87',module:'agent-platform',code:type==='error'?'service_start_failed':'service_restart_loop'};
    data={items:[{id:1,name:'Demo',subject:'staff-01',reported_at:'2026-11-15T05:00:00Z',type,...event}],total:1};
   }
   else if(p==='/admin/traffic')data={items:[trafficBucket]};
   else if(p==='/admin/traffic/analytics')data={items:[trafficBucket],summary:trafficBucket,models:[],keys:[]};
   else if(p==='/admin/traffic/options'){
    if(page.url().includes('/traffic'))await trafficOptionsReady;
    data={protocols:[{id:'openai_responses',name:'Resp'}],keys:[{id:'key_demo',name:'Traffic demo key'}],models:[{id:'demo-model',name:'demo-model'}],providers:[{id:'demo',name:'demo'}]};
   }
   else if(p==='/admin/employee-auth')data={enabled:true,allowed_models:['*'],request_quota:0,token_quota:0,quota_microcredits:'0',rate_limits:[]};
   else if(p==='/admin/employee-keys')data={items:[employeeKey],total:1};
   else if(p==='/admin/providers/usage')data={items:[
    {...trafficBucket,provider:'demo',average_ttft_ms:145.25,charged_microcredits:'211448000000'},
    {...trafficBucket,provider:'no-first-frame',average_ttft_ms:null,charged_microcredits:'62904000000'},
   ],account_items:[]};
   else if(p==='/admin/virtual-orgs')data={items:[org]};
   else if(p==='/admin/virtual-orgs/vo_demo')data=org;
   else if(p.endsWith('/members'))data={items:[{principal_id:'key_demo',name:'演示员工',source:'employee',weekly_cap_microcredits:null,five_hour_cap_microcredits:null}]};
   else if(p.endsWith('/admins'))data={items:[{name:'组织负责人',subject:'staff-01',appointed_at:'2026-11-11T00:00:00Z'}]};
   else if(p==='/admin/models')data={items:models};
   else if(p==='/admin/models/detail')data=models.find(item=>item.protocol===url.searchParams.get('protocol')&&item.public_model===url.searchParams.get('public_model'));
   else if(p==='/admin/providers')data={providers:[{name:'demo',protocol:'openai',base_url:'https://example.invalid',default_pool:'primary',models:[{public:'demo-model',upstream:'upstream-demo',pool:'primary'}],pools:[{name:'primary',accounts:[demoAccount]}]}]};
   else if(p==='/admin/departments')data={items:[{id:'company',parent_id:'',name:'示例公司',path:'/示例公司',employee_count:0},{id:'rd',parent_id:'company',name:'研发部',path:'/示例公司/研发部',employee_count:0},{id:'team',parent_id:'rd',name:'平台组',path:'/示例公司/研发部/平台组',employee_count:1}]};
   else if(p==='/admin/employees')data={items:!url.searchParams.get('department_id')||url.searchParams.get('department_id')==='team'?[employee]:[]};
   else if(p==='/admin/managed-people')data={items:[personal]};
   else if(p==='/admin/employees/staff-01')data={name:'演示员工',subject:'staff-01',department_path:'/研发部',principal_id:'key_demo',budget_checks:[{scope_type:'vo',window:'week',quota_microcredits:'1000000000',used_microcredits:'120000'}]};
   else if(p==='/admin/catalog')data={protocol:'openai',public_model:'demo-model',display_name:'演示模型',allowed_regions:['domestic'],retry_policy:{max_attempts:3,first_byte_timeout:'30s',max_elapsed:'90s'}};
   else if(p==='/admin/provider-configs')data={items:[{name:'demo',yaml}],source:'yaml',read_only:true,version:0};
   else if(p==='/admin/users')data={items:[{id:'usr_demo',username:'manager',role:'user',managed_orgs:['vo_demo'],managed_principals:['key_demo'],status:'active',created_at:'2026-11-11T00:00:00Z',updated_at:'2026-11-11T00:00:00Z'}]};
   else if(p.startsWith('/admin/ledger/') && !p.endsWith('/reconcile'))data={items:[{day:'2026-11-11',requests:3,charged_microcredits:'120000',upstream_currency:'CNY',upstream_cost_micros:'11000'}]};
   data=integrationFixture(url,role)??financeFixture(url)??data;
   if(p==='/admin/api-keys')data={items:[{...personal,source:'admin',key_prefix:'th_demo',created_at:'2026-11-11T00:00:00Z',request_quota:0,token_quota:0,requests_used:0,tokens_used:0}]};
   if(p==='/admin/api-keys'&&url.searchParams.get('search')==='sort-key'){
    const offset=Number(url.searchParams.get('offset')),limit=Number(url.searchParams.get('limit'));
    const items=url.searchParams.get('sort')==='used_microcredits'&&url.searchParams.get('dir')==='desc'?[...sortKeys].reverse():sortKeys;
    data={items:items.slice(offset,offset+limit),total:items.length,offset,limit};
   }
   if(['/admin/api-keys','/admin/employee-keys','/admin/jwt-grants'].includes(p)&&url.searchParams.get('search')==='paged'){
    const offset=Number(url.searchParams.get('offset'));
    const limit=url.searchParams.get('limit')==='all'?0:Number(url.searchParams.get('limit'));
    const status=url.searchParams.get('status');
    const items=pagedKeys.filter(key=>status==='all'||key.status===status).map(key=>{
     if(p==='/admin/employee-keys')return {...key,source:'employee',employee_identity:{subject:key.name}};
     if(p==='/admin/jwt-grants')return {...key,jti:key.id,issue_unlimited:true,issued_count:0};
     return key;
    });
    data={items:limit?items.slice(offset,offset+limit):items,total:items.length,offset,limit};
   }
   if(request.method()!=='GET'){const body=request.postData()?request.postDataJSON():{};writes.push({p,body});data={applied:body?.dry_run===false,preview:{before:null,after:body},audit_id:1};if(p==='/admin/mcp-tokens'&&request.method()==='POST')data={token:syntheticToken,record:{id:'mcp_new_demo',name:body.name,scopes:body.scopes,expires_at:'2030-12-01T00:00:00Z'}};}
   if(request.method()==='PATCH'&&p==='/admin/providers/demo/pools/primary/accounts/main'){
    demoAccount.enabled=request.postDataJSON().enabled;
    demoAccount.disabled_reason=demoAccount.enabled?undefined:'manual';
    delete demoAccount.next_recovery_check_at;
    demoAccount.failure_count=0;
    data={provider:'demo',pool:'primary',account:'main',enabled:demoAccount.enabled};
   }
   if(request.method()==='PATCH'&&p==='/admin/api-keys/'+employeeKey.id){
    employeeKey={...employeeKey,status:writes.at(-1).body.status};
    data=employeeKey;
   }
   if(request.method()==='POST'&&p==='/admin/api-keys/batch-policy'){
    const input=writes.at(-1).body;
    data={applied:input.expected_preview==='fixture-preview',preview:'fixture-preview',updated:input.ids.length,items:input.ids.map(id=>({id,name:personal.name,source:id===employeeKey.id?'employee':'admin',models:{before:[],after:input.models.models}}))};
   }
   if(['/admin/employee-keys','/admin/api-keys'].includes(p)&&url.searchParams.get('include_deleted')==='true'&&url.searchParams.has('search')){
    const term=url.searchParams.get('search');
    const directory=p==='/admin/employee-keys'?[
     {...employeeKey,id:'key_demo',name:'尹恺宜'},
     {...employeeKey,id:'key_namesake',name:'尹恺宜',employee_identity:{subject:'staff-02'}},
    ]:[{...personal,id:'key_service_demo_long_id',name:'service'}];
    const items=directory.filter(row=>[row.id,row.name,row.employee_identity?.subject].some(field=>field?.includes(term)));
    data={items,total:items.length};
   }
   if([ '/admin/requests/thr_demo_missing','/admin/requests/尹恺宜' ].includes(decodeURIComponent(p))){await route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({error:'request not found'})});return;}
   if(p==='/admin/requests/thr_demo_unavailable'){await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'telemetry unavailable'})});return;}
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  });
  const page=await context.newPage();latestPage=page;page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  const pages=role==='user'?['/organizations','/organizations/vo_demo','/managed-people','/ledger','/audit-logs','/mcp-access','/budget-alerts']:[ '/', '/employee-keys', '/grant-keys', '/grant-keys?tab=jwt-grants', '/traffic', '/sessions', '/devices', '/desktop-errors', '/usage-audit', '/playground', '/organizations','/organizations/vo_demo','/directory','/ledger','/pricing','/audit-logs','/mcp-access','/models','/models/openai/demo-model',modelRoute,'/models/anthropic/demo-model/routing','/providers','/provider-configuration','/request-trace','/unauthorized-requests','/upstream-pricing','/routing','/budget-alerts',...(role==='super_admin'?['/users']:[])];
  for(const route of pages){
   console.log(`Checking ${locale} ${role} ${route}`);
   if(route==='/'){
    // The channel queries must start with the overview; the cards must not need the chart bundle.
    const startTogether=Promise.all(['/admin/dashboard','/admin/providers','/admin/routing/stats'].map(path=>
     page.waitForRequest(r=>new URL(r.url()).pathname===path)));
    await page.goto(address+route,{waitUntil:'domcontentloaded'});
    await startTogether;
    releaseOverview();
    await page.locator('.metrics-grid .metric').first().waitFor();
    assert.equal(await page.locator('.chart').count(),0);
    releaseCharts();
    await page.locator('.chart svg.recharts-surface').nth(1).waitFor();
   } else {
    await page.goto(address+route);
   }
   await page.locator('main section.page').waitFor();
   assert.equal(await page.locator('body').evaluate(e=>e.scrollWidth>innerWidth+2),false,`${role}${route} overflows`);
   assert.equal(await page.locator('.main-content').evaluate(e=>e.scrollWidth>e.clientWidth+2),false,`${role}${route} content overflows`);
   assert.ok(await page.evaluate(()=>document.scrollingElement.scrollHeight<=innerHeight+1),`${role}${route} document must not scroll`);
   assert.equal(await page.locator('nav a').first().getAttribute('href'),role==='user'?'/organizations':'/');
   assert.equal(await page.locator('.nav-group').count(),role==='user'?4:5);
   if(route==='/desktop-errors'){
    await page.getByRole('table').getByText(msg('Regressed'),{exact:true}).waitFor();
    const version=page.getByRole('searchbox',{name:msg('Version')});
    await version.fill(issue.version);
    await page.getByRole('button',{name:msg('Next page'),exact:true}).click();
    await page.getByText(msg('Page {page}',{page:2})).waitFor();
    await version.clear();
    await page.getByLabel(msg('All statuses'),{exact:true}).selectOption('regressed');
    const input=page.getByRole('searchbox',{name:msg('Event ID')});
    await input.fill('invalid');
    await page.getByRole('alert').waitFor();
    await input.fill(desktopEvent.eventId);
    await page.getByRole('button',{name:msg('View details'),exact:true}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByText('src/Main.tsx:73:9').waitFor();
    await dialog.getByText('navigate → render').waitFor();
    if(role==='super_admin')await page.screenshot({path:path.join(output,locale+'-desktop-error.png')});
    const request=reads.find(row=>row.p==='/admin/desktop-errors/'+issue.id);
    assert.deepEqual(request.query,{status:'regressed',eventId:desktopEvent.eventId});
    const history=page.waitForRequest(r=>r.url()===address+'/admin/desktop-errors/'+issue.id);
    await dialog.getByRole('checkbox',{name:msg('Ignore filters for this issue')}).check();
    await history;
    await dialog.getByText('ui.js:1:80').waitFor();
    await dialog.getByRole('button',{name:msg('Resolved'),exact:true}).click();
    await dialog.waitFor({state:'detached'});
    await page.getByText(msg('No errors match these filters.')).waitFor();
    await page.getByRole('button',{name:msg('Reset'),exact:true}).click();
    await page.getByRole('table').getByText(msg('Resolved'),{exact:true}).waitFor();
    desktopDenied=true;
    await page.getByRole('button',{name:msg('View details'),exact:true}).click();
    await page.getByRole('alert').waitFor();
    assert.equal(await page.getByText('RENDER_FAILED').count(),0);
    desktopDenied=false;
   }
   if(route==='/devices'){
    await page.getByText('Desktop 0.5.87',{exact:true}).waitFor();
    await page.getByText('macOS · arm64',{exact:true}).waitFor();
    await page.getByRole('searchbox',{name:msg('Search user, device ID or version')}).fill('0.5.86');
    await page.getByText(msg('No devices match the current filters.'),{exact:true}).waitFor();
    await page.getByRole('searchbox',{name:msg('Search user, device ID or version')}).clear();
    await page.getByText('Desktop 0.5.87',{exact:true}).waitFor();
    for (const [tab,content] of [['Runtime errors',msg('Service failed to start')],['Unusual behavior',msg('Three restarts in five minutes')],['User feedback','Please support <offline> mode.'],['Device info','Desktop 0.5.87']]) {
     await page.getByRole('button',{name:msg(tab),exact:true}).click();
     await page.getByText(content,{exact:true}).waitFor();
    }
   }
   const isJWTList=route==='/grant-keys?tab=jwt-grants';
   if((route==='/employee-keys'||route==='/grant-keys'||isJWTList)&&role==='super_admin'&&locale==='zh-CN'){
    await page.goto(address+route+(isJWTList?'&':'?')+'search=paged&status=active');
    const rows=page.locator('.credential-table tbody tr');
    const pageSize=page.getByRole('combobox',{name:msg('Rows per page')});
    const pageSizes=page.getByRole('listbox',{name:msg('Rows per page')});
    const nextPage=page.getByRole('button',{name:msg('Next page'),exact:true});
    await rows.getByText('paged-49',{exact:true}).waitFor();
    assert.equal(await rows.count(),50);
    await nextPage.click();
    await rows.getByText('paged-99',{exact:true}).waitFor();
    await pageSize.click();
    await pageSizes.getByRole('option',{name:'100',exact:true}).click();
    await rows.getByText('paged-0',{exact:true}).waitFor();
    assert.equal(await rows.count(),100);
    assert.equal(new URL(page.url()).searchParams.get('offset'),null);
    await pageSize.click();
    await pageSizes.getByRole('option',{name:msg('All'),exact:true}).click();
    await rows.getByText('paged-204',{exact:true}).waitFor();
    assert.equal(await rows.count(),205);
    assert.equal(await nextPage.count(),0);
    if(!isJWTList){
     await page.getByRole('button',{name:msg('Select keys'),exact:true}).click();
     await page.getByRole('checkbox',{name:msg('Select all matching keys'),exact:true}).check();
     assert.equal(await rows.locator('input:checked').count(),205);
     await page.getByRole('button',{name:msg('Batch settings'),exact:true}).click();
     const dialog=page.getByRole('dialog');
     await dialog.getByRole('checkbox',{name:'demo-model',exact:true}).check();
     await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();
     await dialog.getByRole('button',{name:msg('Confirm and apply'),exact:true}).waitFor();
     assert.deepEqual(writes.at(-1).body.ids,pagedKeys.slice(0,205).map(key=>key.id));
    }
    await page.goto(address+route);
    await page.locator('main section.page').waitFor();
   }
   if(route==='/grant-keys'&&locale==='en-US'&&role==='super_admin'){
    await page.goto(address+'/grant-keys?search=sort-key&offset=50');
    await page.getByRole('link',{name:'sort-key-50',exact:true}).waitFor();
    const spend=page.getByRole('button',{name:msg('Spent'),exact:true});
    await spend.focus();
    const sortedRead=page.waitForRequest(url=>new URL(url.url()).pathname==='/admin/api-keys'&&url.url().includes('dir=desc'));
    await page.keyboard.press('Enter');
    const sortedQuery=new URL((await sortedRead).url()).searchParams;
    assert.equal(sortedQuery.get('sort'),'used_microcredits');
    assert.equal(sortedQuery.get('search'),'sort-key');
    assert.equal(sortedQuery.get('offset'),'0');
    assert.equal(await spend.locator('..').getAttribute('aria-sort'),'descending');
    await page.getByRole('link',{name:'sort-key-2',exact:true}).waitFor();
    assert.equal(await page.locator('main tbody tr').first().getByRole('link').innerText(),'sort-key-51');
    await page.getByRole('button',{name:msg('Next page'),exact:true}).click();
    await page.getByRole('link',{name:'sort-key-0',exact:true}).waitFor();
    assert.equal(await page.locator('main tbody tr').first().getByRole('link').innerText(),'sort-key-1');
    await spend.click();
    await page.getByRole('link',{name:'sort-key-0',exact:true}).waitFor();
    assert.equal(await spend.locator('..').getAttribute('aria-sort'),'ascending');
    await spend.click();
    assert.equal(await spend.locator('..').getAttribute('aria-sort'),null);
    await page.goto(address+route);
    await page.getByRole('link',{name:personal.name,exact:true}).waitFor();
   }
   if(route==='/'||route==='/traffic'){await page.locator('.metric').filter({has:page.getByText(msg('Spend (Credits)'),{exact:true})}).getByText('3',{exact:true}).waitFor();}
   if(route==='/traffic'){
    // The metrics above must be visible before the independent choices request completes.
    const keysButton=page.locator('.traffic-filter-trigger').first();
    assert.ok(await keysButton.isDisabled());
    const firstTraffic=reads.findLast(r=>r.p==='/admin/traffic/analytics').query;
    assert.equal(firstTraffic.include_options,'false');
    assert.equal(firstTraffic.from,'2026-11-15T16:00:00.000Z');
    assert.equal(firstTraffic.to,'2026-11-16T04:00:00.000Z');
    const rangeInput=page.getByRole('combobox',{name:msg('Time range'),exact:true});
    assert.equal(await rangeInput.inputValue(),'today');
    releaseTrafficOptions();
    await keysButton.click();
    const filteredResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/admin/traffic/analytics' && r.url().includes('key_demo'));
    await page.getByText('Traffic demo key',{exact:true}).click();
    await page.waitForFunction(()=>new URL(location.href).searchParams.get('keys')==='["key_demo"]');
    await filteredResponse;
    assert.ok(reads.some(r=>r.p==='/admin/traffic/analytics'&&r.query.api_key_ids==='["key_demo"]'));
    await page.keyboard.press('Escape');
    const trafficFrom=from=>page.waitForRequest(request=>{
     const url=new URL(request.url());
     return url.pathname==='/admin/traffic/analytics' && url.searchParams.get('from')===from;
    });
    const week=trafficFrom('2026-11-09T16:00:00.000Z');
    await rangeInput.selectOption('7d');
    await week;
    const today=trafficFrom(firstTraffic.from);
    await page.locator('.traffic-filter-reset').click();
    await today;
    assert.equal(await rangeInput.inputValue(),'today');
    assert.equal(new URL(page.url()).search,'');
    assert.equal(reads.filter(r=>r.p==='/admin/traffic/options').length,1);
   }
   if(route==='/employee-keys'||route==='/grant-keys'){
    const isEmployee=route==='/employee-keys';
    const table=page.locator('table.key-table');
    const row=table.locator('tbody tr').filter({has:page.getByRole('link',{name:isEmployee?employee.subject:personal.name,exact:true})});
    await row.waitFor();
    const toggle=page.getByRole('button',{name:msg('Select keys'),exact:true});
    assert.equal(await toggle.evaluate(button=>button.nextElementSibling?.matches('label.search')),true);
    await toggle.click();
    const batchSettings=page.getByRole('button',{name:msg('Batch settings'),exact:true});
    assert.equal(await batchSettings.isDisabled(),true);
    await row.getByRole('checkbox').check();
    for(const width of (isEmployee?[2048,1440,1024,320]:[1440,1024,320])){
     await page.setViewportSize({width,height:1000});
     assert.equal((await table.locator('.key-period-col').boundingBox()).width,isEmployee?48:50);
     assert.equal((await table.locator('.credential-date-col').boundingBox()).width,86);
     if(isEmployee){
      const layout=await table.evaluate(element=>{
       const size=selector=>element.querySelector(selector).getBoundingClientRect().width;
       return {id:size('.credential-name-col'),models:size('.key-models-col'),
        metrics:['.key-spend-col','.key-limit-col','.credential-usage-col','.key-token-col','.key-reset-col'].map(size)};
      });
      assert.deepEqual(layout.metrics,[96,96,96,124,84]);
      assert.ok(layout.id>=133&&layout.id<=220,JSON.stringify(layout));
      assert.ok(layout.models>=(width===2048?700:width===1440?250:160),JSON.stringify(layout));
     }
     if(!isEmployee){
      const widths=await table.evaluate(element=>{
       const widthOf=selector=>element.querySelector(selector).getBoundingClientRect().width;
       const usage=[...element.querySelectorAll('.key-spend-col, .key-limit-col, .credential-usage-col, .key-reset-col')];
       return {name:widthOf('.credential-name-col'),source:widthOf('.credential-source-col'),models:widthOf('.key-models-col'),usage:usage.reduce((sum,cell)=>sum+cell.getBoundingClientRect().width,0)};
      });
      assert.ok(Math.abs(widths.source/widths.name-.7)<.02,JSON.stringify(widths));
      assert.ok(Math.abs(widths.models/widths.name-.8)<.02,JSON.stringify(widths));
      assert.ok(Math.abs(widths.usage-358-widths.name*.5)<2,JSON.stringify(widths));
     }
    }
    await page.setViewportSize({width:1440,height:1000});
    await batchSettings.click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('checkbox',{name:'demo-model',exact:true}).check();
    await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();
    const apply=dialog.getByRole('button',{name:msg('Confirm and apply'),exact:true});
    await apply.waitFor();
    assert.deepEqual(writes.at(-1).body.ids,[isEmployee?employeeKey.id:personal.id]);
    await apply.click();
    await dialog.getByRole('button',{name:msg('Done'),exact:true}).click();
    assert.equal(writes.at(-1).body.expected_preview,'fixture-preview');
    await page.getByRole('button',{name:msg('Cancel selection'),exact:true}).click();
    if(isEmployee){
     const actions=row.getByRole('button',{name:msg('Actions for {name}',{name:employee.subject}),exact:true});
     for(const [action,status,label] of [['Disable','disabled','Disabled'],['Enable','active','Active']]){
      await actions.click();
      await page.getByRole('menuitem',{name:msg(action),exact:true}).click();
      await dialog.getByRole('button',{name:msg(action),exact:true}).click();
      await row.getByText(msg(label),{exact:true}).waitFor();
      assert.deepEqual(writes.at(-1).body,{status});
     }
    }
   }
   if(route==='/'){
    await page.getByRole('heading',{name:msg('Channel health'),exact:true}).waitFor();
    const order=await page.locator('.main-content').evaluate(e=>[...e.querySelectorAll('.metrics-grid,h2')].map(node=>node.matches('.metrics-grid')?'metrics':node.textContent));
    assert.ok(order.indexOf('metrics')<order.indexOf(msg('Recent traffic')));assert.ok(order.indexOf(msg('Activity and spend'))<order.indexOf(msg('Channel health')));
    const chart=page.getByRole('img',{name:msg('Requests by model and total tokens'),exact:true});
    await chart.getByText('demo-model',{exact:true}).waitFor();
    assert.equal(await chart.getByText(msg('Unknown model'),{exact:true}).count(),0);
   }
   if(route==='/organizations/vo_demo'){
    assert.equal(await page.locator('.main-content input, .main-content textarea, .main-content select').count(),0);
    await page.locator('.topbar').getByRole('button',{name:msg('Edit organization'),exact:true}).click();let edit=page.getByRole('dialog');await edit.getByLabel(msg('Change reason'),{exact:true}).fill('Review organization settings');assert.equal(await edit.getByLabel(msg('Weekly budget / Credits'),{exact:true}).count(),role==='super_admin'?1:0);await page.screenshot({path:path.join(output,`${locale}-${role}-edit-organization-dialog.png`)});await page.keyboard.press('Escape');await edit.waitFor({state:'detached'});
    await page.locator('.topbar').getByRole('button',{name:msg('Manage members'),exact:true}).click();await page.getByRole('dialog').getByLabel(msg('Change reason'),{exact:true}).waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});
   }
   if(route==='/audit-logs'){
    await page.getByRole('button',{name:msg('View details'),exact:true}).first().waitFor();assert.equal(await page.locator('main pre').count(),0);
    if(role==='super_admin'){
     assert.equal(await page.locator('main tbody tr').count(),50);await page.getByRole('button',{name:msg('Next'),exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('main tbody tr').length===13);assert.ok(reads.at(-1).query.before_id);await page.getByRole('button',{name:msg('Previous'),exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('main tbody tr').length===50);
    }
    await page.getByRole('button',{name:msg('View details'),exact:true}).first().click();let dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:msg(role==='platform_admin'?'Recorded changes':'Recorded operation context'),exact:true}).waitFor();assert.equal(await dialog.locator('pre').count(),0);await dialog.getByRole('columnheader',{name:msg('Before'),exact:true}).waitFor();await dialog.getByRole('columnheader',{name:msg('After'),exact:true}).waitFor();if(role!=='platform_admin')await dialog.getByText('1500.0 Credits',{exact:true}).waitFor();await page.screenshot({path:path.join(output,`${locale}-${role}-audit-detail.png`),fullPage:false});await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await page.getByLabel(msg('Source'),{exact:true}).selectOption('mcp');await page.getByLabel(msg('Result'),{exact:true}).selectOption('denied');await page.getByLabel(msg('Search audit records'),{exact:true}).fill('reviewer');await page.getByRole('button',{name:msg('Search'),exact:true}).click();await page.getByRole('button',{name:msg('View details'),exact:true}).first().waitFor();const auditReads=reads.filter(row=>row.p==='/admin/audit-logs');assert.equal(auditReads.at(-1).query.query,'reviewer');assert.equal(auditReads.at(-1).query.via,'mcp');assert.equal(auditReads.at(-1).query.result,'denied');if(role==='user')assert.ok(auditReads.every(row=>row.query.org_id==='vo_demo'));
   }
   if(route==='/unauthorized-requests'){
    await page.getByRole('link',{name:msg('Auth denials'),exact:true}).waitFor();
    const trace=page.getByRole('button',{name:'thr_denied_demo',exact:true});
    await trace.waitFor();
    await page.getByRole('cell',{name:'key_disabled_demo',exact:true}).waitFor();
    await page.getByRole('cell',{name:'401',exact:true}).waitFor();
    assert.equal(await page.getByRole('columnheader',{name:msg('User prompt'),exact:true}).count(),0);
    assert.equal(reads.findLast(row=>row.p==='/admin/unauthorized-requests').query.exclusive_end,'true');
    await trace.click();
    const dialog=page.getByRole('dialog');
    await dialog.getByText('authentication_rejected',{exact:true}).waitFor();
    assert.equal(await dialog.getByRole('heading',{name:msg('User messages'),exact:true}).count(),0);
    assert.equal(reads.findLast(row=>row.p==='/admin/requests/thr_denied_demo').query.include,undefined);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
   }
   if(route==='/request-trace'){
    const member=page.getByRole('cell',{name:'演示运营团队成员',exact:true});
    const summary=page.locator('main tbody tr').filter({has:member});
    const details=summary.getByRole('button',{name:msg('View details'),exact:true});
    await details.waitFor();
    assert.equal(await summary.count(),1);
    await page.getByRole('columnheader',{name:msg('Calls'),exact:true}).waitFor();
    await page.getByRole('columnheader',{name:msg('Failed'),exact:true}).waitFor();
    const prompt=summary.getByRole('cell',{name:'按门店汇总昨天的订单量和销售额。 最后列出订单量最高的三家门店。',exact:true});
    assert.equal(await prompt.textContent(),await prompt.getAttribute('title'));
    assert.ok(await prompt.evaluate(cell=>cell.scrollWidth<=cell.clientWidth),'desktop column shows the entire prompt preview');
    assert.equal(await member.getAttribute('title'),'演示运营团队成员');
    const keyCell=page.getByRole('cell',{name:'key_service_demo_long_id',exact:true});
    assert.ok(await keyCell.evaluate(cell=>cell.textContent===cell.title && cell.scrollWidth<=cell.clientWidth),'desktop column shows the entire member identifier when it fits');
    const keyOnly=page.locator('main tbody tr').filter({has:keyCell});
    await keyOnly.getByRole('cell',{name:'这条提问刚好十二个中文字',exact:true}).waitFor();
    await summary.getByRole('cell',{name:'10',exact:true}).waitFor();
    await summary.getByRole('cell',{name:'1',exact:true}).waitFor();
    assert.equal(await summary.getByRole('cell',{name:'Resp',exact:true}).getAttribute('title'),'/v1/responses');
    assert.equal(await page.locator('.trace-protocol-col + th').textContent(),msg('Model'));
    assert.equal(await summary.locator('td').nth(4).textContent(),'demo-model');
    assert.equal(await keyOnly.locator('td').nth(4).textContent(),msg('Multiple models'));
    assert.ok(await summary.evaluate(row=>row.getBoundingClientRect().height<=40),'compact trace row height');
    assert.equal(reads.filter(row=>row.p.endsWith('/calls')).length,0);
    await page.screenshot({path:path.join(output,`${locale}-${role}-request-trace-list.png`)});
    await details.click();
    const calls=page.getByRole('dialog',{name:msg('Call details'),exact:true});
    await calls.getByRole('button',{name:'thr_demo_retry',exact:true}).waitFor();
    assert.equal(await calls.locator('tbody tr').count(),10);
    assert.equal(new Set(await calls.locator('tbody .trace-request-link').allTextContents()).size,10);
    const retryCall=calls.getByRole('row').filter({has:page.getByRole('button',{name:'thr_demo_retry',exact:true})});
    await retryCall.getByRole('cell',{name:'demo-model',exact:true}).waitFor();
    await retryCall.getByRole('cell',{name:'1820 ms',exact:true}).waitFor();
    await calls.getByText('upstream_unavailable',{exact:true}).waitFor();
    await page.screenshot({path:path.join(output,`${locale}-${role}-request-trace-calls.png`)});
    const groupRead=reads.find(row=>row.p==='/admin/request-groups');
    const callsRead=reads.find(row=>row.p==='/admin/request-groups/301/calls');
    const today=await page.evaluate(()=>{
     const start=new Date();start.setHours(0,0,0,0);
     const end=new Date(start);end.setDate(start.getDate()+1);
     const day=[start.getFullYear(),start.getMonth()+1,start.getDate()].map(value=>String(value).padStart(2,'0')).join('-');
     return {day,from:start.toISOString(),to:end.toISOString()};
    });
    assert.equal(await page.getByLabel(msg('Start date'),{exact:true}).inputValue(),today.day);
    assert.equal(await page.getByLabel(msg('End date'),{exact:true}).inputValue(),today.day);
    assert.equal(groupRead.query.from,today.from);
    assert.equal(groupRead.query.to,today.to);
    assert.equal(groupRead.query.exclusive_end,'true');
    assert.deepEqual(callsRead.query,groupRead.query);
    await calls.getByRole('button',{name:'thr_demo_retry',exact:true}).click();
    let dialog=page.getByRole('dialog',{name:msg('Request trace details'),exact:true});
    await dialog.getByText('最后列出订单量最高的三家门店。',{exact:false}).waitFor();
    const earlier=dialog.locator('.trace-earlier summary');
    const timeline=dialog.locator('summary').filter({hasText:msg('Attempt timeline')});
    assert.equal(await dialog.locator('details[open]').count(),0);
    assert.equal(await dialog.locator('pre').count(),0);
    await page.screenshot({path:path.join(output,`${locale}-${role}-request-trace-dialog.png`),fullPage:false});
    await earlier.click();
    await dialog.getByText('帮我看一下昨天的订单数据。',{exact:true}).waitFor();
    await earlier.click();
    await timeline.click();
    assert.equal(await dialog.locator('.attempt-timeline > li').count(),2);
    await dialog.getByText(msg('This retried attempt may have incurred an upstream charge.'),{exact:true}).waitFor();
    await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await calls.getByRole('button',{name:'thr_demo_retry',exact:true}).waitFor();
    await page.keyboard.press('Escape');await calls.waitFor({state:'detached'});
    await keyOnly.getByRole('button',{name:msg('View details'),exact:true}).click();
    for(const [label,title] of [['Submit video','/v2/video_generation'],['Video status','/v2/query/video_generation/{task_id}'],['Video billing',msg('Internal video settlement')]]){
     assert.equal(await calls.getByRole('cell',{name:msg(label),exact:true}).getAttribute('title'),title);
    }
    await page.keyboard.press('Escape');await calls.waitFor({state:'detached'});
    const protocolFilter=page.getByLabel(msg('Protocol'),{exact:true});
    const modelFilter=page.getByLabel(msg('Model'),{exact:true});
    await protocolFilter.selectOption('openai_responses');
    await modelFilter.selectOption('demo-model');
    await details.click();
    await calls.getByRole('button',{name:'thr_demo_retry',exact:true}).waitFor();
    for(const path of ['/admin/request-groups','/admin/request-groups/301/calls']){
     const query=reads.filter(row=>row.p===path).at(-1).query;
     assert.equal(query.protocol,'openai_responses');
     assert.deepEqual(JSON.parse(query.models),['demo-model']);
    }
    await page.keyboard.press('Escape');await calls.waitFor({state:'detached'});
    await protocolFilter.selectOption('');await modelFilter.selectOption('');
    const searchMembers=page.getByRole('searchbox',{name:msg('Search members'),exact:true});
    const matches=page.getByRole('dialog',{name:msg('Search members'),exact:true});
    const name='尹恺宜';
    for(const term of [name,'staff-01','key_service_demo_long_id','unknown-member']){
     await searchMembers.fill(term);await searchMembers.press('Enter');
     if(term==='unknown-member')await matches.getByText(msg('No members matched “{search}”.',{search:term})).waitFor();
     else {
      await matches.getByRole('cell',{name:term,exact:true}).first().waitFor();
      assert.equal(await matches.locator('tbody tr').count(),term===name?2:1);
     }
     assert.equal(new URL(page.url()).searchParams.has('request_id'),false);
     await page.keyboard.press('Escape');await matches.waitFor({state:'detached'});
    }
    await page.getByLabel(msg('Request ID'),{exact:true}).fill('thr_demo_long');
    await page.getByRole('button',{name:msg('Trace request'),exact:true}).click();
    const scroll=dialog.locator('.trace-message-scroll');
    await scroll.waitFor();
    assert.ok(await scroll.evaluate(e=>e.scrollHeight>e.clientHeight&&e.clientHeight<=192),'long prompts scroll inside a bounded region');
    assert.ok(await dialog.locator('.dialog-body').evaluate(e=>e.scrollHeight<=e.clientHeight+1),'long prompts leave the summary and diagnostics in view');
    await page.screenshot({path:path.join(output,`${locale}-${role}-request-trace-long-prompt.png`)});
    await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await page.getByLabel(msg('Request ID'),{exact:true}).fill('thr_demo_failed');await page.getByRole('button',{name:msg('Trace request'),exact:true}).click();dialog=page.getByRole('dialog');
    await dialog.getByText(msg('User message was not recorded or is outside the online retention period.'),{exact:true}).waitFor();
    assert.equal(await dialog.locator('.attempt-timeline > li').count(),1);
    await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    const requestID=page.getByRole('searchbox',{name:msg('Request ID'),exact:true});
    await requestID.fill('up_demo_2');await requestID.press('Enter');
    await dialog.getByRole('heading',{name:msg('User messages'),exact:true}).waitFor();
    await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await requestID.fill('thr_demo_unavailable');await requestID.press('Enter');
    await dialog.getByRole('alert').getByText('telemetry unavailable').waitFor();
    await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await page.goto(address+'/request-trace?offset=50&channel=demo-alt&request_id='+encodeURIComponent(name));
    await dialog.getByText(msg('No request matched this ID. Check the full gateway or upstream request ID.')).waitFor();
    assert.equal(await dialog.getByRole('alert').count(),0);
    await dialog.getByRole('button',{name:msg('Search members')}).click();
    const pick=matches.getByRole('row').filter({has:page.getByRole('cell',{name:'staff-01',exact:true})});
    await pick.getByRole('button',{name,exact:true}).click();
    await details.waitFor();assert.equal(await page.locator('.trace-summary-table tbody tr').count(),1);
    const filtered=new URL(page.url()).searchParams;
    assert.equal(filtered.get('api_key_id'),'key_demo');assert.equal(filtered.get('channel'),'demo-alt');
    assert.equal(filtered.has('request_id')||filtered.has('offset'),false);
    await details.click();await calls.getByRole('button',{name:'thr_demo_retry',exact:true}).waitFor();
    assert.equal(reads.filter(row=>row.p==='/admin/request-groups/301/calls').at(-1).query.api_key_id,'key_demo');
    await page.keyboard.press('Escape');await calls.waitFor({state:'detached'});
    await page.getByRole('button',{name:msg('Clear member filter')}).click();await keyCell.waitFor();
    await page.goto(address+'/request-trace?request_id=thr_demo_retry');dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:msg('User messages'),exact:true}).waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});assert.equal(new URL(page.url()).searchParams.has('request_id'),false);
    const custom=await page.evaluate(()=>({from:new Date('2026-11-13T00:00:00').toISOString(),to:new Date('2026-11-15T00:00:00').toISOString()}));
    const expandedRead=page.waitForRequest(req=>{
     const url=new URL(req.url());
     return url.pathname==='/admin/request-groups'&&url.searchParams.get('from')===custom.from&&url.searchParams.get('to')===today.to;
    });
    await page.getByLabel(msg('Start date'),{exact:true}).fill('2026-11-13');
    await expandedRead;
    const customRead=page.waitForRequest(req=>{
     const url=new URL(req.url());
     return url.pathname==='/admin/request-groups'&&url.searchParams.get('from')===custom.from&&url.searchParams.get('to')===custom.to;
    });
    await page.getByLabel(msg('End date'),{exact:true}).fill('2026-11-14');
    await customRead;
   }
   if(route==='/mcp-access'){
    await page.getByRole('button',{name:'桌面助手',exact:true}).waitFor();await page.locator('main').getByText(/2030/).first().waitFor();assert.equal(await page.locator('main tbody tr').count(),1);assert.equal(await page.locator('main input[type="number"], main input[type="checkbox"], main pre').count(),0);await page.getByLabel(msg('Status'),{exact:true}).selectOption('');assert.equal(await page.locator('main tbody tr').count(),3);
    await page.getByRole('button',{name:msg('Connection guide'),exact:true}).click();let dialog=page.getByRole('dialog');await dialog.getByText(msg('Client configuration template'),{exact:true}).waitFor();assert.ok((await dialog.locator('pre').innerText()).includes('<YOUR_MCP_TOKEN>'));await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await page.getByRole('button',{name:msg('Create personal token'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Name'),{exact:true}).fill('Test integration');await dialog.getByLabel(msg('Validity (days)'),{exact:true}).fill('30');if(role==='user'){assert.equal(await dialog.getByRole('checkbox').count(),2);assert.equal(await dialog.getByRole('checkbox',{name:msg('Directory management'),exact:false}).count(),0);}await page.screenshot({path:path.join(output,`${locale}-${role}-create-mcp-dialog.png`),fullPage:false});await dialog.getByRole('button',{name:msg('Create personal token'),exact:true}).click();await dialog.getByLabel(msg('New MCP token'),{exact:true}).waitFor();assert.equal(await dialog.getByLabel(msg('New MCP token'),{exact:true}).getAttribute('type'),'password');assert.equal(await dialog.getByLabel(msg('New MCP token'),{exact:true}).inputValue(),syntheticToken);assert.equal(writes.at(-1).body.ttl_days,30);assert.deepEqual(writes.at(-1).body.scopes,['read']);assert.equal(await page.locator('body').evaluate((body,plain)=>body.textContent.includes(plain),syntheticToken),false);assert.equal(await page.evaluate(plain=>Object.values(localStorage).some(value=>value.includes(plain)),syntheticToken),false);await dialog.getByRole('button',{name:msg('Saved; close'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(await page.locator('body').evaluate((body,plain)=>body.innerHTML.includes(plain),syntheticToken),false);
    await page.getByRole('button',{name:msg('Revoke'),exact:true}).click();dialog=page.getByRole('dialog');const count=writes.length;await dialog.getByRole('button',{name:msg('Cancel'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.length,count);await page.getByRole('button',{name:msg('Revoke'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:msg('Revoke'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).p,'/admin/mcp-tokens/mcp_active');
   }
   if(route==='/ledger'){
    await page.getByRole('button',{name:msg('View details'),exact:true}).first().waitFor();
    assert.equal(await page.locator('main textarea, main input[type="number"]').count(),0,'ledger adjustments must be in dialogs');
    await page.locator('.finance-metrics').getByText('0.8 CNY',{exact:true}).waitFor();await page.locator('.finance-metrics').getByText('0.27 USD',{exact:true}).waitFor();await page.locator('.finance-metrics').getByText('2 Credits',{exact:true}).waitFor();
    assert.equal(await page.locator('main .page-description').count(),0);
    await page.getByRole('button',{name:msg('View details'),exact:true}).first().click();let dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:msg('Ledger entry details'),exact:true}).waitFor();assert.equal(await dialog.locator('pre').count(),0);await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    if(role==='super_admin'){
     await page.locator('main tbody tr').filter({hasText:'demo-model'}).getByRole('button',{name:msg('Adjust entry'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Adjustment Credits (may be negative)'),{exact:true}).fill('-0.123456');await dialog.getByLabel(msg('Adjustment reason'),{exact:true}).fill('Correct demonstration charge');await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).body.charged_microcredits,'-123456');assert.equal(writes.at(-1).body.adjusts_entry_id,101);assert.equal(writes.at(-1).body.budget_owner_id,'vo_demo');await dialog.getByLabel(msg('Adjustment Credits (may be negative)'),{exact:true}).fill('-0.2');assert.equal(await dialog.getByRole('button',{name:msg('Apply adjustment'),exact:true}).isDisabled(),true);await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();await page.screenshot({path:path.join(output,`${locale}-ledger-adjustment-dialog.png`),fullPage:true});await dialog.getByRole('button',{name:msg('Apply adjustment'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).body.dry_run,false);
    }else if(role==='user'){assert.equal(await page.getByRole('button',{name:msg('Add report adjustment'),exact:true}).count(),0);assert.ok(reads.filter(row=>row.p.startsWith('/admin/ledger/')).every(row=>row.query.org_id==='vo_demo'),'organization scope must apply before loading the ledger');}
    if(role!=='user'){
     await page.getByRole('button',{name:msg('Reconcile'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByRole('status').waitFor();assert.equal(await dialog.locator('pre').count(),0);await dialog.getByRole('cell',{name:'0.025',exact:true}).waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    }
    await page.getByRole('button',{name:msg('Summary'),exact:true}).click();await page.getByLabel(msg('Group by'),{exact:true}).selectOption('provider');assert.equal(await page.getByLabel(msg('Group by'),{exact:true}).inputValue(),'provider');await page.getByRole('columnheader',{name:msg('Entry type'),exact:true}).waitFor();await page.getByRole('button',{name:msg('Details'),exact:true}).click();await page.getByRole('button',{name:msg('View details'),exact:true}).first().waitFor();
   }
   if(route==='/pricing'){
    await page.getByRole('button',{name:'demo-model',exact:true}).waitFor();assert.equal(await page.locator('main tbody tr').count(),4);assert.equal(await page.locator('main pre, main textarea').count(),0);
    assert.equal(await page.locator('main .page-description').count(),0);
    await page.getByLabel(msg('Billing mode'),{exact:true}).selectOption('characters');assert.equal(await page.locator('main tbody tr').count(),1);await page.getByLabel(msg('Billing mode'),{exact:true}).selectOption('');
    const tokenRow=page.locator('main tbody tr').filter({has:page.getByRole('button',{name:'demo-model',exact:true})});
    await tokenRow.getByRole('button',{name:msg('Edit price'),exact:true}).click();let dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Input price / 1M tokens')+' · Credits',{exact:true}).fill('2.123456');assert.equal(await dialog.getByLabel(msg('Input token threshold')+' · 1',{exact:true}).inputValue(),'200000');await page.screenshot({path:path.join(output,`${locale}-model-price-dialog.png`),fullPage:true});await dialog.getByRole('button',{name:msg('Save price'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).body.input_microcredits_per_1m_tokens,'2123456');assert.equal(writes.at(-1).body.billing.token_tiers[0].above_input_tokens,200000);assert.equal(writes.at(-1).body.billing.cache_write_microcredits_per_1m_tokens,'3125000');
    await tokenRow.getByRole('button',{name:msg('Version history'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByText('2.5 / 10 Credits',{exact:true}).waitFor();assert.equal(await dialog.locator('pre').count(),0);await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await page.locator('main tbody tr').filter({has:page.getByRole('button',{name:'image-demo',exact:true})}).getByRole('button',{name:msg('Edit price'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Price per image')+' · 1 · Credits',{exact:true}).fill('0.06');await dialog.getByRole('button',{name:msg('Save price'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).body.billing.image_prices[0].charged_microcredits,'60000');
   }
   if(route==='/upstream-pricing'){
    await page.getByRole('cell',{name:'demo upstream-demo'}).waitFor();assert.equal(await page.locator('main tbody tr').count(),3);assert.equal(await page.locator('main pre, main textarea, main input[type="number"]').count(),0);
    await page.getByRole('button',{name:msg('All versions'),exact:true}).click();assert.equal(await page.locator('main tbody tr').count(),4);await page.getByRole('button',{name:msg('Current prices'),exact:true}).click();
    const row=page.locator('main tbody tr').filter({hasText:'upstream-demo'});await row.getByRole('button',{name:msg('Version history'),exact:true}).click();let dialog=page.getByRole('dialog');assert.equal(await dialog.locator('tbody tr').count(),2);assert.equal(await dialog.locator('pre').count(),0);await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await row.getByRole('button',{name:msg('Change price'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Input price / 1M tokens')+' · USD',{exact:true}).fill('0.123456');await dialog.getByLabel(msg('Output price / 1M tokens')+' · USD',{exact:true}).fill('0.2');await dialog.getByLabel(msg('Effective from (empty for immediate)'),{exact:true}).fill('2030-12-01T12:00');await dialog.getByLabel(msg('Change reason'),{exact:true}).fill('Update purchase agreement');await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).body.billing.input_micros_per_1m,'123456');assert.ok(writes.at(-1).body.effective_from.endsWith('Z'));await dialog.getByLabel(msg('Input price / 1M tokens')+' · USD',{exact:true}).fill('0.654321');assert.equal(await dialog.getByRole('button',{name:msg('Publish price'),exact:true}).isDisabled(),true);await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();await page.screenshot({path:path.join(output,`${locale}-upstream-price-dialog.png`),fullPage:true});await dialog.getByRole('button',{name:msg('Publish price'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).body.dry_run,false);assert.equal(writes.at(-1).body.billing.input_micros_per_1m,'654321');
   }
   if(role!=='user'){
    assert.deepEqual(await page.locator('.nav-group-label').allTextContents(),['Overview','Org & access','Models & channels','Usage & billing','Audit & integrations'].map(key=>msg(key)));
    const modelMenu=page.locator('#main-navigation .nav-group').filter({has:page.locator('.nav-group-label',{hasText:msg('Models & channels')})});
    assert.deepEqual(await modelMenu.locator('a span').allTextContents(),['Models','Channels','Playground'].map(key=>msg(key)));
    if(route==='/'){
     const accessMenu=page.getByRole('region',{name:msg('Org & access'),exact:true});
     const labels=['Virtual orgs','Org directory','Auth keys','Grant keys',...(role==='super_admin'?['Admins']:[])];
     assert.deepEqual(await accessMenu.locator('a span').allTextContents(),labels.map(key=>msg(key)));
    }
   }
   if(route==='/routing'){await page.waitForURL('**/models');assert.equal(await page.locator('.model-row').count(),models.length);}
   if(route===modelRoute){await page.getByRole('heading',{name:msg('Candidate channels')}).waitFor();assert.equal(await page.getByLabel(msg('Public model'),{exact:true}).count(),0);assert.equal(await page.getByRole('cell',{name:'other-channel',exact:true}).count(),0);await page.getByRole('heading',{name:msg('Current route')}).waitFor();}
   if(route==='/models/anthropic/demo-model/routing'){await page.getByRole('cell',{name:'other-channel',exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:'demo',exact:true}).count(),0);}
   if(route==='/models'){
    assert.equal(await page.getByRole('button',{name:msg('Add model'),exact:true}).count(),0);
    for(const [filter,value,label] of [['Filter by model type','asr','Speech recognition'],['Filter by protocol','minimax_video_v2','Video generation'],['Filter by model type','video','Video generation']]){
     await page.getByLabel(msg(filter),{exact:true}).selectOption(value);
     const row=page.locator('.model-row');
     await row.getByText(msg(label),{exact:true}).waitFor();
     assert.equal(await row.count(),1);
     await row.click();
     await page.locator('.model-badges').getByText(msg(label),{exact:true}).waitFor();
     await page.goto(address+'/models');
    }
    await page.goto(address+'/models?q=demo');
    const configure=page.getByRole('link',{name:msg('Configure routing for {model}',{model:model.display_name}),exact:true});
    await configure.waitFor();
    assert.equal(await configure.innerText(),msg('Configure'));
    assert.equal(await page.getByRole('columnheader',{name:msg('Endpoint'),exact:true}).count(),0);
    await configure.press('Enter');
    await page.waitForURL('**'+modelRoute);await page.getByRole('heading',{name:msg('Candidate channels')}).waitFor();
    await page.getByRole('link',{name:msg('Back to models'),exact:true}).click();await page.waitForURL('**/models?q=demo');
   }
   if(route==='/models/openai/demo-model'){
    assert.equal(await page.locator('.topbar').getByRole('link',{name:msg('Back to models'),exact:true}).count(),1);
    assert.equal(await page.locator('.main-content .back-link').count(),0);
    if(role==='super_admin'&&locale==='zh-CN'){
     await page.setViewportSize({width:1440,height:600});
     const content=page.locator('.main-content'),nav=page.locator('#main-navigation');
     await page.getByRole('heading',{name:msg('Provider YAML'),exact:true}).waitFor();
     assert.ok(await content.evaluate(e=>e.scrollHeight>e.clientHeight));assert.ok(await nav.evaluate(e=>e.scrollHeight>e.clientHeight));
     await content.evaluate(e=>e.scrollTop=120);await nav.evaluate(e=>e.scrollTop=0);
     await nav.hover();await page.mouse.wheel(0,300);await page.waitForFunction(()=>document.querySelector('#main-navigation').scrollTop>0);
     assert.equal(await content.evaluate(e=>e.scrollTop),120);
     await nav.evaluate(e=>e.scrollTop=e.scrollHeight);const navEnd=await nav.evaluate(e=>e.scrollTop);await page.mouse.wheel(0,400);await page.waitForTimeout(100);assert.equal(await content.evaluate(e=>e.scrollTop),120);
     await content.hover({position:{x:4,y:20}});await page.mouse.wheel(0,300);await page.waitForFunction(()=>document.querySelector('.main-content').scrollTop>120);assert.equal(await nav.evaluate(e=>e.scrollTop),navEnd);assert.equal(await page.evaluate(()=>window.scrollY),0);
     assert.equal(await page.locator('.topbar').evaluate(e=>e.getBoundingClientRect().top),0);
     await nav.evaluate(e=>e.scrollTop=0);
     await page.waitForFunction(()=>document.querySelector('#main-navigation').hasAttribute('data-scroll-active'));
     const activeScrollbar=await nav.evaluate(e=>({
      width:getComputedStyle(e,'::-webkit-scrollbar').width,
      color:getComputedStyle(e,'::-webkit-scrollbar-thumb').backgroundColor,
      contentWidth:e.clientWidth,
     }));
     assert.equal(activeScrollbar.width,'4px');
     assert.notEqual(activeScrollbar.color,'rgba(0, 0, 0, 0)');
     await page.waitForTimeout(2600);
     assert.equal(await nav.getAttribute('data-scroll-active'),'');
     await page.waitForFunction(()=>!document.querySelector('#main-navigation').hasAttribute('data-scroll-active'));
     assert.equal(await nav.evaluate(e=>getComputedStyle(e,'::-webkit-scrollbar-thumb').backgroundColor),'rgba(0, 0, 0, 0)');
     assert.equal(await nav.evaluate(e=>e.clientWidth),activeScrollbar.contentWidth);
     for(const theme of ['light','dark']){await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await page.screenshot({path:path.join(output,`scroll-${theme}.png`)});}
     await page.setViewportSize({width:1440,height:1000});
    }
await page.getByRole('link',{name:msg('Routing'),exact:true}).click();await page.waitForURL('**'+modelRoute);await page.getByRole('heading',{name:msg('Candidate channels')}).waitFor();}
   if(route==='/providers'){
    await page.getByRole('heading',{name:'demo',exact:true}).waitFor();
    await page.getByRole('cell',{name:'211K',exact:true}).waitFor();
    await page.getByRole('cell',{name:'63K',exact:true}).waitFor();
    await page.locator('.provider-metrics').getByText('211,448 Credits',{exact:true}).waitFor();
    await page.getByRole('button',{name:msg('Avg first frame'),exact:true}).waitFor();
    await page.getByRole('cell',{name:'145 ms',exact:true}).waitFor();
    assert.equal(await page.locator('.provider-usage-table tbody tr').filter({hasText:'no-first-frame'}).locator('.provider-duration-col').innerText(),'—');
    assert.equal(await page.locator('.provider-usage-groups + tr').count(),1);
    await page.getByRole('button',{name:msg('Hit tokens'),exact:true}).waitFor();
    await page.getByRole('button',{name:msg('Miss tokens'),exact:true}).waitFor();
    assert.ok((await page.locator('th.provider-duration-col').boundingBox()).width<=110);
    const track=await page.getByRole('switch').locator('.provider-account-track').boundingBox();
    assert.deepEqual([track.width,track.height],[26,14]);
    const pools=page.locator('.provider-grid table').filter({has:page.getByRole('switch')});
    assert.deepEqual(await pools.locator('tbody td:nth-child(n+4):nth-child(-n+6)').evaluateAll(cells=>cells.map(cell=>getComputedStyle(cell).textAlign)),['right','right','right']);
    assert.equal(await page.locator('.channel-navigation').count(),0);
    await page.screenshot({path:path.join(output,`${locale}-${role}-channel-status.png`),fullPage:true});
    await page.getByText(locale==='zh-CN'?'探测成功后自动启用':'A successful probe re-enables this account.').waitFor();
    assert.ok(await page.locator('.provider-account-status-detail').evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth+1)));
    const keepDisabled=page.getByRole('button',{name:msg('Keep disabled'),exact:true});
    await keepDisabled.click();
    await page.getByText(msg('Manually disabled'),{exact:true}).waitFor();
    assert.deepEqual(writes.at(-1),{p:'/admin/providers/demo/pools/primary/accounts/main',body:{enabled:false}});
    assert.equal(await keepDisabled.count(),0);
    await page.getByRole('switch').click();
    await page.locator('.provider-account-switch[aria-checked="true"]').waitFor();
    await page.getByRole('link',{name:msg('View configuration for {channel}',{channel:'demo'}),exact:true}).click();
    await page.waitForURL('**/providers?tab=configuration&channel=demo');
    await page.getByRole('dialog').waitFor();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel(msg('Channel YAML'),{exact:true}).waitFor();
    assert.equal(await dialog.getByLabel(msg('Channel name'),{exact:true}).inputValue(),'demo');
    assert.equal(await dialog.getByLabel(msg('Channel YAML'),{exact:true}).isEditable(),false);
    await dialog.getByRole('button',{name:msg('Reload provider files'),exact:true}).click();
    await dialog.getByText(msg('Provider files reloaded.'),{exact:true}).waitFor();
    assert.equal(writes.at(-1).p,'/admin/providers/reload');
    await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    assert.equal(await page.getByRole('button',{name:msg('New channel'),exact:true}).count(),0);
   }
   if(route==='/provider-configuration'){
    await page.waitForURL('**/providers?tab=configuration');
    const yamlField=page.getByLabel(msg('Channel YAML'),{exact:true});
    await yamlField.waitFor();assert.ok((await yamlField.inputValue()).includes('[redacted]'));
   }
   if(route==='/organizations/vo_demo' && role==='user') {assert.equal(await page.getByRole('button',{name:msg('Confirm archive')}).count(),0);assert.equal(await page.getByLabel(msg('Weekly budget / Credits'),{exact:true}).count(),0);}
   if(route==='/organizations'){
    assert.equal(await page.locator('.main-content > .page > .panel > .panel-heading').count(),0);
    assert.equal(await page.locator('.topbar').getByRole('button',{name:msg('Refresh'),exact:true}).count(),1);
    assert.equal(await page.locator('main input, main textarea, main select').count(),0,'organization list must not contain edit forms');
    if(role==='super_admin'){
     await page.getByRole('button',{name:msg('Create virtual organization'),exact:true}).click();
     let dialog=page.getByRole('dialog');await dialog.waitFor();await dialog.getByLabel(msg('Code'),{exact:true}).fill('new-team');await dialog.getByLabel(msg('Name'),{exact:true}).fill('New team');await dialog.getByLabel(msg('Change reason'),{exact:true}).fill('Create review team');
     await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).body.dry_run,true);
     await page.screenshot({path:path.join(output,`${locale}-create-organization-dialog.png`),fullPage:true});
     await dialog.getByRole('button',{name:msg('Apply changes'),exact:true}).click();await dialog.waitFor({state:'detached'});
     await page.getByRole('button',{name:msg('Bulk member assignment'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.waitFor();await dialog.getByLabel(msg('CSV file'),{exact:true}).setInputFiles({name:'members.csv',mimeType:'text/csv',buffer:Buffer.from('subject,org_code\nstaff-01,platform\n')});await dialog.getByLabel(msg('Change reason'),{exact:true}).fill('Assign review members');await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).p,'/admin/virtual-orgs/members/import');assert.equal(writes.at(-1).body.dry_run,true);await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    }else{assert.equal(await page.getByRole('button',{name:msg('Create virtual organization'),exact:true}).count(),0);}
   }
   if(route==='/users'){
    assert.equal(await page.locator('.topbar').getByRole('button',{name:msg('Add administrator'),exact:true}).count(),1);
    assert.equal(await page.locator('main input[type="password"], main select').count(),0);
    assert.equal(await page.locator('#main-navigation a[href="/users"]').innerText(),msg('Admins'));
    await page.getByRole('button',{name:msg('Add administrator'),exact:true}).click();let dialog=page.getByRole('dialog');await dialog.waitFor();
    await dialog.getByLabel(msg('Username'),{exact:true}).fill('new-manager');await dialog.getByLabel(msg('Password'),{exact:true}).fill('review-password');await dialog.getByRole('checkbox',{name:org.name,exact:true}).check();
    await dialog.locator('.scope-options label').filter({hasText:'演示员工'}).getByRole('checkbox').check();
    await page.screenshot({path:path.join(output,`${locale}-administrator-dialog.png`),fullPage:true});
    await dialog.getByRole('button',{name:msg('Add administrator'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.deepEqual(writes.at(-1).body.managed_orgs,['vo_demo']);assert.deepEqual(writes.at(-1).body.managed_principals,['key_demo']);assert.equal(writes.at(-1).body.role,'user');
    await page.getByRole('button',{name:msg('Edit authorization'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.waitFor();assert.equal(await dialog.getByRole('checkbox',{name:org.name,exact:true}).isChecked(),true);await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
   }
   if(route==='/managed-people'){
    await page.getByRole('button',{name:msg('Edit personal policy'),exact:true}).click();const dialog=page.getByRole('dialog');await dialog.waitFor();await dialog.getByRole('button',{name:msg('Save'),exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).p,'/admin/managed-people/key_demo');
   }
   if(route==='/directory'){
    assert.equal(await page.locator('main textarea, main input[type="file"]').count(),0,'directory import must be a dialog');
    await page.getByRole('button',{name:msg('Expand {name}',{name:'示例公司'}),exact:true}).click();await page.getByRole('button',{name:msg('Expand {name}',{name:'研发部'}),exact:true}).click();await page.locator('.tree-label').filter({hasText:'平台组'}).click();
    await page.locator('.organization-tree .tree-employee button').filter({hasText:'演示员工'}).click();let dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:msg('Employee details · {subject}',{subject:'staff-01'})}).waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    await page.screenshot({path:path.join(output,`${locale}-${role}-organization-tree.png`),fullPage:true});
    if(role==='super_admin'){
     await page.getByLabel(msg('Select {name}',{name:'演示员工'}),{exact:true}).check();await page.getByRole('button',{name:msg('Assign selected members')+' (1)',exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Add to virtual organization'),{exact:true}).selectOption('vo_demo');await dialog.getByLabel(msg('Directory change reason'),{exact:true}).fill('Assign selected staff');await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).body.principal_ids[0],'key_demo');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
     await page.getByRole('button',{name:msg('Edit department'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Name'),{exact:true}).fill('Platform group');await dialog.getByLabel(msg('Change reason'),{exact:true}).fill('Rename department');await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).p,'/admin/departments/team');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
     await page.getByRole('button',{name:msg('Import directory'),exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByLabel(msg('Directory file'),{exact:true}).setInputFiles({name:'directory.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({departments:[],employees:[{subject:'staff-02',name:'Imported staff',department_id:'team'}]}))});await dialog.getByLabel(msg('Change reason'),{exact:true}).fill('Import directory file');await dialog.getByRole('button',{name:msg('Preview changes'),exact:true}).click();await dialog.getByRole('status').waitFor();assert.equal(writes.at(-1).p,'/admin/directory/imports');assert.equal(writes.at(-1).body.dry_run,true);await page.screenshot({path:path.join(output,`${locale}-directory-import-dialog.png`),fullPage:true});await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
    }else{assert.equal(await page.getByLabel(msg('Select {name}',{name:'演示员工'}),{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:msg('Import directory'),exact:true}).count(),0);}
   }
   if(['/audit-logs','/request-trace','/mcp-access','/pricing','/upstream-pricing','/ledger',modelRoute,'/models','/providers','/organizations/vo_demo','/provider-configuration'].includes(route))await page.screenshot({path:path.join(output,`${locale}-${role}-${route.replaceAll('/','_')}.png`),fullPage:true});
   await page.screenshot({path:path.join(output,`${locale}-${role}-review-${route.replaceAll('/','_').replaceAll('?','_')||'dashboard'}.png`)});
   checked++;
  }
  if(role!=='super_admin'){await page.goto(address+'/users');await page.waitForURL('**/organizations');assert.equal(await page.locator('nav a[href="/users"]').count(),0);}
  if(role==='super_admin'){
   await page.goto(address+modelRoute);await page.locator('.topbar').getByRole('button',{name:msg('Candidate channels'),exact:true}).click();await page.getByLabel(msg('Change reason'),{exact:true}).fill('验证预览权限');await page.getByRole('button',{name:msg('Preview disable'),exact:true}).click();await page.getByRole('status').filter({hasText:msg('Preview ready. Review the changes, then apply.')}).waitFor();assert.equal(writes.at(-1).body.dry_run,true);assert.equal(writes.at(-1).body.protocol,'openai');assert.equal(writes.at(-1).body.model,'demo-model');assert.equal(writes.at(-1).body.provider,'demo');await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});
  }
  if(role==='super_admin'){
   const nextLocale=locale==='zh-CN'?'en-US':'zh-CN';
   await page.locator('.sidebar-user-trigger').click();await page.locator('.sidebar-menu-select select').selectOption(nextLocale);
   await page.waitForFunction(locale=>document.documentElement.lang===locale,nextLocale);
   const nextText=nextLocale==='zh-CN'?messages['Candidate channels']:'Candidate channels';
   await page.locator('.topbar').getByRole('button',{name:nextText,exact:true}).waitFor();
   await page.locator('.sidebar-menu-select select').selectOption(locale);await page.locator('.sidebar-user-trigger').click();
  }
  if(role==='super_admin')await checkCompactUI(page,address,output,locale,msg);
  await page.setViewportSize({width:390,height:844});await page.goto(address+'/organizations/vo_demo');await page.locator('main section.page').waitFor();assert.equal(await page.locator('body').evaluate(e=>e.scrollWidth>innerWidth+2),false,`${role} mobile overflows`);await page.getByRole('button',{name:msg('Open navigation'),exact:true}).click();await page.getByRole('navigation',{name:msg('Main navigation'),exact:true}).waitFor({state:'visible'});assert.equal(await page.locator('body').evaluate(e=>e.scrollWidth>innerWidth+2),false,`${locale}${role} mobile menu overflows`);assert.ok(await page.evaluate(()=>document.scrollingElement.scrollHeight<=innerHeight+1),'mobile document must not scroll');await page.screenshot({path:path.join(output,`${locale}-${role}-mobile.png`),fullPage:true});
  if(role==='user'){
   for(const target of ['/devices','/desktop-errors','/models',modelRoute,'/providers','/provider-configuration','/request-trace','/unauthorized-requests']){await page.goto(address+target);await page.waitForURL('**/organizations');}
  }else{
   for(const target of ['/devices','/desktop-errors','/models',modelRoute,'/providers','/providers?tab=configuration&channel=demo','/directory','/organizations','/pricing','/upstream-pricing','/ledger','/audit-logs','/mcp-access','/request-trace','/unauthorized-requests',...(role==='super_admin'?['/users']:[])]){
    await page.goto(address+target);await page.locator('main section.page').first().waitFor();
    if(target===modelRoute)await page.getByRole('heading',{name:msg('Candidate channels')}).waitFor();
    if(target==='/desktop-errors'){
     await page.getByText('RENDER_FAILED').waitFor();
     const details=page.getByRole('button',{name:msg('View details'),exact:true});
     assert.ok(await details.evaluate(button=>button.getBoundingClientRect().right<=innerWidth));
     await details.click();
     await page.getByText('src/Main.tsx:73:9').waitFor();
     await page.getByRole('dialog').getByRole('button',{name:msg('Close'),exact:true}).last().click();
    }
    if(target==='/ledger')await page.getByRole('button',{name:msg('View details'),exact:true}).first().waitFor();
    if(target==='/providers')await page.getByRole('heading',{name:'demo',exact:true}).waitFor();
    if(target==='/unauthorized-requests'){
     await page.getByRole('cell',{name:'401',exact:true}).waitFor();
     assert.ok(await page.getByLabel(msg('Start date'),{exact:true}).evaluate(input=>input.clientWidth>180));
    }
    if(role==='super_admin'&&['/users','/organizations','/directory','/pricing','/upstream-pricing','/ledger','/mcp-access'].includes(target)){
     const label=target==='/users'?'Add administrator':target==='/organizations'?'Create virtual organization':target==='/pricing'?'Add price':target==='/upstream-pricing'?'Add upstream price':target==='/ledger'?'Add report adjustment':target==='/mcp-access'?'Create personal token':'Import directory';await page.getByRole('button',{name:msg(label),exact:true}).click();await page.getByRole('dialog').waitFor();assert.equal(await page.getByRole('dialog').evaluate(e=>e.scrollWidth>e.clientWidth+2),false,`${target} dialog overflow`);await page.screenshot({path:path.join(output,`${locale}-mobile-dialog-${target.slice(1)}.png`),fullPage:true});await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});
    }
    assert.equal(await page.locator('body').evaluate(e=>e.scrollWidth>innerWidth+2),false,`${locale} ${role} mobile ${target} overflows`);
    if(role==='super_admin')await page.screenshot({path:path.join(output,`${locale}-mobile-${target.replaceAll('/','_').replaceAll('?','_')}.png`),fullPage:true});
   }
  }
  assert.deepEqual(errors,[],`${role} browser errors`);await context.close();
 }
 console.log(`Enterprise UI smoke passed: ${checked} locale/role/page checks, language switching, menu order, mobile layouts, preview and authorization controls. Screenshots: ${output}`);
}catch(error){if(latestPage&&!latestPage.isClosed()){await latestPage.screenshot({path:path.join(output,"failure.png"),fullPage:true});console.log(await latestPage.locator("dialog").allTextContents());}throw error;}finally{await browser.close();server.close();}
