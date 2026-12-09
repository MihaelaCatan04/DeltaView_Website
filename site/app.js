// DeltaView page logic - Cătălin's original code. Lines marked [DeltaView live] are the additions:
// the dynamic "Compozit / Zi cu zi / Ultima zi senină" chips and the "Corecția noastră" view.
{
let L="ro";try{L=localStorage.getItem("dv_lang")||"ro"}catch(e){}
const t=k=>T[L][k];
const $=id=>document.getElementById(id);
const fmt=(x,d)=>x==null?"–":(L=="ro"?x.toFixed(d).replace(".",","):x.toFixed(d));
const pct=x=>x==null?"–":fmt(x,0)+"%"; // [DeltaView live]
const fdate=s=>{const [y,m,d]=s.split("-");return L=="ro"?`${d}.${m}.${y}`:`${d}/${m}/${y}`};
const CITIES=[["Sulina",29.66,45.16],["Sf. Gheorghe",29.61,44.90],["Constanța",28.65,44.17],["Mangalia",28.58,43.81],["Vama Veche",28.57,43.75]];
// notebook 03, section 2: Copernicus L3 / lab per campaign (median), typical spread = 10^(std of log10); 1 = off (not used)
const VAL=[["GEM 2022",21,1.11,1.45],["GEM 2021, chla",29,0.71,1.66],["ASTRA 2025",7,0.51,1.70],["GEM 2021, Chla",29,2.60,1.91,1]];
// notebook 04, 3.4e: 2024-2025, same days and pixels, within x1.5 of the L4 map (%)
const FC=[["Formula sezonieră (pe hartă)","Seasonal formula (on the map)",82.7,74.9,69.6],["U-Net, 5 zile în urmă","U-Net, 5 past days",83.0,75.2,69.4],["U-Net, 14 zile în urmă","U-Net, 14 past days",83.0,75.4,68.9],["„Mâine e ca azi”","“Tomorrow = today”",79.6,69.7,61.2]];
// notebook 03, 3.2: MdSA (%), bias, MdSA per campaign 2021 / 2022 / ASTRA; ours = 1
const COR=[["NOI: L3 + dreapta noastră","OURS: L3 + our line",41,1.01,36,41,69,1],["NOI: testul complet, cu alegerea corecției","OURS: full test, incl. the choice",42,1.02,40,39,77,1],["Copernicus L3 300 m","Copernicus L3 300 m",48,0.85,59,21,97],["Copernicus L4 1 km","Copernicus L4 1 km",55,0.89,53,55,84],["Sentinel-3 NN (global)","Sentinel-3 NN (global)",84,1.62,45,170,119],["Sentinel-3 OC4Me (global)","Sentinel-3 OC4Me (global)",117,2.17,82,222,77]];
const S={var:"chl",group:"compozit",idx:0,sel:null,play:null,tok:0,age:false,meta:null,urls:{},imgs:{},z:1,ox:0,oy:0};
const DYN={idx:null,days:[],corDay:null,corRec:null,corSrc:null,prog:null,progInfo:null}; // [DeltaView live]
const VIR=["#440154","#482878","#3e4989","#31688e","#26828e","#1f9e89","#35b779","#6ece58","#b5de2b","#fde725"];
const YB=["#fff7bc","#fee391","#fec44f","#fe9929","#ec7014","#cc4c02","#993404","#662506"];
const AGE=["#1a9850","#66bd63","#a6d96a","#fee08b","#fdae61","#f46d43","#d73027"];
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const ramp=(cs,f)=>{const p=Math.max(0,Math.min(1,f))*(cs.length-1),i=Math.min(cs.length-2,Math.floor(p)),a=hex(cs[i]),b=hex(cs[i+1]),u=p-i;return a.map((v,k)=>Math.round(v+(b[k]-v)*u))};
const LUT={};for(const [v,cs] of [["chl",VIR],["tur",YB]]){const a=new Uint8ClampedArray(256*3);for(let c=1;c<255;c++){const r=ramp(cs,(c-1)/253);a.set(r,c*3)}LUT[v]=a}
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();

function applyLang(){document.documentElement.lang=L;for(const el of document.querySelectorAll("[data-i]")){const v=T[L][el.dataset.i];if(typeof v=="string")el.textContent=v}for(const el of document.querySelectorAll("[data-h]"))el.innerHTML=T[L][el.dataset.h]||"";hideTip();
$("bRo").setAttribute("aria-pressed",L=="ro");$("bEn").setAttribute("aria-pressed",L=="en");renderStatic();if(CBS.d)renderCB();if(S.meta){renderChips();renderDays();renderVer();renderStats();draw();stampText()}}
const tipEl=document.createElement("div");tipEl.id="tip";tipEl.setAttribute("role","tooltip");tipEl.hidden=true;document.body.appendChild(tipEl);
function showTip(el){const [k,i]=el.dataset.tip.split(".");const txt=(T[L][k]||[])[+i];if(!txt)return;tipEl.textContent=txt;tipEl.hidden=false;const r=el.getBoundingClientRect(),w=Math.min(340,innerWidth-24);tipEl.style.width=w+"px";let x=Math.min(Math.max(12,r.left),innerWidth-w-12);let y=r.bottom+8;tipEl.style.left=x+"px";tipEl.style.top=y+"px";const h=tipEl.offsetHeight;if(y+h>innerHeight-8)tipEl.style.top=Math.max(8,r.top-h-8)+"px"}
function hideTip(){tipEl.hidden=true}
document.addEventListener("mouseover",e=>{const el=e.target.closest("[data-tip]");if(el)showTip(el);else hideTip()});
document.addEventListener("focusin",e=>{const el=e.target.closest("[data-tip]");if(el)showTip(el)});document.addEventListener("focusout",hideTip);
document.addEventListener("click",e=>{const el=e.target.closest("[data-tip]");if(el)showTip(el)});addEventListener("scroll",hideTip,{passive:true});
function renderStatic(){
 const maxR=4,pos=x=>50+50*Math.log(x)/Math.log(maxR);
 $("valRows").innerHTML=VAL.map(r=>{const lo=pos(r[2]/r[3]),hi=pos(Math.min(r[2]*r[3],maxR));return `<div class="row${r[4]?" off":""}"><span><span class="tipt" tabindex="0" data-tip="srcTip.${VAL.indexOf(r)}">${r[0]}</span> <small style="color:var(--mut)">${r[1]} ${t("probes")}</small></span><div class="track"><div class="one" style="left:50%"></div><div class="bar" style="left:${Math.max(0,lo)}%;width:${Math.max(0,hi-Math.max(0,lo))}%"></div><div class="dot" style="left:${pos(r[2])}%"></div></div><span class="num">×${fmt(r[2],2)}</span></div>`}).join("");
 $("valAxis").innerHTML=[0.25,0.5,1,2,4].map(v=>`<span style="left:${pos(v)}%">×${fmt(v,v<1?2:0)}</span>`).join("");
 $("corBody").innerHTML=COR.map(r=>`<tr style="${r[7]?"font-weight:600":""}"><td>${L=="ro"?r[0]:r[1]}</td><td class="num">${r[2]}%</td><td class="num">×${fmt(r[3],2)}</td><td class="num">${r[4]}%</td><td class="num">${r[5]}%</td><td class="num">${r[6]}%</td></tr>`).join(""); // [DeltaView live]
 $("fcBody").innerHTML=FC.map(r=>`<tr><td>${L=="ro"?r[0]:r[1]}</td>${r.slice(2).map(v=>`<td class="num">${fmt(v,1)}%</td>`).join("")}</tr>`).join("");
}
function groups(){const m=S.meta;if(!m)return[];const a=[];
 if(m.compozit)a.push({k:"compozit",lab:t("grpComp"),sm:pct(m.compozit[S.var].acoperire)});
 if(m.zile.length)a.push({k:"recent",lab:t("grpDays"),sm:t("nd")(m.zile.length)});
 (m.campanii||[]).forEach((c,i)=>a.push({k:"c"+i,lab:t("grpCamp")(c.id),sm:t("nd")(c.zile.length)}));
 (m.furtuni||[]).forEach((f,i)=>a.push({k:"f"+i,lab:`${t("grpStorm")} · ${srange(f.start,f.sfarsit)}`,sm:t("nd")(f.zile.length)}));
 if(m.senin)a.push({k:"senin",lab:`${t("clear")} · ${fdate(m.senin.zi)}`,sm:pct(m.senin[S.var].acoperire)});
 if(m.vara)a.push({k:"vara",lab:`${t("summer")} · ${fdate(m.vara.zi)}`,sm:pct(m.vara[S.var].acoperire)});
 if(DYN.corDay&&S.var=="chl")a.push({k:"cor",lab:`${t("grpCor")} · ${fdate(DYN.corDay)}`,sm:"L3 + L4"}); // [DeltaView live]
 if(DYN.prog&&S.var=="chl")a.push({k:"prog",lab:`${t("grpProg")} · ${fdate(DYN.prog[0].zi)}`,sm:t("progSm")});
 return a}
const srange=(a,b)=>{const [y1,m1,d1]=a.split("-"),[y2,m2,d2]=b.split("-");return L=="ro"?`${d1}–${d2}.${m2}.${y2}`:`${d1}–${d2}/${m2}/${y2}`};
const storm=()=>/^f\d/.test(S.group)?S.meta.furtuni[+S.group.slice(1)]:null;
const camp=()=>/^c\d/.test(S.group)?S.meta.campanii[+S.group.slice(1)]:null;
function series(){if(S.group=="recent")return S.meta.zile;if(S.group=="prog")return DYN.prog;const c=camp()||storm();return c?c.zile:null}
const day=()=>{const s=series();return s?s[S.idx]:null};
function rec(){const m=S.meta;if(S.group=="cor")return DYN.corRec[S.var];if(S.group=="compozit")return m.compozit[S.var];if(S.group=="senin")return m.senin[S.var];if(S.group=="vara")return m.vara[S.var];return day()[S.var]}
function renderChips(){$("chips").innerHTML=groups().map(s=>`<button class="chip" data-k="${s.k}" aria-pressed="${s.k==S.group}">${s.lab}<small class="num">${s.sm}</small></button>`).join("");$("ageTog").hidden=S.group!="compozit";
 $("corPick").hidden=S.group!="cor";if(DYN.corDay){$("cDate").value=DYN.corDay;const i=DYN.days.indexOf(DYN.corDay);$("cBack").disabled=i<=0;$("cFwd").disabled=i>=DYN.days.length-1}} // [DeltaView live]
function renderDays(){const s=series();$("days").hidden=!s;if(!s){stopPlay();return}const d=s[S.idx],r=$("dRange");r.max=s.length-1;r.value=S.idx;
 $("dayLab").textContent=fdate(d.zi);$("dayInfo").textContent=d.h!=null?t("progLab")(d.h):t("dayInfo")(fmt(d[S.var].acoperire,0),d.sursa=="NRT"?t("nrt"):t("my"))+(d.vant_mediu!=null?" · "+t("wind")(fmt(d.vant_mediu,1),fmt(d.rafala_max,0)):"");$("dPrev").disabled=S.idx==0;$("dNext").disabled=S.idx==s.length-1;
 $("dTicks").innerHTML=s.map((z,i)=>`<span data-d="${i}" title="${fdate(z.zi)} · ${pct(z[S.var].acoperire)}"><i style="height:${2+(z[S.var].acoperire||0)/100*16}px;opacity:${i==S.idx?1:.4}${z.furtuna?";background:var(--acc)":""}"></i><b style="font-weight:${i==S.idx?700:400}">${z.h!=null?(z.h?"+"+z.h:t("progNow")):z.zi.slice(8)}</b></span>`).join("");
 $("dPlay").textContent=S.play?"❚❚":"▶";$("dPlay").setAttribute("aria-label",t(S.play?"pause":"play"))}
const lnr=a=>a.length?Math.exp(Math.sqrt(a.reduce((u,x)=>u+Math.log(x)**2,0)/a.length)):null;
const medn=a=>a.length?Math.exp(a.reduce((u,x)=>u+Math.log(x),0)/a.length):null; // media geometrică, ca în secțiunea Validare
const CBS={sel:"EUXRoCB02",d:null,hx:null};
function renderCB(){const d=CBS.d;$("cbBox").hidden=!d;if(!d)return;const ks=Object.keys(d.balize);
 $("cbTabs").innerHTML=ks.map(k=>`<button data-b="${k}" aria-pressed="${k==CBS.sel}">${k.replace("EUXRo","")}</button>`).join("");
 const b=d.balize[CBS.sel],z=b.rezumat,fz=b.zile.filter((_,i)=>b.baliza[i]!=null);
 $("cbMet").innerHTML=`<div><b class="num">${z.zile_comune}</b>${t("cbM1")}</div><div><b class="num">${fmt(z.rmse,2)}</b>${t("cbM2")} · ${t("cbM2b")} ${fmt(z.rmse_log,2)}</div><div><b class="num">${fmt(z.r2_log,2)}</b>${t("cbM3")} · ${t("cbM3b")} ${fmt(z.r2_lin,2)}</div>`;
 $("cbSum").textContent=t("cbSum")(z.zile_baliza,fdate(fz[0]),fdate(fz[fz.length-1]),z.zile_comune,fmt(z.raport_sat_baliza,2))+(CBS.sel=="EUXRoCB01"?" "+t("cbCB01"):"")+" "+t("cbMetNote");drawCB()}
function drawCB(){const d=CBS.d;if(!d||$("cbBox").hidden)return;const cv=$("cbCv"),W=cv.clientWidth,H=cv.clientHeight,dpr=devicePixelRatio||1;if(!W)return;cv.width=W*dpr;cv.height=H*dpr;const x=cv.getContext("2d");x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);
 const b=d.balize[CBS.sel],t0=Date.parse("2024-05-15"),t1=Date.parse("2024-12-31"),L0=-1,L1=2,ml=38,mr=8,mt=8,mb=22;
 const X=s=>ml+(Date.parse(s)-t0)/(t1-t0)*(W-ml-mr),Y=v=>mt+(1-(Math.log10(Math.max(v,0.1))-L0)/(L1-L0))*(H-mt-mb);
 const rc=v=>{const e=document.createElement("span");e.style.color=`var(${v})`;document.body.appendChild(e);const c=getComputedStyle(e).color;e.remove();return c};const mut=rc("--mut"),line=rc("--line");x.font="12px Inter,sans-serif";
 x.strokeStyle=line;x.lineWidth=1;x.fillStyle=mut;x.textAlign="right";x.textBaseline="middle";
 for(const v of [0.1,1,10,100]){const y=Y(v);x.beginPath();x.moveTo(ml,y);x.lineTo(W-mr,y);x.stroke();x.fillText(fmt(v,v<1?1:0),ml-6,y)}
 x.textAlign="center";x.textBaseline="top";const mo=L=="ro"?["iun","iul","aug","sep","oct","nov","dec"]:["Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
 mo.forEach((m,i)=>{const s=`2024-${String(i+6).padStart(2,"0")}-01`;const xx=X(s);x.fillText(m,xx,H-mb+5);x.beginPath();x.moveTo(xx,H-mb);x.lineTo(xx,H-mb+3);x.stroke()});
 x.save();x.translate(11,mt+(H-mt-mb)/2);x.rotate(-Math.PI/2);x.textBaseline="middle";x.fillText("µg/l",0,0);x.restore();
 x.strokeStyle="#3b6e8f";x.lineWidth=1.6;x.beginPath();let prev=null;b.zile.forEach((s,i)=>{const v=b.baliza[i];if(v==null){prev=null;return}const xx=X(s),yy=Y(v),gap=prev&&Date.parse(s)-Date.parse(prev)>86400000*1.5;if(!prev||gap)x.moveTo(xx,yy);else x.lineTo(xx,yy);prev=s});x.stroke();
 x.fillStyle=css("--acc")||"#e4572e";b.zile.forEach((s,i)=>{const v=b.satelit[i];if(v==null)return;x.beginPath();x.arc(X(s),Y(v),2.6,0,7);x.fill()});
 if(CBS.hx!=null){const s=b.zile[CBS.hx];x.strokeStyle=mut;x.lineWidth=1;x.setLineDash([3,3]);x.beginPath();x.moveTo(X(s),mt);x.lineTo(X(s),H-mb);x.stroke();x.setLineDash([])}}
function cbHover(e){const d=CBS.d;if(!d)return;const r=$("cbCv").getBoundingClientRect(),W=r.width,t0=Date.parse("2024-05-15"),t1=Date.parse("2024-12-31"),tt=t0+(e.clientX-r.left-38)/(W-46)*(t1-t0);const b=d.balize[CBS.sel];let bi=null,bd=4*86400000;
 b.zile.forEach((s,i)=>{const q=Math.abs(Date.parse(s)-tt);if(q<bd){bd=q;bi=i}});CBS.hx=bi;$("cbRead").textContent=bi==null?"":t("cbHov")(fdate(b.zile[bi]),b.baliza[bi]==null?"–":fmt(b.baliza[bi],2),b.satelit[bi]==null?"–":fmt(b.satelit[bi],2));drawCB()}
function buoyAt(cx,cy){if(!S.meta)return null;const W=$("cv").clientWidth,k=W/S.meta.grila.nx*S.z;let best=null,bd=196;for(const bz of buoys()){if(bz.tip!="coasta")continue;const [px,py]=geo(bz.lon,bz.lat),dx=S.ox+px*k-cx,dy=S.oy+py*k-cy,q=dx*dx+dy*dy;if(q<bd){bd=q;best=bz}}return best}
function renderStorm(){const f=storm();$("storm").hidden=!f;if(!f)return;$("stT").textContent=t("stTitle")(fdate(f.start),fdate(f.sfarsit));$("stP").textContent=(t("stTxt")||{})[f.id]||"";
 $("stBody").innerHTML=f.zile.map((z,i)=>`<tr data-d="${i}" class="${z.furtuna?"stday ":""}${i==S.idx?"sel":""}" style="cursor:pointer"><td class="num">${fdate(z.zi)}</td><td class="num">${z.vant_mediu!=null?fmt(z.vant_mediu,1):"–"}</td><td class="num">${z.rafala_max!=null?fmt(z.rafala_max,0):"–"}</td><td class="num">${fmt(z.tur.acoperire,0)}%</td><td class="num">${z.tur_peste2_km2!=null&&z.tur.acoperire>=1?fmt(z.tur_peste2_km2,0):"–"}</td></tr>`).join("")}
function renderVer(){renderStorm();const c=camp();$("kProbe").hidden=!c;if(!c){$("ver").hidden=true;return}$("kProbeT").textContent=t(S.var=="chl"?"kProbe":"kProbeTur");
 const d=day(),f=S.meta.factori.chl||1;$("ver").hidden=false;$("verT").textContent=t("verT")(fdate(d.zi));
 const rs=d.probe.filter(p=>p.sat&&p.lab>0).map(p=>p.sat*f/p.lab);
 $("verSum").innerHTML=`<div><b class="num">${d.probe.length}</b>${t("sN")}</div><div><b class="num">${rs.length}</b>${t("sSat")}</div><div><b class="num">${rs.length?"×"+fmt(medn(rs),2):"–"}</b>${t("sMedR")}</div>`;
 $("verBody").innerHTML=d.probe.map(p=>{const r=p.sat&&p.lab>0?p.sat*f/p.lab:null,off=r&&(r>1.5||r<1/1.5);return `<tr data-s="${p.statie}" class="${S.sel==p.statie?"sel":""}"><td>${p.statie}${p.steag?` <span class="warn" title="${t("flag")}">*</span>`:""}</td><td class="num">${p.ora||"–"}</td><td class="num">${fmt(p.lab,2)}</td><td class="num">${p.sat?fmt(p.sat*f,2):`<span style="color:var(--mut)">${p.npx<0?t("outMap"):t("cloudSt")}</span>`}</td><td class="num${off?" warn":""}">${r?"×"+fmt(r,2):"–"}</td></tr>`}).join("");
 const all=c.zile.flatMap(z=>z.probe).filter(p=>p.sat&&p.lab>0).map(p=>p.sat*f/p.lab);
 $("verNote").textContent=[c.id=="ASTRA 2025"?t("noteA"):(t("noteC")[c.id]||""),all.length?t("campAll")(c.id,all.length,fmt(medn(all),2),fmt(lnr(all),2)):"",S.var=="tur"?t("turOnly"):"",t("pClick")].filter(Boolean).join(" ")}
function renderStats(){const r=rec(),m=S.meta;$("sCov").textContent=pct(r.acoperire);const f=m.factori[S.var]||1;$("sMed").textContent=r.mediana==null?"–":fmt(r.mediana*f,2);$("sMedL").textContent=`${t("med")}, ${S.var=="chl"?"mg/m³":"FNU"}`;
 let src="MY";if(S.group=="compozit")src=m.zile.some(z=>z.sursa=="NRT")?"NRT":"MY";else if(S.group=="senin")src=m.senin.sursa||"MY";else if(S.group=="cor")src=DYN.idx.zile[DYN.corDay].s;else if(day())src=day().sursa;$("sSrc").textContent=src=="NRT"?t("nrt"):t("my");
 let u=S.group=="compozit"&&S.age?t("ageNote"):t(S.var=="chl"?"uncChl":"uncTur");
 if(S.group=="prog")u=S.var=="chl"?t("uncProg")(DYN.progInfo.sezon):t("turCor");
 else if(S.group=="cor")u=S.var=="chl"?t("uncCor")(DYN.idx.linii.l3.typical_error_pct,DYN.idx.linii.l4.typical_error_pct):t("turCor"); // [DeltaView live]
 else if(S.var=="tur"&&r.fisier=="none")u=t("turDyn");
 $("unc").textContent=u;legend()}
function legend(){const c=$("leg"),x=c.getContext("2d"),w=c.width;if(S.group=="compozit"&&S.age){for(let i=0;i<7;i++){x.fillStyle=AGE[i];x.fillRect(i*w/7,0,w/7+1,14)}$("ticks").innerHTML=[0,3,6].map(n=>`<span>${t("daysAgo")(n)}</span>`).join("");return}
 const cs=S.var=="chl"?VIR:YB;for(let i=0;i<w;i++){const r=ramp(cs,i/(w-1));x.fillStyle=`rgb(${r})`;x.fillRect(i,0,1,14)}
 const tk=S.var=="chl"?[0.05,0.2,1,5,50]:[0.1,0.5,2,10,100];$("ticks").innerHTML=tk.map(v=>`<span>${fmt(v,v<1?(v<0.1?2:1):0)}</span>`).join("")}
function loadImg(name){if(S.imgs[name])return Promise.resolve(S.imgs[name]);return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{const c=document.createElement("canvas");c.width=im.width;c.height=im.height;const x=c.getContext("2d");x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height).data;const g=new Uint8Array(c.width*c.height);const ch=(S.chan&&S.chan[name])||0;for(let i=0;i<g.length;i++)g[i]=d[i*4+ch];S.imgs[name]=g;ok(g)};im.onerror=no;im.src=S.urls[name]})}
let layer=null,layerVals=null,layerAge=null;
async function build(){const tok=++S.tok,m=S.meta,r=rec(),nx=m.grila.nx,ny=m.grila.ny;const [mk,v]=await Promise.all([loadImg(m.masca.fisier),loadImg(r.fisier)]);let ag=null;if(S.group=="compozit"&&S.age)ag=await loadImg(m.compozit.varsta.fisier);if(tok!=S.tok)return;
 const c=document.createElement("canvas");c.width=nx;c.height=ny;const x=c.getContext("2d"),id=x.createImageData(nx,ny),d=id.data,lut=LUT[S.var];
 const dark=matchMedia("(prefers-color-scheme: dark)").matches&&document.documentElement.dataset.theme!="light"||document.documentElement.dataset.theme=="dark";const nd=dark?[24,36,42]:[238,242,243],ld=dark?[58,58,54]:[217,212,204];
 for(let i=0;i<nx*ny;i++){let rgb;if(!mk[i])rgb=ld;else if(ag){const a=ag[i];rgb=a?hex(AGE[7-a]):nd}else{const cv=v[i];rgb=cv?[lut[cv*3],lut[cv*3+1],lut[cv*3+2]]:nd}d[i*4]=rgb[0];d[i*4+1]=rgb[1];d[i*4+2]=rgb[2];d[i*4+3]=255}
 x.putImageData(id,0,0);layer=c;layerVals=v;layerAge=ag;$("mapmsg").hidden=true;draw();
 if(r.mediana==null&&/^d_/.test(r.fisier)){const cs=[];for(let i=0;i<v.length;i+=3)if(v[i]&&mk[i])cs.push(v[i]);if(cs.length){cs.sort((a,b)=>a-b);r.mediana=val(cs[cs.length>>1]);renderStats()}}} // [DeltaView live]
