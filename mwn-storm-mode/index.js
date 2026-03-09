/**
 * MWN Storm Mode — SPC mesoanalysis: CAPE, shear, STP, SCP. Supercell vs squall line.
 * GET /stormmode | GET /stormmode/params | GET /stormmode/type | GET /status
 */
const express=require('express'),cors=require('cors'),app=express();app.use(cors());
const PORT=process.env.PORT||3000,POLL_INTERVAL_MS=10*60*1000;
const SPC_MESO_BASE='https://www.spc.noaa.gov/exper/mesoanalysis';
// SPC mesoanalysis parameter images
const PARAMS={
  sbcape:{name:'Surface-Based CAPE',url:`${SPC_MESO_BASE}/s19/sbcp/sbcp.gif`,unit:'J/kg'},
  mlcape:{name:'Mixed-Layer CAPE',url:`${SPC_MESO_BASE}/s19/mlcp/mlcp.gif`,unit:'J/kg'},
  shr6:{name:'0-6km Bulk Shear',url:`${SPC_MESO_BASE}/s19/shr6/shr6.gif`,unit:'kts'},
  shr1:{name:'0-1km Bulk Shear',url:`${SPC_MESO_BASE}/s19/shr1/shr1.gif`,unit:'kts'},
  srh1:{name:'0-1km Storm-Relative Helicity',url:`${SPC_MESO_BASE}/s19/srh1/srh1.gif`,unit:'m²/s²'},
  srh3:{name:'0-3km Storm-Relative Helicity',url:`${SPC_MESO_BASE}/s19/srh3/srh3.gif`,unit:'m²/s²'},
  stp:{name:'Significant Tornado Parameter',url:`${SPC_MESO_BASE}/s19/stp/stp.gif`,unit:''},
  scp:{name:'Supercell Composite',url:`${SPC_MESO_BASE}/s19/scp/scp.gif`,unit:''},
  lllr:{name:'0-3km Lapse Rate',url:`${SPC_MESO_BASE}/s19/lllr/lllr.gif`,unit:'°C/km'},
  mllr:{name:'700-500mb Lapse Rate',url:`${SPC_MESO_BASE}/s19/lr75/lr75.gif`,unit:'°C/km'},
};
const MODE_THRESHOLDS={
  discreteSupercell:{minCAPE:1500,minShr6:35,minSCP:4,label:'DISCRETE SUPERCELLS',color:'#FF0000',risk:'Tornado, large hail, damaging wind'},
  organizedSupercell:{minCAPE:1000,minShr6:25,minSCP:1,label:'ORGANIZED STORMS / POSSIBLE SUPERCELLS',color:'#FF8C00',risk:'Hail, strong wind, isolated tornado'},
  squallLine:{minCAPE:500,minShr6:15,label:'SQUALL LINE / QLCS',color:'#FFAA00',risk:'Damaging wind gusts, brief tornadoes'},
  elevated:{minCAPE:200,label:'ELEVATED/WEAK STORMS',color:'#FFFF00',risk:'Heavy rain, lightning'},
  none:{label:'NO SIGNIFICANT CONVECTIVE THREAT',color:'#00CC00',risk:'None'},
};
let paramCache={},lastFetch=null,fetchCount=0,errorCount=0;

async function poll(){
  for(const[key,param]of Object.entries(PARAMS)){
    try{const r=await fetch(param.url,{method:'HEAD',cache:'no-store'});paramCache[key]={...param,available:r.ok,_mwn_checked:new Date().toISOString()};}
    catch{paramCache[key]={...param,available:false};}
  }
  lastFetch=new Date().toISOString();fetchCount++;
  const avail=Object.values(paramCache).filter(p=>p.available).length;
  console.log(`[MWN-STORMMODE] Poll #${fetchCount} — ${avail}/${Object.keys(PARAMS).length} mesoanalysis products available`);
}
app.get('/stormmode',(req,res)=>res.json({params:paramCache,modeThresholds:MODE_THRESHOLDS,_mwn_fetched:lastFetch,usage:'Image URLs render directly — overlay on map or analyze visually. Automated mode determination requires GRIB mesoanalysis data.'}));
app.get('/stormmode/params',(req,res)=>res.json({params:Object.entries(paramCache).map(([k,v])=>({key:k,name:v.name,imageUrl:v.url,available:v.available})),_mwn_fetched:lastFetch}));
app.get('/stormmode/type',(req,res)=>res.json({thresholds:MODE_THRESHOLDS,note:'Visual interpretation from mesoanalysis imagery required — check STP and SCP images',_mwn_fetched:lastFetch}));
app.get('/status',(req,res)=>res.json({service:'mwn-storm-mode',status:'ok',lastFetch,fetchCount,errorCount,availableParams:Object.values(paramCache).filter(p=>p.available).length,pollIntervalMs:POLL_INTERVAL_MS}));
app.listen(PORT,async()=>{console.log(`[MWN-STORMMODE] on port ${PORT}`);await poll();setInterval(poll,POLL_INTERVAL_MS);});
