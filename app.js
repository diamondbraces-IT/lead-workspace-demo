'use strict';
let data=prepareWorkspace(loadData());
const ui={role:'agent',page:'workspace',source:'crm',reason:'',agent:'',period:7,auditPage:0,auditChannel:'all',bucket:'active',filter:'all',leadQuery:'',submissionOrder:'default',listPage:0,calendarDay:DEMO_DAY,record:null,tab:'overview',move:false,editNote:null};
const byId=id=>document.getElementById(id);
const leadBy=id=>data.leads.find(l=>l.id===Number(id));
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico=(name,size=18)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconShapes[name]||''}</svg>`;
const avatar=l=>`<span class="avatar shade${l.id%5}" aria-hidden="true">${safe(initials(l.name))}</span>`;
const navItems=[['workspace','PanelsTopLeft','Workspace'],['dashboard','LayoutDashboard','Performance'],['calendar','CalendarDays','Calendar']];
const filterTitles={sms:'Unanswered SMS',email:'Unanswered email',due:'Due for review',responsive:'Responsive',silent:'Unresponsive 72h+'};
const chanName={due:'Due dates',sms:'SMS',email:'Email'};
let pageSize=25;
const selectedLeads=new Set();
const prefersReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const tabSizeObserver=new ResizeObserver(()=>positionTabIndicator());
const compactScreen=matchMedia('(max-width: 720px)');
const sortedCalls=day=>data.calls.filter(c=>c.day===day && (ui.role==='admin'?(!ui.agent||ui.agent===c.owner):c.owner===AGENT)).sort((a,b)=>a.time.localeCompare(b.time));
const clockTime=t=>timeLabel(Date.parse(DEMO_DAY+'T'+t+':00Z'));
function toast(msg){const t=byId('toast');const host=document.querySelector('dialog[open]')||document.body;if(t.parentElement!==host)host.append(t);t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2700);}
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify(data));}catch{toast('Changes are available for this session.');}}
function go(page){setMenu(false);selectedLeads.clear();ui.page=page;render();window.scrollTo({top:0,behavior:'instant'});}
function applyFilter(bucket,filter='all'){
  selectedLeads.clear();
  const sameBucket=ui.page==='workspace'&&ui.bucket===bucket;
  const changed=ui.filter!==filter||ui.listPage!==0;
  if(bucket!==ui.bucket)ui.leadQuery='';
  ui.page='workspace';ui.bucket=bucket;ui.filter=filter;ui.listPage=0;
  if(!sameBucket){render(true);return;}
  if(!changed)return;

  const tabs=byId('lead-tabs');
  for(const tab of tabs.querySelectorAll('[role="tab"]')){
    const selected=tab.dataset.filter===filter;
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex=selected?0:-1;
  }
  byId('lead-panel').setAttribute('aria-labelledby','lead-tab-'+filter);
  byId('lead-order').options[0].textContent=timingFor(buckets.find(b=>b.id===bucket)).order;
  positionTabIndicator(true);
  refreshLeadResults(true);
}
function matchesFilter(lead,filter){
  switch(filter){
    case 'silent':return stale(lead);
    case 'responsive':return !stale(lead);
    case 'due':return due(lead);
    case 'sms':case 'email':return waiting(lead,filter);
    default:return true;
  }
}
function statusPill(label,pending,title,action){
  const mark=pending?'M6 3.1v3.1m0 2v.1':'m3.3 6.1 1.8 1.8 3.7-3.8';
  const attrs=`class="status-pill${pending?' pending':''}" title="${title}"`;
  const content=`<svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12"><circle cx="6" cy="6" r="6"/><path d="${mark}" fill="none" stroke="white" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>${label}`;
  if(action)return `<button ${attrs} aria-label="${title}" ${action}>${content}</button>`;
  return `<span ${attrs}>${content}</span>`;
}
function bucketCard(bucket,leads){
  const {id,name,dates}=bucket;
  const selected=ui.bucket===id;
  const label=safe(name);
  const count=(filter,title,n,cls='')=>`<button class="metric-number ${cls}" data-bucket="${id}" data-filter="${filter}" title="${title}" aria-label="${title}">${n}</button>`;
  const isTrash=id==='trash';
  const heading=isTrash
    ? `<svg class="bucket-icon" aria-hidden="true" width="44" height="44" viewBox="0 0 256 256" fill="currentColor"><path d="${bucketTrashPath}"/><path d="M102 99v72m52-72v72" fill="none" stroke="white" stroke-width="13" stroke-linecap="round"/></svg>`
    : `<span>${label}</span>`;
  let numbers='';
  if(id==='active'){
    const quiet=leads.filter(stale).length, responsive=leads.length-quiet;
    numbers=count('all',leads.length+' total active leads',leads.length,'active-total')+'<span class="metric-split"></span>'+count('responsive',responsive+' responsive active leads',responsive,'responsive-number')+'<span class="metric-split"></span>'+count('silent',quiet+' unresponsive for 72 hours',quiet,'silent-number');
  }else if(!isTrash){
    numbers=count('all',`Show ${leads.length} ${label} leads`,leads.length);
  }
  const signals=(dates?['sms','email','due']:['sms','email']).map(kind=>{
    const n=leads.filter(l=>matchesFilter(l,kind)).length;
    const title=kind==='due'?`${label}: ${n} due for review`:`${label}: ${n} with unanswered ${chanName[kind]}`;
    const pillLabel=(kind==='due'?'Due':chanName[kind])+' '+n;
    return statusPill(pillLabel,n>0,title,`data-bucket="${id}" data-filter="${kind}"`);
  }).join('');
  return `<div class="bucket-metric ${id} ${selected?'selected':''}">
    <button class="metric-select" data-bucket="${id}" aria-pressed="${selected}" aria-label="View ${label} bucket"${isTrash?` title="Closed: ${leads.length} leads"`:''}>${heading}</button>
    ${numbers?`<div class="metric-numbers">${numbers}</div>`:''}<div class="metric-signals">${signals}</div>
  </div>`;
}
function lastActivity(l) {
  const events=data.events.filter(e=>e.lead===l.id);
  const messages=['sms','email'].flatMap(channel=>l[channel].map(m=>({
    at:m.at, detail:(channel==='sms'?'SMS':'Email')+(m.direction==='in'?' received':' sent')
  })));
  return [...events,...messages].sort((a,b)=>b.at-a.at)[0]||{at:Date.parse(l.submitted+'T08:00:00Z'),detail:'Lead received'};
}
function elapsed(t){
  const mins=Math.max(0,Math.floor((NOW-t)/60000));
  return !Number.isFinite(mins)?'':mins<1?'Just now':mins<60?`${mins}m ago`:mins<1440?`${Math.floor(mins/60)}h ago`:`${Math.floor(mins/1440)}d ago`;
}
function leadButton(lead, withAvatar=false){
  return `<button class="person" data-open="${lead.id}">${withAvatar?avatar(lead):''}<span class="person-details"><strong>${safe(lead.name)}</strong><small>${safe(lead.chart)}</small></span></button>`;
}
function submissionSortControl(id, order, defaultLabel){
  return `<select id="${id}" class="queue-order" aria-label="Queue sort order">
    <option value="default" ${order==='default'?'selected':''}>${safe(defaultLabel)}</option>
    <option value="oldest" ${order==='oldest'?'selected':''}>Submission date: oldest first</option>
    <option value="newest" ${order==='newest'?'selected':''}>Submission date: newest first</option>
  </select>`;
}
function bySubmission(a,b,order){
  const left=Date.parse(a.submitted),right=Date.parse(b.submitted);
  const missing=Number(!Number.isFinite(left))-Number(!Number.isFinite(right));
  return missing || (order==='newest'?right-left:left-right) || a.id-b.id;
}
function leadRow(lead,stage,allAgents,useVisit){
  const age=daysOld(lead.entered);
  const date=useVisit?lead.appointment:stage.dates?lead.due:lead.submitted;
  const timing=stage.id==='active'?`${age} ${age===1?'day':'days'}`:date?dayLabel(date):'No date';
  const flagged=stage.id==='active'?age>=14:!useVisit&&due(lead);
  const timingPill=stage.id==='active'
    ?statusPill(timing,flagged,flagged?'In Active Leads for 14 days or more':'In Active Leads for under 14 days')
    :`<span class="time-pill${flagged?' flagged':''}">${timing}</span>`;
  const contacts=['sms','email'].map(channel=>{
    const pending=waiting(lead,channel);
    const title=safe(lead.name)+': '+chanName[channel]+(pending?' needs a reply':', no reply needed');
    return statusPill(chanName[channel],pending,title,`data-open="${lead.id}" data-tab="${channel}"`);
  }).join('');
  return `<tr>
    <td class="select-cell"><input type="checkbox" data-select-lead="${lead.id}" aria-label="Select ${safe(lead.name)}"></td>
    <td>${leadButton(lead,true)}<small class="origin-detail">${safe(lead.origin)}${allAgents?' · '+safe(lead.owner):''}</small>${duplicateOf(lead)?'<small class="attention">Possible duplicate</small>':''}</td>
    <td>${timingPill}${ui.submissionOrder!=='default'&&(stage.id==='active'||stage.dates)?`<small class="subline">Submitted ${dayLabel(lead.submitted)}</small>`:''}</td>
    <td class="lead-activity">${safe(nextAction(lead))}</td>
    <td class="lead-contact"><div class="contact-pair">${contacts}</div></td>
    <td class="row-tools"><div class="row-actions"><button data-open="${lead.id}" title="Preview">Preview</button><button class="readiness ${treatmentState(lead)==='Plan ready'?'ready':''}" data-open="${lead.id}" data-tab="hub" title="${treatmentState(lead)}">Treatment</button><button class="more-btn" data-more="${lead.id}" aria-label="More actions for ${safe(lead.name)}">•••</button></div></td>
  </tr>`;
}
function timingFor(stage){
  const visit=stage.id==='scheduled'&&ui.filter!=='due';
  if(visit)return {key:'appointment',heading:'Visit date',order:'Nearest visit first',visit};
  if(stage.dates)return {key:'due',heading:'Due date',order:'Earliest review first',visit};
  return {key:'submitted',heading:stage.id==='active'?'Time in bucket':'Submitted',order:stage.id==='active'?'Rebooking first, then oldest':'Oldest submission first',visit};
}
function leadResults(stage,leads){
  const timing=timingFor(stage);
  const query=ui.leadQuery.trim().toLowerCase();
  const rows=leads.filter(l=>matchesFilter(l,ui.filter)&&leadMatches(l,query));
  if(ui.submissionOrder!=='default')rows.sort((a,b)=>bySubmission(a,b,ui.submissionOrder));
  else rows.sort((a,b)=>(stage.id==='active'?Number(!!b.rebook)-Number(!!a.rebook):0)||(a[timing.key]||'9999').localeCompare(b[timing.key]||'9999')||a.id-b.id);
  const max=Math.max(0,Math.ceil(rows.length/pageSize)-1);
  ui.listPage=Math.max(0,Math.min(ui.listPage,max));
  const start=ui.listPage*pageSize;
  const firstPage=Math.max(0,Math.min(ui.listPage-2,max-4));
  const pages=Array.from({length:Math.min(max+1,5)},(_,i)=>{
    const page=firstPage+i;
    return `<button class="pager" data-lead-page="${page}" aria-label="Page ${page+1}" ${page===ui.listPage?'aria-current="page"':''}>${page+1}</button>`;
  }).join('');
  const allAgents=ui.role==='admin'&&!ui.agent;
  const empty=query?'No leads match your search':ui.filter==='all'?'No leads in this bucket':'No leads match this filter';
  return `<div id="batch-bar"></div><div class="lead-grid"><table aria-label="${safe(stage.name)}">
    <thead><tr><th class="select-cell"><input type="checkbox" data-select-page aria-label="Select all on this page"></th><th scope="col" class="lead-name">Lead</th><th scope="col" class="lead-time">${timing.heading}</th><th scope="col" class="lead-activity">Next action</th><th scope="col" class="lead-contact">Contact</th><th class="row-tools">Actions</th></tr></thead>
    <tbody>${rows.slice(start,start+pageSize).map(l=>leadRow(l,stage,allAgents,timing.visit)).join('')}</tbody>
  </table>${rows.length?'':`<div class="empty">${ico('Inbox',22)}<strong>${empty}</strong></div>`}</div>
  <footer class="list-foot">
    ${max>0?`<nav class="lead-pages" aria-label="Lead list pages">
      <button class="pager" data-lead-page="${ui.listPage-1}" ${ui.listPage===0?'disabled':''} aria-label="Previous page">${ico('ChevronLeft',15)}</button>
      ${pages}
      <button class="pager" data-lead-page="${ui.listPage+1}" ${ui.listPage===max?'disabled':''} aria-label="Next page">${ico('ChevronRight',15)}</button>
    </nav>`:''}
    <label class="page-size"><select aria-label="Rows per page" id="page-size">${[25,50,75].map(n=>`<option ${n===pageSize?'selected':''}>${n}</option>`).join('')}</select> per page</label><span role="status">${rows.length?`${start+1}&ndash;${Math.min(start+pageSize,rows.length)} of ${rows.length} leads`:'0 leads'}</span>
  </footer>`;
}
function refreshLeadResults(animate=false){
  const stage=buckets.find(b=>b.id===ui.bucket);
  const results=byId('lead-results');
  results.innerHTML=leadResults(stage,workspaceLeads().filter(l=>l.bucket===stage.id));
  syncSelection();
  if(animate)results.querySelector('.lead-grid').classList.add('table-enter');
}
function positionTabIndicator(smooth=false){
  const strip=byId('lead-tabs');
  if(!strip)return;
  const active=strip.querySelector('[aria-selected="true"]');
  const track=active.parentElement;
  const left=active.offsetLeft;
  if(smooth)track.classList.add('is-switching');
  track.style.setProperty('--tab-left',left+'px');
  track.style.setProperty('--tab-width',active.offsetWidth+'px');
  if(left<strip.scrollLeft||left+active.offsetWidth>strip.scrollLeft+strip.clientWidth){
    strip.scrollTo({left:left-(strip.clientWidth-active.offsetWidth)/2,behavior:smooth&&!prefersReducedMotion.matches?'smooth':'instant'});
  }
}
function listPanel(stage,leads){
  const filters=['all',...(stage.id==='active'?['responsive','silent']:stage.dates?['due']:[]),'sms','email'];
  const tabs=filters.map(key=>{
    const label=key==='all'?stage.name:filterTitles[key];
    const n=leads.filter(l=>matchesFilter(l,key)).length;
    const selected=ui.filter===key;
    return `<button class="lead-tab" role="tab" id="lead-tab-${key}" aria-selected="${selected}" aria-controls="lead-panel" tabindex="${selected?0:-1}" data-bucket="${stage.id}" data-filter="${key}">${safe(label)} <span class="tab-count">(${n})</span></button>`;
  }).join('');
  return `<section class="lead-board" aria-label="Lead list">
    <div id="lead-tabs" class="lead-tabs" role="tablist" aria-label="Filter ${safe(stage.name)}">
      <div class="tab-track" role="presentation">${tabs}<span class="tab-indicator" aria-hidden="true"></span></div>
    </div>
    <div id="lead-panel" role="tabpanel" aria-labelledby="lead-tab-${ui.filter}">
      <div class="board-tools">
        <label class="bucket-search">${ico('Search',15)}<input id="bucket-query" type="search" aria-label="Search this bucket" placeholder="Search leads" value="${safe(ui.leadQuery)}" autocomplete="off"></label>
        <span class="sort">${ico('ArrowUpDown',14)}${submissionSortControl('lead-order',ui.submissionOrder,timingFor(stage).order)}</span>
      </div>
      <div id="lead-results">${leadResults(stage,leads)}</div>
    </div>
  </section>`;
}
function activity(){
  const outgoing=communicationRows().filter(m=>m.actor===AGENT&&m.direction==='out'&&!m.automated);
  const values=Array.from({length:7},(_,i)=>outgoing.filter(m=>new Date(m.at).toISOString().slice(0,10)===dayFrom(i-6)).length);const total=values.reduce((a,b)=>a+b,0);const max=Math.max(...values,1);
  return `<section class="activity-card" aria-label="Outreach this week"><div class="activity-head"><span class="panel-icon">${ico('Activity',18)}</span><h2>Weekly outreach</h2></div><div class="activity-values"><strong>${total}</strong><span>agent messages</span></div><div class="bars" aria-label="Daily agent messages">${values.map((v,i)=>`<div class="bar-slot" title="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]}: ${v} messages"><div class="bar-track"><i style="--bar:${100*v/max}%"></i></div><small>${['M','T','W','T','F','S','S'][i]}</small></div>`).join('')}</div></section>`;
}
function callRow(c){const l=leadBy(c.lead);return `<button class="call-row" data-open="${l.id}" data-tab="calendar"><span class="call-symbol">${ico('Video',17)}</span><span><strong>${safe(l.name)}</strong><small>${safe(c.kind)}${ui.role==='admin'?` &middot; ${safe(l.owner||'Unassigned')}`:''}</small></span><time>${clockTime(c.time)}</time></button>`;}
function searchTrigger(){
  return `<button class="search-trigger" data-action="find" aria-label="Search leads" aria-keyshortcuts="/">${ico('Search',15)}<span>Find a lead</span><kbd aria-hidden="true">/</kbd></button>`;
}
function header(title,control='',context=''){
  const tools=control||(ui.page==='workspace'?'':`<time class="view-date" datetime="${DEMO_DAY}">${dayLabel(DEMO_DAY,{month:'short',day:'numeric',year:'numeric'})}</time>`);
  return `<header class="workspace-header">
    <button id="menu-toggle" class="menu-trigger" data-action="menu" aria-label="Open navigation" aria-controls="navigation-drawer" aria-haspopup="dialog">${ico('PanelsTopLeft',18)}</button>
    <div class="page-title"><h1>${safe(title)}</h1>${context?`<p>${safe(context)}</p>`:''}</div>
    <div class="utilities">${tools}${searchTrigger()}</div>
  </header>`;
}
function workspace(){
  const leads=workspaceLeads();
  const stage=buckets.find(b=>b.id===ui.bucket);
  const summary=buckets.map(b=>bucketCard(b,leads.filter(l=>l.bucket===b.id))).join('');
  const count=`${leads.length} assigned ${leads.length===1?'lead':'leads'}`;
  return `${header('Lead workspace',ui.role==='admin'?agentFilter():'',count)}
    <div class="source-bar"><div class="source-switch" aria-label="Work source">${Object.entries(origins).map(([id,label])=>`<button data-source="${id}" aria-pressed="${ui.source===id}">${label}</button>`).join('')}</div>${ui.source==='ortho'?`<select id="list-reason" aria-label="Ortho2 list"><option value="">All assigned lists</option>${listReasons.map(r=>`<option ${ui.reason===r?'selected':''}>${r}</option>`).join('')}</select>`:''}</div>
    <section class="bucket-strip" aria-label="Lead buckets">${summary}</section>
    ${listPanel(stage,leads.filter(l=>l.bucket===stage.id))}`;
}
function dashboard(){return performanceView(true);}
function calendar(){const calls=sortedCalls(ui.calendarDay);
  return `${header('Calendar',ui.role==='admin'?agentFilter():'')}<section class="panel cal-panel"><div class="panel-head"><h2>${dayLabel(ui.calendarDay,{weekday:'long',month:'long',day:'numeric'})}</h2><div class="cal-controls"><button class="pager" data-day="-1" aria-label="Previous day">${ico('ChevronLeft',16)}</button><button class="button" data-day="today">Today</button><button class="pager" data-day="1" aria-label="Next day">${ico('ChevronRight',16)}</button></div></div> ${calendarAvailability()}
${calls.length?calls.map(callRow).join(''):'<div class="empty">'+ico('CalendarCheck',28)+'<strong>No calls scheduled</strong><span>Open a lead to schedule a demo call.</span></div>'}</section>`;
}
function navButton([id,icon,name]){
  const count=id==='unassigned'?incoming().length:0;
  const current=ui.page===id;
  return `<button class="navbtn ${current?'on':''}" data-nav="${id}" ${current?'aria-current="page"':''} title="${safe(name)}" aria-label="${safe(name)}${count?' ('+count+')':''}">${ico(icon,17)}<span class="nav-name">${name}</span>${count?`<span class="nav-total">${count}</span>`:''}</button>`;
}

