/**
 * MWN NBM Probabilities — National Blend of Models: >1" rain, >2" snow, thunder, gusts.
 * THE most underused NWS product.
 * GET /nbm | GET /nbm/rain | GET /nbm/snow | GET /nbm/thunder | GET /nbm/wind | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=15*60*1000;
const NWS_API='https://api.weather.gov';
const NWS_H={'User-Agent':'MWN-NBM/1.0 (marylandweathernetwork@gmail.com)',Accept:'application/json'};
const MD_POINTS=[
  {name:'Baltimore',wfo:'LWX',x:100,y:75},{name:'Frederick',wfo:'LWX',x:87,y:82},
  {name:'Hagerstown',wfo:'LWX',x:78,y:88},{name:'Cumberland',wfo:'LWX',x:62,y:90},
  {name:'Annapolis',wfo:'LWX',x:104,y:70},{name:'Salisbury',wfo:'PHI',x:55,y:31},
  {name:'DC Metro',wfo:'LWX',x:94,y:72},{name:'Waldorf',wfo:'LWX',x:98,y:62},
];
let nbmCache={},lastFetch=null,fetchCount=0,errorCount=0;

function parseProb(gridProps,field){
  const series=gridProps[field]?.values||[];if(series.length===0)return[];
  return series.slice(0,48).map(v=>({validTime:v.validTime,value:v.value}));
}

async function poll(){
  for(let i=0;i<MD_POINTS.length;i+=3){
    const batch=MD_POINTS.slice(i,i+3);
    await Promise.allSettled(batch.map(async pt=>{
      try{
        const url=`${NWS_API}/gridpoints/${pt.wfo}/${pt.x},${pt.y}`;
        const r=await fetch(url,{cache:'no-store',headers:NWS_H});if(!r.ok)return;
        const d=await r.json();const p=d.properties||{};
        nbmCache[pt.name]={
          name:pt.name,
          probabilityOfPrecipitation:parseProb(p,'probabilityOfPrecipitation'),
          probabilityOfThunder:parseProb(p,'probabilityOfThunder'),
          quantitativePrecipitation:parseProb(p,'quantitativePrecipitation'),
          snowfallAmount:parseProb(p,'snowfallAmount'),
          iceAccumulation:parseProb(p,'iceAccumulation'),
          windGust:parseProb(p,'windGust').map(v=>({...v,valueMph:v.value!=null?Math.round(v.value*0.621371):null})),
          maxTemperature:parseProb(p,'maxTemperature').map(v=>({...v,valueF:v.value!=null?Math.round(v.value*9/5+32):null})),
          minTemperature:parseProb(p,'minTemperature').map(v=>({...v,valueF:v.value!=null?Math.round(v.value*9/5+32):null})),
          _mwn_fetched:new Date().toISOString(),
        };
      }catch{errorCount++;}
    }));
    await new Promise(r=>setTimeout(r,500));
  }
  lastFetch=new Date().toISOString();fetchCount++;
  console.log(`[MWN-NBM] Poll #${fetchCount} — ${Object.keys(nbmCache).length}/${MD_POINTS.length} points cached`);
}

function extractMax(field,subField){
  let max=0;for(const pt of Object.values(nbmCache)){const series=pt[field]||[];for(const v of series){const val=subField?v[subField]:v.value;if(val>max)max=val;}}return max;
}

app.get('/nbm',(req,res)=>res.json({points:nbmCache,_mwn_fetched:lastFetch}));
app.get('/nbm/rain',(req,res)=>{
  const rain={};for(const[k,v]of Object.entries(nbmCache))rain[k]={name:k,precip:v.probabilityOfPrecipitation,qpf:v.quantitativePrecipitation};
  res.json({rain,maxPrecipProb:extractMax('probabilityOfPrecipitation'),_mwn_fetched:lastFetch});
});
app.get('/nbm/snow',(req,res)=>{
  const snow={};for(const[k,v]of Object.entries(nbmCache))snow[k]={name:k,snowfall:v.snowfallAmount,ice:v.iceAccumulation};
  res.json({snow,_mwn_fetched:lastFetch});
});
app.get('/nbm/thunder',(req,res)=>{
  const thunder={};for(const[k,v]of Object.entries(nbmCache))thunder[k]={name:k,probability:v.probabilityOfThunder};
  res.json({thunder,maxThunderProb:extractMax('probabilityOfThunder'),_mwn_fetched:lastFetch});
});
app.get('/nbm/wind',(req,res)=>{
  const wind={};for(const[k,v]of Object.entries(nbmCache))wind[k]={name:k,gusts:v.windGust};
  res.json({wind,maxGustMph:extractMax('windGust','valueMph'),_mwn_fetched:lastFetch});
});
app.get('/status',(req,res)=>res.json({service:'mwn-nbm-probabilities',status:'ok',lastFetch,fetchCount,errorCount,pointsCached:Object.keys(nbmCache).length,pollIntervalMs:POLL_INTERVAL_MS}));
app.listen(PORT,async()=>{console.log(`[MWN-NBM] on port ${PORT}`);await poll();setInterval(poll,POLL_INTERVAL_MS);});
