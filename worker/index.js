const FX="https://kur.doviz.com/";
const GOLD_URL="https://altin.doviz.com/gram-altin";
const TLREF="https://www.borsaistanbul.com/endeksler/tlref";
const TLREF_FALLBACK="https://borsa.doviz.com/endeksler/tlref-turk-lirasi-gecelik-referans-faiz-orani/tarihsel-veri";
const STOCKS=["TAVHL","KARSN","THYAO","CGCAM","SISE","ZPLIB.F","ALTINS1"];
const MIDAS_URL="https://www.getmidas.com/canli-borsa/altins1-hisse/";
const ALTINS1_PRICE_MIN=1,ALTINS1_PRICE_MAX=1000;
function validAltins1Price(value){const p=Number(value);return Number.isFinite(p)&&p>=ALTINS1_PRICE_MIN&&p<=ALTINS1_PRICE_MAX}
const SOURCE_SYMBOL={"ZPLIB.F":"ZPLIB"};
const FXC=["USD","EUR","GBP"];
const TCMB="https://www.tcmb.gov.tr/kurlar/today.xml";
function tcmbFx(x,c){const m=x.match(new RegExp("<Currency[^>]*CurrencyCode=\""+c+"\"[\\s\\S]*?<ForexBuying>([0-9.]+)</ForexBuying>","i"));const n=m?Number(m[1]):null;return Number.isFinite(n)&&n>0?n:null}
const H={"content-type":"application/json;charset=utf-8","cache-control":"no-store","access-control-allow-origin":"*"};