function render(animateTable=false){
  const admin=ui.role==='admin';
  const items=admin?adminNav:navItems;
  const mainIds=['workspace','dashboard','calendar'];
  byId('nav').innerHTML=mainIds.map(id=>navButton(items.find(item=>item[0]===id))).join('');
  byId('management').innerHTML=items.filter(([id])=>!mainIds.includes(id)).map(navButton).join('');
  const roleLink=byId('role-target');
  const destination=admin?'Agent workspace':'Admin dashboard';
  roleLink.dataset.role=admin?'agent':'admin';
  roleLink.title=destination;
  roleLink.setAttribute('aria-label',destination);
  roleLink.innerHTML=ico(admin?'UserRound':'ShieldCheck',17)+`<span class="nav-name">${destination}</span>`;
  byId('profile-name').textContent=admin?'Administrator':AGENT;
  byId('profile-initials').innerHTML=admin?'AD':'<img src="assets/demo-agent.jpg" alt="" width="30" height="30">';
  byId('workspace-role').textContent=admin?'CRM admin':'CRM agent';
  document.body.classList.toggle('workspace-view',ui.page==='workspace');
  const pages={workspace,dashboard:admin?adminDashboard:dashboard,calendar,unassigned:unassignedQueue,reports:reportsPage,activity:activityLog,templates:templatesPage};
  const enteringWorkspace=ui.page==='workspace'&&!byId('lead-results');
  tabSizeObserver.disconnect();
  byId('content').innerHTML=pages[ui.page]();
  const queueAll=document.querySelector('[data-queue-all]');
  if(queueAll){
    const cases=document.querySelectorAll('[data-queue-id]');
    const selected=document.querySelectorAll('[data-queue-id]:checked').length;
    queueAll.checked=selected>0&&selected===cases.length;
    queueAll.indeterminate=selected>0&&!queueAll.checked;
  }
  const tabs=byId('lead-tabs');
  if(tabs){
    syncSelection();positionTabIndicator();
    tabSizeObserver.observe(tabs);
    tabs.querySelectorAll('[role="tab"]').forEach(tab=>tabSizeObserver.observe(tab));
    if(animateTable||enteringWorkspace)byId('lead-results').querySelector('.lead-grid').classList.add('table-enter');
  }
  document.title=items.find(a=>a[0]===ui.page)[2]+' | Diamond Braces';
}

