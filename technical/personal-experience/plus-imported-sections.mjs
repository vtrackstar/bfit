import {buildIntegratedHistoricalViews} from "../workout-import/history-integration-candidate.mjs";
import {validSections} from "./plus-report-education.mjs";

// Only invoked on a trusted, owner-scoped source, after report authorization.
export function withImportedSections(base,source){
 const family=source.importedHistory;
 if(family===undefined)return base;
 if(!validSections(base)||base.imported||family?.ownerId!==source.ownerId||
    family.sessionBinding!==source.sessionBinding||family.authorityRevision!==base.revision)
  throw Error("Stale or mismatched historical source");
 const {report:a}=buildIntegratedHistoricalViews(family.ledger,source.catalog,base.period);
 if(!a.historyRevision)return base;
 const available=Math.max(0,12-base.charts.length);
 const charts=a.charts.slice(0,available).map(c=>({...c,title:"Imported: "+c.title+" / "+c.context}));
 const limitations=[...base.limitations,...a.limitations];
 for(const t of a.tables)if(t.omitted)limitations.push(t.name+": "+t.omitted+" more rows omitted.");
 const hidden=a.omittedCharts+a.charts.length-charts.length;
 if(hidden)limitations.push(hidden+" additional imported chart series omitted.");
 const combined={...base,imported:{revision:a.historyRevision,start:a.start,end:a.end,education:a.education},
  tables:[...base.tables,...a.tables],charts:[...base.charts,...charts],limitations,
  availableSections:[...base.availableSections,...a.tables.filter(t=>t.rows.length).map(t=>t.name)]};
 if(!validSections(combined))throw Error("Unexpected historical report schema");
 return combined;
}
