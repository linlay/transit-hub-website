// Synthetic audit and integration data. No usable credential is stored here.
export const auditRecords=Array.from({length:63},(_,index)=>({id:500-index,at:`2026-11-15T${String(10-Math.floor(index/12)).padStart(2,'0')}:${String(59-index%60).padStart(2,'0')}:00Z`,actor_id:'usr_demo',actor_name:index%4===0?'operator':'reviewer',actor_role:'super_admin',via:index%3===0?'mcp':'console',action:index%4===0?'org.update':'route.pin',target_type:index%4===0?'org.update':'route.pin',target_id:index%4===0?'vo_demo':'demo-model',org_id:'vo_demo',reason:index%4===0?'调整研发组预算':'维护期间切换渠道',result:index%7===0?'denied':index%9===0?'error':'ok',before_json:JSON.stringify(index%4===0?{name:'平台研发组',weekly_quota_microcredits:'1000000000'}:{provider:'demo',pool:'primary',enabled:true}),after_json:JSON.stringify(index%4===0?{name:'平台研发组',weekly_quota_microcredits:'1500000000'}:{provider:'demo-alt',pool:'primary',enabled:true,api_key:'[redacted]'}),request_ip:'127.0.0.1',mcp_client:index%3===0?'Desktop client':'',mcp_token_id:index%3===0?'mcp_demo':''}));
export const integrationTokens=[
 {id:'mcp_active',name:'桌面助手',token_prefix:'thmcp_demo_pre',scopes:'["read","org"]',created_at:'2026-11-01T01:00:00Z',expires_at:'2030-12-01T00:00:00Z',last_used_at:'2026-11-15T08:00:00Z',revoked_at:null},
 {id:'mcp_revoked',name:'已停用集成',token_prefix:'thmcp_old_pref',scopes:'["read"]',created_at:'2026-10-01T01:00:00Z',expires_at:'2030-12-01T00:00:00Z',last_used_at:null,revoked_at:'2026-11-01T01:00:00Z'},
 {id:'mcp_expired',name:'临时排障',token_prefix:'thmcp_exp_pref',scopes:'["read","ops"]',created_at:'2026-01-01T01:00:00Z',expires_at:'2026-01-02T00:00:00Z',last_used_at:'2026-01-01T02:00:00Z',revoked_at:null},
];
export const syntheticToken='thmcp_DEMO_ONLY_NOT_A_USABLE_CREDENTIAL';
export const traceLogs=[
 {id:301,gateway_request_id:'thr_demo_retry',created_at:'2026-11-15T08:00:00Z',started_at:'2026-11-15T07:59:58Z',api_key_id:'key_demo',api_key_name:'演示员工',protocol:'openai',endpoint_key:'openai_responses',public_model:'demo-model',provider:'demo-alt',pool:'primary',account:'backup',status_code:200,latency_ms:1820,ttft_ms:440,attempt_count:2,fallback_used:true,error_type:'',charged_microcredits:'450000',request_tokens:10000,response_tokens:2000,total_tokens:12000,billing_status:'charged',usage_source:'reported'},
 {id:302,gateway_request_id:'thr_demo_failed',created_at:'2026-11-15T07:30:00Z',started_at:'2026-11-15T07:30:00Z',api_key_id:'key_demo',api_key_name:'演示员工',protocol:'openai',public_model:'demo-model',provider:'demo',pool:'primary',account:'main',status_code:503,latency_ms:30000,attempt_count:1,fallback_used:false,error_type:'upstream_unavailable',charged_microcredits:'0',request_tokens:0,response_tokens:0,total_tokens:0,billing_status:'not_charged'},
];
const unauthorizedRequest={
 id:401,gateway_request_id:'thr_denied_demo',created_at:'2026-11-16T04:00:03Z',started_at:'2026-11-16T04:00:03Z',
 api_key_id:'key_disabled_demo',api_key_name:'',protocol:'openai',endpoint_key:'openai_embeddings',
 status_code:401,error_type:'authentication_rejected',attempt_count:0,billing_status:'not_charged',
};
export function integrationFixture(url,role='super_admin'){
 const p=url.pathname;
 if(p==='/admin/audit-logs'){
  const q=url.searchParams;let items=auditRecords.filter(row=>(role!=='platform_admin'||row.action.startsWith('route.'))&&(!q.get('org_id')||row.org_id===q.get('org_id'))&&(!q.get('actor')||row.actor_id===q.get('actor'))&&(!q.get('via')||row.via===q.get('via'))&&(!q.get('result')||row.result===q.get('result'))&&(!q.get('query')||`${row.actor_name} ${row.target_id} ${row.action} ${row.reason}`.includes(q.get('query')))&&(!q.get('from')||new Date(row.at)>=new Date(q.get('from')))&&(!q.get('to')||new Date(row.at)<new Date(q.get('to')))&&(!q.get('before_id')||row.id<Number(q.get('before_id'))));
  const limit=Number(q.get('limit'))||50,more=items.length>limit;items=items.slice(0,limit);return {items,has_more:more,next_cursor:more?String(items.at(-1).id):''};
 }
 if(p==='/admin/mcp-tokens')return {items:integrationTokens,available_scopes:role==='super_admin'?['read','ops','config','principals','org','directory','keys:reveal']:role==='platform_admin'?['read','ops','config','principals','org','keys:reveal']:['read','org']};
 if(p==='/admin/unauthorized-requests')return {items:[unauthorizedRequest],total:1,limit:50,offset:0};
 if(p==='/admin/request-groups')return {items:[{
  group_id:301,api_key_id:'key_demo',api_key_name:'演示运营团队成员',last_called_at:traceLogs[0].started_at,
  protocol_label:'openai_responses',public_model:'demo-model',prompt_preview:'按门店汇总昨天的订单量和销售额。\n最后列出订单量最高的三家门店。',call_count:10,failure_count:1,
 },{
  group_id:311,api_key_id:'key_service_demo_long_id',api_key_name:'',last_called_at:traceLogs[1].started_at,
  protocol_label:'mixed',public_model:null,prompt_preview:'这条提问刚好十二个中文字',call_count:3,failure_count:0,
 }].filter(row=>!url.searchParams.has('api_key_id')||row.api_key_id===url.searchParams.get('api_key_id')),has_more:false};
 if(p==='/admin/request-groups/311/calls')return {items:['minimax_video_v2','minimax_video_v2_query','minimax_video_v2_settlement'].map((endpoint_key,i)=>({
  ...traceLogs[0],id:311+i,gateway_request_id:`thr_video_${i}`,protocol:'minimax_video_v2',endpoint_key,public_model:i===0?'movie':'movie-v2',started_at:traceLogs[1].started_at,
 })),has_more:false};
 if(p==='/admin/request-groups/301/calls'){
  const items=[traceLogs[0],...Array.from({length:8},(_,n)=>({...traceLogs[0],id:303+n,gateway_request_id:`thr_demo_call_${n}`,latency_ms:800+n})),{...traceLogs[1],endpoint_key:'openai_responses'}];
  return {items,has_more:false};
 }
 if(p==='/admin/logs'){let items=traceLogs.filter(row=>(!url.searchParams.get('from')||new Date(row.created_at)>=new Date(url.searchParams.get('from')))&&(!url.searchParams.get('to')||new Date(row.created_at)<new Date(url.searchParams.get('to')))&&(!url.searchParams.get('provider')||row.provider===url.searchParams.get('provider'))&&(!url.searchParams.get('status')||(url.searchParams.get('status')==='failed'?row.status_code>=400:row.status_code<400)));const total=items.length,limit=Number(url.searchParams.get('limit'))||50,offset=Number(url.searchParams.get('offset'))||0;return {items:items.slice(offset,offset+limit),total,limit,offset};}
 if(p.startsWith('/admin/requests/')){
  const id=decodeURIComponent(p.split('/').at(-1));const log=traceLogs.find(row=>row.gateway_request_id===id)||traceLogs[0];
  if(id===unauthorizedRequest.gateway_request_id)return {
   request_id:id,request:unauthorizedRequest,decision:{auth:{result:'denied'}},attempts:[],
  };
  const attempts=[{no:1,started_at:log.started_at,provider:'demo',pool:'primary',account:'main',upstream_model:'upstream-demo',data_region:'domestic',status:503,outcome:log.status_code===200?'retried':'final_failure',error_class:'upstream_5xx',duration_ms:320,header_ms:80,first_byte_ms:null,upstream_request_id:'up_demo_1',error_excerpt:'Upstream service unavailable',ambiguous:true,possible_charge:log.status_code===200,committed:false},...(log.status_code===200?[{no:2,started_at:'2026-11-15T07:59:59Z',provider:'demo-alt',pool:'primary',account:'backup',upstream_model:'upstream-demo',data_region:'domestic',status:200,outcome:'committed',duration_ms:1500,header_ms:100,first_byte_ms:440,upstream_request_id:'up_demo_2',ambiguous:false,committed:true}]:[])];
  const messages = id === 'thr_demo_retry'
   ? ['帮我看一下昨天的订单数据。','按门店汇总昨天的订单量和销售额。\n最后列出订单量最高的三家门店。']
   : id === 'thr_demo_long'
    ? ['帮我准备门店经营复盘。', Array.from({length: 30}, (_, index) => `门店 ${index+1}：请核对订单量、销售额与退款率，并标记异常波动。`).join('\n')]
    : [];
  const prompts = url.searchParams.get('include') === 'user_prompts' ? {user_prompts:messages} : {};
  return {request_id:id,request:log,decision:{auth:{principal_id:'key_demo',principal_name:'演示员工',source:'employee'},routing:{pin:null,affinity:'',candidates:[{provider:'demo',pool:'primary',priority:0,region:'domestic',eligible:true,filtered_by_pin:false},{provider:'demo-alt',pool:'primary',priority:1,region:'domestic',eligible:true,filtered_by_pin:false}]},checks:[{stage:'budget',allowed:true}],price_version_id:'version_demo'},attempts,...prompts};
 }
 return undefined;
}
