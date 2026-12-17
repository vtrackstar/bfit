import { readBrowserDocxFile } from "./browser-docx-reader.mjs";
import { assembleRecreationalRunningDocxReview } from "./assemble-recreational-running-docx-review.mjs";

const hold = (reason, document = null) => ({
  status:"HOLD",reason,document,draft:null,authority:"none",
  saveAuthorized:false,executionAuthorized:false
});

export function assembleRecreationalRunningDocxReviewFromDocument(document) {
  const result=assembleRecreationalRunningDocxReview(document);
  return {...result,document,sourceKind:"docx",sport:"recreational-running"};
}

export async function assembleBrowserRecreationalRunningDocxReview(file) {
  try {
    const document=await readBrowserDocxFile(file);
    if (document?.status!=="REVIEW_REQUIRED") {
      return hold(document?.reason??"DOCX extraction did not produce a reviewable source document.",document??null);
    }
    return assembleRecreationalRunningDocxReviewFromDocument(document);
  } catch {
    return hold("Recreational-running DOCX intake failed safely.");
  }
}
