'use strict';

const origins = {crm:'CRM Pipeline', ortho:'Ortho2 Lists'};
const listReasons = ['Missed consultation','Missed bonding / start','Follow-up','Insurance denial'];
const openStages = ['active','scheduled','sfa','followup'];
const roster = [...AGENTS, ...Array.from({length:497}, (_, i) => 'Agent ' + String(i + 4).padStart(3,'0'))];
const seedTemplates = [
  ['sms','en','Appointment follow-up','Hi {first}, this is {agent} at Diamond Braces. Is there a good time to discuss your appointment?'],
  ['sms','es','Seguimiento de cita','Hola {first}, soy {agent} de Diamond Braces. ¿Cuándo podemos hablar de su cita?'],
  ['email','en','Appointment follow-up','Hi {first},\n\nI’m following up about your appointment. Please reply with a convenient time.\n\n{agent} · Diamond Braces'],
  ['email','es','Seguimiento de cita','Hola {first},\n\nLe escribo sobre su cita. Por favor, responda con un horario conveniente.\n\n{agent} · Diamond Braces'],
  ['invite','en','Video meeting invitation','Hi {first},\n\nChoose a time for your video meeting with me: {link}\n\n{agent} · Diamond Braces'],
  ['invite','es','Invitación a una videocita','Hola {first},\n\nElija un horario para su videocita conmigo: {link}\n\n{agent} · Diamond Braces']
];

function prepareWorkspace(db) {
  if (db.reviewVersion === 1) return prepareChartDirectory(db);
  prepareTeamWorkspace(db);
  db.templates=seedTemplates.map(([kind,lang,name,body],i)=>({id:'seed-'+i,kind,lang,name,body}));
  db.availability={}; db.requests=[]; db.invites=[]; db.imported=[];
  let nextId=Math.max(...db.leads.map(l=>l.id))+1;
  const fresh=(owner,i)=>{
    const id=nextId++, bucket=buckets[i%7].id;
    const entered=dayFrom(-(i%12)), submitted=dayFrom(-15-i%30);
    const name=['Robin','Taylor','Avery','Finley','Blair','Jordan'][i%6]+' '+['Brooks','Wallace','Cruz','Reed','Lane'][i%5];
    return {id,name,chart:'DEMO-'+id,owner,bucket,submitted,entered,dob:dayFrom(id,'1992-01-01'),
      emailAddress:'lead.'+id+'@example.com',phone:'(212) 555-'+String(id).padStart(4,'0'),address:'Queens, NY',
      appointment:bucket==='scheduled'?dayFrom(i%6-2):'',due:openStages.slice(1).includes(bucket)?dayFrom(i%7-3):'',
      sms:[],email:[],notes:[],lastContact:clockAgo(i%50+1)};
  };
  roster.slice(3).forEach((owner,i)=>{
    for(let j=0;j<1+i%4;j++){
      const l=fresh(owner,i+j); db.leads.push(l);
      db.events.push({lead:l.id,kind:'assigned',owner,actor:ADMIN,at:Date.parse(l.submitted+'T09:00Z'),detail:'Assigned to '+owner});
      if(l.bucket==='started')db.events.push({lead:l.id,kind:'started',owner,actor:owner,at:Date.parse(l.entered+'T08:00Z'),detail:'Verified start'});
    }
  });
  for (const l of db.leads) {
    l.source=l.id%3===0?'ortho':'crm';
    l.origin=l.source==='ortho'?(l.bucket==='followup'?'Follow-up':l.bucket==='active'?listReasons[l.id%2]:listReasons[l.id%4]):(l.intake?.source||['Website intake','Online consultation'][l.id%2]);
    if(l.intake?.insuranceProvider){l.intake.benefits ||= l.intake.insuranceStatus==='Verified'?'Orthodontic benefit on file':'Awaiting benefit verification';}
    if(l.bucket==='scheduled'&&l.appointment&&!l.due)l.due=dayFrom(1,l.appointment);
    l.rebook=l.source==='ortho'&&l.bucket==='active' ? l.origin : '';
    l.documents=[]; l.plan=''; l.planRequested=false;
    if(l.id%4!==1)l.documents.push({type:'photo',name:'Submitted patient photos',sample:true});
    if(l.id%4===0)l.plan='Consultation recommended. Review the submitted records at the next visit.';
    l.notes.forEach(n=>{n.actor ||= l.owner || ADMIN;});
  }
  const queue=db.leads.filter(l=>!l.owner);
  if(queue[0]){
    queue[0].sms.push({direction:'in',body:'Can I schedule a new appointment?',at:clockAgo(1)});
    const twin={...queue[0],id:nextId++,chart:'',phone:'(212) 555-0198',submitted:DEMO_DAY,sms:[],email:[],notes:[],documents:[]};
    db.leads.push(twin);
  }
  for(const event of db.events) if(event.kind==='started') event.verified=['Moved to Started','Verified start'].includes(event.detail);
  for(const c of db.calls){c.owner=db.leads.find(l=>l.id===c.lead)?.owner;c.kept=false;}
  db.calls.push({id:30,lead:1,owner:AGENT,day:dayFrom(-2),time:'11:00',kind:'Video consultation',kept:true});
  db.reviewVersion=1;
  return prepareChartDirectory(db);
}

