/**
 * MWN ISS Tracker — NASA pass predictions for Maryland.
 * GET /iss | GET /iss/next | GET /iss/visible | GET /iss/position | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=30*60*1000;
// NASA Spot the Station doesn't have a clean JSON API, use Open Notify + N2YO
const ISS_POS_URL='http://api.open-notify.org/iss-now.json';
const N2YO_PASSES='https://api.n2yo.com/rest/v1/satellite/visualpasses/25544';
// Heavens-Above predictions scrape or compute from TLE
// Use simplified approach: ISS position + MD visibility window calculation
const MD_LAT=39.0,MD_LON=-77.0,MD_ALT=150;
let passCache=[],posCache=null,lastFetch=null,fetchCount=0,errorCount=0;

async function fetchISS(){
  // Current position
  try{const r=await fetch(ISS_POS_URL,{cache:'no-store'});if(r.ok){const d=await r.json();posCache={lat:parseFloat(d.iss_position.latitude),lon:parseFloat(d.iss_position.longitude),timestamp:d.timestamp,distFromMD:Math.round(haversine(MD_LAT,MD_LON,parseFloat(d.iss_position.latitude),parseFloat(d.iss_position.longitude)))};}
  }catch{}
  // Passes — try N2YO (free tier: 300 req/hr)
  const N2YO_KEY=process.env.N2YO_KEY||'';
  if(N2YO_KEY){
    try{const url=`${N2YO_PASSES}/${MD_LAT}/${MD_LON}/${MD_ALT}/7/20/&apiKey=${N2YO_KEY}`;
      const r=await fetch(url,{cache:'no-store'});if(r.ok){const d=await r.json();
        passCache=(d.passes||[]).map(p=>({startTime:new Date(p.startUTC*1000).toISOString(),endTime:new Date(p.endUTC*1000).toISOString(),duration:p.duration+'s',startDir:p.startAzCompass,maxEl:p.maxEl+'°',magnitude:p.mag,visible:p.maxEl>=10,note:p.maxEl>=40?'EXCELLENT PASS — high overhead':p.maxEl>=20?'Good pass — easy to spot':'Low pass — look near horizon'}));
      }
    }catch{}
  }
  lastFetch=new Date().toISOString();fetchCount++;
  console.log(`[MWN-ISS] Poll #${fetchCount} — ISS at ${posCache?.lat?.toFixed(1)||'?'},${posCache?.lon?.toFixed(1)||'?'}, ${passCache.length} upcoming passes`);
}
function haversine(lat1,lon1,lat2,lon2){const R=3959,dLat=(lat2-lat1)*Math.PI/180,dLon=(lon2-lon1)*Math.PI/180;const a=Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
app.get('/iss',(req,res)=>res.json({position:posCache,upcomingPasses:passCache,_mwn_fetched:lastFetch}));
app.get('/iss/next',(req,res)=>{const next=passCache.find(p=>new Date(p.startTime)>new Date());res.json({nextPass:next||null,_mwn_fetched:lastFetch});});
app.get('/iss/visible',(req,res)=>res.json({passes:passCache.filter(p=>p.visible),_mwn_fetched:lastFetch}));
app.get('/iss/position',(req,res)=>res.json({position:posCache,_mwn_fetched:lastFetch}));
app.get('/status',(req,res)=>res.json({service:'mwn-iss-tracker',status:'ok',lastFetch,fetchCount,errorCount,hasN2YOKey:!!process.env.N2YO_KEY,upcomingPasses:passCache.length,pollIntervalMs:POLL_INTERVAL_MS,note:process.env.N2YO_KEY?'Full pass predictions':'Position only — add N2YO_KEY for pass predictions (free at n2yo.com)'}));
app.listen(PORT,async()=>{console.log(`[MWN-ISS] on port ${PORT}`);await fetchISS();setInterval(fetchISS,POLL_INTERVAL_MS);});
