// Dormant, network-free public metadata selection and rendering.
export function selectPosts(feed,now=Date.now()){
 if(!feed||feed.enabled!==true||feed.version!==1||!Array.isArray(feed.posts)||feed.posts.length>200||!Number.isFinite(now))return [];
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)?Date.parse(x):NaN;
 const updated=date(feed.updatedAt);
 if(!Number.isFinite(updated)||updated>now||now-updated>48*3600000)return [];
 const clean=[];
 for(const p of feed.posts){
  if(!p||typeof p.url!=="string"||typeof p.title!=="string"||!p.title.trim()||p.title.length>140)continue;
  const published=date(p.publishedAt);
  if(!Number.isFinite(published)||published>updated)continue;
  const pattern=p.platform==="instagram"?/^https:\/\/www\.instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]{1,64})\/?$/:p.platform==="tiktok"?/^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9._]{1,32}\/video\/(\d{1,24})\/?$/:null;
  if(!pattern||/[\s]/.test(p.url))continue;
  const id=p.url.match(pattern)?.[1];if(!id)continue;
  const key=p.platform+":"+id;
  const cross=typeof p.crossPostId==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(p.crossPostId)?p.crossPostId:null;
  clean.push({platform:p.platform,title:p.title.trim(),url:p.url,publishedAt:p.publishedAt,key,cross,published});
 }
 clean.sort((a,b)=>b.published-a.published||a.key.localeCompare(b.key));
 const seen=new Set(),crossSeen=new Set(),out=[];
 for(const p of clean){
  if(seen.has(p.key)||(p.cross&&crossSeen.has(p.cross)))continue;
  seen.add(p.key);if(p.cross)crossSeen.add(p.cross);
  out.push({platform:p.platform,title:p.title,url:p.url,publishedAt:p.publishedAt});
  if(out.length===6)break;
 }
 return out;
}

export function renderSocialFeed(root,feed,now=Date.now()){
 root.hidden=true;root.replaceChildren();
 const posts=selectPosts(feed,now);if(!posts.length)return 0;
 const doc=root.ownerDocument,h=doc.createElement("h2");h.textContent="Latest from Coach Bryan";root.append(h);
 const list=doc.createElement("ul");list.className="bfit-social-list";
 for(const p of posts){const li=doc.createElement("li"),a=doc.createElement("a");a.href=p.url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=p.title+" — "+(p.platform==="tiktok"?"TikTok":"Instagram")+" (opens in a new tab)";li.append(a);list.append(li);}
 root.append(list);root.hidden=false;return posts.length;
}
