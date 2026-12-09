'use strict';

const task=byId('task-dialog');
const moreActions=[['status','Change status'],['admin','Contact admin'],['doctor','Contact doctor'],['invite','Schedule a meeting']];
const actionNames={...Object.fromEntries(moreActions),sms:'Send SMS',email:'Send email',assign:'Assign leads',duplicate:'Review duplicate',import:'Import Ortho2 list',missed:'Missed visit',correct:'Review contact details',remove:'Remove lead'};
let taskCases=[];
let assignmentOwners=new Map();
function taskView(title,body){
  task.innerHTML=`<div class="task-head"><h2 id="task-title">${safe(title)}</h2><button class="icon-btn" data-dismiss aria-label="Close dialog">${ico('X',16)}</button></div>${body}`;
  if(!task.open)task.showModal();
}
function buttonRow(label){return `<div class="dialog-actions"><button type="button" class="button" data-dismiss>Cancel</button><button class="button primary" type="submit">${safe(label)}</button></div>`;}
function allowedIds(ids){return [...new Set(ids.map(Number))].filter(id=>canView(leadBy(id)));}
function checkedIds(){return [...document.querySelectorAll('[data-select-lead]')].map(e=>Number(e.dataset.selectLead));}
function syncSelection(){
  const bar=byId('batch-bar');if(!bar)return;
  const ids=checkedIds();
  for(const id of selectedLeads)if(!ids.includes(id))selectedLeads.delete(id);
  for(const c of document.querySelectorAll('[data-select-lead]'))c.checked=selectedLeads.has(Number(c.dataset.selectLead));
  const all=document.querySelector('[data-select-page]');all.checked=ids.length>0&&ids.every(id=>selectedLeads.has(id));all.indeterminate=!!selectedLeads.size&&!all.checked;
  bar.innerHTML=selectedLeads.size?`<div class="batch-tools"><b>${selectedLeads.size} selected</b>${[['email','Send email'],['sms','Send SMS'],['status','Change status'],['invite','Calendar invite']].map(([k,n])=>`<button class="button slim" data-bulk="${k}">${n}</button>`).join('')}<button class="small-link" data-clear-selection>Clear selection</button></div>`:'';
}
function templateOptions(kind,language){
  return '<option value="">Choose template</option>'+data.templates.filter(t=>t.kind===kind&&t.lang===language).map(t=>`<option value="${safe(t.id)}">${safe(t.name)}</option>`).join('');
}
function senderFor(l){return l.owner||actingUser();}
function personalize(text,l,link=''){
  return String(text||'').replace(/\{(first|agent|link)\}/g,(_,key)=>({first:l.name.split(' ')[0],agent:senderFor(l),link})[key]);
}
function saveMessage(l,ch,body,subject='',invite=''){
  if(waiting(l,ch))track(l,'cleared','Answered '+chanName[ch]);
  l[ch].push({direction:'out',at:NOW,body,subject:subject||'',actor:actingUser(),owner:l.owner,invite});
  l.lastContact=NOW;
}
function collectCases(ids){return allowedIds(ids).map(leadBy);}
function openWork(kind,ids=[]){
  const cases=collectCases(ids);taskCases=cases.map(l=>l.id);
  if(['assign','import','duplicate','correct','remove'].includes(kind)&&ui.role!=='admin')return;
  if(kind!=='import'&&!cases.length)return;
  const l=cases[0], first=l?.name||'', single=cases.length===1;
  const context=kind==='import'?'':`<p class="dialog-context">${single?safe(first):cases.length+' selected leads'}</p>`;
  let fields='',commit='Save';
  if(kind==='more'){
    taskView(first,`<div class="action-menu">${moreActions.map(([id,n])=>`<button data-work="${id}" data-ids="${l.id}">${n}${ico('ChevronRight',14)}</button>`).join('')}</div>`);return;
  }
  if(kind==='missed'){
    fields='<label>Missed appointment<select name="visit"><option>Missed consultation</option><option>Missed bonding / start</option></select></label>';commit='Return to Active Leads';
  }else if(kind==='correct'){
    fields=`<label>Phone<input name="phone" type="tel" value="${safe(l.phone)}"></label><label>Email<input type="email" name="email" value="${safe(l.emailAddress)}"></label><button type="button" class="small-link attention" data-work="remove" data-ids="${l.id}">Remove lead from workspace</button>`;
  }else if(kind==='remove'){
    fields='<p>Remove this lead from the demo workspace and active queues?</p>';commit='Confirm removal';
  }else if(kind==='status'){
    fields=`<label>Stage<select required name="stage"><option value="">Select a stage</option>${buckets.map(b=>`<option value="${b.id}">${b.name}</option>`).join('')}</select></label><div id="stage-fields"></div>`;
  }else if(['sms','email','invite'].includes(kind)){
    if(kind==='invite'&&cases.some(l=>!l.owner)){taskView('Schedule a meeting','<p>Assign the lead to an agent to use their booking link.</p>');return;}
    const invitation=kind==='invite';
    const body=invitation?data.templates.find(t=>t.kind==='invite'&&t.lang==='en')?.body||'Hi {first}, book with {agent}: {link}':'';
    fields=`${templateFields(kind)}${kind==='sms'?'':`<label>Subject<input name="subject" value="${invitation?'Video meeting with Diamond Braces':''}"></label>`}<label>Message<textarea required name="body" rows="5">${safe(body)}</textarea></label>
      <small class="quiet">Each patient receives an individual demo message. Use {first} for the patient and {agent} for the sender.${invitation?' The booking link is unique to the invitation.':''}</small>`;
    commit=invitation?'Send invitation':'Send '+chanName[kind];
  }else if(kind==='admin'||kind==='doctor'){
    if(kind==='doctor'&&treatmentState(l)!=='Request plan'){
      taskView('Contact doctor',`<p>${safe(treatmentState(l))}</p>${l.planRequested&& !l.plan?`<button class="button" data-review-request="${safe(data.requests.find(r=>r.lead===l.id&&r.type==='doctor'&&!r.closed)?.id)}">Open demo doctor request</button>`:''}`);return;
    }
    fields=`<label>To<input readonly value="${kind==='doctor'?'Treating doctor':'CRM admin'}"></label><label>Subject<input name="subject" required value="${kind==='doctor'?'Treatment plan requested':'Case escalation'}"></label><label>Message<textarea name="body" rows="4" required>${kind==='doctor'?'Please review the submitted photos and provide a treatment plan.':''}</textarea></label><small class="quiet">Includes the patient record link and sender’s name. Demo email only.</small>`;commit='Send request';
  }else if(kind==='assign'){
    assignmentOwners=new Map(cases.map(l=>[l.id,l.owner]));
    const denials=cases.some(l=>!l.owner&&l.origin==='Insurance denial'&&!l.bucket);
    fields=`<label>Assign to<select name="owner" required><option value="">Choose an agent</option>${roster.map(a=>`<option value="${safe(a)}">${safe(a)} · ${agentLoad(a).open} open</option>`).join('')}</select></label>
    ${denials?`<label>Stage for insurance denials<select required name="denialStage"><option value="">Choose after review</option>${buckets.filter(b=>openStages.includes(b.id)).map(b=>`<option value="${b.id}">${b.name}</option>`).join('')}</select></label><div id="denial-fields"></div>`:''}<label>Assignment comment<textarea name="comment" rows="3"></textarea></label>`;commit='Assign';
  }else if(kind==='import'){
    fields=`<label>Ortho2 sample list<select name="reason">${listReasons.map(r=>`<option>${r}</option>`).join('')}</select></label><p>Load sample patients into Unassigned for review and distribution.</p>`;commit='Import sample list';
  }else if(kind==='duplicate'){
    const other=duplicateOf(l);if(!other)return;
    const keep=l.owner?l:other.owner?other:l;
    fields=`<input type="hidden" name="keep" value="${keep.id}"><input type="hidden" name="drop" value="${keep.id===l.id?other.id:l.id}"><p>Matching name and DOB. Confirm these submissions belong to one patient.</p>${[l,other].map(x=>`<div class="detail-block"><strong>${safe(x.name)}</strong> · ${safe(x.dob)}<div class="facts">${field('Phone',x.phone)}${field('Email',x.emailAddress)}${field('Submitted',x.submitted)}${field('Owner',x.owner||'Unassigned')}</div></div>`).join('')}`;commit='Merge confirmed duplicate';
  }else return;
  taskView(actionNames[kind],`${context}<form data-task="${kind}" data-ids="${taskCases.join(',')}">${fields}${buttonRow(commit)}</form>`);
}
function mergeRecords(keep,drop){
  const latest=[keep,drop].sort((a,b)=>b.submitted.localeCompare(a.submitted)||b.id-a.id)[0];
  for(const key of ['phone','emailAddress','address'])if(latest[key])keep[key]=latest[key];
  for(const key of ['sms','email','notes'])keep[key]=[...keep[key],...drop[key]].sort((a,b)=>a.at-b.at);
  keep.documents.push(...drop.documents);keep.plan ||= drop.plan;keep.planRequested ||= drop.planRequested;
  keep.historySources=[...new Set([...(keep.historySources||[]),originLabel(keep),originLabel(drop),...(drop.historySources||[])])];
  keep.intake={...drop.intake,...keep.intake};keep.chart ||= drop.chart;
  for(const collection of [data.calls,data.events,data.requests,data.invites])for(const item of collection)if(item.lead===drop.id)item.lead=keep.id;
  drop.mergedInto=keep.id;manager.queue.delete(drop.id);track(keep,'merge','Merged a confirmed repeat submission');
}
function importSample(reason){
  if(data.imported.includes(reason))return 'This sample list was already imported';
  const start=Math.max(...data.leads.map(l=>l.id))+1, index=listReasons.indexOf(reason);
  const names=[['Alex Rivers','Ellis Quinn'],['Cam Avery','Harley Jones'],['Rory Davis','Devin Ross'],['Sam Lane','Rey Miller']][index];
  names.forEach((name,i)=>{
    const id=start+i,bucket=reason==='Insurance denial'?'':reason==='Follow-up'?'followup':'active';
    const l={id,name,owner:null,chart:'O2-'+id,dob:'1998-05-'+(10+index*2+i),phone:'(212) 555-01'+(10+index*2+i),emailAddress:'sample.'+id+'@example.com',address:'Brooklyn, NY',bucket,source:'ortho',origin:reason,submitted:DEMO_DAY,entered:DEMO_DAY,rebook:bucket==='active'?reason:'',due:bucket==='followup'?DEMO_DAY:'',appointment:'',sms:[],email:[],notes:[],documents:[],plan:'',planRequested:false,lastContact:null};
    if(bucket==='active'){
      l.sms.push({direction:'out',automated:true,actor:'Automated outreach',owner:null,at:clockAgo(2),body:'Hi '+name.split(' ')[0]+', would you like help rebooking your '+(index===0?'consultation':'bonding appointment')+'?'});
      if(i===0)l.sms.push({direction:'in',at:clockAgo(1),body:'Yes, what dates are available?'});
      l.lastContact=l.sms.at(-1).at;
    }
    data.leads.push(l);track(l,'import','Imported '+reason);
  });data.imported.push(reason);return names.length+' cases imported';
}
function submitTask(form){
  const kind=form.dataset.task,f=new FormData(form),cases=collectCases(taskCases);
  if(['assign','import','duplicate','correct','remove'].includes(kind)&&ui.role!=='admin')return;
  let message='Saved';const body=String(f.get('body')||'').trim();
  if(kind==='correct'){
    const l=cases[0];if(!l)return;l.phone=String(f.get('phone')).trim();l.emailAddress=String(f.get('email')).trim();track(l,'correction','Updated contact details');message='Contact details saved';
  }else if(kind==='remove'){
    const l=cases[0];if(!l)return;track(l,'removed','Removed from workspace');l.removed=true;manager.queue.delete(l.id);message='Lead removed';
  }else if(kind==='missed'){
    const l=cases[0];if(l?.bucket!=='scheduled')return;persistStage(l,'active','');l.rebook=f.get('visit');message='Returned to Active Leads for rebooking';
  }else if(kind==='status'){
    const stage=f.get('stage'),date=f.get('date');
    if(!buckets.some(b=>b.id===stage)||!cases.length)return;
    if(['scheduled','followup','sfa'].includes(stage)&&!date)return;
    if(stage==='started'&&!f.has('verified'))return;
    cases.forEach(l=>{if(l.bucket!==stage||stage==='scheduled')persistStage(l,stage,date);});message='Status updated';
  }else if(['email','sms','invite'].includes(kind)){
    if(!body)return;
    let count=0;
    for(const l of cases){
      const channel=kind==='invite'?'email':kind;
      if(channel==='email'?!l.emailAddress:!l.phone)continue;
      let token='',link='';
      if(kind==='invite'){
        if(!l.owner)continue;
        token=encodeURIComponent(l.owner.toLowerCase().replaceAll(' ','-'))+'-'+crypto.randomUUID();
        link=demoLink('book',token);
        data.invites.push({id:token,owner:l.owner,lead:l.id,booked:false});
      }
      const content=personalize(body,l,link)+(link&&!body.includes('{link}')?'\n'+link:'');
      saveMessage(l,channel,content,personalize(f.get('subject'),l),token);count++;
    }
    message=count+' individual demo '+(count===1?'message':'messages')+' saved';
  }else if(kind==='admin'||kind==='doctor'){
    const l=cases[0];if(!l||!body)return;
    if(kind==='doctor'&&treatmentState(l)!=='Request plan')return;
    const id=crypto.randomUUID();
    data.requests.push({id,type:kind,lead:l.id,actor:actingUser(),subject:f.get('subject'),body,closed:false,link:demoLink(kind==='doctor'?'doctor':'case',kind==='doctor'?id:l.id)});
    if(kind==='doctor')l.planRequested=true;
    track(l,kind,'Demo email to '+(kind==='doctor'?'treating doctor':'admin')+' from '+actingUser()+' at Diamond Braces');message='Demo request sent';
  }else if(kind==='assign'){
    const owner=f.get('owner');if(!roster.includes(owner))return;
    if(cases.length!==taskCases.length||cases.some(l=>assignmentOwners.get(l.id)!==l.owner)){
      task.close();render();toast('Ownership changed. Review the current assignments.');return;
    }
    for(const l of cases){if(l.owner===owner)continue;const previous=l.owner;l.owner=owner;
      if(!l.bucket)persistStage(l,f.get('denialStage'),f.get('date')||'');
      track(l,'assigned',previous?'Reassigned from '+previous+' to '+owner:'Assigned to '+owner);
      if(String(f.get('comment')).trim())l.notes.push({actor:ADMIN,at:NOW,body:String(f.get('comment')).trim()});
      manager.queue.delete(l.id);}
    message='Assigned to '+owner;
  }else if(kind==='import'){message=importSample(f.get('reason'));}
  else if(kind==='duplicate'){const keep=leadBy(f.get('keep')),drop=leadBy(f.get('drop'));if(!keep||!drop||keep.id===drop.id||drop.mergedInto||duplicateKey(keep)!==duplicateKey(drop))return;mergeRecords(keep,drop);message='Submissions merged';}
  else return;
  task.close();selectedLeads.clear();updateViews(message);
}
function stageFields(stage){
  if(['scheduled','followup','sfa'].includes(stage))return `<label>${stage==='scheduled'?'Appointment date':'Next review date'}<input name="date" type="date" required></label>`;
  if(stage==='started')return '<label class="check-label"><input required type="checkbox" name="verified">Treatment start has been verified</label>';
  return '';
}
function templateEditor(id){
  if(ui.role!=='admin')return;
  const t=data.templates.find(t=>t.id===id)||{id:'',name:'',body:'',kind:'sms',lang:'en'};
  taskView(t.id?'Edit template':'Add template',`<form id="template-editor" data-id="${safe(t.id)}"><label>Name<input name="name" required value="${safe(t.name)}"></label><div class="template-fields"><label>Channel<select name="kind">${['sms','email','invite'].map(k=>`<option value="${k}" ${k===t.kind?'selected':''}>${k==='invite'?'Calendar invite':chanName[k]}</option>`).join('')}</select></label><label>Language<select name="lang"><option value="en">English</option><option value="es" ${t.lang==='es'?'selected':''}>Español</option></select></label></div><label>Message<textarea name="body" rows="5" required>${safe(t.body)}</textarea></label>${t.id?`<button type="button" class="small-link attention" data-remove-template="${safe(t.id)}">Remove template</button>`:''}${buttonRow('Save template')}</form>`);
}
function metricDetails(owner,key){
  if(!metricNames[key]||ui.role!=='admin'&&owner!==AGENT)return;
  const stats=teamStats(),rows=owner?[stats.get(owner)]:[...stats.values()];const ids=[...new Set(rows.flatMap(v=>v[key]))];
  taskView(metricNames[key],`<p>${safe(owner||'All agents')} · ${ids.length} cases</p><div class="case-results">${ids.map(leadBy).filter(canView).map(l=>`<button class="result" data-drill="${l.id}"><span><b>${safe(l.name)}</b><small>${safe(l.origin)} · ${safe(nextAction(l))}</small></span><em>${safe(bucketName(l.bucket))}</em></button>`).join('')}</div>`);
}
function defaultHours(owner){return data.availability[owner]||{from:'09:00',to:'17:00'};}
function calendarAvailability(){const owner=ui.role==='admin'?ui.agent:AGENT;if(!owner)return '';
  const a=defaultHours(owner);return `<div class="availability"><strong>Booking availability</strong><span>${safe(a.from)}–${safe(a.to)} daily</span>${ui.role==='agent'?'<button class="small-link" data-hours>Edit availability</button>':''}</div>`;}