function prepareChartDirectory(db){
  if(db.orthoCharts)return db;
  const directory=new Map();
  for(const lead of db.leads){
    if(lead.chart&&!directory.has(lead.chart)){
      directory.set(lead.chart,{number:lead.chart,name:lead.name,dob:lead.dob});
    }
  }
  // Existing fixture: similar names, two different Ortho2 charts.
  const example=directory.get('DB-41023');
  if(example?.name==='Amelia Park'){
    directory.set('O2-73003',{...example,number:'O2-73003'});
    directory.set(example.number,{...example,name:'Amelia Parks',dob:'1995-01-19'});
  }
  db.orthoCharts=[...directory.values()];
  return db;
}

const sampleDoctors=['Dr. Avery Chen','Dr. Morgan Ellis','Dr. Riley Shah'];
function treatingDoctor(lead){
  return lead.treatingDoctor || sampleDoctors[(lead.id-1)%sampleDoctors.length];
}
function openPlanRequest(lead){
  return data.requests.find(request=>request.type==='doctor'&&request.lead===lead.id&&!request.closed);
}
function sampleDocumentLink(doc){
  return doc.type==='photo'?'assets/sample-intake-photo.jpg':'';
}
function leadMatches(l,q) {
  const term=q.trim().toLowerCase();
  if(!term)return true;
  const digits=term.replace(/\D/g,'');
  const [y,m,d]=(l.dob||'').split('-');
  return [l.name,l.chart,l.phone,l.emailAddress,l.dob,y && m+'/'+d+'/'+y,y && Number(m)+'/'+Number(d)+'/'+y].some(v=>v&&v.toLowerCase().includes(term))
    || (digits.length>=3 && /^[\d\s()+.-]+$/.test(term) && (l.phone||'').replace(/\D/g,'').includes(digits));
}
function treatmentState(l){
  if(!l.documents.some(d=>d.type==='photo')) return 'Photos needed';
  return l.plan?'Plan ready':l.planRequested?'Waiting on doctor':'Request plan';
}
function duplicateKey(l){return l.dob && l.name.trim().toLowerCase()+'|'+l.dob;}
function duplicateOf(l){const k=duplicateKey(l);return k&&data.leads.find(x=>!x.removed&&!x.mergedInto&&x.id!==l.id&&duplicateKey(x)===k);}
function workspaceLeads(){return scopeLeads().filter(l=>l.source===ui.source && (!ui.reason||l.origin===ui.reason));}
function persistStage(l,to,date){
  const old=l.bucket;
  if(due(l)&&old!==to)track(l,'cleared','Completed stage review');
  l.bucket=to;if(old!==to)l.entered=DEMO_DAY;l.rebook='';
  l.appointment=to==='scheduled'?date:'';
  l.due=to==='scheduled'?dayFrom(1,date):['sfa','followup'].includes(to)?date:'';
  track(l,old===to?'rescheduled':to,old===to?'Updated appointment date':'Moved from '+(bucketName(old)||'Intake')+' to '+bucketName(to));
  if(to==='started') data.events.at(-1).verified=true;
}
function originLabel(l){return origins[l.source]+' · '+l.origin;}
function demoLink(type,token){return location.href.split('#')[0]+'#'+type+'/'+encodeURIComponent(token);}
function nextAction(l){
  if(l.rebook)return 'Rebook '+l.rebook.toLowerCase();
  if(waiting(l,'sms'))return 'Reply to SMS';
  if(waiting(l,'email'))return 'Reply to email';
  if(l.due && l.due<DEMO_DAY)return 'Review overdue';
  if(due(l))return 'Review today';
  if(l.bucket==='active')return 'Schedule appointment';
  if(l.bucket==='scheduled')return 'Check attendance';
  if(l.bucket==='followup'||l.bucket==='sfa')return 'Review on '+dayLabel(l.due);
  return '—';
}