// EUXRo03 e vechiul nume al balizei OB03 (aceeași poziție) – se arată doar OB03
const buoys=()=>(S.meta.balize||[]).filter(b=>b.baliza!="EUXRo03");
function geo(lon,lat){const g=S.meta.grila;return[(lon-g.lon_v)/(g.lon_e-g.lon_v)*g.nx,(g.lat_n-lat)/(g.lat_n-g.lat_s)*g.ny]}
function draw(){const cv=$("cv"),W=cv.clientWidth,H=cv.clientHeight,dpr=devicePixelRatio||1;if(!W)return;cv.width=W*dpr;cv.height=H*dpr;const x=cv.getContext("2d");x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);if(!layer||!S.meta)return;
 const g=S.meta.grila,k=W/g.nx*S.z;x.imageSmoothingEnabled=false;x.save();x.translate(S.ox,S.oy);x.scale(k,k);x.drawImage(layer,0,0);x.restore();
 const P=(lon,lat)=>{const [px,py]=geo(lon,lat);return[S.ox+px*k,S.oy+py*k]};x.font="600 13px Inter,sans-serif";x.lineJoin="round";
 // [DeltaView live] chart grid: every 0.5 degree, labels on the edges (like a nautical chart)
 x.save();x.strokeStyle="rgba(255,255,255,.14)";x.lineWidth=1;x.setLineDash([2,4]);x.font="11px Inter,sans-serif";x.fillStyle="rgba(230,240,243,.75)";
 for(let lo=28.5;lo<=31.5;lo+=0.5){const [a]=P(lo,0);if(a<0||a>W)continue;x.beginPath();x.moveTo(a,0);x.lineTo(a,H);x.stroke();x.textAlign="center";x.fillText(fmt(lo,1)+"°E",a,H-22)}
 for(let la=43.5;la<=45.5;la+=0.5){const [,b]=P(0,la);if(b<0||b>H)continue;x.beginPath();x.moveTo(0,b);x.lineTo(W,b);x.stroke();x.textAlign="right";x.fillText(fmt(la,1)+"°N",W-58,b-4)}
 x.restore();
 for(const [n,lo,la] of CITIES){const [a,b]=P(lo,la);x.fillStyle="#0f1d24";x.beginPath();x.arc(a,b,3,0,7);x.fill();x.strokeStyle="rgba(255,255,255,.9)";x.lineWidth=4;x.textAlign="right";x.strokeText(n,a-7,b+4);x.fillText(n,a-7,b+4)}
 for(const bz of buoys()){const [a,b]=P(bz.lon,bz.lat),co=bz.tip=="coasta";x.fillStyle=co?"#7b3fa0":(css("--acc")||"#e4572e");x.strokeStyle="#fff";x.lineWidth=1.5;x.beginPath();if(co){x.moveTo(a,b-7);x.lineTo(a+7,b);x.lineTo(a,b+7);x.lineTo(a-7,b);x.closePath()}else x.arc(a,b,6,0,7);x.fill();x.stroke();const n=bz.baliza.replace("EUXRo","");x.fillStyle="#0f1d24";x.lineWidth=4;x.strokeStyle="rgba(255,255,255,.9)";x.textAlign="left";x.strokeText(n,a+9,b-6);x.fillText(n,a+9,b-6)}
 const dd=camp()&&day();if(dd){const [lo,hi]=S.meta.scala.chl,l0=Math.log10(lo),l1=Math.log10(hi);for(const p of dd.probe){const [a,b]=P(p.lon,p.lat),sel=S.sel==p.statie;let fill="#fff";if(S.var=="chl"){const c=Math.max(1,Math.min(254,Math.round(1+253*(Math.log10(Math.max(p.lab,lo))-l0)/(l1-l0))));fill=`rgb(${LUT.chl[c*3]},${LUT.chl[c*3+1]},${LUT.chl[c*3+2]})`}
  x.beginPath();x.arc(a,b,sel?10:7,0,7);x.fillStyle=fill;x.fill();x.lineWidth=sel?3:2;x.strokeStyle=sel?(css("--acc")||"#e4572e"):"#0f1d24";x.stroke();x.lineWidth=1;x.strokeStyle="#fff";x.beginPath();x.arc(a,b,(sel?10:7)+2,0,7);x.stroke();
  if(S.z>=2||sel){x.font="600 12px Inter,sans-serif";x.textAlign="left";x.lineWidth=4;x.strokeStyle="rgba(255,255,255,.9)";x.fillStyle="#0f1d24";x.strokeText(p.statie,a+11,b-8);x.fillText(p.statie,a+11,b-8)}}}}
