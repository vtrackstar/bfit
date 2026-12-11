import assert from "node:assert/strict";
import {checkExtraction} from "./usda-extraction-evidence.mjs";
const data={schema:1,status:"hold-for-record-review",releaseAdmission:false,sourceUrl:"https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip",archiveSha256:"a".repeat(64),rows:[{fdcId:1,dataType:"SR Legacy",releaseDate:"2018-04",nutrients:[{nutrientId:1008,unit:"KCAL",amount:99},{nutrientId:1003,unit:"G",amount:null},{nutrientId:1004,unit:"G",amount:0}]}],evidence:[{fdcId:1,nutrientId:1008,sourceRowId:"1",rawAmount:"99",qualifiers:{}},{fdcId:1,nutrientId:1003,sourceRowId:"2",rawAmount:"1",qualifiers:{loq:"0.5"}},{fdcId:1,nutrientId:1004,sourceRowId:"3",rawAmount:"0",qualifiers:{}}]};
assert.deepEqual(checkExtraction(data),{records:1,nutrients:3,releaseAdmission:false});
const mutations=[
 d=>d.rows[0].nutrients[0].amount=100,
 d=>d.rows[0].nutrients[1].amount=1,
 d=>d.rows[0].nutrients[2].amount=null,
 d=>d.evidence.pop(),
 d=>d.evidence.push({...d.evidence[0]}),
 d=>d.evidence[1].sourceRowId="1",
 d=>d.evidence[1].fdcId=2,
 d=>d.evidence[1].nutrientId=1093,
 d=>d.evidence[0].rawAmount="0x63",
 d=>d.evidence[0].qualifiers={footnote:"review needed"},
 d=>d.evidence[0].qualifiers={unknown:"x"},
 d=>d.rows[0].releaseDate="2019-04",
 d=>d.rows[0].dataType="Foundation",
 d=>d.rows[0].nutrients[0].unit="kJ",
 d=>d.sourceUrl="https://example.com/archive.zip",
 d=>d.releaseAdmission=true,
 d=>d.rows.push({...d.rows[0]})
];
for(const mutate of mutations){const copy=structuredClone(data);mutate(copy);assert.throws(()=>checkExtraction(copy));}
console.log("18 extraction-evidence consistency assertions passed; no source authenticity or admission implied");
