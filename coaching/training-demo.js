(() => {
'use strict';
const root=document.querySelector('#coaching-dashboard');
if(!root)return;
const historical=[{week:1,load:30,reps:[10,10,10],attended:3},{week:2,load:35,reps:[10,10,10],attended:3},{week:3,load:40,reps:[10,10,10],attended:2}];
const scenarios={
strength:{label:'Getting stronger',load:45,reps:[10,10,10],attended:3,effort:'Could do about three more reps after the last set',note:'The squats felt easier this week.',reply:'You finished all three sets and had a few reps left. Send me a short clip of your last set so I can see how those final reps look before we try a heavier weight.',next:'Friday: 45 lb pending clip review; consider 50 lb if appropriate.'},
difficulty:{label:'Struggling to finish sets',load:45,reps:[10,8,6],attended:3,effort:'At my limit on the last set',note:'I struggled to finish the last two sets.',reply:'I’d like to know how long you rested between sets and what else you trained this week. Let’s keep the weight at 45 lb for now and see whether a longer rest helps. We can lower it if needed.',next:'Friday: keep 45 lb for now, review rest and adjust down if needed.'},
schedule:{label:'Missed workout',load:null,reps:null,attended:2,effort:'Not recorded',note:'My shift ran late on Friday. Saturday mornings usually work better for me.',reply:'You got both shorter workouts in. Let’s keep those where they are and move Friday’s longer workout to Saturday morning. We’ll check what weight makes sense when you return.',next:'Move Friday’s session to Saturday; confirm appropriate weight on return.'},
fatigue:{label:'Low workout energy',load:45,reps:[10,9,8],attended:3,effort:'Very challenging',note:'I was hungry and tired halfway through my workout.',reply:'I’d like to understand how you’ve been sleeping, what you’ve eaten and how your other workouts felt. Let’s hold off on increasing the weight while we work through that.',next:'Hold progression; review sleep, recent training and eating habits, then adjust as needed.'}
};
const selector=root.querySelector('#training-scenario'),output=root.querySelector('#training-output'),status=root.querySelector('#training-status');
let view='workout',key='strength';
const label=v=>v===null?'Not recorded':v+' lb';
const reps=r=>r?r.join(' / '):'Not recorded';
const chart=rows=>{
 const points=rows.filter(r=>r.load!==null).map(r=>({week:r.week,load:r.load,x:48+(r.week-1)*90,y:128-(r.load-20)*3.2}));
 return '<svg class="training-chart" viewBox="0 0 350 158" role="img" aria-label="Recorded Friday squat weights; values in the table below">'+[20,30,40,50].map(n=>'<line x1="36" x2="335" y1="'+(128-(n-20)*3.2)+'" y2="'+(128-(n-20)*3.2)+'" stroke="#cbd6d0"/><text x="30" y="'+(132-(n-20)*3.2)+'" text-anchor="end" font-size="11" fill="#344c40">'+n+'</text>').join('')+'<polyline fill="none" stroke="#245c3e" stroke-width="3" points="'+points.map(p=>p.x+','+p.y).join(' ')+'"/>'+points.map(p=>'<circle data-week="'+p.week+'" data-load="'+p.load+'" cx="'+p.x+'" cy="'+p.y+'" r="4" fill="#245c3e"/>').join('')+[1,2,3,4].map(n=>'<text x="'+(48+(n-1)*90)+'" y="149" text-anchor="middle" font-size="11" fill="#344c40">Week '+n+'</text>').join('')+'</svg>';
};
function render(){
 const s=scenarios[key],rows=[...historical,{week:4,...s}],attended=rows.reduce((a,r)=>a+r.attended,0),latest=rows.filter(r=>r.load!==null).at(-1),total=s.reps?s.reps.reduce((a,b)=>a+b,0):null;
 root.querySelectorAll('[data-training-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.trainingView===view)));
 selector.value=key;
 const note='<p><strong>Your note:</strong> “'+s.note+'”</p>';
 if(view==='workout')output.innerHTML='<h3>Week 4 · Friday · Full-body strength</h3><p>Monday and Wednesday: 25 minutes each. Friday: 45 minutes.</p><table><caption>Friday’s planned exercises</caption><thead><tr><th scope="col">Exercise</th><th scope="col">Plan</th><th scope="col">Weight</th></tr></thead><tbody><tr><th scope="row">Goblet squat</th><td>3 × 10</td><td>45 lb</td></tr><tr><th scope="row">Dumbbell bench press</th><td>3 × 10</td><td>25 lb each</td></tr><tr><th scope="row">Seated cable row</th><td>3 × 12</td><td>50 lb</td></tr><tr><th scope="row">Plank</th><td>2 × 30 sec</td><td>Bodyweight</td></tr></tbody></table><p>3 × 10 means three groups (sets) of ten repetitions. We’re tracking the squat in this example.</p><div class="training-summary"><h4>Recorded squat sets</h4><p>'+ (s.load===null?'Friday’s whole session was missed.': 'Weight used: '+label(s.load))+'</p><p data-training-reps>'+reps(s.reps)+'</p><p>Effort: '+s.effort+'</p>'+note+'</div>';
 else if(view==='progress')output.innerHTML='<h3>Four-week progress</h3><p data-training-attendance><strong>'+attended+' of 12 scheduled workouts attended ('+Math.round(attended/12*100)+'%)</strong> · Three scheduled workouts per week over four weeks.</p><p>Latest recorded squat weight: <strong data-training-latest>'+label(latest.load)+'</strong></p>'+chart(rows)+'<table><caption>Recorded Friday squat weight and reps (lb); weekly attendance</caption><thead><tr><th scope="col">Week</th><th scope="col">Weight</th><th scope="col">Reps</th><th scope="col">Attended</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+r.week+'</th><td>'+label(r.load)+'</td><td>'+reps(r.reps)+'</td><td>'+r.attended+'/3</td></tr>').join('')+'</tbody></table><p>Week 3’s missed session was Wednesday, not Friday.</p><p data-training-total>'+(total===null?'Friday’s squat session was not recorded.':total+' of 30 planned squat reps completed in Week 4.')+'</p><p>I look at the weight, reps and effort together when reviewing progress.</p>';
 else output.innerHTML='<h3>Week 4 check-in</h3>'+note+'<h4>My response</h4><p data-training-reply>'+s.reply+'</p><div class="training-summary"><h4>Week 5 adjustment</h4><p data-training-next>'+s.next+'</p></div>'+(key==='fatigue'?'<p>See how I’d review the same client’s eating routine in the <a href="#nutrition-example">nutrition example</a>.</p>':'');
 status.textContent=s.label+' — '+({workout:'Your workout',progress:'Your progress',review:'Your check-in'}[view])+' updated.';
}
root.querySelectorAll('[data-training-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.trainingView;render()}));
selector.addEventListener('change',()=>{if(Object.hasOwn(scenarios,selector.value)){key=selector.value;render()}});
root.querySelector('#training-reset').addEventListener('click',()=>{view='workout';key='strength';render()});
render();
})();