'use strict';
const recordDialog=byId('record');
recordDialog.setAttribute('aria-labelledby','record-name');
const recordTabs=[['overview','Overview'],['hub','Treatment Hub'],['notes','Notes'],['sms','SMS'],['email','Email'],['calendar','Calendar']];
// Drafts belong to the open lead. The null key holds the new-note draft.
const noteDrafts=new Map();
function openRecord(id,tab){if(!canView(leadBy(id)))return;noteDrafts.clear();ui.deleteNote=null;ui.record=Number(id);ui.tab=tab;ui.move=false;ui.editNote=null;drawRecord();if(!recordDialog.open)recordDialog.showModal();}
function field(label,value){return `<div class="field"><span>${label}</span><b>${safe(value)}</b></div>`;}
function overview(l){
  const missed=l.bucket==='scheduled'?`<button class="button slim" data-record-action="no-show">${ico('CalendarX2',16)} Missed visit / return to Active</button>`:'';
  const review=buckets.find(b=>b.id===l.bucket).dates?`<form id="due-form" class="inline-form"><label>Next review<input type="date" name="due" required value="${l.due||DEMO_DAY}"></label><button class="button" type="submit">Save date</button></form>`:'';
  const intake=l.intake;
  const intakeDetails=intake?`<section class="detail-block"><h3>Intake details</h3><div class="facts">
    ${field('Chief complaint',intake.chiefComplaint)}${field('Treatment interest',intake.treatmentInterest)}
    ${field('ZIP code',intake.zipCode)}${field('Language',intake.preferredLanguage)}
    ${field('Insurance provider',intake.insuranceProvider)}${field('Member ID',intake.insuranceMemberId)}
    ${field('Insurance status',intake.insuranceStatus||'Not set')}
  </div></section>`:'';
  const submittedRecord=intake
    ?field('Submitted record',intake.sourceFormName)+field('Source',intake.source)+field('Submitted',dayLabel(l.submitted,{month:'short',day:'numeric',year:'numeric'}))
    :field('Submitted record','Sample intake form')+field('Insurance','Sample insurance on file');
  return `<div class="detail-block"><h3>Lead information</h3><div class="facts">
    ${field('Date of birth',dayLabel(l.dob,{month:'short',day:'numeric',year:'numeric'}))}${field('Chart number',l.chart)}
    ${field('Phone',l.phone)}${field('Email',l.emailAddress)}${field('Location',l.address)}${field('Assigned to',l.owner||'Unassigned')}
  </div>${ui.role==='admin'&&l.owner?`<button class="button slim" data-assign="${l.id}">Reassign lead</button>`:''}</div>
  ${intakeDetails}
  <div class="detail-block"><h3>Appointments &amp; review</h3><div class="facts">
    ${field('Appointment',l.appointment?dayLabel(l.appointment):'No visit scheduled')}${field('Due date',l.due?dayLabel(l.due):'No due date')}
  </div>${missed}${review}</div>
  <details class="detail-block"><summary>${ico('FileText',18)} Lead records</summary>
    <div class="facts">${submittedRecord}</div><p class="quiet">No photos attached to this demo lead.</p>
  </details>`;
}
function mayEditNote(n) {
  return !!n && (ui.role==='admin' || (n.actor===AGENT && n.created && Date.now()-n.created<DAY));
}
function hub(l){
  return `<section class="detail-block"><h3>Treatment recommendation</h3>
    <p class="recommendation">${['started','followup'].includes(l.bucket)?'Demo recommendation on file. Review the next step with the treating office.':'Awaiting a recommendation from the treating office.'}</p>
  </section>${['started','followup','promo'].includes(l.bucket)?feedback(l):''}`;
}
function noteRow(n,idx){
  const editing=ui.editNote===n;
  const confirming=ui.deleteNote===idx && ui.role==='admin';
  const editButton=mayEditNote(n)?`<button class="icon-btn" data-edit="${idx}" aria-label="Edit note" title="Edit note">${ico('Pencil',16)}</button>`:'';
  const deleteButton=ui.role==='admin'?`<button class="icon-btn" data-delete="${idx}" aria-label="Delete note" title="Delete note">${ico('Trash2',15)}</button>`:'';
  const flag=n.important?`<span class="note-flag" role="img" aria-label="Important note" title="Important note">${ico('Flag',14)}</span>`:'';
  const actions=editing||confirming?'':deleteButton+editButton;
  const sent=new Date(n.at).toISOString();
  const author=n.actor||AGENT;
  return `<article class="note${n.important?' important':''}${editing?' editing':''}"${editing?' aria-current="true"':''}>
    <div class="note-content">${flag}<p class="note-text">${safe(n.body)}</p>
      ${actions?`<div class="note-tools">${actions}</div>`:''}
    </div>
    <div class="note-meta"><span class="note-initials" aria-hidden="true">${safe(initials(author))}</span>
      <strong>${safe(author)}</strong><time datetime="${sent}">${timeLabel(n.at)}</time>
    </div>
    ${confirming?`<div class="note-confirm"><button class="button slim" data-keep-note="${idx}">Cancel</button><button class="button slim" data-remove="${idx}">Confirm delete</button></div>`:''}
  </article>`;
}
function noteDay(day,rows){
  const format={weekday:'long',month:'short',day:'numeric'};
  if(day.slice(0,4)!==DEMO_DAY.slice(0,4))format.year='numeric';
  return `<section class="note-day" aria-labelledby="note-day-${day}">
    <h3 id="note-day-${day}"><time datetime="${day}">${dayLabel(day,format)}</time></h3>
    <div class="day-notes">${rows}</div>
  </section>`;
}
function noteList(l){
  if(!l.notes.length)return '<p class="notes-empty">No notes yet.</p>';
  const days=new Map();
  l.notes.forEach((note,idx)=>{
    const day=new Date(note.at).toISOString().slice(0,10);
    if(!days.has(day))days.set(day,[]);
    days.get(day).push(noteRow(note,idx));
  });
  return [...days.keys()].sort().reverse().map(day=>noteDay(day,days.get(day).reverse().join(''))).join('');
}
function noteComposer(){
  const note=ui.editNote;
  const draft=noteDrafts.get(note);
  const control=note
    ?'<button class="button" type="button" data-cancel-edit>Cancel</button>'
    :`<label class="note-priority"><input type="checkbox" name="important"${draft?.important?' checked':''}>${ico('Flag',14)}<span>Mark important</span></label>`;
  return `<form id="note-form" class="reply-box${note?' editing':''}">
    <label class="${note?'note-edit-label':'sr'}" for="note-body">${note?'Edit note':'New agent note'}</label>
    <textarea name="body" id="note-body" required rows="2" placeholder="Write an internal note">\n${safe(draft?.body??note?.body??'')}</textarea>
    <div class="form-foot">${control}<button type="submit" class="button primary">${note?'Save changes':'Add note'}</button></div>
  </form>`;
}
function notesView(l){
  return `<section id="notes-history" aria-label="Agent notes" tabindex="0">${noteList(l)}</section>
  <footer class="composer">${noteComposer()}</footer>`;
}
function feedback(l){const f=l.feedback;
  const status=!f?'':f.stars<3?'Flagged for review':f.stars===3?'Agent review':'Feedback saved';
  const opts=[1,2,3,4,5].map(n=>`<option ${f?.stars===n?'selected':''} value="${n}">${n} ${n===1?'star':'stars'}</option>`).join('');
  return `<div class="detail-block"><h3>Visit feedback</h3><form id="feedback-form"><label>Experience rating<select name="stars" required><option value="">Select rating</option>${opts}</select></label><label>Feedback notes<textarea name="comment" placeholder="What did the lead share?">${safe(f?.comment||'')}</textarea></label><div class="form-foot"><span class="quiet">${status}</span><button type="submit" class="button">Save feedback</button></div></form>${f?.stars>=4?'<button class="small-link" data-record-action="review-draft">Draft review invitation</button>':''}</div>`;
}
function messages(l,channel){
  const sms=channel==='sms';
  const channelName=sms?'SMS':'Email';
  const history=l[channel].map(m=>{
    const incoming=m.direction==='in';
    const sent=new Date(m.at).toISOString();
    return `<li class="message ${incoming?'incoming':'outgoing'}">
      <div class="message-meta"><strong>${safe(incoming?l.name:m.actor||AGENT)}</strong>
        <time datetime="${sent}">${dayLabel(sent.slice(0,10))}, ${timeLabel(m.at)}</time></div>
      <p>${safe(m.body)}</p>
    </li>`;
  }).join('');
  return `<header class="thread-heading">
      ${ico(sms?'MessageCircle':'Mail',17)}<h3>${sms?'Text messages':'Email thread'}</h3>
      <span>${safe(sms?l.phone:l.emailAddress)}</span>
    </header>
    <div class="thread-history" role="region" aria-label="${channelName} history" tabindex="0">
      ${history?`<ol class="messages">${history}</ol>`:`<p class="empty-thread">${sms?'No text messages yet':'No email messages yet'}</p>`}
    </div>
    <form id="reply-form" class="composer">
      <label class="sr" for="reply">Reply by ${channelName}</label>
      <div class="reply-box">
        <textarea id="reply" name="body" required rows="2" placeholder="Write ${sms?'a text message':'an email reply'}…"></textarea>
        <div class="form-foot"><small class="quiet">Saved in this demo only</small>
          <button class="button primary" type="submit">Send reply ${ico('Send',14)}</button></div>
      </div>
    </form>`;
}
function callView(l){const calls=data.calls.filter(c=>c.lead===l.id).sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time)).map(c=>`<div class="booked">${ico('Video',18)}<b>${safe(c.kind)}</b><span>${dayLabel(c.day)} / ${clockTime(c.time)}</span></div>`).join('');
  return `<div class="detail-block"><h3>Video calls</h3>${calls||'<p class="quiet">No video calls scheduled.</p>'}</div><div class="detail-block"><h3>Schedule a demo call</h3><form id="call-form"><div class="form-pair"><label>Date<input type="date" required min="${DEMO_DAY}" name="day" value="${DEMO_DAY}"></label><label>Time<input type="time" required name="time" value="15:00"></label></div><div class="form-foot"><span class="quiet">Adds a call to your demo calendar</span><button class="button primary" type="submit">Schedule call</button></div></form></div>`;
}
function moveControls(l){
  if(!ui.move)return '';
  if(ui.move===true)return `<div class="move-menu"><h3>Move to bucket</h3><div class="move-options">${buckets.filter(b=>b.id!==l.bucket).map(b=>`<button class="button" data-destination="${b.id}">${b.name}</button>`).join('')}</div></div>`;
  return `<form id="move-form" class="move-menu"><h3>Move to ${bucketName(ui.move)}</h3><label>${ui.move==='scheduled'?'Appointment date':'Next review date'}<input type="date" name="date" required></label><div class="dialog-actions"><button class="button" type="button" data-record-action="move">Cancel</button><button class="button primary" type="submit">Move lead</button></div></form>`;
}
function drawRecord(){const l=leadBy(ui.record);if(!l)return;
  const conversation=ui.tab==='sms'||ui.tab==='email';
  const tabs=recordTabs.map(([id,label])=>`<button data-record-tab="${id}" class="${id===ui.tab?'chosen':''}" ${id===ui.tab?'aria-current="page"':''}>${label}${['sms','email'].includes(id)&&waiting(l,id)?'<i aria-label="Unanswered"></i>':''}</button>`).join('');
  const bucket=l.owner?bucketName(l.bucket):'Unassigned';
  const action=l.owner
    ?`<button class="button slim" data-record-action="move" aria-expanded="${!!ui.move}">Move lead ${ico('ChevronDown',13)}</button>`
    :`<button class="button primary slim" data-assign="${l.id}">Assign lead</button>`;
  byId('drawer-body').innerHTML=`<header class="drawer-head">
      ${avatar(l)}
      <div class="record-title"><h2 id="record-name">${safe(l.name)}</h2>
        <div class="record-meta"><span>${safe(l.chart)}</span><span class="bucket-tag">${safe(bucket)}</span></div>
      </div>
      ${action}
      <button class="icon-btn" autofocus data-record-action="close" aria-label="Close lead record">${ico('X',17)}</button>
    </header>
    ${moveControls(l)}
    <nav class="drawer-tabs" aria-label="Lead sections">${tabs}</nav>
    <div class="drawer-content${conversation?' conversation':''}" data-view="${ui.tab}">
      ${ui.tab==='overview'?overview(l):ui.tab==='hub'?hub(l):ui.tab==='notes'?notesView(l):ui.tab==='calendar'?callView(l):messages(l,ui.tab)}
    </div>`;
  if(conversation){
    const history=recordDialog.querySelector('.thread-history');
    requestAnimationFrame(()=>{history.scrollTop=history.scrollHeight;});
  }
}
function recordChanged(msg){persist();render();drawRecord();toast(msg);}
function refreshNotes(focusSelector){
  const history=byId('notes-history');
  history.innerHTML=noteList(leadBy(ui.record));
  if(focusSelector)(history.querySelector(focusSelector)||history).focus();
}
function showNoteEditor(note){
  ui.editNote=note;
  ui.deleteNote=null;
  refreshNotes();
  byId('note-form').outerHTML=noteComposer();
  const field=byId('note-body');
  field.focus({preventScroll:true});
  field.setSelectionRange(field.value.length,field.value.length);
}
function moveLead(to,date,missed=false){
  const l=leadBy(ui.record);const previous=l.bucket;l.bucket=to;l.entered=DEMO_DAY;
  if(to==='scheduled'){l.appointment=date;l.due=dayFrom(1,date);}
  else{l.due=date||'';if(to==='active')l.appointment='';}
  const body=missed?'Missed appointment. Returned to Active Leads for rescheduling.':`Moved from ${bucketName(previous)} to ${bucketName(to)}.`;
  track(l,to,body);l.notes.push({at:NOW,body,actor:actingUser(),important:false});ui.move=false;ui.tab='overview';recordChanged('Moved to '+bucketName(to));
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!recordDialog.open)return;
  if(ui.role==='admin' && b.dataset.delete!==undefined){ui.deleteNote=Number(b.dataset.delete);refreshNotes('[data-keep-note]');return;}
  if(b.hasAttribute('data-keep-note')){ui.deleteNote=null;refreshNotes(`[data-delete="${b.dataset.keepNote}"]`);return;}
  if(ui.role==='admin' && b.dataset.remove!==undefined && ui.deleteNote===Number(b.dataset.remove)){const l=leadBy(ui.record);l.notes.splice(ui.deleteNote,1);ui.deleteNote=null;track(l,'note','Deleted a note');persist();render();refreshNotes('[data-edit]');toast('Note deleted');return;}
  if(b.dataset.recordTab){ui.tab=b.dataset.recordTab;ui.move=false;ui.editNote=null;ui.deleteNote=null;drawRecord();recordDialog.querySelector('.drawer-tabs .chosen').focus();return;}
  if(b.dataset.edit!==undefined){
    const note=leadBy(ui.record).notes[Number(b.dataset.edit)];
    if(mayEditNote(note))showNoteEditor(note);
    return;
  }
  if(b.hasAttribute('data-cancel-edit')){noteDrafts.delete(ui.editNote);showNoteEditor(null);return;}
  if(b.dataset.destination){const to=b.dataset.destination;if(['followup','sfa','scheduled'].includes(to)){ui.move=to;drawRecord();}else moveLead(to,'',to==='active'&&leadBy(ui.record).bucket==='scheduled');return;}
  switch(b.dataset.recordAction){
    case 'close':recordDialog.close();break;
    case 'move':ui.move=!ui.move;drawRecord();break;
    case 'no-show':moveLead('active','',true);break;
    case 'review-draft':ui.tab='sms';drawRecord();byId('reply').value='Thank you for sharing your experience! Would you like a link to leave a review?';byId('reply').focus();break;
  }
});
document.addEventListener('input',e=>{
  const form=e.target.form;
  if(form?.id==='note-form')noteDrafts.set(ui.editNote,{body:form.elements.body.value,important:!!form.elements.important?.checked});
});
document.addEventListener('submit',e=>{
  const form=e.target;if(!recordDialog.contains(form))return;e.preventDefault();
  const f=new FormData(form),l=leadBy(ui.record),body=String(f.get('body')||'').trim();
  if(['reply-form','note-form'].includes(form.id)&&!body){form.querySelector('textarea').focus();return;}
  switch(form.id){
    case 'move-form':moveLead(ui.move,f.get('date'));break;
    case 'due-form':l.due=f.get('due');track(l,'review','Updated review date');recordChanged('Review date updated');break;
    case 'reply-form':l[ui.tab].push({direction:'out',actor:actingUser(),owner:l.owner,at:NOW,body});l.lastContact=NOW;recordChanged('Demo reply saved');byId('reply').focus({preventScroll:true});break;
    case 'note-form':{
      if(ui.editNote){
        const note=ui.editNote;
        if(!l.notes.includes(note)||!mayEditNote(note)){toast('This note can no longer be edited.');return;}
        note.body=body;
        track(l,'note','Edited a note');persist();render();
        noteDrafts.delete(note);showNoteEditor(null);toast('Note updated');break;
      }
      const note={body,important:f.has('important'),at:NOW,actor:actingUser(),created:Date.now()};
      l.notes.push(note);track(l,'note','Added a note');persist();render();
      noteDrafts.delete(null);showNoteEditor(null);
      byId('notes-history').scrollTop=0;toast('Note added');break;
    }
    case 'feedback-form':{const stars=Number(f.get('stars')),comment=f.get('comment').trim();if(stars<3&&!comment){toast('Add a reason to flag low feedback.');form.elements.comment.focus();return;}l.feedback={stars,comment};track(l,'feedback','Saved visit feedback');recordChanged('Feedback saved');break;}
    case 'call-form':{const day=f.get('day'),time=f.get('time');if(data.calls.some(c=>c.day===day&&c.time===time&&leadBy(c.lead).owner===l.owner)){toast('This agent already has a call at that time.');return;}data.calls.push({id:Date.now(),lead:l.id,day,time,kind:'Video consultation'});track(l,'call','Scheduled a video call');recordChanged('Demo call scheduled');break;}
  }
});