function probeAt(cx,cy){const dd=camp()&&day();if(!dd)return null;const W=$("cv").clientWidth,k=W/S.meta.grila.nx*S.z;let best=null,bd=144;for(const p of dd.probe){const [px,py]=geo(p.lon,p.lat),dx=S.ox+px*k-cx,dy=S.oy+py*k-cy,q=dx*dx+dy*dy;if(q<bd){bd=q;best=p}}return best}
function focusProbe(st){const p=day().probe.find(q=>q.statie==st);if(!p)return;S.sel=st;const W=$("cv").clientWidth,H=$("cv").clientHeight;S.z=Math.max(S.z,3);const k=W/S.meta.grila.nx*S.z,[px,py]=geo(p.lon,p.lat);S.ox=W/2-px*k;S.oy=H/2-py*k;clampView();renderVer();draw()}
function val(cv){const [lo,hi]=S.meta.scala[S.var],l0=Math.log10(lo),l1=Math.log10(hi);return Math.pow(10,l0+(cv-1)/253*(l1-l0))*(S.meta.factori[S.var]||1)}
function hover(e){if(!layer)return;const r=$("cv").getBoundingClientRect(),g=S.meta.grila,k=r.width/g.nx*S.z;const pr=probeAt(e.clientX-r.left,e.clientY-r.top);if(pr){const f=S.meta.factori.chl||1,ra=pr.sat?pr.sat*f/pr.lab:null;$("readout").textContent=t("hovP")(pr.statie,fmt(pr.lab,2),pr.sat?fmt(pr.sat*f,2):t("cloudSt"),ra?fmt(ra,2):null);return}const px=Math.floor((e.clientX-r.left-S.ox)/k),py=Math.floor((e.clientY-r.top-S.oy)/k);if(px<0||py<0||px>=g.nx||py>=g.ny){$("readout").textContent=t("hover");return}
 const i=py*g.nx+px,mk=S.imgs[S.meta.masca.fisier];const lat=g.lat_n-(py+.5)/g.ny*(g.lat_n-g.lat_s),lon=g.lon_v+(px+.5)/g.nx*(g.lon_e-g.lon_v);const pos=`${fmt(lat,3)}°N ${fmt(lon,3)}°E · `;
 if(!mk[i]){$("readout").textContent=pos+t("land");return}if(layerAge){const a=layerAge[i];$("readout").textContent=pos+(a?t("daysAgo")(7-a):t("cloud"));return}const cv=layerVals[i];
 const from=S.group=="cor"&&S.var=="chl"&&cv?" · "+(DYN.corSrc[i]==1?t("corL3")(DYN.idx.linii.l3.typical_error_pct):t("corL4")(DYN.idx.linii.l4.typical_error_pct)):""; // [DeltaView live]
 $("readout").textContent=pos+(cv?`${fmt(val(cv),2)} ${S.var=="chl"?"mg/m³":"FNU"}${from}`:t("cloud"))}
