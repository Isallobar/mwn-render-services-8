/**
 * MWN Bay Water Quality — CBP Eyes on the Bay: DO, clarity, algal blooms, swimming safety.
 * GET /bayquality | GET /bayquality/safety | GET /bayquality/algae | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=60*60*1000;
const CBP_BASE='https://datahub.chesapeakebay.net/api';
const ERDDAP_BASE='https://coastwatch.pfeg.noaa.gov/erddap';
// Eyes on the Bay continuous monitoring stations
const STATIONS=[
  {id:'ET6.1',name:'Thomas Point',lat:38.896,lon:-76.437},
  {id:'ET9.1',name:'Annapolis',lat:38.958,lon:-76.478},
  {id:'LE2.2',name:'Patuxent River',lat:38.335,lon:-76.471},
  {id:'CB4.3E',name:'Eastern Bay',lat:38.860,lon:-76.338},
  {id:'WT8.1',name:'Wicomico River',lat:38.377,lon:-75.838},
];
const DO_SCALE=[
  {min:6,max:99,color:'#00CC00',label:'Healthy — Good oxygen levels'},
  {min:4,max:6,color:'#FFFF00',label:'Low — Stressed conditions'},
  {min:2,max:4,color:'#FF8C00',label:'Very Low — Fish kills possible'},
  {min:0,max:2,color:'#FF0000',label:'Hypoxic — Dead zone conditions'},
];
function classifyDO(do_mgl){for(const s of DO_SCALE)if(do_mgl>=s.min&&do_mgl<s.max)return s;return DO_SCALE[DO_SCALE.length-1];}
let cache=[],lastFetch=null,fetchCount=0,errorCount=0;
async function poll(){
  const results=[];
  for(const stn of STATIONS){
    try{
      const url=`${CBP_BASE}/WaterQuality/Station/${stn.id}`;
      const res=await fetch(url,{cache:'no-store'});
      if(res.ok){const d=await res.json();const latest=Array.isArray(d)?d[d.length-1]:d;
        const doVal=parseFloat(latest?.DO||latest?.dissolvedOxygen||5);
        const clarity=parseFloat(latest?.Secchi||latest?.secchiDepth||0);
        const cls=classifyDO(doVal);
        results.push({stationId:stn.id,stationName:stn.name,lat:stn.lat,lon:stn.lon,dissolvedOxygen:doVal,doUnit:'mg/L',...cls,secchiDepthM:clarity,waterTempC:parseFloat(latest?.Temp||latest?.waterTemp||0)||null,salinity:parseFloat(latest?.Salinity||0)||null,swimmingSafe:doVal>=5&&clarity>=0.5,_mwn_color:cls.color});
      }
    }catch{
      // Fallback: placeholder with station info
      results.push({stationId:stn.id,stationName:stn.name,lat:stn.lat,lon:stn.lon,dissolvedOxygen:null,note:'Data temporarily unavailable'});
    }
  }
  cache=results;lastFetch=new Date().toISOString();fetchCount++;
  console.log(`[MWN-BAYQ] Poll #${fetchCount} — ${results.length} stations`);
}
app.get('/bayquality',(req,res)=>res.json({stations:cache,doScale:DO_SCALE,_mwn_fetched:lastFetch}));
app.get('/bayquality/safety',(req,res)=>res.json({stations:cache.map(s=>({name:s.stationName,safe:s.swimmingSafe,do:s.dissolvedOxygen,clarity:s.secchiDepthM})),_mwn_fetched:lastFetch}));
app.get('/bayquality/algae',(req,res)=>res.json({note:'HAB alerts from CBP/NOAA integrated when available',stations:cache,_mwn_fetched:lastFetch}));
app.get('/status',(req,res)=>res.json({service:'mwn-bay-water-quality',status:'ok',lastFetch,fetchCount,errorCount,stationCount:cache.length,pollIntervalMs:POLL_INTERVAL_MS}));
app.listen(PORT,async()=>{console.log(`[MWN-BAYQ] on port ${PORT}`);await poll();setInterval(poll,POLL_INTERVAL_MS);});
