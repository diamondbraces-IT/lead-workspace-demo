'use strict';
const recordDialog=byId('record');
recordDialog.setAttribute('aria-labelledby','record-name');
const recordTabs=[['overview','Preview'],['hub','Treatment'],['sms','SMS'],['email','Email'],['calendar','Calendar']];
let noteDraft='';
function openRecord(id,tab='overview'){
  const lead=leadBy(id);
  if(!canView(lead))return;
  if(ui.record!==lead.id||!recordDialog.open)noteDraft='';
  ui.record=lead.id;ui.tab=tab==='notes'?'overview':tab;drawRecord();
  if(!recordDialog.open)recordDialog.showModal();
}
function field(label,value){return `<div class="field"><span>${label}</span><b>${safe(value||'—')}</b></div>`;}
function notesView(l){
  const entries=[...l.notes].reverse().sort((a,b)=>b.at-a.at).map(n=>{
    const day=new Date(n.at).toISOString().slice(0,10);
    return `<article class="note"><p class="note-text">${safe(n.body)}</p><div class="note-meta"><strong>${safe(n.actor||AGENT)}</strong><time>${dayLabel(day,{month:'short',day:'numeric',year:'numeric'})} · ${timeLabel(n.at)}</time></div></article>`;
  }).join('');
  return `<section class="detail-block"><h3>Agent notes</h3>${entries||'<p class="quiet">No notes yet.</p>'}<form id="note-form" class="reply-box"><label for="note-body" class="sr">New agent note</label><textarea id="note-body" name="body" required rows="2" placeholder="Write an internal note">${safe(noteDraft)}</textarea><div class="form-foot"><button class="button primary">Add note</button></div></form></section>`;
}
function fileSection(l,type){
  const photos=type==='photo';
  const files=l.documents.map((document,index)=>({document,index})).filter(({document})=>photos===(document.type==='photo'));
  const title=photos?'Submitted photos':'Documents';
  const upload=photos?'Upload photos':'Upload document';
  const accept=photos?'image/*':'.pdf,.jpg,.jpeg,.png,.webp,.txt';
  const list=files.map(({document:d,index})=>d.sample
    ? `<a class="photo-link" href="${sampleDocumentLink(d)}" target="_blank" rel="noopener"><img src="${sampleDocumentLink(d)}" alt="Fictional submitted smile photo"></a>`
    : `<button class="small-link" data-file="${index}">${ico('FileText',15)} ${safe(d.name)}</button>`).join('');
  return `<section class="detail-block"><div class="section-head"><h3>${title}</h3>
    <label class="button slim file-pick">${ico('Plus',14)}${upload}<input type="file" data-upload="${type}" accept="${accept}" multiple></label></div>
    ${list?`<div class="file-list">${list}</div>`:`<p class="section-empty">${photos?'No photos uploaded.':'No documents uploaded.'}</p>`}</section>`;
}
function overview(l){
  const intake=l.intake||{};
  const dup=duplicateOf(l);
  const review=buckets.find(b=>b.id===l.bucket)?.dates;
  return `<section class="detail-block"><h3>Lead information</h3><div class="facts">
    ${field('Date of birth',l.dob)}<div class="field"><span>Ortho2 chart</span><div class="chart-field"><b>${safe(l.chart||'Unlinked')}</b>${ui.role==='admin'?`<button class="small-link" data-manage-chart="${l.id}">${l.chart?'Manage link':'Link chart'}</button>`:''}</div></div>${field('Location',l.address)}${field('Assigned to',l.owner||'Unassigned')}
    <div class="field"><span>Phone</span><button class="small-link" data-record-tab="sms">${safe(l.phone||'SMS')}</button></div>
    <div class="field"><span>Email</span><button class="small-link" data-record-tab="email">${safe(l.emailAddress||'Email')}</button></div>
    ${field('Work source',origins[l.source])}${field('Original source',l.origin)}${l.historySources?field('Submission history',l.historySources.join(' · ')):''}${field('Time in stage',daysOld(l.entered)+' days')}
    </div>${ui.role==='admin'?`<div class="section-actions"><button class="button slim" data-assign="${l.id}">${l.owner?'Reassign':'Assign'} lead</button> <button class="button slim" data-work="correct" data-ids="${l.id}">Review contact details</button></div>`:''}
    ${dup?`<p class="attention">Possible duplicate · matching name and DOB</p>${ui.role==='admin'?`<button class="small-link" data-work="duplicate" data-ids="${l.id}">Review submissions</button>`:''}`:''}</section>
    <section class="detail-block"><h3>Appointments &amp; review</h3><div class="facts">${field('Appointment',l.appointment?dayLabel(l.appointment):'Not scheduled')}${field('Next review',l.due?dayLabel(l.due):'Not set')}</div>
    ${l.bucket==='scheduled'?`<button class="button slim" data-work="missed" data-ids="${l.id}">Missed visit · rebook</button>`:''}
    ${review?`<form id="due-form" class="inline-form"><label>Next review<input required type="date" name="due" value="${safe(l.due)}"></label><button class="button">Save date</button></form>`:''}</section>
    <details class="detail-block" id="intake-details"><summary class="section-disclosure"><span>Intake and insurance</span>${ico('ChevronDown',16)}</summary><div class="facts">${field('Chief complaint',intake.chiefComplaint)}${field('Treatment interest',intake.treatmentInterest)}${field('Language',intake.preferredLanguage)}${field('ZIP code',intake.zipCode)}</div><div class="facts insurance-facts">${field('Insurance provider',intake.insuranceProvider)}${field('Member ID',intake.insuranceMemberId)}${field('Verification',intake.insuranceStatus)}${field('Benefits',intake.benefits)}</div>
    ${intake.insuranceMemberId?`<details class="insurance-card" id="insurance-card"><summary>${ico('FileText',15)}<span>View sample insurance card</span>${ico('ChevronDown',15)}</summary>
      <div class="insurance-card-body"><strong>${safe(intake.insuranceProvider)}</strong><div class="facts">${field('Member',l.name)}${field('Member ID',intake.insuranceMemberId)}</div></div></details>`:''}
    ${intake.insuranceProvider && intake.insuranceStatus!=='Verified'?`<div class="section-actions"><button class="button slim" data-verify-insurance="${l.id}">${ico('Check',14)} Mark insurance verified</button></div>`:''}</details>
    ${fileSection(l,'document')}
    ${notesView(l)}`;
}
function hub(l){
  const state=treatmentState(l), req=openPlanRequest(l);
  return `<section class="detail-block"><div class="section-head"><h3>Treatment</h3><span class="readiness ${state==='Plan ready'?'ready':''}">${state}</span></div><div class="facts">${field('Chief complaint',l.intake?.chiefComplaint)}${field('Doctor’s plan',l.plan||'No plan on file')}</div>
    ${state==='Request plan'?`<div class="section-actions"><button class="button primary slim" data-work="doctor" data-ids="${l.id}">Contact doctor</button></div>`:''}</section>
    ${fileSection(l,'photo')}
    ${req?`<div class="detail-block request-status"><h3>Request sent to ${safe(req.to||treatingDoctor(l))}</h3><p>${safe(req.subject)} · ${safe(req.actor)} at Diamond Braces</p><a class="small-link" href="${safe(req.link)}" target="_blank" rel="noopener">Open demo doctor request</a></div>`:''}`;
}
function templateFields(kind){
  return `<div class="template-fields"><label>Language<select name="language"><option value="en">English</option><option value="es">Español</option></select></label><label>Template<select name="template" data-kind="${kind}">${templateOptions(kind,'en')}</select></label></div>`;
}
function messages(l,channel){
  const name=chanName[channel];
  return `<header class="thread-heading">${ico(channel==='sms'?'MessageCircle':'Mail',17)}<h3>${name} thread</h3><span>${safe(channel==='sms'?l.phone:l.emailAddress)}</span></header>
  <div class="thread-history" tabindex="0"><ol class="messages">${l[channel].map(m=>`<li class="message ${m.direction==='in'?'incoming':'outgoing'}"><div class="message-meta"><strong>${safe(m.direction==='in'?l.name:m.automated?'Automated outreach':m.actor||AGENT)}</strong><time>${dayLabel(new Date(m.at).toISOString().slice(0,10))} · ${timeLabel(m.at)}</time></div>${m.subject?`<strong>${safe(m.subject)}</strong>`:''}<p>${safe(m.body)}</p>${m.invite?`<a href="${safe(demoLink('book',m.invite))}" target="_blank" rel="noopener">Open booking invitation</a>`:''}</li>`).join('')}</ol></div>
  <form id="reply-form" class="composer" data-ids="${l.id}">${templateFields(channel)}<div class="reply-box">${channel==='email'?'<input name="subject" placeholder="Subject" aria-label="Subject">':''}<textarea id="reply" name="body" required rows="2" aria-label="Reply" placeholder="Write a reply"></textarea><div class="form-foot"><small class="quiet">Demo delivery</small><button class="button primary">Send reply</button></div></div></form>`;
}
function callView(l){return `<section class="detail-block"><h3>Meetings</h3>${data.calls.filter(c=>c.lead===l.id).map(c=>`<div class="booked"><b>${safe(c.kind)}</b><span>${dayLabel(c.day)} · ${clockTime(c.time)}</span>${isVideo(c)&&!c.kept&&c.day<=DEMO_DAY?`<button class="small-link" data-kept="${c.id}">Mark kept</button>`:c.kept?'Kept':''}</div>`).join('')}<button class="button" data-work="invite" data-ids="${l.id}">Schedule a meeting</button></section>`;}
function drawRecord(){
  const l=leadBy(ui.record);if(!canView(l))return;
  const channel=['sms','email'].includes(ui.tab);
  byId('drawer-body').innerHTML=`<header class="drawer-head">${avatar(l)}<div class="record-title"><h2 id="record-name">${safe(l.name)}</h2><div class="record-meta">${safe(l.chart)} <button class="bucket-tag" data-work="status" data-ids="${l.id}">${l.owner?bucketName(l.bucket):'Unassigned'} ${ico('ChevronDown',12)}</button></div></div><button class="button slim" data-more="${l.id}">More</button><button class="icon-btn" data-close-record aria-label="Close lead record">${ico('X',17)}</button></header>
    <nav class="drawer-tabs" aria-label="Lead sections">${recordTabs.map(([id,name])=>`<button class="${id===ui.tab?'chosen':''}" data-record-tab="${id}" ${id===ui.tab?'aria-current="page"':''}>${name}${['sms','email'].includes(id)&&waiting(l,id)?'<i aria-label="Unanswered"></i>':''}</button>`).join('')}</nav>
    <div class="drawer-content${channel?' conversation':''}" data-view="${ui.tab}">${channel?messages(l,ui.tab):ui.tab==='hub'?hub(l):ui.tab==='calendar'?callView(l):overview(l)}</div>`;
  if(channel){const history=recordDialog.querySelector('.thread-history');history.scrollTop=history.scrollHeight;}
}
function updateViews(message){
  persist();render();
  if(recordDialog.open && canView(leadBy(ui.record))){
    const content=recordDialog.querySelector('.drawer-content');
    const scroll=content.scrollTop;
    const disclosures=[...content.querySelectorAll('details[open][id]')].map(details=>details.id);
    drawRecord();
    for(const id of disclosures){const details=byId(id);if(details)details.open=true;}
    recordDialog.querySelector('.drawer-content').scrollTop=scroll;
  }else if(recordDialog.open)recordDialog.close();
  if(message)toast(message);
}
recordDialog.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const l=leadBy(ui.record);if(!canView(l))return;
  if(b.hasAttribute('data-close-record'))recordDialog.close();
  if(b.dataset.recordTab){ui.tab=b.dataset.recordTab;drawRecord();recordDialog.querySelector('.drawer-tabs .chosen').focus({preventScroll:true});}
  if(b.dataset.verifyInsurance){l.intake.insuranceStatus='Verified';l.intake.benefits='Orthodontic benefit on file';track(l,'insurance','Verified insurance');updateViews('Insurance verified');byId('intake-details').querySelector('summary').focus({preventScroll:true});}
  if(b.dataset.kept){const c=data.calls.find(c=>c.id===Number(b.dataset.kept)&&c.lead===l.id);if(c){c.kept=true;updateViews('Video meeting marked kept');}}
});
recordDialog.addEventListener('input',e=>{if(e.target.id==='note-body')noteDraft=e.target.value;});
recordDialog.addEventListener('submit',e=>{
  e.preventDefault();const form=e.target,l=leadBy(ui.record);if(!canView(l))return;
  const f=new FormData(form);
  if(form.id==='due-form'){if(due(l)&&f.get('due')>DEMO_DAY)track(l,'cleared','Completed due review');l.due=f.get('due');track(l,'review','Updated next review date');updateViews('Review date updated');}
  if(form.id==='note-form'&&noteDraft.trim()){l.notes.push({body:noteDraft.trim(),at:NOW,actor:actingUser()});noteDraft='';track(l,'note','Added a note');updateViews('Note added');byId('note-body').focus();}
  if(form.id==='reply-form' && String(f.get('body')).trim()){saveMessage(l,ui.tab,personalize(f.get('body'),l),personalize(f.get('subject'),l));updateViews('Demo reply saved');}
});