function clampView(){const W=$("cv").clientWidth,H=$("cv").clientHeight;S.z=Math.max(1,Math.min(8,S.z));S.ox=Math.min(0,Math.max(W-W*S.z,S.ox));S.oy=Math.min(0,Math.max(H-H*S.z,S.oy))}
function zoomAt(f,cx,cy){const nz=Math.max(1,Math.min(8,S.z*f)),q=nz/S.z;S.ox=cx-(cx-S.ox)*q;S.oy=cy-(cy-S.oy)*q;S.z=nz;clampView();draw()}
const cv=$("cv");let drag=null;
cv.addEventListener("pointerdown",e=>{drag=[e.clientX,e.clientY,S.ox,S.oy];cv.setPointerCapture(e.pointerId)});
cv.addEventListener("pointermove",e=>{if(drag){S.ox=drag[2]+e.clientX-drag[0];S.oy=drag[3]+e.clientY-drag[1];clampView();draw()}hover(e)});
cv.addEventListener("pointerup",e=>{const mv=drag?Math.abs(e.clientX-drag[0])+Math.abs(e.clientY-drag[1]):9;drag=null;if(mv<4){const r=cv.getBoundingClientRect(),p=probeAt(e.clientX-r.left,e.clientY-r.top);if(p)focusProbe(p.statie);else{const bz=buoyAt(e.clientX-r.left,e.clientY-r.top);if(bz&&CBS.d&&CBS.d.balize[bz.baliza]){CBS.sel=bz.baliza;CBS.hx=null;renderCB();$("cbBox").scrollIntoView({behavior:"smooth",block:"center"})}}}});
cv.addEventListener("wheel",e=>{e.preventDefault();const r=cv.getBoundingClientRect();zoomAt(e.deltaY<0?1.25:0.8,e.clientX-r.left,e.clientY-r.top)},{passive:false});
$("zin").onclick=()=>zoomAt(1.5,cv.clientWidth/2,cv.clientHeight/2);$("zout").onclick=()=>zoomAt(1/1.5,cv.clientWidth/2,cv.clientHeight/2);$("zres").onclick=()=>{S.z=1;S.ox=0;S.oy=0;draw()};
new ResizeObserver(()=>{if(S.meta){clampView();draw()}}).observe(cv);
function renderAll(){renderChips();renderDays();renderVer();renderStats();build()}
function onDay(){const d=day();if(S.sel&&!(camp()&&d.probe.some(p=>p.statie==S.sel)))S.sel=null;renderDays();renderVer();renderStats();build()}
function stopPlay(){if(S.play){clearInterval(S.play);S.play=null;$("dPlay").textContent="▶"}}
$("chips").addEventListener("click",e=>{const b=e.target.closest(".chip");if(!b)return;stopPlay();S.group=b.dataset.k;S.sel=null;const s=series();S.idx=S.group=="recent"&&s?s.length-1:0;
 if(S.group=="prog"){S.var="chl";S.idx=0;$("vChl").setAttribute("aria-pressed",true);$("vTur").setAttribute("aria-pressed",false);renderAll();return}
 if(S.group=="cor"){S.var="chl";$("vChl").setAttribute("aria-pressed",true);$("vTur").setAttribute("aria-pressed",false);prepCor().then(renderAll);return} // [DeltaView live]
 const f=storm();if(f){S.var="tur";$("vTur").setAttribute("aria-pressed",true);$("vChl").setAttribute("aria-pressed",false);S.idx=Math.max(0,f.zile.findIndex(z=>z.tur.acoperire>=50))}renderAll()});