function openHours(){const a=defaultHours(AGENT);taskView('Booking availability',`<form id="hours-form"><div class="form-pair"><label>Available from<input type="time" required name="from" value="${a.from}"></label><label>Available until<input type="time" required name="to" value="${a.to}"></label></div>${buttonRow('Save availability')}</form>`);}
function openDoctor(id){
  const r=data.requests.find(r=>r.id===id&&r.type==='doctor');if(!r)return;
  const l=leadBy(r.lead);
  taskView('Doctor plan request',`<p>${safe(l.name)} · ${safe(l.chart)}</p><p>${safe(r.subject)} · ${safe(r.actor)} at Diamond Braces</p><p>${safe(r.body)}</p><div class="file-list">${l.documents.filter(d=>d.type==='photo').map(d=>d.sample?`<a class="photo-link" href="${sampleDocumentLink(d)}" target="_blank" rel="noopener"><img src="${sampleDocumentLink(d)}" alt="Submitted sample photo"></a>`:`<button class="small-link" data-doctor-file="${l.documents.indexOf(d)}" data-request-id="${r.id}">${safe(d.name)}</button>`).join(' ')}</div>${r.closed?`<p>${safe(l.plan)}</p>`:`<form id="plan-form" data-request="${r.id}"><label>Doctor’s plan<textarea name="plan" required rows="4"></textarea></label>${buttonRow('Submit plan')}</form>`}`);
}


