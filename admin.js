'use strict';

const adminNav = [['dashboard','LayoutDashboard','Dashboard'],['unassigned','Inbox','Unassigned'],['workspace','PanelsTopLeft','Workspace'],['calendar','CalendarDays','Calendar'],['reports','ChartNoAxesColumn','Reports'],['activity','ClipboardList','Activity log']];

function agentFilter(){
  return `<label class="select-wrap"><span class="sr">Filter by agent</span><select id="agent-scope"><option value="">All agents</option>${AGENTS.map(a=>`<option ${ui.agent===a?'selected':''}>${safe(a)}</option>`).join('')}</select>${ico('ChevronDown',14)}</label>`;
}

function agentLoad(owner){
  const leads=data.leads.filter(l=>l.owner===owner);
  const count=id=>leads.filter(l=>l.bucket===id).length;
  return {total:leads.length,active:count('active')+count('sfa')+count('followup'),scheduled:count('scheduled'),starts:count('started')};
}

function queuePanel(preview){
  const queue=data.leads.filter(l=>!l.owner).sort((a,b)=>a.submitted.localeCompare(b.submitted)||a.id-b.id);
  const rows=(preview?queue.slice(0,4):queue).map(l=>`<tr><td>${leadButton(l)}</td><td>${dayLabel(l.submitted)}</td><td class="location-col">${safe(l.address)}</td><td class="table-action"><button class="button slim" data-assign="${l.id}" aria-label="Assign ${safe(l.name)}">Assign</button></td></tr>`).join('');
  return `<section class="list-panel queue-panel"><div class="panel-head"><div class="heading-count"><h2>${preview?'Unassigned leads':'Incoming leads'}</h2><span class="queue-total ${queue.length?'pending':'cleared'}">${queue.length}</span></div>${preview&&queue.length>4?'<button class="small-link" data-nav="unassigned">View all</button>':''}</div>${queue.length?`<table><thead><tr><th>Lead</th><th>Received</th><th class="location-col">Location</th><th class="table-action"><span class="sr">Assignment</span></th></tr></thead><tbody>${rows}</tbody></table>`:'<div class="empty"><strong>All leads assigned</strong></div>'}</section>`;
}