$("dRange").addEventListener("input",e=>{S.idx=+e.target.value;onDay()});
$("dPrev").onclick=()=>{if(S.idx>0){S.idx--;onDay()}};$("dNext").onclick=()=>{const s=series();if(s&&S.idx<s.length-1){S.idx++;onDay()}};
$("dTicks").addEventListener("click",e=>{const sp=e.target.closest("[data-d]");if(sp){S.idx=+sp.dataset.d;onDay()}});
$("dPlay").onclick=()=>{if(S.play){stopPlay();renderDays();return}S.play=setInterval(()=>{const s=series();if(!s)return stopPlay();S.idx=(S.idx+1)%s.length;onDay()},1800);renderDays()};
$("cbTabs").addEventListener("click",e=>{const bt=e.target.closest("button[data-b]");if(bt){CBS.sel=bt.dataset.b;CBS.hx=null;$("cbRead").textContent="";renderCB()}});
$("cbCv").addEventListener("pointermove",cbHover);$("cbCv").addEventListener("pointerleave",()=>{CBS.hx=null;$("cbRead").textContent="";drawCB()});
new ResizeObserver(()=>drawCB()).observe($("cbCv"));
$("stBody").addEventListener("click",e=>{const tr=e.target.closest("tr[data-d]");if(tr){S.idx=+tr.dataset.d;onDay()}});
$("verBody").addEventListener("click",e=>{const tr=e.target.closest("tr[data-s]");if(tr)focusProbe(tr.dataset.s)});
$("vChl").onclick=()=>{S.var="chl";$("vChl").setAttribute("aria-pressed",true);$("vTur").setAttribute("aria-pressed",false);S.age=false;$("age").checked=false;renderAll()};
$("vTur").onclick=()=>{S.var="tur";if(S.group=="cor"||S.group=="prog"){S.group=S.meta.compozit?"compozit":"vara";S.idx=0;stopPlay()} // [DeltaView live] chlorophyll-only views
 $("vTur").setAttribute("aria-pressed",true);$("vChl").setAttribute("aria-pressed",false);S.age=false;$("age").checked=false;renderAll()};
