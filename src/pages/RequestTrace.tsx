import { CompactAction } from "../components/CompactAction";
import { IconButton } from "../components/IconButton";
import { X } from "lucide-react";
import { Select, DateInput } from "../components/ThemedControls";
import { usePageActions } from "../components/Layout";
import { RefreshButton } from "../components/RefreshButton";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { api, APIError } from "../lib/api";
import { enterpriseRequest as request,credits } from "../lib/enterprise";
import type { RequestTraceDetail, TraceGroup } from "../lib/types";
import { localDay,nextDay } from "../lib/finance";
import { asList,asRecord,fullDate,validDay } from "../lib/integration";
import { enterpriseValueLabel } from "../lib/enterprise-labels";
import { dateTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { ManagementDialog,ManagementField as Field } from "../components/ManagementDialog";
import { QueryFeedback } from "../components/QueryFeedback";
import { ResponsiveFilters } from "../components/ResponsiveFilters";
import { CopyValueButton } from "../components/CopyValueButton";
import { RecordValue } from "../components/RecordValues";
import { nextTableSort, readTableSort, SortHeader, useTableSort } from "../components/TableSort";
import { TablePagination } from "../components/TablePagination";

const groupSorts = ["started_at", "call_count", "failure_count"] as const;
type CallSort = "started_at" | "latency_ms" | "attempt_count";
type TraceFilters = { protocol: string; models?: string; from: string; to: string; provider: string; status: string; exclusive_end: boolean; api_key_id: string };
const pageSize = 50;

const traceEndpoints: Record<string, [label: string, title: string]> = {
 openai_chat_completions: ["Chat", "/v1/chat/completions"],
 openai_responses: ["Resp", "/v1/responses"],
 anthropic_messages: ["Msgs", "/v1/messages"],
 gemini_generate_content: ["Gemini", "/v1beta/models/{model}:generateContent"],
 gemini_stream_generate_content: ["Gemini SSE", "/v1beta/models/{model}:streamGenerateContent?alt=sse"],
 openai_embeddings: ["Embed", "/v1/embeddings"],
 openai_image_generations: ["Image", "/v1/images/generations"],
 openai_image_edits: ["Edit", "/v1/images/edits"],
 openai_image_variations: ["Variant", "/v1/images/variations"],
 dashscope_asr: ["ASR", "/bailian/api-ws/v1/inference"],
 dashscope_tts: ["TTS", "/bailian/v1/services/aigc/multimodal-generation/generation"],
 minimax_tts: ["TTS", "/minimax/v1/t2a_v2"],
 minimax_video_v2: ["Submit video", "/v2/video_generation"],
 minimax_video_v2_query: ["Video status", "/v2/query/video_generation/{task_id}"],
 minimax_video_v2_settlement: ["Video billing", "Internal video settlement"],
};
const traceProtocolLabels: Record<string, string> = {
 openai: "OpenAI", anthropic: "Anthropic", gemini: "Gemini", dashscope_tts: "TTS", minimax_tts: "TTS", dashscope_asr: "ASR",
 minimax_video_v2: "MiniMax Video",
};

export function RequestTrace(){
 const {t}=useI18n();const [params,setParams]=useSearchParams();
 const [memberInput,setMemberInput]=useState('');
 const [requestInput,setRequestInput]=useState(params.get('request_id')??'');
 const [memberSearch,setMemberSearch]=useState('');
 const memberID=params.get('api_key_id')??'';
 const [group,setGroup]=useState<TraceGroup | null>(null);
 const today=localDay();
 const from=params.get('from')??today;
 const through=params.get('through')??today;
 const selected=params.get('request_id')??'',channel=params.get('channel')??'',status=params.get('status')??'',offset=Math.max(0,Number.parseInt(params.get('offset')??'',10)||0);
 const valid=validDay(from)&&validDay(through)&&from<=through;
 const sort=readTableSort(params,groupSorts);
 const providers=useQuery({queryKey:['providers'],queryFn:api.providers});
 const options=useQuery({queryKey:['traffic-options'],queryFn:({signal})=>api.trafficOptions(signal)});
 const protocol=params.get('protocol')??'',model=params.get('model')??'';
 const protocols=new Set(options.data?.protocols?.map(row=>row.id));
 const models=new Set(options.data?.models.map(row=>row.id).filter(Boolean));
 if(protocol)protocols.add(protocol);
 if(model)models.add(model);
 function protocolLabel(key:string){
  if(key==='dashscope_tts')return 'DashScope TTS';
  if(key==='minimax_tts')return 'MiniMax TTS';
  return traceEndpoints[key]?t(traceEndpoints[key][0]):traceProtocolLabels[key]??key;
 }
 const filters:TraceFilters={protocol,models:model?JSON.stringify([model]):undefined,from:new Date(`${valid?from:today}T00:00:00`).toISOString(),to:new Date(`${nextDay(valid?through:today)}T00:00:00`).toISOString(),provider:channel,status,exclusive_end:true,api_key_id:memberID};
 const query={...filters,limit:pageSize,offset,sort:sort?.key,dir:sort?.dir};
 const groups=useQuery({queryKey:['trace-groups',query],queryFn:()=>api.requestGroups(query),enabled:valid,gcTime:0});
 const rows=valid?(groups.data?.items??[]):[];
 const filter=(key:string,value:string)=>{setParams(old=>{const next=new URLSearchParams(old);if(value)next.set(key,value);else next.delete(key);if(key!=='offset')next.delete('offset');return next;},{replace:true});};
 const open=(requestID:string)=>{setParams(old=>{const next=new URLSearchParams(old);next.set('request_id',requestID);return next;});};
 function toggleSort(key: typeof groupSorts[number], firstDirection: "asc" | "desc") {
  const sortNext = nextTableSort(sort, key, firstDirection);
  setParams(old => {
   const next = new URLSearchParams(old);
   next.delete('offset');
   if (sortNext) {
    next.set('sort', sortNext.key);
    next.set('dir', sortNext.dir);
   } else {
    next.delete('sort');
    next.delete('dir');
   }
   return next;
  }, { replace: true });
 }
 function closeRequest(){
  setParams(old=>{const next=new URLSearchParams(old);next.delete('request_id');return next;},{replace:true});
 }
 function searchMissingIDAsMember(){
  closeRequest();
  setGroup(null);
  setMemberInput(selected);
  setMemberSearch(selected);
 }
 usePageActions(<><RefreshButton disabled={!valid} isRefreshing={groups.isFetching} onClick={()=>groups.refetch()} /></>, [valid, groups.isFetching, groups.refetch]);
 return <section className="page list-page enterprise-page finance-page integration-page request-trace-page"><section className="panel">
 <div className="finance-toolbar trace-toolbar">
 <form className="trace-lookup" onSubmit={e=>{e.preventDefault();setMemberSearch(memberInput.trim());}}>
  <input type="search" aria-label={t('Search members')} value={memberInput} onChange={e=>setMemberInput(e.target.value)}
   placeholder={t('Name, user ID or employee ID')} required/>
  <button type="submit" disabled={!memberInput.trim()}>{t('Search members')}</button>
 </form>
 <form className="trace-lookup" onSubmit={e=>{e.preventDefault();if(requestInput.trim())open(requestInput.trim());}}>
  <input type="search" aria-label={t('Request ID')} value={requestInput} onChange={e=>setRequestInput(e.target.value)}
   placeholder={t('Gateway or upstream request ID')} required/>
  <button type="submit" disabled={!requestInput.trim()}>{t('Trace request')}</button>
 </form>
 </div>
 <div className="finance-toolbar trace-toolbar">
 {memberID&&<span className="filter-chip">{t('Member')} · {rows[0]?.api_key_name||memberID}
  <IconButton label={t('Clear member filter')} onClick={()=>filter('api_key_id','')}><X size={14}/></IconButton></span>}
 <ResponsiveFilters count={[channel,protocol,model,status].filter(Boolean).length} summary={[channel,protocolLabel(protocol),model,status?t(status==='failed'?'Failed':'Succeeded'):''].filter(Boolean).join(' · ')} onReset={()=>setParams({})}><Field label={t('Start date')}><DateInput type="date" value={from} onChange={e=>filter('from',e.target.value)}/></Field><Field label={t('End date')}><DateInput type="date" value={through} onChange={e=>filter('through',e.target.value)}/></Field><Field label={t('Channel')}><Select value={channel} onChange={e=>filter('channel',e.target.value)}><option value="">{t('All channels')}</option>{providers.data?.providers.map(row=><option key={row.name}>{row.name}</option>)}</Select></Field>
 <Field label={t('Protocol')}><Select value={protocol} onChange={e=>filter('protocol',e.target.value)}>
  <option value="">{t('All protocols')}</option>
  {[...protocols].map(key=><option key={key} value={key}>{protocolLabel(key)}</option>)}
 </Select></Field>
 <Field label={t('Model')}><Select className="trace-model-filter" value={model} title={model||undefined} onChange={e=>filter('model',e.target.value)}>
  <option value="">{t('All models')}</option>
  {[...models].map(key=><option key={key} value={key}>{key}</option>)}
 </Select></Field>
 <Field label={t('Result')}><Select value={status} onChange={e=>filter('status',e.target.value)}><option value="">{t('All results')}</option><option value="success">{t('Succeeded')}</option><option value="failed">{t('Failed')}</option></Select></Field></ResponsiveFilters>
 </div>
 {!valid&&<p role="alert" className="error-text">{t('Choose a valid date range.')}</p>}<QueryFeedback query={groups}/>{providers.isError&&<QueryFeedback query={providers}/>}{options.isError&&<QueryFeedback query={options}/>}
 <div className="table-wrap trace-summary-scroll"><table className="pinned-table trace-summary-table"><thead><tr>
  <SortHeader className="trace-time-col" sort={sort} sortKey="started_at" onSort={toggleSort}>{t('Last call')}</SortHeader>
  <th className="trace-member-col">{t('Member')}</th><th>{t('User prompt')}</th><th className="trace-protocol-col">{t('Protocol')}</th>
  <th className="trace-model-col">{t('Model')}</th>
  <SortHeader className="trace-count-col" sort={sort} sortKey="call_count" onSort={toggleSort}>{t('Calls')}</SortHeader>
  <SortHeader className="trace-count-col" sort={sort} sortKey="failure_count" onSort={toggleSort}>{t('Failed')}</SortHeader>
  <th className="actions-cell">{t('Actions')}</th>
 </tr></thead><tbody>{rows.map(row=>{
  const member=row.api_key_name?.trim()||row.api_key_id;
  const model=row.public_model===null?t('Multiple models'):row.public_model||'—';
  return <tr key={row.group_id}>
   <td>{dateTime(row.last_called_at)}</td><td title={member}>{member||'—'}</td>
   <td title={row.prompt_preview??undefined}>{row.prompt_preview??t('User prompt unavailable')}</td>
   <ProtocolCell value={row.protocol_label}/>
   <td title={model}>{model}</td>
   <td title={String(row.call_count)}>{row.call_count}</td><td title={String(row.failure_count)} className={row.failure_count?'error-text':undefined}>{row.failure_count}</td>
   <td className="actions-cell"><CompactAction label={t('View details')} kind="view" onClick={()=>setGroup(row)}/></td>
  </tr>;
 })}{!rows.length&&groups.isSuccess&&<tr><td colSpan={8} className="muted-cell">{t('No requests match these filters.')}</td></tr>}</tbody></table></div>
 <TablePagination offset={offset} limit={pageSize} count={rows.length} hasMore={!!groups.data?.has_more} pending={groups.isFetching} onPageChange={value=>filter('offset',String(value))} alwaysShow/>
 </section>
 {group&&<GroupCallsDialog key={group.group_id} group={group} filters={filters} onClose={()=>setGroup(null)} onTrace={open}/>}
 {selected&&<RequestTraceDialog key={selected} requestID={selected} onClose={closeRequest} onSearchMember={searchMissingIDAsMember}/>}
 {memberSearch&&<TraceMemberResults search={memberSearch} onClose={()=>setMemberSearch('')} onSelect={member=>{
  filter('api_key_id',member);setMemberInput('');setMemberSearch('');
 }}/>}</section>;
}

export function UnauthorizedRequests() {
 const {t,locale}=useI18n();
 const [params,setParams]=useSearchParams();
 const [sort,setSort]=useTableSort<"started_at">();
 const today=localDay();
 const from=params.get('from')??today;
 const through=params.get('through')??today;
 const selected=params.get('request_id')??'';
 const offset=Math.max(0,Number.parseInt(params.get('offset')??'',10)||0);
 const valid=validDay(from)&&validDay(through)&&from<=through;
 const filters=valid?{
  from:new Date(`${from}T00:00:00`).toISOString(),
  to:new Date(`${nextDay(through)}T00:00:00`).toISOString(),
  exclusive_end:true,limit:pageSize,offset,sort:'started_at',dir:sort?.dir??'desc',
 }:undefined;
 const logs=useQuery({
  queryKey:['unauthorized-requests',filters],
  queryFn:({signal})=>api.unauthorizedRequests(filters,signal),
  enabled:valid,
 });
 const rows=logs.data?.items??[];

 function update(key:string,value:string) {
  setParams(current=>{
   const next=new URLSearchParams(current);
   if(value)next.set(key,value);else next.delete(key);
   if(key==='from'||key==='through')next.delete('offset');
   return next;
  },{replace:true});
 }
 function toggleTimeSort(key:"started_at",direction:"asc"|"desc") {
  setSort(key,direction);
  update('offset','');
 }
 usePageActions(<RefreshButton disabled={!valid} isRefreshing={logs.isFetching} onClick={()=>logs.refetch()}/>,
  [valid,logs.isFetching,logs.refetch]);

 return <section className="page list-page enterprise-page finance-page integration-page request-trace-page">
  <section className="panel">
   <div className="finance-toolbar">
    <Field label={t('Start date')}><DateInput type="date" value={from} onChange={e=>update('from',e.target.value)}/></Field>
    <Field label={t('End date')}><DateInput type="date" value={through} onChange={e=>update('through',e.target.value)}/></Field>
   </div>
   {!valid&&<p role="alert" className="error-text">{t('Choose a valid date range.')}</p>}
   <QueryFeedback query={logs}/>
   <div className="table-wrap"><table><thead><tr>
    <SortHeader sort={sort} sortKey="started_at" onSort={toggleTimeSort}>{t('Time')}</SortHeader>
    <th>{t('Status')}</th><th>{t('Protocol')}</th>
    <th>{t('Member')}</th><th>{t('API Key ID')}</th><th>{t('Request ID')}</th>
   </tr></thead><tbody>
    {rows.map(row=><tr key={row.id}>
     <td>{fullDate(row.started_at??row.created_at,locale)}</td>
     <td><span className="pill danger">{row.status_code}</span></td>
     <ProtocolCell value={row.endpoint_key} protocol={row.protocol}/>
     <td>{row.api_key_name?.trim()||'—'}</td><td><code>{row.api_key_id||'—'}</code></td>
     <td>{row.gateway_request_id?<button type="button" className="trace-request-link" title={t('View trace')}
      onClick={()=>update('request_id',row.gateway_request_id??'')}>{row.gateway_request_id}</button>:'—'}</td>
    </tr>)}
    {!rows.length&&logs.isSuccess&&<tr><td colSpan={6} className="muted-cell">{t('No requests match these filters.')}</td></tr>}
   </tbody></table></div>
   <TablePagination offset={offset} limit={pageSize} count={rows.length} total={logs.data?.total}
    pending={logs.isFetching} onPageChange={value=>update('offset',value?String(value):'')} alwaysShow/>
  </section>
  {selected&&<RequestTraceDialog key={selected} requestID={selected} includePrompts={false} onClose={()=>update('request_id','')}/>}
 </section>;
}

function TraceMemberResults({search,onClose,onSelect}:{search:string;onClose:()=>void;onSelect:(id:string)=>void}){
 const {t}=useI18n();
 const members=useQuery({
  queryKey:['trace-member-search',search],gcTime:0,
  queryFn:async()=>{
   const query={search,limit:20,include_deleted:true};
   const [employees,keys]=await Promise.all([api.employeeKeys(query),api.apiKeys(query)]);
   return {
    items:[...employees.items,...keys.items],
    more:[employees,keys].some(page=>(page.total??0)>page.items.length),
   };
  },
 });
 return <ManagementDialog title={t('Search members')} onClose={onClose} showCloseAction={false}>
  <QueryFeedback query={members}/>
  {members.data&&(!members.data.items.length
   ? <p role="status">{t('No members matched “{search}”.',{search})}</p>
   : <><div className="table-wrap"><table><thead><tr><th>{t('Member')}</th><th>{t('Employee ID')}</th><th>{t('User ID')}</th></tr></thead>
    <tbody>{members.data.items.map(member=><tr key={member.id}>
     <td><button className="trace-request-link" onClick={()=>onSelect(member.id)}>{member.name||member.id}</button></td>
     <td>{member.employee_identity?.subject||'—'}</td><td>{member.id}</td>
    </tr>)}</tbody></table></div>
    {members.data.more&&<p className="finance-note">{t('More members match. Narrow your search to see them.')}</p>}
   </>)}
 </ManagementDialog>;
}

function ProtocolCell({value='',protocol=''}:{value?:string;protocol?:string}){
 const {t}=useI18n();
 if(value==='mixed')return <td title={t('Multiple protocols')}>{t('Multiple protocols')}</td>;
 const endpoint=traceEndpoints[value];
 if(endpoint)return <td title={t(endpoint[1])}>{t(endpoint[0])}</td>;
 const label=traceProtocolLabels[value]??traceProtocolLabels[protocol]??(value||protocol||'—');
 return <td title={value&&!traceProtocolLabels[value]?value:t('Endpoint was not recorded')}>{label}</td>;
}

function GroupCallsDialog({group,filters,onClose,onTrace}:{
 group:TraceGroup;filters:TraceFilters;onClose:()=>void;onTrace:(id:string)=>void;
}){
 const {t}=useI18n();
 const [offset,setOffset]=useState(0);
 const [sort,setSort]=useTableSort<CallSort>();
 function toggleSort(key:CallSort,direction:"asc"|"desc"){setOffset(0);setSort(key,direction);}
 const query={...filters,offset,limit:pageSize,sort:sort?.key,dir:sort?.dir};
 const calls=useQuery({queryKey:['trace-group-calls',group.group_id,query],queryFn:()=>api.requestGroupCalls(group.group_id,query),gcTime:0});
 return <ManagementDialog title={t('Call details')} onClose={onClose} showCloseAction={false}><div className="trace-group-calls">
  <p className="trace-group-prompt">{group.prompt_preview??t('User prompt unavailable')}</p>
  <QueryFeedback query={calls}/>
  <div className="table-wrap"><table><thead><tr>
   <SortHeader sort={sort} sortKey="started_at" onSort={toggleSort}>{t('Time')}</SortHeader>
   <th>{t('Request ID')}</th><th>{t('Model')}</th><th>{t('Protocol')}</th><th>{t('Channel')}</th><th>{t('Result')}</th>
   <SortHeader sort={sort} sortKey="latency_ms" onSort={toggleSort}>{t('Latency')}</SortHeader>
   <SortHeader sort={sort} sortKey="attempt_count" onSort={toggleSort}>{t('Attempts')}</SortHeader>
  </tr></thead><tbody>{calls.data?.items.map(row=>{
   const id=row.gateway_request_id||row.upstream_request_id;
   return <tr key={row.id}>
    <td>{dateTime(row.started_at)}</td>
    <td>{id?<button className="trace-request-link" title={t('View trace')} onClick={()=>onTrace(id)}>{id}</button>:'—'}</td>
    <td>{row.public_model||'—'}</td><ProtocolCell value={row.endpoint_key} protocol={row.protocol}/><td>{row.provider||'—'}</td>
    <td><span className={`pill ${row.status_code>=400||row.error_type?'danger':'good'}`}>{row.status_code||t('Unavailable')}</span>
     {row.error_type&&<small>{row.error_type}</small>}</td>
    <td>{row.latency_ms} ms</td><td>{row.attempt_count??'—'}</td>
   </tr>;
  })}{calls.data?.items.length===0&&<tr><td colSpan={8} className="muted-cell">{t('No requests match these filters.')}</td></tr>}</tbody></table></div>
  <TablePagination offset={offset} limit={pageSize} count={calls.data?.items.length??0} hasMore={!!calls.data?.has_more} pending={calls.isFetching} onPageChange={setOffset}/>
 </div></ManagementDialog>;
}

function RequestTraceDialog({requestID,onClose,onSearchMember,includePrompts=true}:{
 requestID:string;onClose:()=>void;onSearchMember?:()=>void;includePrompts?:boolean;
}){
 const {t,locale}=useI18n();
 const trace=useQuery({
  queryKey:['request-trace-detail',requestID,includePrompts],
  queryFn:()=>request<RequestTraceDetail>(`/admin/requests/${encodeURIComponent(requestID)}${includePrompts?'?include=user_prompts':''}`),
  gcTime:0,
 });
 const data=trace.data,logical=asRecord(data?.request),decision=asRecord(data?.decision),auth=asRecord(decision.auth),routing=asRecord(decision.routing),pin=asRecord(routing.pin),candidates=asList(routing.candidates).map(asRecord),attempts=asList(data?.attempts).map(asRecord);
 const prompts=data?.user_prompts??[];
 const missing=trace.error instanceof APIError && trace.error.status===404;
 const failed=Number(logical.status_code)>=400||Boolean(logical.error_type);
 const millis=(value:unknown)=>value==null?'—':`${value} ms`;
 const message=(content:string|null|undefined)=>content==null
  ? <p className="trace-empty">{t('User message was not recorded or is outside the online retention period.')}</p>
  : <div className="trace-message">{content||t('Empty message')}</div>;
 return <ManagementDialog title={t('Request trace details')} onClose={onClose} showCloseAction={false}><div className="trace-detail">
 <div className="trace-dialog-heading">
  {Boolean(logical.status_code)&&<span className={`pill ${failed?'danger':'good'}`}>{String(logical.status_code)}</span>}
  <code>{String(data?.request_id??requestID)}</code>
  {data&&<CopyValueButton value={String(data.request_id??requestID)} label={t('Copy request ID')}/>}
 </div>
 {missing?<div><p role="status">{t('No request matched this ID. Check the full gateway or upstream request ID.')}</p>
  {onSearchMember&&<button type="button" className="icon-text" onClick={onSearchMember}>{t('Search members')}</button>}</div>:<QueryFeedback query={trace}/>}
 {data&&<>
 {includePrompts&&<section className="trace-messages">
  <h3>{t('User messages')}</h3>
  <div className="trace-message-scroll" role="region" aria-label={t('User messages')} tabIndex={prompts.length ? 0 : undefined}>
   {message(prompts[prompts.length-1])}
   {prompts.length>1&&<details className="trace-earlier">
    <summary>{t('Earlier user messages ({count})',{count:prompts.length-1})}</summary>
    <ol>{prompts.slice(0,-1).map((content,index)=><li key={index}>{message(content)}</li>)}</ol>
   </details>}
  </div>
 </section>}
 <dl className="trace-facts">{[['Model',String(logical.public_model??decision.model??'—')],['Member',String(logical.api_key_name??auth.principal_name??'—')],['Time',fullDate(logical.started_at??logical.created_at,locale)],['Channel',String(logical.provider||'—')],['Latency',millis(logical.latency_ms)],...(logical.protocol==='dashscope_asr'?[['Audio seconds',String(logical.audio_seconds??'—')]]:[]),['First byte',millis(logical.ttft_ms)],['Spend (Credits)',logical.charged_microcredits!=null?`${credits(logical.charged_microcredits)} Credits`:'—'],['Billing status',t(enterpriseValueLabel(logical.billing_status))]].map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
 {Boolean(logical.error_type)&&<p className="error-text">{t('Request error')}: <RecordValue value={logical.error_type}/></p>}
 <details className="trace-section"><summary>{t('Routing decision')} <span>{candidates.length}</span></summary><div className="route-current"><span>{t('Pinned route')}: {pin.provider?`${pin.provider} / ${pin.pool??'—'}`:t('None')}</span><span>{t('Session affinity')}: {routing.affinity?String(routing.affinity):t('None')}</span></div>
 {candidates.length>0?<div className="table-wrap"><table><thead><tr><th>{t('Channel')}</th><th>{t('Account pool')}</th><th>{t('Priority')}</th><th>{t('Data region')}</th><th>{t('Eligibility')}</th></tr></thead><tbody>{candidates.map((row,index)=><tr key={index}><td>{String(row.provider)}</td><td>{String(row.pool??'—')}</td><td>{String(row.priority??'—')}</td><td>{t(enterpriseValueLabel(row.region))}</td><td>{t(row.filtered_by_pin?'Excluded by pinned route':row.eligible===false?'Disabled':'Available')}</td></tr>)}</tbody></table></div>:<p className="finance-note">{t('No routing candidates were recorded for this request.')}</p>}
 </details>
 <details className="trace-section"><summary>{t('Attempt timeline')} <span>{attempts.length}</span></summary>{attempts.length?<ol className="attempt-timeline">{attempts.map((attempt,index)=><li key={String(attempt.no??index)}><div className="attempt-heading"><strong>{t('Attempt {number}',{number:String(attempt.no??index+1)})} · {String(attempt.provider||'—')}</strong><span className={`pill ${attempt.outcome==='committed'?'good':'muted'}`}>{t(enterpriseValueLabel(attempt.outcome))}{attempt.status?` · ${attempt.status}`:''}</span></div><dl className="attempt-metrics">{[['Account pool',attempt.pool],['Account',attempt.account],['Upstream model',attempt.upstream_model],['Latency',millis(attempt.duration_ms)],['First byte',millis(attempt.first_byte_ms)],['Upstream request ID',attempt.upstream_request_id]].map(([label,value])=><div key={String(label)}><dt>{t(String(label))}</dt><dd>{String(value??'—')}</dd></div>)}</dl>{Boolean(attempt.error_class)&&<p className="finance-note">{t('Error type')}: <RecordValue value={attempt.error_class}/></p>}{Boolean(attempt.error_excerpt)&&<p className="trace-error-excerpt">{String(attempt.error_excerpt)}</p>}{attempt.possible_charge===true&&<p className="finance-note">{t('This retried attempt may have incurred an upstream charge.')}</p>}</li>)}</ol>:<p className="finance-note">{t('No upstream attempts were recorded.')}</p>}</details>
 {Boolean(decision.checks||decision.budget)&&<details className="trace-section"><summary>{t('Quota and access checks')}</summary><RecordValue value={decision.checks??decision.budget}/></details>}{decision.truncated===true&&<p className="finance-note">{t('The recorded decision was shortened by the gateway.')}</p>}
 </>}</div></ManagementDialog>;
}
