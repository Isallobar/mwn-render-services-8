/**
 * MWN Gardening Weather — Soil temp for planting, frost risk, watering need, hardiness.
 * GET /garden | GET /garden/planting | GET /garden/frost | GET /garden/watering | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=30*60*1000;
const NWS_API='https://api.weather.gov';
const NWS_H={'User-Agent':'MWN-Garden/1.0','Accept':'application/json'};
const PLANTING_GUIDES={tomatoes:{minSoilF:60,note:'Plant after last frost, soil 60°F+'},peppers:{minSoilF:65,note:'Warm soil needed, 65°F+'},lettuce:{minSoilF:40,note:'Cool season crop, plant early spring'},peas:{minSoilF:40,note:'Direct sow as soon as soil is workable'},beans:{minSoilF:60,note:'After last frost, warm soil'},corn:{minSoilF:60,note:'Soil must be 60°F+ for germination'},squash:{minSoilF:65,note:'Wait for warm soil'},potatoes:{minSoilF:45,note:'Can plant 2-4 weeks before last frost'},};
const MD_ZONE='7a'; // Baltimore area USDA hardiness zone
let cache={},lastFetch=null,fetchCount=0,errorCount=0;

async function poll(){
  try{
    const url=`${NWS_API}/gridpoints/LWX/100,75/forecast`;
    const res=await fetch(url,{cache:'no-store',headers:NWS_H});if(!res.ok)return;
    const data=await res.json();const periods=data.properties?.periods||[];
    const tonight=periods.find(p=>/night|tonight/i.test(p.name));
    const today=periods[0];
    const lowTemp=tonight?.temperature||null;
    const highTemp=today?.temperature||null;
    const hasFrost=lowTemp!=null&&lowTemp<=32;
    const hasFreeze=lowTemp!=null&&lowTemp<=28;
    // Estimate soil temp (lags air by ~week, use crude model)
    const avgTemp=highTemp&&lowTemp?(highTemp+lowTemp)/2:null;
    const estSoilTemp=avgTemp?Math.round(avgTemp*0.8+10):null;// rough approximation

    const plantable={};
    for(const[crop,info]of Object.entries(PLANTING_GUIDES)){
      plantable[crop]={...info,canPlantNow:estSoilTemp>=info.minSoilF&&!hasFrost,currentSoilF:estSoilTemp,color:estSoilTemp>=info.minSoilF&&!hasFrost?'#00CC00':'#FF4444'};
    }
    // Watering need estimate
    const precip=/rain|shower/i.test(today?.detailedForecast||'');
    const hot=highTemp>=85;
    const wateringNeed=precip?'LOW — Rain expected':hot?'HIGH — Deep water in morning':'MODERATE — Check soil moisture';

    cache={hardinessZone:MD_ZONE,estSoilTempF:estSoilTemp,highTempF:highTemp,lowTempF:lowTemp,frostRisk:hasFrost?'YES — Protect tender plants':'No frost expected',freezeRisk:hasFreeze,plantingGuide:plantable,wateringNeed,todayForecast:today?.shortForecast||'',gardeningAdvice:hasFreeze?'🥶 Hard freeze — cover or bring in all tender plants':hasFrost?'❄️ Frost tonight — cover tomatoes, peppers, tender annuals':hot?'☀️ Hot day — water deeply in early morning, provide shade for lettuce':'🌱 Good gardening conditions',_mwn_fetched:new Date().toISOString()};
  }catch(e){errorCount++;}
  lastFetch=new Date().toISOString();fetchCount++;
  console.log(`[MWN-GARDEN] Poll #${fetchCount} — Soil ~${cache.estSoilTempF||'?'}°F, frost: ${cache.frostRisk||'?'}`);
}
app.get('/garden',(req,res)=>res.json(cache));
app.get('/garden/planting',(req,res)=>res.json({guide:cache.plantingGuide,soilTemp:cache.estSoilTempF,zone:MD_ZONE,_mwn_fetched:lastFetch}));
app.get('/garden/frost',(req,res)=>res.json({frostRisk:cache.frostRisk,freezeRisk:cache.freezeRisk,lowTemp:cache.lowTempF,advice:cache.gardeningAdvice,_mwn_fetched:lastFetch}));
app.get('/garden/watering',(req,res)=>res.json({need:cache.wateringNeed,highTemp:cache.highTempF,_mwn_fetched:lastFetch}));
app.get('/status',(req,res)=>res.json({service:'mwn-gardening-wx',status:'ok',lastFetch,fetchCount,errorCount,soilTemp:cache.estSoilTempF,pollIntervalMs:POLL_INTERVAL_MS}));
app.listen(PORT,async()=>{console.log(`[MWN-GARDEN] on port ${PORT}`);await poll();setInterval(poll,POLL_INTERVAL_MS);});
