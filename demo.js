'use strict';
const DAY = 86400000;
const DEMO_DAY = '2026-12-06';
const NOW = Date.parse(DEMO_DAY + 'T09:30:00Z');
const buckets = [
  {id:'active', name:'Active Leads'}, {id:'scheduled', name:'Scheduled', dates:true},
  {id:'sfa', name:'SFA', dates:true}, {id:'followup', name:'Follow-Up', dates:true},
  {id:'started', name:'Started', dates:true}, {id:'promo', name:'Promo'}, {id:'trash', name:'Closed'}
];
const bucketName = id => buckets.find(b=>b.id===id)?.name || '';
const dayFrom = (offset, base=DEMO_DAY) => new Date(Date.parse(base+'T12:00:00Z')+offset*DAY).toISOString().slice(0,10);
const dayLabel = (day,options={month:'short',day:'numeric'}) => day ? new Intl.DateTimeFormat('en-US',{timeZone:'UTC',...options}).format(new Date(day+'T12:00:00Z')) : '-';
const timeLabel = time => new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date(time));
const clockAgo = hours => NOW - hours*3600000;
const daysOld = day => Math.round((Date.parse(DEMO_DAY) - Date.parse(day))/DAY);
const initials = name => name.split(' ').map(x=>x[0]).slice(0,2).join('');
const waiting = (lead,channel) => lead[channel].at(-1)?.direction==='in';
const stale = lead => lead.lastContact <= clockAgo(72) && !waiting(lead,'sms') && !waiting(lead,'email');
const due = lead => !!lead.due && lead.due <= DEMO_DAY;
const replies = ['Is there a time available after 4 pm?','Thanks for the information. What should I bring?','Would a Friday appointment work?','Can you confirm the office address?','I have a question about my appointment.'];
// Fictional intakes for the first six seeded Active Leads, keyed by their stable chart numbers.
const sampleIntakesByChart = {
  'DB-41021': { chiefComplaint: 'Lower front teeth crowding', treatmentInterest: 'Braces', zipCode: '11201', preferredLanguage: 'English', insuranceStatus: 'Pending verification' },
  'DB-41022': { chiefComplaint: 'Spacing between front teeth', treatmentInterest: 'Clear aligners', zipCode: '11375', preferredLanguage: 'English', insuranceStatus: 'Verified' },
  'DB-41023': { chiefComplaint: 'Teeth shifted after prior treatment', treatmentInterest: 'Retainer consultation', zipCode: '10001', preferredLanguage: 'English', insuranceStatus: 'Verified' },
  'DB-41024': { chiefComplaint: 'Upper teeth overlap the lower teeth', treatmentInterest: 'Braces consultation', zipCode: '11215', preferredLanguage: 'English', insuranceStatus: 'Pending verification' },
  'DB-41025': { chiefComplaint: 'One upper tooth sits behind the others', treatmentInterest: 'Braces and clear aligners', zipCode: '11103', preferredLanguage: 'Spanish', insuranceStatus: 'Pending verification' },
  'DB-41026': { chiefComplaint: 'Retainer no longer fits', treatmentInterest: 'Replacement retainer', zipCode: '10011', preferredLanguage: 'English', insuranceStatus: 'Verified' }
};
function sampleData(){
  const groups = {
    active:'Olivia Bennett|Ethan Carter|Amelia Park|Noah Williams|Isabella Torres|Lucas Morgan|Sofia Rivera|Mason Scott|Ava Kim|Leo Brooks|Mia Patel|Henry Lee|Ella Ross|Jack Cooper|Grace Chen|James Ellis|Nora Bell|Theo Mason',
    scheduled:'Chloe Martin|Oliver King|Priya Shah|Aaron Miles|Lena Hart|Ian Reed|Zoe Price|Evan Wells',
    sfa:'Ruby Cole|Isaac Hill|Elena Cruz|Oscar Moore',
    followup:'Alice Lane|Nolan Blake|Clara James|Kai Mills|Lucy Wong|Rowan Clark',
    started:'Lily James|Ben Adler|Ada Stone|Seth Finch|Vera Fox|Harper Davis|Arlo Green|Ivy Gray|Maya Dean|Miles Hale|Daisy Wood|Jude Knight',
    promo:'Avery Ford|Iris Young|Reese Grant|Ezra West|Nia White',
    trash:'Sage Allen|Felix Ray'
  };
  let number=0;
  const leads=[];
  for(const [bucket,names] of Object.entries(groups)){
    names.split('|').forEach((name,i)=>{
      number++;
      const age=bucket==='active' ? [17,14,12,11,10,9,8,8,7,6,5,5,4,3,3,2,1,1][i] : 23+i;
      const silent=bucket==='active'&&[1,4,9].includes(i);
      const smsPending=!silent && ((bucket==='active'&&[0,5,12].includes(i)) || (['scheduled','followup'].includes(bucket)&&i===1));
      const emailPending=!silent && ((bucket==='active'&&[2,10].includes(i)) || (['sfa','promo'].includes(bucket)&&i===0));
      const recent=silent?80+i*3:Math.min(24,(i*5)%28+1);
      const sent={direction:'out',body:'Hi '+name.split(' ')[0]+', this is Maya at Diamond Braces. What time works best to connect?',at:clockAgo(recent)};
      const sms=[sent];const email=[];
      if(smsPending)sms.push({direction:'in',body:replies[i%replies.length],at:clockAgo((i+1)/4)});
      if(emailPending)email.push({direction:'in',body:'Hello Maya, could you send the details for my next visit? Thank you.',at:clockAgo((i+1)/3)});
      let appointment='', deadline='';
      if(bucket==='scheduled'){appointment=dayFrom([-2,-1,-1,0,1,2,4,6][i]);deadline=dayFrom(1,appointment);}
      if(bucket==='sfa'||bucket==='followup')deadline=dayFrom(i-1);
      if(bucket==='started'&&i===0)deadline=DEMO_DAY;
      const notes=[{body:bucket==='trash'?'Closed after eligibility review.':i%3===0?'Prefers a text message before any phone call.':'Prefers afternoon appointments.',at:clockAgo(26+i),important:false}];
      leads.push({id:number,name,bucket,submitted:dayFrom(-age),entered:dayFrom(-Math.min(age,bucket==='active'?age:i+1)),chart:'DB-'+(41020+number),dob:(1990+number%15)+'-'+String(1+number%12).padStart(2,'0')+'-'+String(3+number%23).padStart(2,'0'),phone:'(212) 555-'+String(100+number).padStart(4,'0'),address:['Brooklyn, NY','Queens, NY','Manhattan, NY'][i%3],emailAddress:name.toLowerCase().replace(' ','.')+'@example.com',sms,email,appointment,due:deadline,notes,lastContact:sent.at,feedback:null});
    });
  }
  return {leads,calls:[{id:1,lead:1,day:DEMO_DAY,time:'10:00',kind:'Consultation'},{id:2,lead:3,day:DEMO_DAY,time:'11:30',kind:'Video follow-up'},{id:3,lead:25,day:DEMO_DAY,time:'14:00',kind:'Consultation'},{id:4,lead:15,day:dayFrom(1),time:'09:30',kind:'Video consultation'}],outreach:[12,18,14,22,17,9,6]};
}
const STORAGE='diamond-workspace-demo-v1';
function loadData(){try{const previous=JSON.parse(localStorage.getItem(STORAGE));if(previous&&Array.isArray(previous.leads)&&Array.isArray(previous.calls)&&Array.isArray(previous.outreach))return previous;}catch{}return sampleData();}
