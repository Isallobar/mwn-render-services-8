/**
 * MWN AFD Digest — NWS Area Forecast Discussion auto-parsed into sections.
 * GET /afd | GET /afd/lwx | GET /afd/phi | GET /afd/keywords | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=15*60*1000;
const NWS_API='https://api.weather.gov';
const NWS_H={'User-Agent':'MWN-AFD/1.0 (marylandweathernetwork@gmail.com)',Accept:'application/json'};
const OFFICES=['LWX','PHI'];
const ALERT_KEYWORDS=['significant','historic','life-threatening','catastrophic','blizzard','nor\'easter','derecho','tornado','flash flood','ice storm','hurricane','extreme','dangerous','major storm','heavy snow','severe','damaging wind'];
let afdCache={},lastFetch=null,fetchCount=0,errorCount=0;

function parseAFD(text){
  const sections={synopsis:null,nearTerm:null,shortTerm:null,longTerm:null,aviation:null,marine:null,raw:text};
  const patterns=[
    {key:'synopsis',regex:/\.SYNOPSIS\.\.\.([\s\S]*?)(?=\.\w|&&)/i},
    {key:'nearTerm',regex:/\.(?:NEAR TERM|SHORT TERM|TODAY|TONIGHT)\b[\s/]*(?:.*?)\.\.\.([\s\S]*?)(?=\.\w|&&)/i},
    {key:'shortTerm',regex:/\.(?:SHORT TERM|DAYS? [2-4])\b[\s/]*(?:.*?)\.\.\.([\s\S]*?)(?=\.\w|&&)/i},
    {key:'longTerm',regex:/\.(?:LONG TERM|DAYS? [4-7]|EXTENDED)\b[\s/]*(?:.*?)\.\.\.([\s\S]*?)(?=\.\w|&&)/i},
    {key:'aviation',regex:/\.AVIATION\b[\s/]*(?:.*?)\.\.\.([\s\S]*?)(?=\.\w|&&)/i},
    {key:'marine',regex:/\.MARINE\b[\s/]*(?:.*?)\.\.\.([\s\S]*?)(?=\.\w|&&)/i},
  ];
  for(const p of patterns){const m=text.match(p.regex);if(m)sections[p.key]=m[1].trim().replace(/\n/g,' ').replace(/\s+/g,' ');}
  const found=[];
  const lower=text.toLowerCase();
  for(const kw of ALERT_KEYWORDS)if(lower.includes(kw))found.push(kw);
  sections.alertKeywords=found;
  sections.hasSignificantWeather=found.length>0;
  return sections;
}

async function fetchAFDs(){
  for(const wfo of OFFICES){
    try{
      const url=`${NWS_API}/products/types/AFD/locations/${wfo}`;
      const res=await fetch(url,{cache:'no-store',headers:NWS_H});if(!res.ok)continue;
      const data=await res.json();
      const latest=data['@graph']?.[0];if(!latest)continue;
      const prodUrl=latest['@id']||latest.id;if(!prodUrl)continue;
      const prodRes=await fetch(prodUrl,{cache:'no-store',headers:NWS_H});if(!prodRes.ok)continue;
      const prod=await prodRes.json();
      const text=prod.productText||'';
      afdCache[wfo]={wfo,issueTime:prod.issuanceTime||'',parsed:parseAFD(text),_mwn_fetched:new Date().toISOString()};
    }catch(e){console.warn(`[MWN-AFD] ${wfo} error: ${e.message}`);errorCount++;}
  }
  lastFetch=new Date().toISOString();fetchCount++;
  const kwLWX=afdCache.LWX?.parsed?.alertKeywords||[];
  console.log(`[MWN-AFD] Poll #${fetchCount} — LWX keywords: ${kwLWX.join(',')||'none'}`);
}

app.get('/afd',(req,res)=>res.json({offices:afdCache,alertKeywords:ALERT_KEYWORDS,_mwn_fetched:lastFetch}));
app.get('/afd/lwx',(req,res)=>res.json(afdCache.LWX||{error:'Not loaded'}));
app.get('/afd/phi',(req,res)=>res.json(afdCache.PHI||{error:'Not loaded'}));
app.get('/afd/keywords',(req,res)=>{
  const all=new Set();for(const wfo of Object.values(afdCache))for(const kw of(wfo.parsed?.alertKeywords||[]))all.add(kw);
  res.json({activeKeywords:[...all],hasSignificant:[...all].length>0,_mwn_fetched:lastFetch});
});
app.get('/status',(req,res)=>res.json({service:'mwn-afd-digest',status:'ok',lastFetch,fetchCount,errorCount,offices:Object.keys(afdCache),pollIntervalMs:POLL_INTERVAL_MS}));
app.listen(PORT,async()=>{console.log(`[MWN-AFD] on port ${PORT}`);await fetchAFDs();setInterval(fetchAFDs,POLL_INTERVAL_MS);});
