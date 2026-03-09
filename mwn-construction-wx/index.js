/**
 * MWN Construction Weather — Lightning crane ops, wind high-rise, concrete temp, frost dig.
 * GET /construction | GET /construction/crane | GET /construction/concrete | GET /construction/excavation | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=10*60*1000;
const IEM_URL='https://mesonet.agron.iastate.edu/geojson/network/MD_ASOS.geojson';
const NWS_API='https://api.weather.gov';
const NWS_H={'User-Agent':'MWN-Construction/1.0','Accept':'application/geo+json'};
let cache={},alertCache=[],lastFetch=null,fetchCount=0,errorCount=0;

async function poll(){
  try{
    const res=await fetch(IEM_URL,{cache:'no-store'});if(!res.ok)return;
    const data=await res.json();const bwi=(data.features||[]).find(f=>f.properties?.station==='KBWI');
    if(!bwi)return;const p=bwi.properties;
    const tempF=p.tmpf!=null?Math.round(parseFloat(p.tmpf)):null;
    const windMph=p.sknt!=null?Math.round(parseFloat(p.sknt)*1.15078):null;
    const gustMph=p.gust!=null?Math.round(parseFloat(p.gust)*1.15078):null;
    const vis=p.vsby!=null?parseFloat(p.vsby):null;

    cache={
      crane:{safe:gustMph<35&&vis>1,windMph,gustMph,status:gustMph>=35?'🚫 STOP — Secure cranes immediately':gustMph>=25?'⚠️ CAUTION — Monitor conditions closely':'✅ Safe for crane operations',color:gustMph>=35?'#FF0000':gustMph>=25?'#FFAA00':'#00CC00',thresholds:{halt:35,caution:25}},
      highRise:{safe:gustMph<40,status:gustMph>=40?'🚫 STOP high-rise exterior work':gustMph>=30?'⚠️ Restrict elevated work':'✅ Normal operations',color:gustMph>=40?'#FF0000':gustMph>=30?'#FFAA00':'#00CC00'},
      concrete:{canPour:tempF>=40&&tempF<=90&&gustMph<25,tempF,status:tempF<40?'🥶 TOO COLD — Concrete will not set properly':tempF>90?'☀️ TOO HOT — Rapid moisture loss':gustMph>=25?'💨 Wind will cause surface cracking':'✅ Good pour conditions',protection:tempF<50?'Blankets/heated enclosure required':tempF>85?'Wind screens + curing compound recommended':'Standard curing',color:tempF<40||tempF>90?'#FF0000':tempF<50||tempF>85?'#FFAA00':'#00CC00'},
      excavation:{frostRisk:tempF!=null&&tempF<=32,tempF,status:tempF<=25?'🥶 FROZEN GROUND — Difficult excavation':tempF<=32?'⚠️ Frost possible — check soil conditions':'✅ Normal digging conditions',color:tempF<=25?'#FF0000':tempF<=32?'#FFAA00':'#00CC00'},
      _mwn_fetched:new Date().toISOString(),
    };
  }catch(e){errorCount++;}

  // Lightning alerts
  try{const r=await fetch(`${NWS_API}/alerts/active?area=MD&event=Severe%20Thunderstorm%20Warning`,{cache:'no-store',headers:NWS_H});
    if(r.ok){const d=await r.json();if((d.features||[]).length>0)cache.crane.lightningRisk='⚡ ACTIVE THUNDERSTORM WARNING — All crane ops must stop';}}catch{}

  lastFetch=new Date().toISOString();fetchCount++;
  console.log(`[MWN-CONSTRUCTION] Poll #${fetchCount} — Crane:${cache.crane?.safe?'OK':'STOP'} Concrete:${cache.concrete?.canPour?'OK':'NO'}`);
}
app.get('/construction',(req,res)=>res.json(cache));
app.get('/construction/crane',(req,res)=>res.json({crane:cache.crane,_mwn_fetched:lastFetch}));
app.get('/construction/concrete',(req,res)=>res.json({concrete:cache.concrete,_mwn_fetched:lastFetch}));
app.get('/construction/excavation',(req,res)=>res.json({excavation:cache.excavation,_mwn_fetched:lastFetch}));
app.get('/status',(req,res)=>res.json({service:'mwn-construction-wx',status:'ok',lastFetch,fetchCount,errorCount,craneSafe:cache.crane?.safe,pollIntervalMs:POLL_INTERVAL_MS}));
app.listen(PORT,async()=>{console.log(`[MWN-CONSTRUCTION] on port ${PORT}`);await poll();setInterval(poll,POLL_INTERVAL_MS);});
