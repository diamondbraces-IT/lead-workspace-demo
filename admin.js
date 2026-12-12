'use strict';

const adminNav=[['workspace','PanelsTopLeft','Workspace'],['dashboard','LayoutDashboard','Dashboard'],['calendar','CalendarDays','Calendar'],['unassigned','Inbox','Unassigned'],['reports','ChartNoAxesColumn','Performance'],['activity','ClipboardList','Activity log'],['templates','FileText','Templates']];
const manager={query:'',sort:'open',desc:true,page:0,period:'30',start:dayFrom(-29),end:DEMO_DAY,source:'',submissionOrder:'default',queue:new Set()};
const visibleCases=()=>data.leads.filter(l=>!l.mergedInto&&!l.removed);
const isVideo=call=>/video/i.test(call.kind);
function agentFilter(){
  return `<label class="select-wrap"><span class="sr">Filter by agent</span><select id="agent-scope"><option value="">All agents</option>${roster.map(a=>`<option ${ui.agent===a?'selected':''}>${safe(a)}</option>`).join('')}</select></label>`;
}
function agentLoad(owner){
  const open=visibleCases().filter(l=>l.owner===owner&&openStages.includes(l.bucket));
  return {open:open.length,crm:open.filter(l=>l.source==='crm').length,ortho:open.filter(l=>l.source==='ortho').length};
}
function incoming(){
  const rows=visibleCases().filter(l=>!l.owner);
  if(manager.submissionOrder!=='default')return rows.sort((a,b)=>bySubmission(a,b,manager.submissionOrder));
  return rows.sort((a,b)=>Number(waiting(b,'sms')||waiting(b,'email'))-Number(waiting(a,'sms')||waiting(a,'email'))||bySubmission(a,b,'oldest'));
}
function queuePanel(preview=false){
  const queue=incoming(), shown=preview?queue.slice(0,4):queue;
  const toolbar=preview?`<button class="small-link" data-nav="unassigned">Open intake</button>`:`<div class="inline-tools">${submissionSortControl('intake-order',manager.submissionOrder,'Needs attention first')}<button class="button slim" data-work="import">Import Ortho2 list</button><button class="button primary slim" data-assign-selected ${manager.queue.size?'':'disabled'}>Assign selected (${manager.queue.size})</button></div>`;
  return `<section class="list-panel queue-panel"><div class="panel-head"><div class="heading-count"><h2 title="End-of-day goal: zero unassigned cases">Unassigned leads</h2><span class="queue-total ${queue.length?'pending':'cleared'}">${queue.length}</span></div>${toolbar}</div>
    <div class="table-scroll"><table><thead><tr>${preview?'':'<th><input type="checkbox" data-queue-all aria-label="Select all incoming cases"></th>'}<th>Lead</th>${preview?'':'<th>Submitted</th>'}<th>Source</th><th>Needs attention</th><th>Assignment</th></tr></thead><tbody>
    ${shown.map(l=>`<tr>${preview?'':`<td><input type="checkbox" data-queue-id="${l.id}" aria-label="Select ${safe(l.name)}" ${manager.queue.has(l.id)?'checked':''}></td>`}<td>${leadButton(l)}</td>${preview?'':`<td>${dayLabel(l.submitted)}</td>`}<td>${safe(l.origin)}</td><td>${['sms','email'].filter(ch=>waiting(l,ch)).map(ch=>`<button class="status-pill pending" data-open="${l.id}" data-tab="${ch}">Reply to ${chanName[ch]}</button>`).join(' ')} ${duplicateOf(l)?`<button class="small-link" data-work="duplicate" data-ids="${l.id}">Possible duplicate</button>`:''}${!l.phone||!l.emailAddress?'<small class="subline">Missing contact details</small>':''}</td><td><button class="button slim" data-assign="${l.id}">Assign</button></td></tr>`).join('')}</tbody></table></div>${queue.length?'':'<div class="empty">All leads assigned</div>'}</section>`;
}
function periodBounds(){
  let start=DEMO_DAY,end=DEMO_DAY;
  switch(manager.period){
    case 'custom':return [manager.start,manager.end];
    case 'yesterday':start=end=dayFrom(-1);break;
    case 'month':start=DEMO_DAY.slice(0,7)+'-01';break;
    case 'lastMonth':end=dayFrom(-1,DEMO_DAY.slice(0,7)+'-01');start=end.slice(0,7)+'-01';break;
    default:start=dayFrom(1-Number(manager.period));
  }
  return [start,end];
}
function periodControls(){return `<label class="select-wrap"><span class="sr">Reporting period</span><select id="manager-period">${[['1','Today'],['yesterday','Yesterday'],['7','Last 7 days'],['30','Last 30 days'],['60','Last 60 days'],['90','Last 90 days'],['month','This month'],['lastMonth','Last month'],['custom','Custom range']].map(([v,t])=>`<option value="${v}" ${manager.period===v?'selected':''}>${t}</option>`).join('')}</select></label>${manager.period==='custom'?`<label>From <input type="date" id="range-start" max="${manager.end}" value="${manager.start}"></label><label>To <input type="date" id="range-end" min="${manager.start}" value="${manager.end}"></label>`:''}`;}
const metricNames={open:'Open workload',crm:'CRM Pipeline',ortho:'Ortho2 Lists',outstanding:'Outstanding actions',cleared:'Cleared today',assigned:'Assigned',starts:'Verified starts',sms:'Agent SMS',email:'Agent emails',booked:'Video booked',kept:'Video kept'};
function teamStats(){
  const [start,end]=periodBounds(), inPeriod=d=>d>=start&&d<=end;
  const stats=new Map(roster.map(name=>[name,Object.fromEntries(Object.keys(metricNames).map(k=>[k,[]]))]));
  const leads=new Map(visibleCases().map(l=>[l.id,l]));
  const add=(owner,key,id)=>{if(stats.has(owner))stats.get(owner)[key].push(id);};
  const report=ui.page==='reports'||ui.role==='agent'&&ui.page==='dashboard';
  const originOK=l=>l&&(!report||!manager.source||l.source===manager.source||l.origin===manager.source);
  for(const l of leads.values()){
    if(!originOK(l))continue;
    if(openStages.includes(l.bucket)){add(l.owner,'open',l.id);add(l.owner,l.source,l.id);}
    for(const flag of [waiting(l,'sms'),waiting(l,'email'),due(l)])if(flag)add(l.owner,'outstanding',l.id);
    for(const ch of ['email','sms'])for(const m of l[ch]){
      if(m.direction==='out'&&!m.automated&&inPeriod(new Date(m.at).toISOString().slice(0,10)))add(m.actor,ch,l.id);
    }
  }
  for(const e of data.events){
    if(!originOK(leads.get(e.lead)))continue;
    const eventDay=new Date(e.at).toISOString().slice(0,10);
    if(e.kind==='cleared'&&eventDay===DEMO_DAY)add(e.owner,'cleared',e.lead);
    if(!inPeriod(eventDay))continue;
    if(e.kind==='assigned')add(e.owner,'assigned',e.lead);
    if(e.kind==='started'&&e.verified)add(e.owner,'starts',e.lead);
  }
  for(const c of data.calls)if(originOK(leads.get(c.lead))&&isVideo(c)&&inPeriod(c.day)){add(c.owner,'booked',c.lead);if(c.kept)add(c.owner,'kept',c.lead);}
  for(const row of stats.values())for(const key of ['starts','assigned'])row[key]=[...new Set(row[key])];
  return stats;
}
function metricLink(agent,key,n){return n?`<button class="agent-link" data-stat="${key}" data-owner="${safe(agent)}">${n}</button>`:'0';}
function teamTable(performance){
  const stats=teamStats();
  const keys=performance?['assigned','starts','sms','email','booked','kept','outstanding']:['open','crm','ortho','outstanding','cleared'];
  const sort=keys.includes(manager.sort)||manager.sort==='name'?manager.sort:keys[0];
  const names=roster.filter(a=>a.toLowerCase().includes(manager.query.toLowerCase()));
  names.sort((a,b)=>(manager.desc?-1:1)*(sort==='name'?a.localeCompare(b):stats.get(a)[sort].length-stats.get(b)[sort].length)||a.localeCompare(b));
  const ranking=[...roster].sort((a,b)=>stats.get(b).starts.length-stats.get(a).starts.length||a.localeCompare(b));
  const start=Math.min(manager.page,Math.max(0,Math.ceil(names.length/25)-1))*25;
  const headings=['name',...keys].map(k=>`<th aria-sort="${sort===k?(manager.desc?'descending':'ascending'):'none'}"><button data-sort="${k}">${metricNames[k]||'Agent'} ${sort===k?(manager.desc?'↓':'↑'):''}</button></th>`).join('');
  const total=key=>[...stats.values()].reduce((sum,row)=>sum+row[key].length,0);
  return `<div class="table-scroll"><table><thead><tr>${headings}</tr></thead><tbody><tr class="total-row"><td>Team total</td>${keys.map(k=>`<td>${metricLink('',k,total(k))}</td>`).join('')}</tr>
  ${names.slice(start,start+25).map(a=>{const row=stats.get(a),rank=ranking.indexOf(a)+1;
    return `<tr><td><button class="agent-link" data-team="${safe(a)}">${safe(a)}</button>${performance&&rank<=3&&row.starts.length?`<small class="subline">#${rank} by verified starts</small>`:performance&&rank===roster.length?'<small class="subline">Lowest verified starts · tied</small>':''}</td>${keys.map(k=>`<td>${metricLink(a,k,row[k].length)}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>
  <div class="list-foot"><span>${names.length?start+1:0}–${Math.min(start+25,names.length)} of ${names.length} agents</span><div><button class="pager" data-team-step="-1" ${start===0?'disabled':''} aria-label="Previous agents">‹</button><button class="pager" data-team-step="1" ${start+25>=names.length?'disabled':''} aria-label="Next agents">›</button></div></div>`;
}
function performanceView(personal){
  const title=personal?'Performance':'Team performance';
  const scope=`<select id="performance-origin" aria-label="Performance source"><option value="">Both sources</option>${Object.entries(origins).map(([v,n])=>`<option value="${v}" ${manager.source===v?'selected':''}>${n}</option>`).join('')}${Object.entries(origins).map(([key,name])=>`<optgroup label="${name}">${[...new Set(visibleCases().filter(l=>l.source===key).map(l=>l.origin))].sort().map(origin=>`<option value="${safe(origin)}" ${manager.source===origin?'selected':''}>${safe(origin)}</option>`).join('')}</optgroup>`).join('')}</select>`;
  const head=header(title)+`<div class="manager-tools">${periodControls()}${scope}</div>`;
  if(personal){
    const stats=teamStats(),row=stats.get(AGENT),rank=1+[...stats.values()].filter(v=>v.starts.length>row.starts.length).length;
    return head+`<section class="panel"><div class="panel-head"><h2>${safe(AGENT)}</h2><span>Rank ${rank} of ${roster.length} by verified starts</span></div><div class="personal-stats">${['assigned','starts','sms','email','booked','kept','outstanding'].map(k=>`<div><small>${metricNames[k]}</small><strong>${metricLink(AGENT,k,row[k].length)}</strong></div>`).join('')}</div></section>`;
  }
  return head+teamPanel(true);
}
function teamPanel(performance){return `<section class="list-panel team-panel"><div class="panel-head"><h2>${performance?'Agent performance':'Agent workload'}</h2><input id="team-search" placeholder="Find an agent" aria-label="Find an agent" value="${safe(manager.query)}"></div><div id="team-table">${teamTable(performance)}</div></section>`;}
function adminDashboard(){return header('Manager dashboard')+queuePanel(true)+teamPanel(false)+requestPanel();}
function unassignedQueue(){return header('Intake')+queuePanel();}
function reportsPage(){return performanceView(false);}
function activityLog(){
  const events=[...data.events,...communicationRows()].filter(e=>canView(leadBy(e.lead))&&(!ui.agent||e.actor===ui.agent||e.owner===ui.agent)).sort((a,b)=>b.at-a.at);
  const start=Math.min(ui.auditPage,Math.max(0,Math.ceil(events.length/25)-1))*25;
  return header('Activity log',agentFilter())+`<section class="list-panel"><div class="table-scroll"><table><thead><tr><th>Lead</th><th>Activity</th><th>Performed by</th><th>When</th></tr></thead><tbody>${events.slice(start,start+25).map(e=>`<tr><td>${leadButton(leadBy(e.lead))}</td><td>${safe(e.detail)}</td><td>${safe(e.actor)}</td><td>${dayLabel(new Date(e.at).toISOString().slice(0,10))}</td></tr>`).join('')}</tbody></table></div><div class="list-foot"><span>${events.length?start+1:0}–${Math.min(start+25,events.length)} of ${events.length}</span><div><button class="pager" data-audit-step="-1" ${!start?'disabled':''}>‹</button><button class="pager" data-audit-step="1" ${start+25>=events.length?'disabled':''}>›</button></div></div></section>`;
}
function requestPanel(){const requests=data.requests.filter(r=>r.type==='admin'&&!r.closed);return requests.length?`<section class="list-panel team-panel"><div class="panel-head"><h2>Requests for admin</h2></div>${requests.map(r=>`<div class="booked">${leadButton(leadBy(r.lead))}<span>${safe(r.body)}</span><button class="small-link" data-resolve="${r.id}">Mark resolved</button></div>`).join('')}</section>`:'';}
function templatesPage(){
  return header('Shared templates')+`<section class="list-panel"><div class="panel-head"><h2>Messaging templates</h2><button class="button" data-edit-template="new">Add template</button></div><div class="table-scroll"><table><thead><tr><th>Name</th><th>Channel</th><th>Language</th><th></th></tr></thead><tbody>${data.templates.map(t=>`<tr><td>${safe(t.name)}</td><td>${safe(t.kind==='invite'?'Calendar invite':chanName[t.kind])}</td><td>${t.lang==='es'?'Spanish':'English'}</td><td><button class="small-link" data-edit-template="${safe(t.id)}">Edit</button></td></tr>`).join('')}</tbody></table></div></section>`;
}
