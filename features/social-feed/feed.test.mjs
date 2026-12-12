import {selectPosts,renderSocialFeed} from './feed.mjs';
function runTests(select,render){
 const now=Date.parse("2026-12-10T20:00:00Z"),stamp="2026-12-10T19:00:00Z",base={platform:"tiktok",url:"https://www.tiktok.com/@coach/video/123",title:"Acceleration",publishedAt:stamp},ig={platform:"instagram",url:"https://www.instagram.com/reel/abc/",title:"Acceleration",publishedAt:stamp},feed={version:1,enabled:true,updatedAt:stamp,posts:[base,ig]};
 let count=0;const check=(ok,label)=>{if(!ok)throw Error(label);count++};
 check(select(feed,now).length===2,"two posts");
 check(select({...feed,enabled:false},now).length===0,"disabled");
 check(select({...feed,updatedAt:"2026-12-07T19:00:00Z"},now).length===0,"stale");
 check(select({...feed,updatedAt:"2026-12-11T19:00:00Z"},now).length===0,"future");
 check(select({...feed,posts:[]},now).length===0,"empty");
 check(select({...feed,posts:[base,{...base,url:base.url+"/"}]},now).length===1,"duplicate");
 check(select({...feed,posts:[{...base,crossPostId:"x"},{...ig,crossPostId:"x"}]},now).length===1,"crosspost");
 check(select({...feed,posts:[{...base,url:"https://www.tiktok.com.evil.example/@coach/video/123"},{...ig,url:"javascript:alert(1)"},{...ig,url:"https://user@www.instagram.com/reel/abc/"},{...ig,url:ig.url+"\n"}]},now).length===0,"unsafe links");
 check(select({...feed,posts:[{...base,publishedAt:"2026-12-11T00:00:00Z"}]},now).length===0,"future post");
 check(select({...feed,posts:Array.from({length:10},(_,i)=>({...base,url:"https://www.tiktok.com/@coach/video/"+i}))},now).length===6,"limit");
 check(select({...feed,posts:[{...base,publishedAt:"2026-12-09T19:00:00Z"},ig]},now)[0].platform==="instagram","newest first");
 const doc={createElement(tag){return {tag,children:[],append(x){this.children.push(x)},textContent:""}}},root={ownerDocument:doc,children:[],replaceChildren(){this.children=[]},append(x){this.children.push(x)}};
 check(render(root,feed,now)===2&&!root.hidden&&root.children[1].children.length===2,"render");
 check(render(root,{...feed,enabled:false},now)===0&&root.hidden&&root.children.length===0,"clear and hide");
 check(render(root,{...feed,posts:[{...base,title:"<script>bad</script>"}]},now)===1&&root.children[1].children[0].children[0].textContent.startsWith("<script>"),"literal text");
 return count;
}
console.log(runTests(selectPosts,renderSocialFeed)+' assertions passed');
