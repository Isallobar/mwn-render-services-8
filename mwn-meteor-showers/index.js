/**
 * MWN Meteor Showers — Calendar + viewing conditions for MD.
 * GET /meteors | GET /meteors/next | GET /meteors/tonight | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000;
const SHOWERS=[
  {name:'Quadrantids',peak:'Jan 3-4',month:1,day:3,rate:120,parent:'2003 EH1',bestView:'Pre-dawn'},
  {name:'Lyrids',peak:'Apr 22-23',month:4,day:22,rate:18,parent:'Thatcher',bestView:'After midnight'},
  {name:'Eta Aquariids',peak:'May 5-6',month:5,day:5,rate:50,parent:'Halley',bestView:'Pre-dawn'},
  {name:'Delta Aquariids',peak:'Jul 28-29',month:7,day:28,rate:20,parent:'96P/Machholz',bestView:'After midnight'},
  {name:'Perseids',peak:'Aug 12-13',month:8,day:12,rate:100,parent:'Swift-Tuttle',bestView:'After midnight — best meteor shower of the year'},
  {name:'Draconids',peak:'Oct 8-9',month:10,day:8,rate:10,parent:'21P/Giacobini-Zinner',bestView:'Early evening'},
  {name:'Orionids',peak:'Oct 21-22',month:10,day:21,rate:20,parent:'Halley',bestView:'After midnight'},
  {name:'Taurids',peak:'Nov 4-5',month:11,day:4,rate:5,parent:'Encke',bestView:'Midnight — slow bright fireballs'},
  {name:'Leonids',peak:'Nov 17-18',month:11,day:17,rate:15,parent:'Tempel-Tuttle',bestView:'After midnight'},
  {name:'Geminids',peak:'Dec 13-14',month:12,day:13,rate:150,parent:'3200 Phaethon',bestView:'All night — best shower of December'},
  {name:'Ursids',peak:'Dec 22-23',month:12,day:22,rate:10,parent:'8P/Tuttle',bestView:'Pre-dawn'},
];
function moonPhaseIllum(){const jd=Date.now()/86400000+2440587.5;const age=((jd-2451550.1)%29.53+29.53)%29.53;return Math.round((1+Math.cos((age/29.53)*2*Math.PI))/2*100);}
function getNext(){const now=new Date();const m=now.getMonth()+1,d=now.getDate();
  let best=null,bestDiff=999;
  for(const s of SHOWERS){let diff=(s.month-m)*30+(s.day-d);if(diff<0)diff+=365;if(diff<bestDiff){bestDiff=diff;best={...s,daysAway:diff};}}
  return best;
}
function getActive(){const now=new Date();const m=now.getMonth()+1,d=now.getDate();
  return SHOWERS.filter(s=>{const diff=Math.abs((s.month-m)*30+(s.day-d));return diff<=7;}).map(s=>({...s,isTonight:s.month===m&&Math.abs(s.day-d)<=1}));
}
app.get('/meteors',(req,res)=>res.json({calendar:SHOWERS,next:getNext(),active:getActive(),moonIllumination:moonPhaseIllum()+'%',viewingTip:'Best viewing: dark location, allow 20 min for eye adjustment, look overhead'}));
app.get('/meteors/next',(req,res)=>res.json({next:getNext(),moon:moonPhaseIllum()+'%'}));
app.get('/meteors/tonight',(req,res)=>{const active=getActive();const moon=moonPhaseIllum();
  res.json({active,moonIllumination:moon+'%',moonImpact:moon>70?'Bright moon will wash out fainter meteors':moon>40?'Moderate moonlight — still visible':'Dark skies — excellent viewing',viewingConditions:active.length>0?'ACTIVE SHOWER — get outside tonight!':'No major showers tonight'});});
app.get('/status',(req,res)=>res.json({service:'mwn-meteor-showers',status:'ok',nextShower:getNext()?.name,activeShowers:getActive().length}));
app.listen(PORT,()=>{console.log(`[MWN-METEORS] on port ${PORT} — no polling needed, computed on request`);});