function availableTimes(owner,day){
  if(!day||day<DEMO_DAY)return [];
  const {from,to}=defaultHours(owner);
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const booked=new Set(data.calls.filter(c=>c.owner===owner&&c.day===day).map(c=>c.time));
  const times=[];
  for(let t=minutes(from);t+30<=minutes(to);t+=30){
    const slot=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
    if(!booked.has(slot)&&(day!==DEMO_DAY||slot>'09:30'))times.push(slot);
  }
  return times;
}
function bookPage(invite){
  const l=leadBy(invite.lead),day=byId('booking-day')?.value||dayFrom(1),slots=availableTimes(invite.owner,day);
  byId('content').innerHTML=`<section class="booking-card"><img src="assets/favicon.jpg" alt="" width="32" height="32"><h1>Book a video meeting</h1><p>${safe(l.name.split(' ')[0])} · ${safe(invite.owner)} at Diamond Braces</p>${invite.booked?`<p>Booked for ${dayLabel(invite.day)} at ${clockTime(invite.time)}.</p>`:`<form id="booking-form" data-invite="${safe(invite.id)}"><label>Date<input type="date" id="booking-day" required name="day" min="${DEMO_DAY}" value="${safe(day)}"></label><label>Available time<select required name="time">${slots.map(t=>`<option value="${t}">${clockTime(t)}</option>`).join('')}</select></label><button class="button primary" ${slots.length?'':'disabled'}>Book meeting</button></form>`}</section>`;
}
function portal(){
  const [mode,id]=location.hash.slice(1).split('/');if(!['book','doctor','case'].includes(mode))return false;
  if(mode==='case'){ui.role='admin';ui.page='dashboard';render();if(canView(leadBy(id)))openRecord(id);return true;}
  document.body.classList.add('portal-view');byId('rail-slot').hidden=true;
  const invite=mode==='book'&&data.invites.find(i=>i.id===id);
  if(invite)bookPage(invite);
  else if(mode==='doctor'&&data.requests.some(r=>r.type==='doctor'&&r.id===id)){byId('content').innerHTML='<h1>Doctor plan request</h1>';openDoctor(id);}
  else byId('content').innerHTML='<section class="booking-card"><h1>Demo link unavailable</h1><p>Open the invitation in the browser where this sample was created.</p></section>';
  return true;
}
async function fileStore(mode,action){
  const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('diamond-workspace-files',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  try{return await new Promise((resolve,reject)=>{const tx=db.transaction('files',mode),req=action(tx.objectStore('files'));tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error);});}finally{db.close();}
}
async function downloadFile(l,index){const d=l.documents[index];if(!d||d.sample)return;
  try{const blob=await fileStore('readonly',store=>store.get(d.id));if(!blob)throw Error();const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=d.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch{toast('File unavailable in this browser');}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-dismiss')){task.close();return;}
  if(b.dataset.source){ui.source=b.dataset.source;ui.reason='';ui.leadQuery='';ui.filter='all';ui.listPage=0;selectedLeads.clear();render(true);}
  if(b.dataset.more)openWork('more',[b.dataset.more]);
  if(b.dataset.work)openWork(b.dataset.work,(b.dataset.ids||'').split(',').filter(Boolean));
  if(b.dataset.bulk)openWork(b.dataset.bulk,[...selectedLeads]);
  if(b.hasAttribute('data-clear-selection')){selectedLeads.clear();syncSelection();}
  if(b.dataset.role&&b.dataset.role!==ui.role){
    ui.role=b.dataset.role;ui.agent='';ui.source='crm';ui.reason='';ui.bucket='active';ui.filter='all';ui.leadQuery='';ui.listPage=0;ui.auditPage=0;manager.page=0;manager.query='';manager.source='';manager.queue.clear();go(ui.role==='admin'?'dashboard':'workspace');
  }
  if(b.dataset.stat)metricDetails(b.dataset.owner,b.dataset.stat);
  if(b.dataset.drill){task.close();openRecord(b.dataset.drill);}
  if(b.hasAttribute('data-hours')&&ui.role==='agent')openHours();
  if(b.dataset.reviewRequest)openDoctor(b.dataset.reviewRequest);
  if(b.dataset.doctorFile!==undefined){const r=data.requests.find(r=>r.id===b.dataset.requestId);if(r)downloadFile(leadBy(r.lead),Number(b.dataset.doctorFile));}
  if(b.dataset.file!==undefined&&recordDialog.open&&canView(leadBy(ui.record)))downloadFile(leadBy(ui.record),Number(b.dataset.file));
  if(ui.role!=='admin')return;
  if(b.dataset.assign)openWork('assign',[b.dataset.assign]);
  if(b.hasAttribute('data-assign-selected'))openWork('assign',[...manager.queue]);
  if(b.dataset.editTemplate)templateEditor(b.dataset.editTemplate);
  if(b.dataset.removeTemplate){data.templates=data.templates.filter(t=>t.id!==b.dataset.removeTemplate);task.close();updateViews('Template removed');}
  if(b.dataset.resolve){const r=data.requests.find(r=>r.id===b.dataset.resolve);if(r){r.closed=true;updateViews('Request resolved');}}
  if(b.dataset.team){ui.agent=b.dataset.team;ui.reason='';ui.leadQuery='';ui.listPage=0;ui.bucket='active';ui.filter='all';ui.source=scopeLeads().some(l=>l.source==='crm')?'crm':'ortho';go('workspace');}
  if(b.dataset.sort){manager.desc=manager.sort===b.dataset.sort?!manager.desc:b.dataset.sort!=='name';manager.sort=b.dataset.sort;manager.page=0;byId('team-table').innerHTML=teamTable(ui.page==='reports');}
  if(b.dataset.teamStep){manager.page+=Number(b.dataset.teamStep);byId('team-table').innerHTML=teamTable(ui.page==='reports');}
  if(b.dataset.auditStep){ui.auditPage+=Number(b.dataset.auditStep);render();}
});
document.addEventListener('input',e=>{if(e.target.id==='team-search'&&ui.role==='admin'){manager.query=e.target.value;manager.page=0;byId('team-table').innerHTML=teamTable(ui.page==='reports');}});
document.addEventListener('change',async e=>{
  const el=e.target,form=el.form;
  if(el.name==='language'&&form?.elements.template){
    const select=form.elements.template;select.innerHTML=templateOptions(select.dataset.kind,el.value);
    if(select.options.length>1){select.selectedIndex=1;select.dispatchEvent(new Event('change',{bubbles:true}));}
  }
  if(el.name==='template'&&form){const t=data.templates.find(t=>t.id===el.value);if(t){
    const l=form.id==='reply-form'?leadBy(ui.record):null;
    form.elements.body.value=l?personalize(t.body,l):t.body;
    if(form.elements.subject)form.elements.subject.value=t.name;
  }}
  if(el.name==='denialStage'&&byId('denial-fields'))byId('denial-fields').innerHTML=stageFields(el.value);
  if(el.name==='stage'&&byId('stage-fields'))byId('stage-fields').innerHTML=stageFields(el.value);
  if(el.id==='list-reason'){ui.reason=el.value;ui.listPage=0;ui.leadQuery='';selectedLeads.clear();render();}
  if(el.id==='page-size'){pageSize=Number(el.value);ui.listPage=0;selectedLeads.clear();refreshLeadResults();}
  if(el.hasAttribute('data-select-page')){selectedLeads.clear();if(el.checked)checkedIds().forEach(id=>selectedLeads.add(id));syncSelection();}
  if(el.dataset.selectLead){const id=Number(el.dataset.selectLead);if(el.checked)selectedLeads.add(id);else selectedLeads.delete(id);syncSelection();}
  if(el.id==='manager-period'||el.id==='performance-origin'||el.id.startsWith('range-')){
    if(el.id==='manager-period')manager.period=el.value;
    if(el.id==='performance-origin')manager.source=el.value;
    if(el.id.startsWith('range-')){if(!el.reportValidity()||!el.value)return;manager[el.id==='range-start'?'start':'end']=el.value;}
    manager.page=0;render();
  }
  if(el.id==='agent-scope'&&ui.role==='admin'){ui.agent=el.value;ui.auditPage=0;ui.listPage=0;render();}
  if(el.id==='booking-day'){const invite=data.invites.find(i=>i.id===form.dataset.invite);if(invite)bookPage(invite);}
  if(ui.role==='admin'&&(el.hasAttribute('data-queue-all')||el.dataset.queueId)){
    if(el.hasAttribute('data-queue-all')){manager.queue.clear();if(el.checked)incoming().forEach(l=>manager.queue.add(l.id));}
    else if(el.checked)manager.queue.add(Number(el.dataset.queueId));else manager.queue.delete(Number(el.dataset.queueId));
    render();const c=document.querySelector('[data-queue-all]');if(c){c.checked=incoming().length>0&&manager.queue.size===incoming().length;c.indeterminate=!!manager.queue.size&&!c.checked;}
  }
  if(el.dataset.upload && recordDialog.open){
    const l=leadBy(ui.record);if(!canView(l))return;
    try{for(const file of el.files){if(el.dataset.upload==='photo'&&!file.type.startsWith('image/'))continue;
      const id=crypto.randomUUID();await fileStore('readwrite',store=>store.put(file,id));l.documents.push({id,name:file.name,type:el.dataset.upload});}
      updateViews(treatmentState(l)==='Request plan'?'Photos received · request the doctor’s plan':'Documents saved');
    }catch{updateViews('The browser could not store all selected files');}
  }
});
document.addEventListener('submit',e=>{
  const form=e.target,f=new FormData(form);
  if(form.dataset.task){
    e.preventDefault();
    if(form.dataset.task==='assign' && navigator.locks){
      navigator.locks.request('diamond-demo-assign',()=>{
        const latest=loadData();if(latest.reviewVersion===1)data=latest;
        submitTask(form);
      });
    }else submitTask(form);
  }
  if(form.id==='hours-form'&&ui.role==='agent'){
    e.preventDefault();if(f.get('from')>=f.get('to')){toast('End time must follow start time');return;}
    data.availability[AGENT]={from:f.get('from'),to:f.get('to')};task.close();updateViews('Availability saved');
  }
  if(form.id==='template-editor'&&ui.role==='admin'){
    e.preventDefault();const id=form.dataset.id||crypto.randomUUID();
    const entry={id,...Object.fromEntries(f)};const previous=data.templates.find(t=>t.id===id);
    if(previous)Object.assign(previous,entry);else data.templates.push(entry);
    task.close();updateViews('Template saved');
  }
  if(form.id==='plan-form'){
    e.preventDefault();const r=data.requests.find(r=>r.id===form.dataset.request&&r.type==='doctor'&&!r.closed);
    if(!r||!String(f.get('plan')).trim())return;
    const l=leadBy(r.lead);l.plan=String(f.get('plan')).trim();l.planRequested=false;r.closed=true;
    data.events.push({lead:l.id,at:NOW,kind:'plan',actor:'Treating doctor',owner:l.owner,detail:'Submitted treatment plan'});task.close();
    if(document.body.classList.contains('portal-view')){persist();byId('content').innerHTML='<section class="booking-card"><h1>Plan submitted</h1></section>';}
    else updateViews('Doctor’s plan received');
  }
  if(form.id==='booking-form'){
    e.preventDefault();
    const book=()=>{
      const latest=loadData();if(latest.reviewVersion===1)data=latest;
      const invite=data.invites.find(i=>i.id===form.dataset.invite);
      if(!invite)return;
      if(invite.booked){bookPage(invite);return;}
      if(!availableTimes(invite.owner,f.get('day')).includes(f.get('time'))){
        bookPage(invite);toast('That time is no longer available. Choose another time.');return;
      }
      Object.assign(invite,{booked:true,day:f.get('day'),time:f.get('time')});
      data.calls.push({id:Date.now(),lead:invite.lead,owner:invite.owner,day:invite.day,time:invite.time,kind:'Video consultation',kept:false});
      persist();bookPage(invite);
    };
    if(navigator.locks)navigator.locks.request('diamond-demo-booking',book);else book();
  }
});
window.addEventListener('storage',e=>{
  if(e.key!==STORAGE||!e.newValue)return;
  try{const incoming=JSON.parse(e.newValue);if(incoming.reviewVersion!==1)return;data=incoming;if(!portal()){render();if(recordDialog.open)drawRecord();}}catch{}
});
window.addEventListener('hashchange',()=>location.reload());
if(!portal())render();