$("age").onchange=e=>{S.age=e.target.checked;renderStats();build()};
$("bRo").onclick=()=>{L="ro";try{localStorage.setItem("dv_lang",L)}catch(e){}applyLang()};$("bEn").onclick=()=>{L="en";try{localStorage.setItem("dv_lang",L)}catch(e){}applyLang()};

// ---------- [DeltaView live] daily maps + our correction ----------
const PAPER_URL="";      // put the paper's link here; the footer link appears when it is set
if(PAPER_URL){$("lnkPaper").href=PAPER_URL;$("lnkPaper").hidden=false}
// data/index.json = the days the daily job saved; data/days/<day>.png: red = Copernicus L3 chl-a as delivered,
// green = Copernicus L4, codes 1..254 on the same log scale (0.05–50 mg/m³) as the maps above.
const addDays=(s,n)=>{const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const NONE={fisier:"none",acoperire:null,mediana:null};       // turbidity is not made by the daily job yet
function stampText(){const m=S.meta;if(!m)return;$("stamp").textContent=m.zile.length?T[L].stamp(m.generat,fdate(m.zile[m.zile.length-1].zi)):""}
function dynDay(z){const info=DYN.idx.zile[z];if(info){S.urls["d_"+z]=`data/days/${z}.png`;S.urls["dt_"+z]=`data/days/${z}.png`;S.chan["dt_"+z]=2}
 const hasT=info&&info.t!=null;   // turbidity: blue channel, Cătălin-Gabriel's formula (pipeline/config.json -> turbidity)
 return {zi:z,sursa:info?info.s:"NRT",chl:{fisier:info?"d_"+z:"none",acoperire:info?info.l3:0,mediana:info?info.med3:null},tur:hasT?{fisier:"dt_"+z,acoperire:info.t,mediana:info.tmed}:NONE}}
function loadRGBA(url){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{const c=document.createElement("canvas");c.width=im.width;c.height=im.height;const x=c.getContext("2d");x.drawImage(im,0,0);ok(x.getImageData(0,0,c.width,c.height).data)};im.onerror=no;im.src=url})}
// our correction for one day (notebook 03): L3 + our line where clear, L4 + our line elsewhere
async function prepCor(){const z=DYN.corDay;if(DYN.corRec&&DYN.corRec.zi==z)return;
 const m=S.meta,n=m.grila.nx*m.grila.ny,[lo,hi]=m.scala.chl,l0=Math.log10(lo),l1=Math.log10(hi),ln=DYN.idx.linii;
 const rgba=await loadRGBA(`data/days/${z}.png`),mk=await loadImg(m.masca.fisier);
 const codes=new Uint8Array(n),src=new Uint8Array(n),vals=[];
 for(let i=0;i<n;i++){const c3=rgba[i*4],c4=rgba[i*4+1];let lg=null;
  if(c3){lg=ln.l3.a+ln.l3.b*(l0+(c3-1)/253*(l1-l0));src[i]=1}
  else if(c4){lg=ln.l4.a+ln.l4.b*(l0+(c4-1)/253*(l1-l0));src[i]=2}
  if(lg==null)continue;codes[i]=Math.max(1,Math.min(254,Math.round(1+253*(lg-l0)/(l1-l0))));if(mk[i]&&i%3==0)vals.push(lg)}
 vals.sort((a,b)=>a-b);S.imgs["cor_"+z]=codes;DYN.corSrc=src;
 DYN.corRec={zi:z,chl:{fisier:"cor_"+z,acoperire:DYN.idx.zile[z].l3,mediana:vals.length?10**vals[vals.length>>1]:null},tur:NONE}}
