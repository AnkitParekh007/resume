import {isIP} from 'node:net';
export const UA='PortfolioResearchBot/1.0';
export function eligibleUrl(raw){
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||isIP(u.hostname)||!u.hostname.includes('.')||/^(localhost|.*\.(?:local|internal|localhost))$/i.test(u.hostname))throw Error('Ineligible public URL');
 return u;
}
export function publicAddress(raw){
 if(isIP(raw)===4){const [a,b,c]=raw.split('.').map(Number);return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||b===0||b===88&&c===99))&&!(a===198&&(b===18||b===19||b===51&&c===100))&&!(a===203&&b===0&&c===113);}
 if(isIP(raw)===6)return /^[23][0-9a-f]{3}:/i.test(raw)&&!/^2001:(?:db8|0|10|20):/i.test(raw);
 return false;
}
export function allowedRequest({url,method,type,isMain},target,robots){
 let u;try{u=new URL(url);}catch{return false;}
 if(method!=='GET'||u.origin!==target.origin||u.username||u.password||robots.isAllowed(u.href,UA)===false)return false;
 if(/(?:^|\/)(?:api|collect|analytics|tracking|track|beacon|telemetry|events|pixel|login|logout|auth|admin|checkout|cart)(?:\/|\.|$)/i.test(u.pathname))return false;
 if(type==='document')return isMain&&u.href===target.href;
 return ['stylesheet','script','image','font','media'].includes(type);
}