function adminDashboard(){
  const rows=AGENTS.map(a=>{
    const v=agentLoad(a);
    return `<tr><td><button class="agent-link" data-team="${safe(a)}">${safe(a)}</button></td><td>${v.total}</td><td>${v.active}</td><td>${v.scheduled}</td><td>${v.starts}</td></tr>`;
  }).join('');
  return `${header('Dashboard')}${queuePanel(true)}<section class="list-panel team-panel"><div class="panel-head"><h2>Agent workload</h2></div><div class="table-scroll"><table><thead><tr><th>Agent</th><th>Assigned</th><th title="Active Leads, SFA and Follow-Up">In progress</th><th>Scheduled</th><th>Started</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function unassignedQueue(){
  return header('Unassigned leads')+queuePanel(false);
}

function reportsPage(){
  const since=Date.parse(dayFrom(1-ui.period)+'T00:00:00Z');
  const events=data.events.filter(e=>e.at>=since && e.at<=NOW);
  const human=communicationRows().filter(m=>m.direction==='out'&&!m.automated&&m.at>=since&&m.at<=NOW);
  const rows=AGENTS.filter(a=>!ui.agent||ui.agent===a).map(a=>{
    const ownedEvents=events.filter(e=>e.owner===a);
    const assigned=new Set(ownedEvents.filter(e=>e.kind==='assigned').map(e=>e.lead));
    const scheduled=new Set(ownedEvents.filter(e=>e.kind==='scheduled').map(e=>e.lead)).size;
    const starts=new Set(ownedEvents.filter(e=>e.kind==='started').map(e=>e.lead));
    const converted=[...assigned].filter(id=>starts.has(id)).length;
    const rate=assigned.size?Math.round(converted*100/assigned.size)+'%':'&ndash;';
    const outreach=human.filter(m=>m.actor===a);
    return `<tr><td><button class="agent-link" data-team="${safe(a)}">${safe(a)}</button></td><td>${assigned.size}</td><td>${outreach.filter(m=>m.kind==='sms').length}</td><td>${outreach.filter(m=>m.kind==='email').length}</td><td>${scheduled}</td><td>${starts.size}</td><td>${rate}</td></tr>`;
  }).join('');
  return `${header('Reports',agentFilter())}<section class="list-panel team-panel"><div class="panel-head"><h2>Agent performance</h2><label class="select-wrap"><span class="sr">Report period</span><select id="report-period">${[1,7,30,90].map(n=>`<option value="${n}" ${ui.period===n?'selected':''}>${n===1?'Today':`Last ${n} days`}</option>`).join('')}</select>${ico('ChevronDown',14)}</label></div><div class="table-scroll"><table><thead><tr><th>Agent</th><th>Assigned</th><th>SMS sent</th><th>Emails sent</th><th>Scheduled</th><th>Starts</th><th title="Share of leads assigned in this period that also started with this agent during the period">Conversion</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function activityLog(){
  const all=[...data.events,...communicationRows()].reverse().filter(e=>{
    const l=leadBy(e.lead);
    return (!ui.agent || e.actor===ui.agent || (e.owner||l.owner)===ui.agent) && (ui.auditChannel==='all'||ui.auditChannel===e.kind);
  }).sort((a,b)=>b.at-a.at);
  const lastPage=Math.max(0,Math.ceil(all.length/pageSize)-1);
  ui.auditPage=Math.min(ui.auditPage,lastPage);
  const start=ui.auditPage*pageSize;
  const rows=all.slice(start,start+pageSize).map(e=>{
    const l=leadBy(e.lead), channel=['sms','email'].includes(e.kind)?e.kind:'overview';
    return `<tr><td><button class="person" data-open="${l.id}" data-tab="${channel}"><strong>${safe(l.name)}</strong><small>${safe(l.chart)}</small></button></td><td>${safe(e.detail)}</td><td>${safe(e.actor)}</td><td>${dayLabel(new Date(e.at).toISOString().slice(0,10))}<small class="subline">${timeLabel(e.at)}</small></td></tr>`;
  }).join('');
  return `${header('Activity log',agentFilter())}<section class="list-panel"><div class="panel-head"><h2>CRM activity</h2><label class="select-wrap"><span class="sr">Activity type</span><select id="audit-channel">${[['all','All activity'],['sms','SMS'],['email','Email'],['assigned','Assignments']].map(([v,label])=>`<option value="${v}" ${ui.auditChannel===v?'selected':''}>${label}</option>`).join('')}</select>${ico('ChevronDown',14)}</label></div><div class="table-scroll"><table><thead><tr><th>Lead</th><th>Activity</th><th>Performed by</th><th>When</th></tr></thead><tbody>${rows}</tbody></table></div>${rows?'':'<div class="empty"><strong>No activity in this view</strong></div>'}<div class="list-foot"><span>${all.length?`${start+1} to ${Math.min(start+pageSize,all.length)} of ${all.length}`:'0 entries'}</span><div><button class="pager" aria-label="Previous activity page" data-audit-step="-1" ${ui.auditPage===0?'disabled':''}>${ico('ChevronLeft',16)}</button><button class="pager" aria-label="Next activity page" data-audit-step="1" ${ui.auditPage===lastPage?'disabled':''}>${ico('ChevronRight',16)}</button></div></div></section>`;
}

function openAssignment(id){
  const l=leadBy(id);
  if(ui.role!=='admin'||!l)return;
  const dialog=byId('assign-dialog');
  const choices=AGENTS.filter(a=>a!==l.owner).map(a=>`<option value="${safe(a)}">${safe(a)} (${agentLoad(a).active} in progress)</option>`).join('');
  dialog.innerHTML=`<h2 id="assign-title">${l.owner?'Reassign':'Assign'} ${safe(l.name)}</h2><form id="assignment-form" data-lead="${l.id}"><label>Agent<select name="agent" required><option value="">Choose an agent</option>${choices}</select></label><div class="dialog-actions"><button type="button" class="button" data-cancel-assign>Cancel</button><button class="button primary" type="submit">Assign lead</button></div></form>`;
  dialog.showModal();
}

function adminListeners(){
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.role && b.dataset.role!==ui.role){
      ui.role=b.dataset.role; ui.bucket='active'; ui.filter='all'; ui.leadQuery=''; ui.listPage=0; ui.agent='';
      ui.auditPage=0; ui.calendarDay=DEMO_DAY;
      go(ui.role==='admin'?'dashboard':'workspace');
    } else if (ui.role==='admin'){
      if(b.dataset.assign)openAssignment(b.dataset.assign);
      if(b.hasAttribute('data-cancel-assign'))byId('assign-dialog').close();
      if(b.dataset.team){ui.agent=b.dataset.team;setMenu(false);applyFilter('active');window.scrollTo(0,0);}
      if(b.dataset.auditStep){ui.auditPage+=Number(b.dataset.auditStep);render();}
    }
  });
  document.addEventListener('change',e=>{
    if(ui.role!=='admin')return;
    if(e.target.id==='agent-scope'){ui.agent=e.target.value;ui.listPage=0;ui.auditPage=0;render();}
    if(e.target.id==='report-period'){ui.period=Number(e.target.value);render();}
    if(e.target.id==='audit-channel'){ui.auditChannel=e.target.value;ui.auditPage=0;render();}
  });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='assignment-form')return;
    e.preventDefault();
    if(ui.role!=='admin')return;
    const l=leadBy(e.target.dataset.lead), owner=new FormData(e.target).get('agent');
    if(!l||!AGENTS.includes(owner)||owner===l.owner)return;
    const prior=l.owner;
    l.owner=owner;
    track(l,'assigned',prior?`Reassigned from ${prior} to ${owner}`:`Assigned to ${owner}`);
    byId('assign-dialog').close();
    persist();render();
    if(byId('record').open)drawRecord();
    toast(`Assigned to ${owner}`);
  });
}

adminListeners();
render();
