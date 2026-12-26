// Default-off shared connection budget for trusted restricted adapters.
// Process-local only. No distributed admission, retry, queue, pool or live driver.
// connectLane must reject only when no connection was allocated (or after
// disposing it). close() must resolve only once the lease is safely returned.
const lanes=["state","control","history","writer","receipt"];
const protectedLanes=new Set(["state","control"]);
const bounded=n=>Number.isSafeInteger(n)&&n>=1&&n<=64;
const held=()=>Error("restricted connection capacity held");
export function createBoundedLaneConnector({enabled=false,connectLane,maxConnections=8,reservedControl=2,laneLimits={state:2,control:2,history:4,writer:2,receipt:2}}={}){
 if(enabled!==true)return async()=>{throw held();};
 if(typeof connectLane!=="function"||!bounded(maxConnections)||!bounded(reservedControl)||reservedControl>=maxConnections||!laneLimits||Object.keys(laneLimits).length!==lanes.length||!lanes.every(k=>Object.hasOwn(laneLimits,k)&&bounded(laneLimits[k])&&laneLimits[k]<=maxConnections))throw Error("restricted connection budget configuration");
 const limits=Object.freeze({...laneLimits}),active=new Map(lanes.map(k=>[k,0]));
 let total=0,data=0;
 return async lane=>{
  if(!lanes.includes(lane))throw held();
  const ordinary=!protectedLanes.has(lane);
  if(total>=maxConnections||active.get(lane)>=limits[lane]||(ordinary&&data>=maxConnections-reservedControl))throw held();
  total++;if(ordinary)data++;active.set(lane,active.get(lane)+1);
  let released=false,closing=null,db;
  const release=()=>{if(!released){released=true;total--;if(ordinary)data--;active.set(lane,active.get(lane)-1);}};
  try{db=await connectLane(lane);}catch{release();throw held();}
  // Invalid driver results are ambiguous: do not release an unknown lease.
  if(!db||typeof db.close!=="function")throw held();
  if(typeof db.query!=="function"){
   try{await db.close();release();}catch{}
   throw held();
  }
  let busy=false,closeRequested=false;
  return Object.freeze({
   async query(statement,args=[]){
    if(released||closeRequested||busy)throw held();
    busy=true;
    try{return await db.query(statement,args);}finally{busy=false;}
   },
   close(){
    if(closing)return closing;
    // Refuse an overlapping close rather than returning a still-in-use lease.
    if(busy)return Promise.reject(held());
    closeRequested=true;
    closing=Promise.resolve().then(()=>db.close()).then(()=>{release();});
    // A failed close retains the reservation. Explicit operator/driver
    // recovery is required; do not guess that the connection disappeared.
    return closing;
   }
  });
 };
}