function setCorDay(z){if(!DYN.idx.zile[z]){let best=DYN.days[0];for(const d of DYN.days)if(Math.abs(Date.parse(d)-Date.parse(z))<Math.abs(Date.parse(best)-Date.parse(z)))best=d;z=best}
 DYN.corDay=z;S.group="cor";S.var="chl";$("vChl").setAttribute("aria-pressed",true);$("vTur").setAttribute("aria-pressed",false);prepCor().then(renderAll)}
$("cDate").addEventListener("change",e=>{if(e.target.value)setCorDay(e.target.value)});
$("cBack").onclick=()=>{const i=DYN.days.indexOf(DYN.corDay);if(i>0)setCorDay(DYN.days[i-1])};
$("cFwd").onclick=()=>{const i=DYN.days.indexOf(DYN.corDay);if(i<DYN.days.length-1)setCorDay(DYN.days[i+1])};
async function start(){
 const [pk,idx]=await Promise.all([fetch("static/legacy/manifest.json").then(r=>r.json()),fetch("data/index.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null)]);
 const m=pk.meta;S.meta=m;S.urls=pk.urls;S.chan={};S.imgs={none:new Uint8Array(m.grila.nx*m.grila.ny)};m.zile=[];m.generat="";
 if(idx&&Object.keys(idx.zile).length){
  DYN.idx=idx;DYN.days=Object.keys(idx.zile).sort();const newest=DYN.days[DYN.days.length-1];m.generat=idx.generat;
  // "Zi cu zi, ultimele 7": the 7 calendar days ending on the newest day Copernicus has
  m.zile=[6,5,4,3,2,1,0].map(k=>dynDay(addDays(newest,-k)));
  // "Compozit, ultimele 7 zile": every pixel takes its newest cloud-free L3 value (same as before)
  const n=m.grila.nx*m.grila.ny,comp=new Uint8Array(n),age=new Uint8Array(n),mk=await loadImg(m.masca.fisier);
  const arrs=await Promise.all(m.zile.map(z=>z.chl.fisier=="none"?null:loadImg(z.chl.fisier).catch(()=>null)));
  for(let k=6;k>=0;k--){const a=arrs[k];if(!a)continue;for(let i=0;i<n;i++)if(!comp[i]&&a[i]){comp[i]=a[i];age[i]=k+1}}
  let sea=0,got=0;const cs=[];for(let i=0;i<n;i++)if(mk[i]){sea++;if(comp[i]){got++;if(i%3==0)cs.push(comp[i])}}cs.sort((a,b)=>a-b);
  S.imgs.comp=comp;S.imgs.age=age;const [lo,hi]=m.scala.chl;
  const medC=cs.length?10**(Math.log10(lo)+(cs[cs.length>>1]-1)/253*(Math.log10(hi)-Math.log10(lo))):null;
  m.compozit={zi_ref:newest,n_zile:7,chl:{fisier:"comp",acoperire:Math.round(got/sea*1000)/10,mediana:medC},varsta:{fisier:"age"},tur:NONE};
  // turbidity composite, same rule: every pixel takes its newest cloud-free value
  const tarr=await Promise.all(m.zile.map(z=>z.tur.fisier=="none"?null:loadImg(z.tur.fisier).catch(()=>null)));
  if(tarr.some(Boolean)){const compT=new Uint8Array(n);for(let k=6;k>=0;k--){const a=tarr[k];if(!a)continue;for(let i=0;i<n;i++)if(!compT[i]&&a[i])compT[i]=a[i]}
   let gotT=0;const ts=[];for(let i=0;i<n;i++)if(mk[i]&&compT[i]){gotT++;if(i%3==0)ts.push(compT[i])}ts.sort((a,b)=>a-b);S.imgs.compT=compT;const [tl,th]=m.scala.tur;
   m.compozit.tur={fisier:"compT",acoperire:Math.round(gotT/sea*1000)/10,mediana:ts.length?10**(Math.log10(tl)+(ts[ts.length>>1]-1)/253*(Math.log10(th)-Math.log10(tl))):null}}
  // "Ultima zi senină": the newest day with at least 85% cloud-free sea
  const clear=[...DYN.days].reverse().find(z=>idx.zile[z].l3>=85);
  if(clear){const d=dynDay(clear);m.senin={zi:clear,sursa:d.sursa,chl:d.chl,tur:d.tur}}
  DYN.corDay=newest;
  // [DeltaView live] forecast (pipeline/forecast.py): today + 1, 3, 7 days, L4 + our line
  const fc=await fetch("data/forecast/forecast.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null);
  if(fc){DYN.progInfo=fc;DYN.prog=fc.harti.map(x=>{S.urls["f_h"+x.h]=`data/forecast/${x.fisier}?v=${fc.zi_emitere}`;return {zi:x.zi,h:x.h,sursa:"NRT",chl:{fisier:"f_h"+x.h,acoperire:null,mediana:x.mediana},tur:NONE}})}
 }
 $("kCoast").hidden=!(m.balize||[]).some(b=>b.tip=="coasta");
 S.group=m.compozit?(m.compozit.chl.acoperire<50&&m.senin?"senin":"compozit"):"vara";S.idx=0;S.sel=null;
 if(DYN.days.length){$("cDate").min=DYN.days[0];$("cDate").max=DYN.days[DYN.days.length-1]}
 stampText();renderChips();renderDays();renderVer();renderStats();await build();
}
applyLang();
fetch("static/cb_2024.json").then(r=>r.json()).then(d=>{CBS.d=d;renderCB()}).catch(()=>{});
start().catch(()=>{$("mapmsg").hidden=false;$("mapmsg").textContent=t("nodata")});
}
