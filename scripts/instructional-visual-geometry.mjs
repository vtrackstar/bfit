import fs from 'node:fs';
const fixtures=[
  [
    "wall",
    "milestones/first-push-up/index.html",
    "M105.259 52.690L110 66.921L137.500 149.461L154.000 198.984L165 232",
    [
      [
        110,
        66.921
      ],
      [
        137.5,
        149.461
      ],
      [
        154,
        198.984
      ],
      [
        165,
        232
      ]
    ],
    [
      87,
      52.2,
      34.8
    ]
  ],
  [
    "incline",
    "milestones/first-push-up/index.html",
    "L106 63L178.227 111.5L221.563 140.6L250.454 160",
    [
      [
        106,
        63
      ],
      [
        178.227,
        111.5
      ],
      [
        221.563,
        140.6
      ],
      [
        250.454,
        160
      ]
    ],
    [
      87,
      52.2,
      34.8
    ]
  ],
  [
    "floor",
    "milestones/first-push-up/index.html",
    "L86 109L169.179 134.5L219.086 149.8L252.358 160",
    [
      [
        86,
        109
      ],
      [
        169.179,
        134.5
      ],
      [
        219.086,
        149.8
      ],
      [
        252.358,
        160
      ]
    ],
    [
      87,
      52.2,
      34.8
    ]
  ],
  [
    "pull-up bottom arm",
    "milestones/first-pull-up/index.html",
    "M110 50L121.074 87.395L133 127.666",
    [
      [
        110,
        50
      ],
      [
        121.074,
        87.395
      ],
      [
        133,
        127.666
      ]
    ],
    [
      39,
      42
    ]
  ],
  [
    "pull-up top arm",
    "milestones/first-pull-up/index.html",
    "M410 50L408.291 88.963L433 55",
    [
      [
        410,
        50
      ],
      [
        408.291,
        88.963
      ],
      [
        433,
        55
      ]
    ],
    [
      39,
      42
    ]
  ],
  [
    "chair seated",
    "guides/50-plus/example-week.html",
    "L78 90L48 130L93 130L93 175",
    [
      [
        78,
        90
      ],
      [
        48,
        130
      ],
      [
        93,
        130
      ],
      [
        93,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "chair standing",
    "guides/50-plus/example-week.html",
    "M253 26V35V85V130V175",
    [
      [
        253,
        35
      ],
      [
        253,
        85
      ],
      [
        253,
        130
      ],
      [
        253,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "front hip",
    "guides/mobility/example-week.html",
    "M173 78V138H113",
    [
      [
        173,
        78
      ],
      [
        173,
        138
      ],
      [
        113,
        138
      ]
    ],
    [
      60,
      60
    ]
  ],
  [
    "rear hip",
    "guides/mobility/example-week.html",
    "M143 78H83V18",
    [
      [
        143,
        78
      ],
      [
        83,
        78
      ],
      [
        83,
        18
      ]
    ],
    [
      60,
      60
    ]
  ],
  [
    "hip hinge",
    "guides/foundation/example-week.html",
    "L120 68.287L77 93.805L103 130.548L96 175",
    [
      [
        120,
        68.287
      ],
      [
        77,
        93.805
      ],
      [
        103,
        130.548
      ],
      [
        96,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "squat",
    "guides/foundation/example-week.html",
    "L239 79.428L219 125.254L263 134.689L243 175",
    [
      [
        239,
        79.428
      ],
      [
        219,
        125.254
      ],
      [
        263,
        134.689
      ],
      [
        243,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "pistol supported body",
    "milestones/first-pistol-squat/guide-preview.js",
    "L104.131 76.113L83 121.428L125 137.583L100 175",
    [
      [
        104.131,
        76.113
      ],
      [
        83,
        121.428
      ],
      [
        125,
        137.583
      ],
      [
        100,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "pistol supported free",
    "milestones/first-pistol-squat/guide-preview.js",
    "M83 121.428L126.3 133.681L169.6 145.933",
    [
      [
        83,
        121.428
      ],
      [
        126.3,
        133.681
      ],
      [
        169.6,
        145.933
      ]
    ],
    [
      45,
      45
    ]
  ],
  [
    "pistol supported arm",
    "milestones/first-pistol-squat/guide-preview.js",
    "M104.131 76.113L121.204 89.988L143 87",
    [
      [
        104.131,
        76.113
      ],
      [
        121.204,
        89.988
      ],
      [
        143,
        87
      ]
    ],
    [
      22,
      22
    ]
  ],
  [
    "pistol full body",
    "milestones/first-pistol-squat/guide-preview.js",
    "L113.537 119.238L94 165.263L135 146.716L100 175",
    [
      [
        113.537,
        119.238
      ],
      [
        94,
        165.263
      ],
      [
        135,
        146.716
      ],
      [
        100,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "pistol full free",
    "milestones/first-pistol-squat/guide-preview.js",
    "M94 165.263L137.873 155.255L181.746 145.247",
    [
      [
        94,
        165.263
      ],
      [
        137.873,
        155.255
      ],
      [
        181.746,
        145.247
      ]
    ],
    [
      45,
      45
    ]
  ],
  [
    "pistol full arm",
    "milestones/first-pistol-squat/guide-preview.js",
    "M113.537 119.238L135.537 119.238L157.537 119.238",
    [
      [
        113.537,
        119.238
      ],
      [
        135.537,
        119.238
      ],
      [
        157.537,
        119.238
      ]
    ],
    [
      22,
      22
    ]
  ],
  [
    "overhead shallow body",
    "guides/mobility/example-week.html",
    "L104 49.203L88 96.574L115 132.574L100 175",
    [
      [
        104,
        49.203
      ],
      [
        88,
        96.574
      ],
      [
        115,
        132.574
      ],
      [
        100,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "overhead shallow arm",
    "guides/mobility/example-week.html",
    "M104 49.203L102 27.294L100 5.385",
    [
      [
        104,
        49.203
      ],
      [
        102,
        27.294
      ],
      [
        100,
        5.385
      ]
    ],
    [
      22,
      22
    ]
  ],
  [
    "overhead deep body",
    "guides/mobility/example-week.html",
    "L105.101 108.663L88 155.647L131 142.381L100 175",
    [
      [
        105.101,
        108.663
      ],
      [
        88,
        155.647
      ],
      [
        131,
        142.381
      ],
      [
        100,
        175
      ]
    ],
    [
      50,
      45,
      45
    ]
  ],
  [
    "overhead deep arm",
    "guides/mobility/example-week.html",
    "M105.101 108.663L102.551 86.811L100 64.96",
    [
      [
        105.101,
        108.663
      ],
      [
        102.551,
        86.811
      ],
      [
        100,
        64.96
      ]
    ],
    [
      22,
      22
    ]
  ]
];
function validate(src,fixtures){const results=[];for(const [name,path,signature,pts,expected] of fixtures){if(!src[path].includes(signature))throw Error("Source geometry changed: "+name);const lengths=pts.slice(1).map((p,i)=>Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1]));if(lengths.some((x,i)=>Math.abs(x-expected[i])>.015))throw Error("Geometry mismatch: "+name+" "+lengths);results.push({name,lengths:lengths.map(x=>+x.toFixed(3))})}const extract=s=>[...s.matchAll(/<svg\b[\s\S]*?<\/svg>/g)].map(m=>m[0]).find(x=>x.includes('aria-labelledby="bone-title bone-desc"'));const a=extract(src["guides/50-plus/index.html"]),b=extract(src["guides/50-plus/example-week.html"]);if(!a||a!==b||!a.includes("three-dimensional network of plates and rods"))throw Error("Bone scope or duplicate mismatch");return results}
const src=Object.fromEntries([...new Set(fixtures.map(x=>x[1]).concat('guides/50-plus/index.html'))].map(p=>[p,fs.readFileSync(p,'utf8')]));
console.log(JSON.stringify(validate(src,fixtures),null,2));
const pistolFixtures=fixtures.filter(f=>f[0].startsWith("pistol "));
for(const type of ["supported","full"]){const body=pistolFixtures.find(f=>f[0]==="pistol "+type+" body")[3],free=pistolFixtures.find(f=>f[0]==="pistol "+type+" free")[3],arm=pistolFixtures.find(f=>f[0]==="pistol "+type+" arm")[3];const [shoulder,hip,knee,ankle]=body;const inclination=Math.atan2(shoulder[0]-hip[0],hip[1]-shoulder[1])*180/Math.PI;if((hip[1]>knee[1])!==(type==="full")||Math.abs(inclination-(type==="full"?23:25))>.01||free.at(-1)[1]>=185||ankle[1]!==175)throw Error("Pistol depth, inclination or contact changed: "+type);if(type==="supported"&&(arm.at(-1)[0]!==143||arm.at(-1)[1]!==87))throw Error("Support contact changed");}


for(const type of ["shallow","deep"]){const body=fixtures.find(f=>f[0]==="overhead "+type+" body")[3],arm=fixtures.find(f=>f[0]==="overhead "+type+" arm")[3];const [shoulder,hip,knee,ankle]=body;const [start,elbow,hand]=arm;const cross=(elbow[0]-start[0])*(hand[1]-start[1])-(elbow[1]-start[1])*(hand[0]-start[0]);if((hip[1]>knee[1])!==(type==="deep")||Math.abs(cross)>.05||hand[0]!==ankle[0]||ankle[1]!==175||hand[1]>=shoulder[1])throw Error("Overhead squat depth, reach or contact geometry changed: "+type);}

// The floor and incline figures face left, so the fingers should extend left from each wrist.
const push=src["milestones/first-push-up/index.html"];
for(const [name,pattern,wrist] of [["incline",/M106 63L106 99L106 135H(\d+)/,106],["floor",/M86 109L86 145L86 181H(\d+)/,86]]){const match=push.match(pattern);if(!match||wrist-Number(match[1])!==13)throw Error("Push-up hand orientation/contact changed: "+name);}

if(process.argv.includes('--render')){
 const {chromium}=await import('playwright');
 const svgTags=s=>[...s.matchAll(/<svg\b[\s\S]*?<\/svg>/g)].map(m=>m[0]);
 const named=(p,id)=>svgTags(src[p].match(new RegExp('<figure data-bfit-visual="'+id+'"[\\s\\S]*?<\\/figure>'))[0])[0];
 const pistol=src["milestones/first-pistol-squat/guide-preview.js"].match(/function supportedSquatFigure\(\)[^\n]+/)[0].match(/figure\.innerHTML=("(?:\\.|[^"\\])*");/);
 const figs=[
 ...svgTags(src["milestones/first-push-up/index.html"].match(/function positionDiagram\(\)[^\n]+/)[0]).map((z,i)=>["push-up-"+i,z]),
 ["pull-up",svgTags(src["milestones/first-pull-up/index.html"]).find(z=>z.includes("Front view of the pull-up"))],
 ["chair",named("guides/50-plus/example-week.html","chair-rise-positions")],
 ["bone",svgTags(src["guides/50-plus/index.html"]).find(z=>z.includes('aria-labelledby="bone-title bone-desc"'))],
 ["90-90",named("guides/mobility/example-week.html","ninety-hip-rotation")],
 ["overhead-squat",named("guides/mobility/example-week.html","unloaded-overhead-squat")],
 ["squat-hinge",named("guides/foundation/example-week.html","squat-vs-hip-hinge")],
 ["pistol",JSON.parse(pistol[1])]
 ];
 const browser=await chromium.launch();let count=0;
 try{for(const [name,svg] of figs)for(const width of [260,320,560]){
  if(!svg||!svg.includes('role="img"')||!(/aria-label(?:ledby)?=/.test(svg))||/<(?:image|foreignObject|script)\b/i.test(svg))throw Error(name+' invalid illustration semantics');
  const p=await browser.newPage({viewport:{width:width+32,height:950}});
  try{await p.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:16px;font:16px system-ui}svg{display:block;width:100%;height:auto}</style>'+svg);
   const g=await p.locator('svg').evaluate(e=>{const b=e.viewBox.baseVal,labels=[...e.querySelectorAll('text')].map(t=>{const q=t.getBBox();return {text:t.textContent,x:q.x,y:q.y,w:q.width,h:q.height}});return {outside:labels.filter(t=>t.x<-.5||t.y<-.5||t.x+t.w>b.width+.5||t.y+t.h>b.height+.5),overlap:labels.flatMap((a,i)=>labels.slice(i+1).filter(b=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>3&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>3).map(b=>[a.text,b.text])),scroll:document.documentElement.scrollWidth,viewport:innerWidth};});
   if(g.outside.length||g.overlap.length||g.scroll>g.viewport+1)throw Error(name+' '+width+' '+JSON.stringify(g));count++;
  }finally{await p.close()}
 }console.log('PASS '+count+' isolated SVG rendering checks');}finally{await browser.close()}
}