function setMenu(open){
  const drawer=byId('navigation-drawer');
  if(open && !drawer.open && compactScreen.matches){
    drawer.append(byId('sidebar'));
    drawer.showModal();
    updateRailToggle();
    byId('rail-toggle').focus();
  }else if(!open && drawer.open){
    drawer.close();
  }
}

function updateRailToggle(){
  const toggle=byId('rail-toggle');
  const mobile=byId('navigation-drawer').open;
  const collapsed=document.body.classList.contains('rail-collapsed');
  const label=mobile?'Close navigation':collapsed?'Expand sidebar':'Collapse sidebar';
  toggle.setAttribute('aria-label',label);
  toggle.title=label;
  toggle.setAttribute('aria-expanded',String(mobile||!collapsed));
  toggle.innerHTML=ico(mobile?'X':collapsed?'ChevronRight':'ChevronLeft',15);
}

let searchPage=0;
function showSearch(){
  if(document.body.classList.contains('portal-view'))return;searchPage=0;
  const f=byId('finder');f.setAttribute('aria-label','Find a lead');f.innerHTML=`<div class="find-top">${ico('Search',21)}<input id="query" placeholder="Name, DOB, phone, email or chart" aria-label="Name, DOB, phone, email or chart" autocomplete="off"><button class="icon-btn" data-action="close-find" aria-label="Close search">${ico('X',18)}</button></div><div id="results"></div>`;
  f.showModal();searchResults('');byId('query').focus();
}
function searchResults(q){
  const found=data.leads.filter(canView).filter(l=>leadMatches(l,q));
  const max=Math.max(0,Math.ceil(found.length/pageSize)-1);searchPage=Math.min(max,Math.max(0,searchPage));const start=searchPage*pageSize;
  const pager=max?`<div class="list-foot"><span>${start+1}–${Math.min(start+pageSize,found.length)} of ${found.length}</span><div><button class="pager" data-search-step="-1" ${!start?'disabled':''} aria-label="Previous results">‹</button><button class="pager" data-search-step="1" ${searchPage===max?'disabled':''} aria-label="Next results">›</button></div></div>`:'';
  byId('results').innerHTML=`<div class="result-count">${found.length} matching leads</div>`+found.slice(start,start+pageSize).map(l=>`<button class="result" data-open="${l.id}">${avatar(l)}<span><b>${safe(l.name)}</b><small>${safe(l.chart||l.origin)}</small></span><em>${l.owner?bucketName(l.bucket):'Unassigned'}</em></button>`).join('')+pager;
}
document.addEventListener('input',e=>{
  if(e.target.id==='query'){searchPage=0;searchResults(e.target.value);}
  if(e.target.id==='bucket-query'){
    selectedLeads.clear();ui.leadQuery=e.target.value;
    ui.listPage=0;
    refreshLeadResults();
  }
});
document.addEventListener('keydown',e=>{
  const tab=e.target.closest('.lead-tab');
  if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')];
  const index=tabs.indexOf(tab);
  const step=e.key==='ArrowLeft'?-1:1;
  const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+step+tabs.length)%tabs.length;
  tabs[next].click();
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!document.querySelector('dialog[open]')&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){e.preventDefault();showSearch();}});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.searchStep){searchPage+=Number(b.dataset.searchStep);searchResults(byId('query').value);return;}
  if(b.dataset.nav){go(b.dataset.nav);return;}
  if(b.dataset.bucket){
    applyFilter(b.dataset.bucket,b.dataset.filter||'all');
    const target=b.classList.contains('lead-tab')?'.lead-tab[aria-selected="true"]':'.bucket-metric.selected .metric-select';
    byId('content').querySelector(target)?.focus({preventScroll:true});
    return;
  }
  if(b.hasAttribute('data-lead-page')){
    const page=Number(b.dataset.leadPage);
    if(ui.listPage===page)return;
    selectedLeads.clear();ui.listPage=page;
    refreshLeadResults(true);
    document.querySelector('.lead-pages [aria-current="page"]')?.focus({preventScroll:true});
    return;
  }
  if(b.dataset.day){ui.calendarDay=b.dataset.day==='today'?DEMO_DAY:dayFrom(Number(b.dataset.day),ui.calendarDay);render();return;}
  if(b.dataset.open){if(byId('finder').open)byId('finder').close();openRecord(b.dataset.open,b.dataset.tab||'overview');return;}
  switch(b.dataset.action){
    case 'menu':setMenu(true);break;
    case 'rail':
      if(byId('navigation-drawer').open)setMenu(false);
      else {document.body.classList.toggle('rail-collapsed');updateRailToggle();}
      break;
    case 'find':showSearch();break;
    case 'close-find':byId('finder').close();break;
    case 'reset':setMenu(false);byId('confirm-reset').showModal();break;
    case 'cancel-reset':byId('confirm-reset').close();break;
    case 'confirm-reset':data=prepareWorkspace(sampleData());ui.source='crm';ui.reason='';ui.agent='';ui.period=7;ui.auditPage=0;ui.auditChannel='all';persist();byId('confirm-reset').close();ui.calendarDay=DEMO_DAY;ui.bucket='active';ui.filter='all';ui.leadQuery='';ui.listPage=0;go(ui.role==='admin'?'dashboard':'workspace');toast('Demo restored');break;
  }
});
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
byId('navigation-drawer').addEventListener('close',()=>{
  byId('rail-slot').append(byId('sidebar'));
  updateRailToggle();
  if(compactScreen.matches && !document.querySelector('dialog[open]'))byId('menu-toggle')?.focus();
});
compactScreen.addEventListener('change',()=>{setMenu(false);updateRailToggle();});
byId('reset-icon').innerHTML=ico('RefreshCw',15);
updateRailToggle();
