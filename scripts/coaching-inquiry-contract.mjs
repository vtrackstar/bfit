// Independent expected public inquiry destination. Update with the approved owner CTA.
export const INQUIRY_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform';
export function classifyInquiry({text='', finalUrl='', status, premiumVisible, eliteVisible, signInObstacle}) {
  let url; try { url=new URL(finalUrl); } catch { return 'review'; }
  // Provider-specific definitive closure; generic bot/network errors remain inconclusive.
  const googleForm=url.hostname==='docs.google.com' && url.pathname.startsWith('/forms/');
  if(googleForm && (/\/closedform(?:\/|$)/i.test(url.pathname) || /(?:this form|the form|form) is (?:no longer accepting responses|not accepting responses)/i.test(text))) return 'blocked';
  if(googleForm && status>=200 && status<300 && premiumVisible && eliteVisible && !signInObstacle) return 'open';
  return 'review';
}