function num(v){let s=String(v??"").replace(/[^0-9,.-]/g,"").trim();if(!s)return null;if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");let n=Number(s);return Number.isFinite(n)?n:null}
function text(h){return h.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ").replace(/&/gi,"&").replace(/\s+/g," ").trim()}
function cells(h){return [...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>text(x[1])).filter(Boolean)).filter(r=>r.length)}
function goldQuote(h){
 const rows=[...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(x=>x[1]);
 const row=rows.find(x=>/data-socket-key=["']gram-altin["']/i.test(x))||h;
 const cells=[...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
 const sell=cells.find(x=>/data-socket-key=["']gram-altin["']/i.test(x[1])&&/data-socket-attr=["'](?:sell|s)["']/i.test(x[1]));
 if(sell){
   const price=num(text(sell[2]));
   const time=(row.match(/\b(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/)||[])[0]||null;
   if(price!=null&&price>0)return {price,time};
 }
 const plain=text(h);
 const m=plain.match(/Alış\s*\/\s*Satış\s+([0-9.]+,[0-9]+)\s*\/\s*([0-9.]+,[0-9]+)/i);
 const time=(plain.match(/\b(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/)||[])[0]||null;
 if(m){
   const price=num(m[2]);
   if(price!=null&&price>0)return {price,time};
 }
 return {price:null,time};
}
function stockQuote(h,s){
 const rows=cells(h);
 for(const r of rows){
   if(r.length>=8 && /^\d{2}:\d{2}:\d{2}$/.test(r[r.length-1].trim())){
     const price=num(r[0]);
     if(price!=null&&price>0)return {price,time:r[r.length-1].trim()};
   }
 }
 const t=text(h);
 const m=t.match(/Son\s+Fark\s+Değişim\s+Alış\s+Satış\s+Taban\s+Tavan\s+Saat\s+([0-9]+(?:[.,][0-9]+)?)\s+[-+0-9.,%]+\s+[-+0-9.,%]+\s+[-+0-9.,%]+\s+[-+0-9.,%]+\s+[-+0-9.,%]+\s+[-+0-9.,%]+\s+(\d{2}:\d{2}:\d{2})/i);
 if(m){const p=num(m[1]);if(p!=null&&p>0)return {price:p,time:m[2]}}
 for(const re of [/\bSon\b\s*[:：]\s*([0-9]+(?:[.,][0-9]+)?)/i,/\bSon Fiyat\b\s*[:：]\s*([0-9]+(?:[.,][0-9]+)?)/i]){
   const x=t.match(re);if(x){const p=num(x[1]);if(p!=null&&p>0)return {price:p,time:(t.match(/\b(\d{2}:\d{2}:\d{2})\b/)||[])[1]||null}}
 }
 return {price:null,time:null};
}
function midasQuote(h,s){
 // Extract only the value adjacent to the instrument page's "Güncel Fiyat" label.
 // The currency sign can be a separate HTML node/entity, so match the number
 // immediately before the label rather than requiring a literal ₺ character.
 const plain=text(h);
 const label=/Güncel\s+Fiyat\b/i;
 const index=plain.search(label);
 if(index<0)return {price:null,time:null,error:"ALTINS1 Güncel Fiyat kutusu bulunamadı"};
 const before=plain.slice(Math.max(0,index-100),index);
 const after=plain.slice(index+plain.slice(index).match(label)[0].length,index+plain.slice(index).match(label)[0].length+60);
 const left=before.match(/([0-9][0-9.,]*)\s*$/);
 const right=after.match(/^\s*(?:₺|TL)?\s*([0-9][0-9.,]*)/i);
 const raw=left?.[1]||right?.[1]||null;
 const price=raw==null?null:num(raw);
 const time=(plain.match(/Son güncelleme:\s*((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)/i)||[])[1]||null;
 return {price:price!=null&&price>0?price:null,time,error:price!=null&&price>0?null:"Güncel Fiyat kutusundaki sayısal değer okunamadı"};
}
function fx(h,c){const rows=cells(h),target=String(c).trim().toUpperCase();for(const r of rows){const i=r.findIndex(x=>x.trim().toUpperCase().startsWith(target+" "));if(i>=0){for(let j=i+1;j<r.length;j++){const p=num(r[j]);if(p!=null)return p}}}const t=text(h),m=t.match(new RegExp("\\b"+target+"\\s+[^0-9]{1,80}?([0-9]+(?:[.,][0-9]+)?)","i"));return m?num(m[1]):null}
const TR_MONTHS={ocak:1,"şubat":2,mart:3,nisan:4,"mayıs":5,haziran:6,temmuz:7,"ağustos":8,"eylül":9,ekim:10,"kasım":11,"aralık":12};
function tl(h){
 const t=text(h),seen=new Map();
 const add=(y,mo,d,raw)=>{const r=num(raw);if(r==null||!(r>20&&r<60))return;const iso=String(y).padStart(4,"0")+"-"+String(mo).padStart(2,"0")+"-"+String(d).padStart(2,"0");if(!seen.has(iso))seen.set(iso,r/100)};
 let m,a=/(\d{2})\.(\d{2})\.(\d{4})\s+(?:\|\s*)?%?\s*(\d{2}[.,]\d{2,4})(?!\d)/g;
 while((m=a.exec(t)))add(m[3],m[2],m[1],m[4]);
 let b=/(\d{1,2})\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+(\d{4})\s+(?:\|\s*)?%?\s*(\d{2}[.,]\d{2,4})(?!\d)/gi;
 while((m=b.exec(t)))add(m[3],TR_MONTHS[m[2].toLocaleLowerCase("tr-TR")],m[1],m[4]);
 return [...seen].map(([date,rate])=>({date,rate})).sort((x,y)=>x.date.localeCompare(y.date));
}
async function get(u,retries=2,referer="https://www.oyakyatirim.com.tr/"){const headers={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36","Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8","Accept-Language":"tr-TR,tr;q=0.9,en;q=0.8","Cache-Control":"no-cache","Pragma":"no-cache","Referer":referer};let lastErr;for(let i=0;i<=retries;i++){try{const bust=(u.includes("?")?"&":"?")+"_ts="+Date.now()+"_"+i;const r=await fetch(u+bust,{cf:{cacheTtl:0,cacheEverything:false},headers,redirect:"follow",signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error(u+" HTTP "+r.status);return await r.text()}catch(e){lastErr=e;if(i<retries)await new Promise(res=>setTimeout(res,800*(i+1)))}}throw lastErr}
async function read(env,k,path){let x=await env.BAKIYE_DATA.get(k);if(x){const s=await x.text();return s?JSON.parse(s):null}let r=await env.ASSETS.fetch(new Request("https://assets.local"+path));return r.ok?await r.json():null}
async function put(env,k,v){await env.BAKIYE_DATA.put(k,JSON.stringify(v,null,2))}

function altins1MidasBoardQuote(h){
 const rows=cells(h),row=rows.find(r=>r.some(x=>x.trim().toUpperCase()==="ALTINS1"));
 if(row){
  const i=row.findIndex(x=>x.trim().toUpperCase()==="ALTINS1");
  const price=num(row[i+1]);
  if(price!=null&&price>0)return {price,time:row.find(x=>/^\d{2}:\d{2}:\d{2}$/.test(x))||null};
 }
 const t=text(h),m=t.match(/\bALTINS1\s*\|?\s*([0-9]+(?:[.,][0-9]+)?)/i);
 const price=m?num(m[1]):null;
 return {price:price!=null&&price>0?price:null,time:null};
}
function altins1MynetQuote(h){
 const t=text(h);
 for(const re of [
  /Son\s+İşlem\s+Fiyatı\s*[:：]?\s*([0-9]+(?:[.,][0-9]+)?)/i,
  /Son\s+Fiyat\s*[:：]?\s*([0-9]+(?:[.,][0-9]+)?)/i
 ]){
  const m=t.match(re),price=m?num(m[1]):null;
  if(validAltins1Price(price))return {price,time:(t.match(/Son:\s*[^0-9]{0,40}(\d{2}:\d{2})/i)||[])[1]||null};
 }
 return {price:null,time:null,error:"Mynet ALTINS1 son fiyat etiketi bulunamadı"};
}
function altins1ParaticQuote(h){
 const t=text(h),heading=/\bALTINS1\b[\s\S]{0,240}\bDARPHANE\b/i,index=t.search(heading);
 if(index<0)return {price:null,time:null,error:"Paratic ALTINS1 başlığı bulunamadı"};
 const quoteSection=t.slice(index,index+1800);
 const m=quoteSection.match(/\b([0-9]{1,3}(?:[.,][0-9]{2}))\s+Ö\.?\s*Kapanış\s*:/i);
 const price=m?num(m[1]):null;
 return {price:validAltins1Price(price)?price:null,time:null,error:validAltins1Price(price)?null:"Paratic ALTINS1 son işlem fiyatı doğrulanamadı"};
}
function altins1DovizQuote(h){
 const t=text(h);
 const m=t.match(/\bSon\s*\(\s*(\d{2}:\d{2}(?::\d{2})?)\s*\)\s*([0-9]+(?:[.,][0-9]+)?)/i);
 const price=m?num(m[2]):null;
 return {price:validAltins1Price(price)?price:null,time:m&&validAltins1Price(price)?m[1]:null,error:validAltins1Price(price)?null:"Döviz.com ALTINS1 Son (saat) fiyatı bulunamadı"};
}
async function getAltins1Page(url,referer,timeoutMs=5000,plain=false){
 const headers={
  "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
  "Accept":plain?"text/plain":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language":"tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
  "Cache-Control":"no-cache",
  "Pragma":"no-cache",
  "Referer":referer
 };
 const response=await fetch(url,{
  headers,redirect:"follow",
  cf:{cacheTtl:0,cacheEverything:false},
  signal:AbortSignal.timeout(timeoutMs)
 });
 if(!response.ok)throw new Error(url+" HTTP "+response.status);
 return await response.text();
}
async function getAltins1Quote(){
 const sources=[
  {provider:"Midas",url:MIDAS_URL,referer:"https://www.getmidas.com/canli-borsa/",timeout:5000,parse:h=>midasQuote(h,"ALTINS1")},
  {provider:"Midas Reader",url:"https://r.jina.ai/http://www.getmidas.com/canli-borsa/altins1-hisse/",referer:"https://www.getmidas.com/",timeout:6500,plain:true,parse:h=>midasQuote(h,"ALTINS1")},
  {provider:"Midas Piyasa Listesi",url:"https://www.getmidas.com/canli-borsa/",referer:"https://www.getmidas.com/",timeout:5000,parse:altins1MidasBoardQuote},
  {provider:"Mynet Finans",url:"https://finans.mynet.com/borsa/hisseler/altins1-darphane-altin-sertifikasi/",referer:"https://finans.mynet.com/",timeout:5000,parse:altins1MynetQuote},
  {provider:"Paratic",url:"https://piyasa.paratic.com/sertifikalar/altins1/",referer:"https://piyasa.paratic.com/",timeout:5000,parse:altins1ParaticQuote},
  {provider:"Döviz.com",url:"https://borsa.doviz.com/hisseler/altins1-darphane-altin-sertifikasi",referer:"https://borsa.doviz.com/",timeout:5000,parse:altins1DovizQuote}
 ];
 const failures=[];
 for(const source of sources){
  try{
   const body=await getAltins1Page(source.url,source.referer,source.timeout,!!source.plain);
   const parsed=source.parse(body);
   if(validAltins1Price(parsed?.price)){
    return {...parsed,provider:source.provider,sourceUrl:source.url};
   }
   failures.push(source.provider+": sayfada doğrulanabilir fiyat alanı bulunamadı");
  }catch(error){
   failures.push(source.provider+": "+String(error?.message||error));
  }
 }
 throw new Error("ALTINS1 fiyat kaynaklarının tamamı başarısız: "+failures.join(" | ").slice(0,1400));
}
const ALTINS1_MAX_AGE_MS=150000;
// Re-query ALTINS1 when no approved source has supplied a fresh quote or its quote is older than one cron cycle.
function altins1NeedsRefresh(c){
 const st=c?.quoteStatusBySymbol?.ALTINS1,fetched=Date.parse(st?.fetchedAt||"");
 const stale=st?.status!=="fresh"||!Number.isFinite(fetched)||Date.now()-fetched>ALTINS1_MAX_AGE_MS;
 const lastTry=Date.parse(c?.lastAttempt||"");
 return stale&&(!Number.isFinite(lastTry)||Date.now()-lastTry>=15000);
}
async function refreshQuotesNow(env,ctx,limitMs){
 const job=liveQuotes(env);
 ctx.waitUntil(job.then(v=>put(env,"quotes.json",v)).catch(()=>{}));
 return await Promise.race([job,new Promise((_,rej)=>setTimeout(()=>rej(new Error("quote refresh timeout")),limitMs))]);
}
async function stockSources(env){return await read(env,"stock-sources.json","/data/stock-sources.json")||{stocks:{}}}
async function liveQuotes(env){
 const old=await read(env,"quotes.json","/data/quotes.json")||{quotes:{},fx:{}};
 const cfg=await stockSources(env), pages=cfg.stocks||{};
 // Preserve stale prices only when the previous cache proves they came from OYAK.
 const oldIsOyak=String(old.source||"").toLowerCase().includes("oyak") && old.sourceUrl==="OYAK Yatırım";
 const q=oldIsOyak?{...(old.quotes||{})}:{};
 const f={...(old.fx||{})};
 const quoteTimes=oldIsOyak?{...(old.quoteTimes||{})}:{};
 const quoteFetchedAt=oldIsOyak?{...(old.quoteFetchedAt||{})}:{};
 for(const s of STOCKS){if(Number.isFinite(Number(q[s]))&&Number(q[s])>0&&!quoteFetchedAt[s])quoteFetchedAt[s]=old.lastRefresh||null;}
 const quoteStatusBySymbol=oldIsOyak?{...(old.quoteStatusBySymbol||{})}:{};
 const missing=[],errors=[],now=new Date().toISOString();
 const results=await Promise.allSettled(STOCKS.map(async s=>{
   if(!pages[s])throw new Error("Fiyat kaynağı URL eksik");
   if(s==="ALTINS1")return await getAltins1Quote();
   const urls=[pages[s],pages[s].replace("https://www.oyakyatirim.com.tr/","https://oyakyatirim.com.tr/")];
   let lastErr;for(const u of urls){try{return await get(u)}catch(e){lastErr=e}}
   throw lastErr||new Error("OYAK isteği başarısız")
 }));
 let fulfilled=0;
 for(let i=0;i<STOCKS.length;i++){
   const s=STOCKS[i],r=results[i];
   let price=null,quoteTime=null,error=null,provider=s==="ALTINS1"?"ALTINS1 fiyat kaynakları":"OYAK Yatırım",sourceUrl=pages[s]||null;
   if(r.status==="fulfilled"){
     const parsed=s==="ALTINS1"?r.value:stockQuote(r.value,SOURCE_SYMBOL[s]||s);
     price=parsed.price;quoteTime=parsed.time;
     if(s==="ALTINS1"){provider=parsed.provider;sourceUrl=parsed.sourceUrl}
     if(price==null||price<=0)error=parsed.error||(s==="ALTINS1"?"ALTINS1 kaynaklarından fiyat ayrıştırılamadı":"OYAK fiyatı ayrıştırılamadı");
   }else error=String(r.reason?.message||r.reason||(s==="ALTINS1"?"ALTINS1":"OYAK")+" isteği başarısız");
   if(price!=null&&price>0&&(s!=="ALTINS1"||validAltins1Price(price))){
     q[s]=price;fulfilled++;if(quoteTime)quoteTimes[s]=quoteTime;quoteFetchedAt[s]=now;
     quoteStatusBySymbol[s]={status:"fresh",provider,fetchedAt:now,sourceUrl,error:null};
   }else{
     missing.push(s);errors.push((s==="ALTINS1"?"ALTINS1 ":"OYAK ")+s+": "+error);
     const hasOyakPrice=oldIsOyak&&Number.isFinite(Number(q[s]))&&Number(q[s])>0;
     const previousStatus=quoteStatusBySymbol[s]||{};
     quoteStatusBySymbol[s]={status:hasOyakPrice?"stale":"unavailable",provider:previousStatus.provider||provider,sourceUrl:previousStatus.sourceUrl||sourceUrl,fetchedAt:quoteFetchedAt[s]||null,error};
   }
 }
 const fr=await Promise.allSettled([get(FX),get(GOLD_URL,2,"https://altin.doviz.com/")]);
 let fxStatus="rejected";
 if(fr[0].status==="fulfilled"){fxStatus="fulfilled";for(const c of FXC){const p=fx(fr[0].value,c);if(p!=null)f[c+"TRY"]=p;else errors.push("Döviz.com kur verisi ayrıştırılamadı: "+c)}}
 else errors.push("Döviz.com: "+String(fr[0].reason?.message||fr[0].reason));
 const fxNeed=FXC.filter(c=>!(Number(f[c+"TRY"])>0)||(fr[0].status!=="fulfilled"));
 let fxSourceUsed=fr[0].status==="fulfilled"?"Döviz.com":"önceki değer";
 if(fxNeed.length){try{const xml=await get(TCMB);for(const c of fxNeed){const p=tcmbFx(xml,c);if(p!=null){f[c+"TRY"]=p;fxSourceUsed="TCMB (yedek)"}}}catch(e){errors.push("TCMB yedek kur: "+String(e?.message||e))}}
 if(FXC.every(c=>Number(f[c+"TRY"])>0)&&fxStatus!=="fulfilled")fxStatus=fxSourceUsed.startsWith("TCMB")?"fallback":fxStatus;
 let newGoldPrice=null,goldPriceTime=null,goldPriceFetchedAt=null,goldPriceError=null;
  if(fr[1].status==="fulfilled"){
   const parsed=goldQuote(fr[1].value);
   if(parsed.price!=null){
    newGoldPrice=parsed.price;goldPriceTime=parsed.time||new Date(now).toLocaleTimeString("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit",second:"2-digit"});goldPriceFetchedAt=now;
   }else goldPriceError="Döviz.com Gram Altın satış fiyatı HTML içinden ayrıştırılamadı";
  }else goldPriceError="Döviz.com altın sayfası: "+String(fr[1].reason?.message||fr[1].reason||"istek başarısız");
  const oldGoldOk=old.goldPriceSource==="Döviz.com · Gram Altın satış"&&Number.isFinite(Number(old.goldGramTRY))&&Number(old.goldGramTRY)>0;
 const goldGramTRY=newGoldPrice??(oldGoldOk?Number(old.goldGramTRY):null);
 const goldPriceStatus=newGoldPrice!=null?"fresh":(goldGramTRY!=null?"stale":"unavailable");
 if(goldPriceError)errors.push(goldPriceError);
 const fxUpdatedAt=FXC.some(c=>Number(f[c+"TRY"])>0)&&(fxStatus==="fulfilled"||fxStatus==="fallback")?now:(old.fxUpdatedAt||null);
 const allFresh=fulfilled===STOCKS.length;
 const lastComplete=allFresh?now:(oldIsOyak?(old.lastSuccessfulRefresh||old.lastRefresh||null):null);
 const newestFetch=Object.values(quoteFetchedAt).filter(x=>x&&Number.isFinite(Date.parse(x))).sort().at(-1)||null;
 const fxMissing=FXC.filter(c=>!Number.isFinite(Number(f[c+"TRY"]))||Number(f[c+"TRY"])<=0);
 const status={oyak:STOCKS.filter(s=>s!=="ALTINS1").every(s=>quoteStatusBySymbol[s]?.status==="fresh")?"fulfilled":(STOCKS.some(s=>s!=="ALTINS1"&&quoteStatusBySymbol[s]?.status==="fresh")?"partial":"failed"),midas:quoteStatusBySymbol.ALTINS1?.status||"unavailable",altins1:quoteStatusBySymbol.ALTINS1?.status||"unavailable",prices:allFresh?"fulfilled":(fulfilled>0?"partial":"failed"),doviz:fxStatus,refreshMethod:"Cloudflare Worker Cron · every 2 minutes"};
 return {...old,source:"OYAK Yatırım",sourceUrl:"OYAK Yatırım",stockSourceUrls:pages,fxSourceUrl:FX,goldPriceSource:"Döviz.com · Gram Altın satış",goldPriceUrl:GOLD_URL,goldGramTRY,goldPriceTime:goldPriceTime||(oldGoldOk?old.goldPriceTime||null:null),goldPriceFetchedAt:goldPriceFetchedAt||(oldGoldOk?old.goldPriceFetchedAt||null:null),goldPriceStatus,goldPriceError,asOf:allFresh?now.slice(0,10):(oldIsOyak?old.asOf||"":""),lastRefresh:newestFetch||lastComplete,lastSuccessfulRefresh:lastComplete,fxUpdatedAt,fxSourceUsed,lastAttempt:now,quotes:q,quoteTimes,quoteFetchedAt,quoteStatusBySymbol,fx:f,missing:[...missing,...fxMissing],errors,sourceStatus:{...status,gold:goldPriceStatus,staleCount:STOCKS.filter(s=>quoteStatusBySymbol[s]?.status!=="fresh").length}};
}
function tlrefCostAddedForPosition(p,tl){const base=Number(p.avgCost)||0,start=p.realCostBaseDate||p.purchaseDate||null,end=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul"}).format(new Date()),history=Array.isArray(tl?.historical)?tl.historical:[];if(!base||!start||!end||!history.length||start>=end)return 0;const byDate=new Map(history.map(x=>[x.date,Number(x.rate)])),firstRate=Number(history[0]?.rate)||0;if(!firstRate)return 0;let value=base,d=new Date(start+"T00:00:00Z");const endMs=Date.parse(end+"T00:00:00Z");while(d.getTime()<endMs){const key=d.toISOString().slice(0,10);let rate=byDate.get(key);if(rate==null){for(let i=history.length-1;i>=0;i--){if(history[i].date<=key){rate=Number(history[i].rate);break}}if(rate==null)rate=firstRate}value*=1+(rate*(1-(Number(tl?.stopaj??.175))))/365;d.setUTCDate(d.getUTCDate()+1)}return Math.max(0,value-base)}
async function tlref(env,ctx){
 const old=await read(env,"tlref.json","/data/tlref.json")||{historical:[],stopaj:.175,startDate:"2025-08-24"};
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul"}).format(new Date());
 const checked=Date.parse(old.workerCheckedAt||"");
 if(Number.isFinite(checked)&&Date.now()-checked<15*60*1000&&Array.isArray(old.historical)&&old.historical.length)return old;
 const save=v=>{const p=put(env,"tlref.json",v).catch(()=>{});if(ctx&&ctx.waitUntil)ctx.waitUntil(p);return p};
 let fresh=[],sourceUsed=TLREF;const errs=[];
 try{fresh=tl(await get(TLREF));if(!fresh.length)errs.push("BIST: tabloda satır yok (sayfa JavaScript ile dolduruluyor)")}catch(e){errs.push("BIST: "+String(e?.message||e))}
 if(!fresh.length||!fresh.some(x=>x.date===today)){
  try{const fb=tl(await get(TLREF_FALLBACK));if(fb.length){fresh=fresh.length&&!fb.some(x=>x.date>fresh.at(-1).date)?fresh:fb;sourceUsed=fresh===fb?TLREF_FALLBACK:TLREF}else errs.push("Döviz.com: tabloda satır ayrıştırılamadı")}catch(e){errs.push("Döviz.com: "+String(e?.message||e))}
 }
 if(!fresh.length){await save({...old,workerCheckedAt:new Date().toISOString(),liveError:errs.join(" | ")});throw Error("TLREF ayrıştırılamadı · "+errs.join(" | "))}
 const map=new Map((old.historical||[]).map(x=>[x.date,Number(x.rate)]));
 // BIST rows (4 decimals) overwrite; the 2-decimal verification source only fills missing days.
 for(const x of fresh){if(sourceUsed===TLREF||!map.has(x.date))map.set(x.date,x.rate)}
 const historical=[...map].sort(([a],[b])=>a.localeCompare(b)).map(([date,rate])=>({date,rate})),last=historical.at(-1),stopaj=Number(old.stopaj??.175),now=new Date().toISOString();
 const v={...old,source:sourceUsed===TLREF?"Borsa İstanbul TLREF":"Borsa İstanbul TLREF · doğrulama kaynağı",sourceUrl:TLREF,verificationUrl:sourceUsed===TLREF?null:TLREF_FALLBACK,asOf:last.date,sourceDate:last.date,grossAnnualRate:last.rate,stopaj,netAnnualRate:last.rate*(1-stopaj),historical,updatedAt:now,fetchedAt:now,workerCheckedAt:now,liveError:null,method:"Günlük net TLREF fırsat maliyeti; brüt TLREF üzerinden %17,5 stopaj düşülür ve günlük bileşiklenir.",todayAvailable:historical.some(x=>x.date===today),sourceUsed};
 await save(v);return v}
function portfolioSummary(balance,quotes,positions,closingHistory){
 const q=quotes?.quotes||{},accounts=balance?.accounts||{};
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul"}).format(new Date());
 const closes=(closingHistory?.entries||[]).filter(x=>x?.date&&x.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
 const latestClose=closes.at(-1)||null;
 const money=x=>Math.round((Number(x)||0)*100)/100;
 let stocks=0,funds=0,nominalCostTotal=0,realCostTotal=0,tlrefCumulativeCostAdded=0,tlrefDailyCostAdded=0,positionCount=0,dailyTlrefComplete=positions.length>0;
 const fallbackPriceSymbols=[],purchasePriceFallbackSymbols=[],stalePriceSymbols=[],missingPriceSymbols=[];
 for(const p of positions){
  const symbol=String(p.symbol||"");
  const qty=Number(p.qty)||0,avg=Number(p.avgCost)||0,real=Number(p.realCost)||avg;
  const live=Number(q[symbol]),closed=Number(latestClose?.prices?.[symbol]);
  const quoteMeta=quotes?.quoteStatusBySymbol?.[symbol]||{};
  const hasLive=Number.isFinite(live)&&live>0;
  const isFreshQuote=quoteMeta.status?quoteMeta.status==="fresh":true;
  const isStaleQuote=hasLive&&!isFreshQuote;
  if(isStaleQuote)stalePriceSymbols.push(symbol);
  const hasClose=Number.isFinite(closed)&&closed>0;
  const purchasePriceFallback=(p.purchaseDate&&avg>0)?avg:null;
  const usedPurchasePriceFallback=!hasLive&&!hasClose&&Number.isFinite(purchasePriceFallback)&&purchasePriceFallback>0;
  const price=hasLive?live:(hasClose?closed:(usedPurchasePriceFallback?purchasePriceFallback:null));
  if(!hasLive){
   if(hasClose)fallbackPriceSymbols.push(symbol);
   else if(usedPurchasePriceFallback)purchasePriceFallbackSymbols.push(symbol);
   else missingPriceSymbols.push(symbol);
  }
  const market=price==null?0:price*qty;
  if(p.type==="fund")funds+=market;else stocks+=market;
  nominalCostTotal+=avg*qty;
  realCostTotal+=real*qty;
  tlrefCumulativeCostAdded+=Math.max(0,real-avg)*qty;
  if(p.dailyTlrefCostUpdatedAt!==today)dailyTlrefComplete=false;
  tlrefDailyCostAdded+=(Number(p.dailyTlrefCostAdded)||0)*qty;
  positionCount+=qty;
 }
 const FX_BUCKET={bnc:"bnc",doviz:"cashFx",bankaDoviz:"bankFx"};
 const goldPrice=Number(quotes?.goldGramTRY)||0;
 const buckets={try:0,bnc:0,cashFx:0,bankFx:0,gold:0,receivable:0},accountBreakdown=[],unlinkedAccounts=[];
 let accountsRaw=0;
 // Every account is linked to the total by its category, never by a hard-coded id:
 // try/receivable -> value, fx -> currencies x live rate, gold -> grams x gram price.
 // Known fx ids keep their own card (bnc / doviz / bankaDoviz); any other fx account joins cashFx.
 // A category this code does not know is reported in unlinkedAccounts instead of vanishing.
 for(const [id,acc] of Object.entries(accounts)){
  const category=acc?.category;let amount=0,bucket=null;
  if(category==="try"||category==="receivable"){amount=Number(acc.value)||0;bucket=category}
  else if(category==="fx"){
   amount=Object.entries(acc.currencies||{}).reduce((sum,[code,quantity])=>{
    const n=Number(quantity)||0,rate=Number((quotes?.fx||{})[code+"TRY"]);
    if(n>0&&!(Number.isFinite(rate)&&rate>0))missingPriceSymbols.push(code+"TRY");
    return sum+(Number.isFinite(rate)&&rate>0?n*rate:0);
   },0);
   bucket=FX_BUCKET[id]||"cashFx";
  }else if(category==="gold"){
   const grams=Number(acc.grams)||0;
   if(grams>0&&!(goldPrice>0))missingPriceSymbols.push("Gram Altın");
   amount=grams>0&&goldPrice>0?grams*goldPrice:0;bucket="gold";
  }else unlinkedAccounts.push(id);
  if(bucket){buckets[bucket]+=amount;accountsRaw+=amount}
  accountBreakdown.push({id,label:acc?.label||id,category:category||null,bucket,value:money(amount),linked:bucket!==null});
 }
 const components={stocks:money(stocks),funds:money(funds),try:money(buckets.try),bnc:money(buckets.bnc),cashFx:money(buckets.cashFx),bankFx:money(buckets.bankFx),gold:money(buckets.gold),receivable:money(buckets.receivable)};
 const portfolioValue=money(components.stocks+components.funds);
 const total=money(Object.values(components).reduce((sum,x)=>sum+x,0));
 const nominal=money(nominalCostTotal),real=money(realCostTotal);
 const expectedTotal=money(stocks+funds+accountsRaw),reconciliation={expected:expectedTotal,total,diff:money(total-expectedTotal),ok:Math.abs(total-expectedTotal)<0.05&&unlinkedAccounts.length===0};
 return {
  ...components,portfolioValue,total,accountBreakdown,unlinkedAccounts,reconciliation,complete:missingPriceSymbols.length===0&&purchasePriceFallbackSymbols.length===0&&stalePriceSymbols.length===0&&unlinkedAccounts.length===0,
  missingPriceSymbols:[...new Set(missingPriceSymbols)],fallbackPriceSymbols,
  purchasePriceFallbackSymbols:[...new Set(purchasePriceFallbackSymbols)],
  stalePriceSymbols:[...new Set(stalePriceSymbols)],
  fallbackPriceDate:fallbackPriceSymbols.length?latestClose?.date||null:null,
  nominalCostTotal:nominal,realCostTotal:real,
  nominalPnl:money(portfolioValue-nominal),realPnl:money(portfolioValue-real),
  tlrefCumulativeCostAdded:money(tlrefCumulativeCostAdded),
  tlrefDailyCostAdded:dailyTlrefComplete?money(tlrefDailyCostAdded):null,
  dailyTlrefComplete,positionCount
 };
}
function out(v,s=200){return new Response(JSON.stringify(v),{status:s,headers:H})}
// ---- Daily 18:40 TSİ snapshot (runs on Cloudflare's cron, not GitHub's unreliable schedule) ----
const SNAPSHOT_CRONS=["40 15 * * *","50 15 * * *"]; // 18:40 TSİ + one retry at 18:50 (a finished day is locked, so retries are no-ops)
const SNAPSHOT_RETENTION_DAYS=700,CLOSING_RETENTION_DAYS=30,TSI_OFFSET_MS=3*3600e3,SNAPSHOT_CUTOFF_MS=(18*60+40)*60e3;
const snapMoney=x=>Math.round((Number(x)||0)*100)/100;
const CLOSING_SYMBOLS=["TAVHL","KARSN","THYAO","CGCAM","SISE","ZPLIB.F"];
// Turkey has no DST (UTC+3). A run belongs to the day whose 18:40 TSİ mark most recently passed.
function snapshotDayKey(now){return new Date(now.getTime()+TSI_OFFSET_MS-SNAPSHOT_CUTOFF_MS).toISOString().slice(0,10)}
const ALTINS1_VALID_PROVIDERS=new Set(["Midas","Midas Reader","Midas Piyasa Listesi","Mynet Finans","Paratic","Döviz.com"]);
const altins1IsLive=q=>{const st=q?.quoteStatusBySymbol?.ALTINS1,p=Number(q?.quotes?.ALTINS1);return validAltins1Price(p)&&st?.status==="fresh"&&ALTINS1_VALID_PROVIDERS.has(st?.provider)&&!!st?.sourceUrl};
async function dailySnapshot(env,now=new Date(),getQuotes=liveQuotes){
 const dayKey=snapshotDayKey(now),log=[];
 // 1) fresh quotes; ALTINS1 must come from a recently fetched, validated approved provider.
 let quotes=null;
 for(let attempt=1;attempt<=3;attempt++){
  try{quotes=await getQuotes(env);await put(env,"quotes.json",quotes)}catch(e){log.push("quotes attempt "+attempt+": "+String(e?.message||e))}
  if(quotes&&altins1IsLive(quotes))break;
  if(attempt<3)await new Promise(r=>setTimeout(r,10000));
 }
 if(!quotes)throw new Error("Snapshot aborted: quotes unavailable ("+log.join("; ")+")");
 const [balance,positions,history0,tlrefData,closing0]=await Promise.all([
  read(env,"balance.json","/data/balance.json"),read(env,"positions.json","/data/positions.json"),
  read(env,"history.json","/data/history.json"),read(env,"tlref.json","/data/tlref.json"),
  read(env,"history/stock-closing.json","/data/history/stock-closing.json")]);
 if(!Array.isArray(positions)||!positions.length)throw new Error("Snapshot refused: no positions");
 const closingHistory=closing0||{entries:[]};
 const summary=portfolioSummary(balance||{},quotes,positions,closingHistory);
 const result={day:dayKey,history:"skipped",closing:"skipped"};

 // 2) closing-price archive (30 days)
 const prices=quotes.quotes||{};
 const missingClose=CLOSING_SYMBOLS.filter(s=>!(Number(prices[s])>0));
 if(missingClose.length)throw new Error("Missing closing prices: "+missingClose.join(","));
 const altinsLive=altins1IsLive(quotes);
 const archive=closing0&&Array.isArray(closing0.entries)?closing0:{version:1,retentionDays:CLOSING_RETENTION_DAYS,updatedAt:null,entries:[]};
 const existingEntry=archive.entries.find(e=>e.date===dayKey);
 const upgrade=!!existingEntry&&existingEntry.prices?.ALTINS1==null&&altinsLive;
 if(!existingEntry||upgrade){
  const entry={date:dayKey,capturedAt:now.toISOString().replace(/\.\d{3}Z$/,"Z"),capturedBy:"worker-cron",source:quotes.source||"OYAK Yatırım",sourceUrl:quotes.sourceUrl||"",stockSourceUrls:quotes.stockSourceUrls||{},
   prices:{...Object.fromEntries(CLOSING_SYMBOLS.map(s=>[s,Number(prices[s])])),ALTINS1:altinsLive?Number(prices.ALTINS1):null},altins1Provider:altinsLive?quotes.quoteStatusBySymbol.ALTINS1.provider:null,altins1SourceUrl:altinsLive?quotes.quoteStatusBySymbol.ALTINS1.sourceUrl:null};
  const entries=[...archive.entries.filter(e=>e.date!==dayKey),entry].sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(-CLOSING_RETENTION_DAYS);
  await put(env,"history/stock-closing.json",{version:1,retentionDays:CLOSING_RETENTION_DAYS,updatedAt:now.toISOString().replace(/\.\d{3}Z$/,"Z"),entries});
  result.closing=upgrade?"upgraded":"saved";
 }

 // 3) asset snapshot
 const missing=summary.missingPriceSymbols||[];
 if(missing.length)throw new Error("Snapshot refused; missing prices: "+missing.join(", "));
 const components=Object.fromEntries(["stocks","funds","try","bnc","cashFx","bankFx","gold","receivable"].map(k=>[k,snapMoney(Number(summary[k])||0)]));
 const sum=snapMoney(Object.values(components).reduce((a,b)=>a+b,0)),reported=snapMoney(Number(summary.total)||0);
 if(Math.abs(sum-reported)>=0.01)throw new Error("Snapshot refused: component sum "+sum+" differs from total "+reported);
 if(summary.unlinkedAccounts?.length)throw new Error("Snapshot refused: unlinked accounts "+summary.unlinkedAccounts.join(", "));
 const history=history0&&Array.isArray(history0.snapshots)?history0:{version:1,frequency:"daily",startDate:dayKey,retentionDays:SNAPSHOT_RETENTION_DAYS,snapshots:[],weeklySnapshots:[]};
 const existing=history.snapshots.find(r=>r.date===dayKey);
 const purchaseFallback=summary.purchasePriceFallbackSymbols||[];
 const newComplete=summary.complete!==false&&!purchaseFallback.length;
 const existingComplete=existing&&existing.valuationComplete!==false&&!(existing.purchasePriceFallbackSymbols||[]).length;
 // The first COMPLETE snapshot of a day locks it; a day recorded with fallback prices is replaced by a complete one.
 if(!existing||(!existingComplete&&newComplete)){
  const tsi=new Date(now.getTime()+TSI_OFFSET_MS).toISOString().slice(0,19)+"+03:00";
  const snapshot={date:dayKey,capturedAt:tsi,capturedBy:"worker-cron",snapshotTime:"18:40 Europe/Istanbul",...components,total:reported,
   realCostTotal:snapMoney(Number(summary.realCostTotal)||0),nominalCostTotal:snapMoney(Number(summary.nominalCostTotal)||0),
   tlrefCostAdded:snapMoney(Number(summary.tlrefDailyCostAdded)||0),tlrefDailyCostAdded:snapMoney(Number(summary.tlrefDailyCostAdded)||0),
   tlrefDailyCostAvailable:!!summary.dailyTlrefComplete,tlrefCumulativeCostAdded:snapMoney(Number(summary.tlrefCumulativeCostAdded)||0),
   tlrefAsOf:tlrefData?.asOf??null,tlrefGrossAnnualRate:tlrefData?.grossAnnualRate??null,tlrefNetAnnualRate:tlrefData?.netAnnualRate??null,
   quoteLastRefresh:quotes.lastRefresh||null,quoteSource:quotes.source||"OYAK Yatırım",valuationComplete:summary.complete!==false,
   fallbackPriceSymbols:summary.fallbackPriceSymbols||[],purchasePriceFallbackSymbols:purchaseFallback,stalePriceSymbols:summary.stalePriceSymbols||[],fallbackPriceDate:summary.fallbackPriceDate||null};
  const cutoffDay=new Date(Date.parse(dayKey+"T00:00:00Z")-(SNAPSHOT_RETENTION_DAYS-1)*86400e3).toISOString().slice(0,10);
  const snapshots=[...history.snapshots.filter(r=>r.date!==dayKey),snapshot].sort((a,b)=>String(a.date).localeCompare(String(b.date))).filter(r=>r.date>=cutoffDay).slice(-SNAPSHOT_RETENTION_DAYS);
  const next={...history,version:1,frequency:"daily",retentionDays:SNAPSHOT_RETENTION_DAYS,snapshots,startDate:snapshots[0]?.date||dayKey,updatedAt:now.toISOString().slice(0,19)+"Z"};
  if(new Date(dayKey+"T00:00:00Z").getUTCDay()===0)next.weeklySnapshots=[...(history.weeklySnapshots||[]).filter(r=>r.date!==dayKey),snapshot].sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(-SNAPSHOT_RETENTION_DAYS);
  await put(env,"history.json",next);
  result.history=existing?"replaced-incomplete":"saved";result.total=reported;
 }
 result.altins1Live=altinsLive;
 return result;
}
export default{async fetch(req,env,ctx){if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{...H,"access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":"Cache-Control, Pragma, Content-Type","access-control-max-age":"86400"}});const u=new URL(req.url);if(u.pathname==="/api/quotes"){
 const cached=await read(env,"quotes.json","/data/quotes.json");
 const age=cached?.lastAttempt?Date.now()-Date.parse(cached.lastAttempt):Infinity;
 const goldNeedsRefresh=cached?.goldPriceSource!=="Döviz.com · Gram Altın satış";
 if(u.searchParams.has("force")||age>=90000||goldNeedsRefresh||altins1NeedsRefresh(cached)){
   try{const fresh=await liveQuotes(env);ctx.waitUntil(put(env,"quotes.json",fresh).catch(()=>{}));return out(fresh)}
   catch(e){return out(cached||{source:"OYAK Yatırım",sourceUrl:"OYAK Yatırım",quotes:{},fx:{},quoteTimes:{},quoteFetchedAt:{},quoteStatusBySymbol:{},lastRefresh:null,lastAttempt:null,missing:STOCKS,errors:["OYAK verisi henüz alınmadı"],sourceStatus:{oyak:"unavailable",refreshMethod:"Cloudflare Worker · 2 dakika"}})}
 }
 return cached?out(cached):out({source:"OYAK Yatırım",sourceUrl:"OYAK Yatırım",quotes:{},fx:{},quoteTimes:{},quoteFetchedAt:{},quoteStatusBySymbol:{},lastRefresh:null,lastAttempt:null,missing:STOCKS,errors:["İlk OYAK verisi henüz alınmadı"],sourceStatus:{oyak:"unavailable",refreshMethod:"Cloudflare Worker · 2 dakika"}},200)
}if(u.pathname==="/api/tlref"){try{return out(await tlref(env,ctx))}catch(e){const v=await read(env,"tlref.json","/data/tlref.json");return v?out({...v,sourceStatus:{refreshMethod:"R2 fallback",liveError:String(e?.message||e)}}):out({error:"tlref_not_ready",message:String(e?.message||e)},503)}}if(u.pathname==="/api/balance"){const v=await read(env,"balance.json","/data/balance.json");return v?out(v):out({error:"balance_not_ready"},503)}if(u.pathname==="/api/positions"){const v=await read(env,"positions.json","/data/positions.json");return v?out(v):out({error:"positions_not_ready"},503)}if(u.pathname==="/api/history"){const v=await read(env,"history.json","/data/history.json");return v?out(v):out({error:"history_not_ready"},503)}if(u.pathname==="/api/dashboard"){let [balance,quotes,positions,history,tlref,closingHistory]=await Promise.all([read(env,"balance.json","/data/balance.json"),read(env,"quotes.json","/data/quotes.json"),read(env,"positions.json","/data/positions.json"),read(env,"history.json","/data/history.json"),read(env,"tlref.json","/data/tlref.json"),read(env,"history/stock-closing.json","/data/history/stock-closing.json")]);if(!Array.isArray(positions)||!positions.length)return out({error:"dashboard_positions_not_ready"},503);if(altins1NeedsRefresh(quotes)){try{quotes=await refreshQuotesNow(env,ctx,25000)}catch(e){console.error("Dashboard quote refresh:",e?.message||e)}}const data={asOf:new Date().toISOString(),balance:balance||{},quotes:quotes||{quotes:{},fx:{}},positions,history:history||{snapshots:[]},tlref:tlref||{},closingHistory:closingHistory||{entries:[]}};data.summary=portfolioSummary(data.balance,data.quotes,data.positions,data.closingHistory);return out(data)}if(u.pathname==="/api/closing-history"){const v=await read(env,"history/stock-closing.json","/data/history/stock-closing.json");return v?out(v):out({version:1,retentionDays:30,entries:[]})}if(u.pathname==="/api/health")return out({ok:true,service:"bakiye",time:new Date().toISOString()});const mount="/bakiye";if(u.pathname===mount||u.pathname.startsWith(mount+"/")){const assetPath=u.pathname.slice(mount.length)||"/",assetUrl=new URL(req.url);assetUrl.pathname=assetPath;const assetReq=new Request(assetUrl,req),asset=await env.ASSETS.fetch(assetReq);if(assetPath==="/"||assetPath==="/index.html"){const headers=new Headers(asset.headers);headers.set("cache-control","no-store, no-cache, must-revalidate");headers.set("pragma","no-cache");headers.set("expires","0");return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers})}return asset}const asset=await env.ASSETS.fetch(req);if(u.pathname==="/"||u.pathname==="/index.html"){const headers=new Headers(asset.headers);headers.set("cache-control","no-store, no-cache, must-revalidate");headers.set("pragma","no-cache");headers.set("expires","0");return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers})}return asset},async scheduled(event,env,ctx){if(SNAPSHOT_CRONS.includes(event.cron)){ctx.waitUntil(dailySnapshot(env).then(r=>console.log("Daily snapshot",JSON.stringify(r))).catch(e=>console.error("Daily snapshot failed:",e?.message||e)));return}ctx.waitUntil((async()=>{try{const v=await liveQuotes(env);await put(env,"quotes.json",v);try{await tlref(env,ctx)}catch(e){console.error("TLREF cron:",e?.message||e)}console.log("OYAK cron refresh",JSON.stringify({attempt:v.lastAttempt,lastSuccess:v.lastRefresh,status:v.sourceStatus,missing:v.missing,errors:v.errors}))}catch(e){console.error("OYAK cron refresh failed:",e?.message||e)}})())}};
