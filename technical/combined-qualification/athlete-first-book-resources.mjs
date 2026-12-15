// Private, source-bound reading edition integration. Never publish or auto-cache a book.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join,basename} from "node:path";
import {createHash} from "node:crypto";
const base="https://vtrackstar.github.io/bfit/";
const expected={
 mobility:{title:"Mobility",source:"3f3da0f524ce4046d9e02cd51768a359ec90b94fdfbd4f38845bc5eac48a0791",pdf:"b3d90f67ebf928e1d6d71d9d305daeb911c6255cc599e53b91b715b459a85815",bytes:156805},
 "run-strong":{title:"Run Strong",source:"bff5aff138f6310f1fdaeccd2c502d0bf3c3d8ef68ba74e755206a51fbe36911",pdf:"2077d851867f3bbe0de6ec2d8fd24c33b4c928946e2dd078304a59a82b772d14",bytes:639387}
};
const sha=b=>createHash("sha256").update(b).digest("hex");
export function readQualifiedBookOverlay(root){
 const catalog=JSON.parse(readFileSync(join(root,"site-preview/downloads/books/catalog.json"),"utf8"));
 assert.equal(catalog.version,1);assert.equal(catalog.books.length,2);
 const books=[],files=new Map(),seen=new Set();
 for(const b of catalog.books){
  const e=expected[b.key];assert(e&&!seen.has(b.key));seen.add(b.key);
  assert.equal(b.title,e.title);assert.equal(b.source,"guides/"+b.key+"/index.html");assert.equal(b.sourceSha256,e.source);
  assert.equal(b.sourceEdition,"Source edition "+e.source.slice(0,12));assert.equal(b.guideUrl,base+"guides/"+b.key+"/");
  assert.equal(b.pdfPath,"downloads/books/"+b.key+"-"+e.pdf.slice(0,16)+".pdf");
  assert.equal(b.pdfUrl,base+b.pdfPath);assert.equal(b.pdfSha256,e.pdf);assert.equal(b.bytes,e.bytes);assert.equal(b.format,"PDF");assert.equal(b.readingOnly,true);
  const bytes=readFileSync(join(root,"site-preview",b.pdfPath));assert.equal(sha(bytes),e.pdf);assert.equal(bytes.length,e.bytes);assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
  // Only fixture-owned same-origin assets. Not a published PDF URL and never
  // inserted in the guest package's install cohort or native records.
  const path="education-books-preview/"+basename(b.pdfPath);files.set(path,bytes);
  books.push({title:b.title,key:b.key,guideUrl:b.guideUrl,href:"../"+path,filename:"BFit_"+b.key.replaceAll("-","_")+".pdf",edition:b.sourceEdition,kb:Math.ceil(b.bytes/1024),sha256:e.pdf,bytes:e.bytes});
 }
 return {books,files};
}
export function withPrivateReadingEditions(shell,books){
 assert.equal(books.length,2);assert(books.every(b=>b.href.startsWith("../education-books-preview/")));
 const anchor='if(selected==="Learn"){';assert.equal(shell.split(anchor).length,2);
 // Only this private test transform is allowed to expose preview PDFs.
 return shell.replace(anchor,()=>anchor+`if(!["127.0.0.1","localhost"].includes(location.hostname))throw Error("Private reading edition preview is not a public release");const editionIntro=card("Downloadable books","Reading editions are separate from workout downloads and saved training records. Save a PDF to your device to read it later.");for(const book of ${JSON.stringify(books)}){const bookCard=card(book.title,"PDF · "+book.kb+" KB · "+book.edition);external(bookCard,"Read online (website)",book.guideUrl);const pdf=el("a","Download "+book.title+" (PDF)");pdf.className="action";pdf.href=book.href;pdf.download=book.filename;bookCard.append(pdf);}`);
}
