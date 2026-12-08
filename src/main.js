// GlowBridge AI – main UI script.
// Renders every module, wires events, and talks to the data layer (store.js),
// the AI client (ai.js) and the pure business rules (rules.js).
import './styles.css';
import { generate, aiStatus } from './lib/ai.js';
import { firebaseEnabled, signIn, signOutUser, onUser } from './lib/firebase.js';
import { loadReferenceData, seedReferenceData, seedSampleTasks, saveCompanyProfile, subscribe, addTask, updateTask, deleteTask, setCompliance, isOnline } from './lib/store.js';
import { buildRules, screen as screenRule, landedCost, groupBlockers, derivePartnerFit } from './lib/rules.js';

// Labels each cell of a .stack table with its column name for the phone layout.
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>/^https:\/\//.test(u||'')?u:'';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtD=s=>{if(!s)return '';const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString(undefined,{day:'numeric',month:'short'})};
const gbp=n=>(n<0?'−£':'£')+Math.abs(isFinite(n)?n:0).toFixed(2);
const badge=s=>s?`<span class="badge b-${esc(s)}">${esc(String(s).replace(/_/g,' ').toLowerCase())}</span>`:'';
const isNum=v=>v!==null&&v!==undefined&&v!==''&&isFinite(Number(v));

let D=null,CO=null,P=[],ING={},PI=[],TC=[],CMP=[],MR=[],MKT=[],DR=[],SRC={};
const AREAS=['Compliance','Logistics','Marketing','Partners','Finance','HR & team'];
const DOCS=[
 {t:'Returns & refunds policy',b:'Unopened products can be returned within 30 days of delivery for a full refund. Opened products can be returned within 14 days if the customer reports a skin reaction; ask for a photo and the batch number, log it and tell the UK Responsible Person the same day. GB customers have the statutory 14-day cancellation right for online orders; our 30-day window is more generous.'},
 {t:'Order fulfilment SOP',b:'Orders placed before 1 pm Pacific ship the same business day from the Vancouver warehouse. GB orders ship from the UK 3PL once stock is there; until then they ship from Vancouver by tracked courier in 5 to 8 business days. Always check the batch number on the picking list matches the box.'},
 {t:'Batch & quality control',b:'Every batch gets a batch code (MG-YYMM-##), a retained stability sample and a micro test before release. Never release a batch whose formula differs from the version in the Product Information File.'},
 {t:'Customer service scripts',b:'Reply within one business day. For delayed GB parcels, apologise, share tracking and offer 10% off the next order if the parcel is more than 5 days late. Escalate any skin-reaction message to the quality lead immediately.'}];
const COMP=[
 ['rp','Appoint a UK Responsible Person with a UK address','A business or individual in the UK takes legal responsibility for each product. A PO box or mail-forwarding address does not count.'],
 ['cpsr','Get a cosmetic product safety report for every product','A qualified safety assessor reviews each formula before it goes on sale.'],
 ['pif','Keep a Product Information File (PIF) in English','Holds the safety report, product description, manufacturing method and proof of any claims.'],
 ['scpn','Notify each product on the UK SCPN service','The Responsible Person notifies each product to the Office for Product Safety and Standards before it is sold in Great Britain.'],
 ['label','Update labels for the GB market','UK Responsible Person name and address, ingredients (INCI), durability (PAO or best-before), batch code, function, net quantity and precautions.'],
 ['ingred','Screen ingredients against GB restricted lists','Use the Ingredient checker; every ingredient still marked "not assessed" needs a decision.'],
 ['claims','Substantiate or remove marketing claims','Each claim marked NOT_SUBSTANTIATED in the marketing reference needs evidence in the PIF or must be dropped.'],
 ['origin','Prepare proof of Canadian origin','Needed to claim the preferential tariff under the UK–Canada Trade Continuity Agreement. Ingredient origin is not yet recorded.'],
 ['eori','Confirm the GB importer of record and its EORI number','The distributor or a customs agent usually acts as importer and pays the import VAT.']];
const SAMPLE_NOTES=`GB launch weekly call, Monday
Attendees: Palkin, Vineet, Mae, Juliet (Pei Hsuan absent)

- Agreed to go with Hartwell Compliance as our UK Responsible Person; contract needs founder signature. Vineet to send the contract to the founder by Wednesday.
- Distributor shortlist down to two (one in Manchester, one in London). Someone needs to book intro calls next week.
- Mae will redo the MG002 and MG004 labels with the UK RP address once the contract is signed, target end of next week.
- Freight quotes: Juliet has two quotes, will compare and recommend one by Friday.
- Pricing: MG002 and MG004 look expensive next to Boots competitors. We can't confirm GB retail prices until the founder signs off the price list. Palkin to prepare the landed-cost sheet for the founder by Thursday.
- Check whether the "hydration" claim on MG002 needs evidence in the PIF.`;

/* ---------- routing ---------- */
const VIEWS=['start','dashboard','products','projects','meetings','knowledge','checker','compliance','landed-cost','market','partners'];
function route(){const v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'start';$$('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));$$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===v));window.scrollTo(0,0)}
addEventListener('hashchange',route);route();

/* ---------- AI helper ---------- */
async function ask(prompt,out,btn,opts={}){
 const old=btn.textContent;btn.disabled=true;btn.textContent='Working…';out.textContent='Thinking…';
 try{const text=await generate(prompt,{json:!!opts.json});out.textContent=text;return text}
 catch(e){out.textContent=(e&&e.message)||'Something went wrong with the AI request. Please try again.';return null}
 finally{btn.disabled=false;btn.textContent=old}}
const copy=(btn,el)=>btn.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(el.textContent);btn.textContent='Copied';setTimeout(()=>btn.textContent='Copy',1500)}catch(e){btn.textContent='Copy failed'}});
const GUARD='Rules: use ONLY the data provided. Never invent facts, certifications, claims, ingredient origin, trade eligibility or market prices. If a needed field is null, UNKNOWN, PENDING_VERIFICATION or NOT_COLLECTED, say it is missing and needs human verification. Cite source IDs (e.g. REF007) where you use them. Never claim regulatory approval. Use British spelling and plain text without markdown symbols.';

/* ---------- product data helpers ---------- */
const prod=id=>P.find(p=>p.product_id===id);
const ingOf=id=>PI.filter(r=>r.product_id===id).map(r=>({...r,...(ING[r.ingredient_id]||{})}));
const RULES=()=>buildRules(TC);
const prodContext=id=>{const p=prod(id),m=MKT.find(x=>x.product_id===id),c=CMP.filter(x=>x.related_product_id===id);
 return `PRODUCT ${p.product_id}: ${p.product_name}; category ${p.category}; ${p.application_type}; intended use: ${p.intended_use}; size ${p.size_value} ${p.size_unit}; proposed RRP £${p.rrp_gbp}; age group ${p.intended_age_group}; data status ${p.data_status}.
INGREDIENTS (partial, synthetic): ${ingOf(id).map(i=>`${i.inci_name} (${i.function}; ${isNum(i.concentration_pct_ww)?i.concentration_pct_ww+'% w/w':'concentration unknown'}; GB status ${i.gb_compliance_status})`).join('; ')}.
MARKETING REFERENCE ${m?m.marketing_id:''}: audience need "${m?.audience_need}"; proposed message "${m?.proposed_message}"; claims to avoid or review: "${m?.claims_to_avoid_or_review}"; evidence status ${m?.claim_evidence_status}.
COMPETITORS: ${c.map(x=>`${x.competitor_id} ${x.product_name} – benchmark £${x.benchmark_price_gbp} (£${Number(x.benchmark_gbp_per_100ml).toFixed(2)}/100 mL); ${x.positioning_summary}; key ingredients ${x.key_ingredients}; source ${x.source_id}`).join(' | ')}.`};

/* ---------- load product database (Firestore or bundled) ---------- */
function applyData(d,from){
 D=d;ING={};SRC={};CO=D.company[0];P=D.products;D.ingredients.forEach(i=>ING[i.ingredient_id]=i);PI=D.productIngredients;TC=D.testCases;CMP=D.competitors;MR=D.research;MKT=D.marketing;DR=D.distributorRetailers||[];D.sources.forEach(s=>SRC[s.source_id]=s);
 $('#dataNote').textContent=`Product database (${from==='firestore'?'Firebase Firestore':'bundled seed file'}): ${P.length} products · ${D.ingredients.length} ingredients · ${CMP.length} competitor listings · ${D.sources.length} references`;
 $('#coLine').textContent=`${CO.company_name} · ${CO.city}, ${CO.province} → ${CO.target_market} · ${CO.positioning}`;
 const opts=P.map(p=>`<option value="${esc(p.product_id)}">${esc(p.product_id)} · ${esc(p.product_name)}</option>`).join('');
 ['#cProd','#lProd','#pProd','#mProd','#drProd'].forEach(s=>$(s).innerHTML=opts);
 $('#cProd').value=P.some(p=>p.product_id==='MG004')?'MG004':P[0].product_id;
 renderProducts(P[0].product_id);renderChecker();renderTests(false);setCost();renderCmp();renderPartners();draftLabel();renderKDocs();renderDash();renderStart();
}

/* ---------- products view ---------- */
function renderProducts(sel){
 $('#pGrid').innerHTML=P.map(p=>`<button class="pcard ${p.product_id===sel?'on':''}" data-p="${esc(p.product_id)}"><span class="mute small">${esc(p.product_id)} · ${esc(p.category)}</span><b>${esc(p.product_name)}</b><span class="price">£${esc(p.rrp_gbp)}</span> <span class="mute small">${esc(p.size_value)} ${esc(p.size_unit)} · ${esc(p.application_type)}</span></button>`).join('');
 const p=prod(sel),m=MKT.find(x=>x.product_id===sel);$('#pName').textContent=`${p.product_id} · ${p.product_name}`;
 const f=[['Category',p.category],['Application',p.application_type],['Intended use',p.intended_use],['Size',p.size_value+' '+p.size_unit],['Proposed RRP','£'+p.rrp_gbp],['Unit cost (assumed)','CA$'+Number(p.unit_cost_cad).toFixed(2)],['Packed weight',p.packed_weight_g+' g'],['Made in',p.manufacturing_country],['Age group',p.intended_age_group],['Testing purpose',p.testing_purpose],['Proposed message',m?.proposed_message],['Claims to avoid',m?.claims_to_avoid_or_review],['Data status',p.data_status]];
 $('#pFacts').innerHTML=f.map(([k,v])=>`<dt>${k}</dt><dd>${k==='Data status'?badge(v):esc(v)}${k==='Claims to avoid'&&m?' '+badge(m.claim_evidence_status):''}</dd>`).join('');
 $('#pIngr').innerHTML=ingOf(sel).map(i=>`<tr><td><b>${esc(i.inci_name)}</b><br><span class="mute small">${esc(i.ingredient_id)} · ${esc(i.common_name)}</span></td><td>${esc(i.function)}</td><td class="num">${isNum(i.concentration_pct_ww)?esc(i.concentration_pct_ww):'<span class="mute">unknown</span>'}</td><td>${badge(i.reference_status)}</td></tr>`).join('');
 $('#refList').innerHTML=D.sources.map(s=>`<li style="margin-bottom:6px"><b>${esc(s.source_id)}</b> ${esc(s.apa_7_reference)} ${badge(s.source_status)}</li>`).join('');
}
$('#pGrid').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b)renderProducts(b.dataset.p)});

/* ---------- ingredient checker ---------- */
function screen(ingId,val){return screenRule(RULES()[ingId],val)}
let lastCheck=null;
function renderChecker(){const id=$('#cProd').value,list=ingOf(id);
 $('#cRows').innerHTML=list.map(i=>{const r=screen(i.ingredient_id,i.concentration_pct_ww);const lbl={NO_RULE:'<span class="mute">Not assessed: no rule on record</span>',NEEDS_INFORMATION:'<span class="late">Needs concentration</span>',EXCEEDS_LIMIT:'<span class="fail">Exceeds limit</span>',WITHIN_LIMIT:'<span class="pass">Within limit</span>'}[r.status];return `<tr><td><b>${esc(i.inci_name)}</b><br><span class="mute small">${esc(i.function)}</span></td><td class="num">${isNum(i.concentration_pct_ww)?esc(i.concentration_pct_ww)+'%':'<span class="mute">unknown</span>'}</td><td>${lbl}</td></tr>`}).join('');
 $('#wIng').innerHTML=list.map(i=>`<option value="${esc(i.ingredient_id)}">${esc(i.inci_name)}</option>`).join('');
 const r=RULES();const ruled=list.find(i=>r[i.ingredient_id]);if(ruled){$('#wIng').value=ruled.ingredient_id;$('#wVal').value=isNum(ruled.concentration_pct_ww)?ruled.concentration_pct_ww:''}}
function showVerdict(ingId,val,label){const r=screen(ingId,val),i=ING[ingId];lastCheck={...r,ing:i,val,product:$('#cProd').value};
 let meter='';if(r.rule){const max=Math.max(r.rule.limit*2,isNum(val)?Number(val)*1.15:0);const w=isNum(val)?Math.min(Number(val)/max*100,100):0;meter=`<div class="meter" aria-hidden="true"><i style="width:${w}%;background:${r.status==='EXCEEDS_LIMIT'?'var(--maple)':'var(--sage)'}"></i><span class="lim" style="left:${r.rule.limit/max*100}%"><span>limit ${r.rule.limit}%</span></span></div>`}
 $('#cVerdict').innerHTML=`<p class="small mute" style="margin:0">${esc(label||'')}${esc(i.inci_name)} · ${isNum(val)?esc(val)+'% w/w':'concentration not given'}</p><div class="verdict v-${r.status}"><b>${esc(r.title)}</b><p>${esc(r.msg)}</p></div>${meter}${r.rule?`<p class="small"><b>Rule scope:</b> ${esc(r.rule.scope)} (${esc(r.rule.jur)}).<br><b>Sources:</b> ${[r.rule.guide,r.rule.legal].map(s=>SRC[s]?`<a href="${esc(safeUrl(SRC[s].source_url))}">${esc(s)}</a> ${esc(SRC[s].title)}`:esc(s)).join('; ')}</p>`:''}`;
 $('#btnExplain').disabled=false;$('#cExplain').textContent=''}
$('#cProd').addEventListener('change',()=>{renderChecker();$('#cVerdict').innerHTML='<p class="mute">Choose an ingredient and press Check.</p>';$('#btnExplain').disabled=true});
$('#btnWhat').addEventListener('click',e=>{e.preventDefault();showVerdict($('#wIng').value,$('#wVal').value===''?null:$('#wVal').value,'What-if test · ')});
function renderTests(run){
 $('#tcRows').innerHTML=TC.map(t=>{let actual='',res='<span class="mute">Not run</span>';if(run){const r=screen(t.ingredient_id,t.input_concentration_pct_ww);actual=r.status;res=r.status===t.expected_status?'<span class="pass">Pass</span>':'<span class="fail">Fail</span>'}
  return `<tr><td><b>${esc(t.test_case_id)}</b><br><span class="mute small">${esc(t.product_id)} · ${esc(ING[t.ingredient_id]?.inci_name)}</span></td><td>${esc(t.scenario)}</td><td class="num">${isNum(t.input_concentration_pct_ww)?esc(t.input_concentration_pct_ww)+'%':'<span class="mute">null</span>'}</td><td class="num">${esc(t.limit_pct_ww)}%</td><td>${esc(t.expected_status)}</td><td>${esc(actual)}</td><td>${res}</td></tr>`}).join('')}
$('#btnRunTests').addEventListener('click',()=>{renderTests(true);const t=TC[1];$('#cProd').value=t.product_id;renderChecker();showVerdict(t.ingredient_id,t.input_concentration_pct_ww,`${t.test_case_id} negative test · `)});
$('#btnExplain').addEventListener('click',()=>{const c=lastCheck;if(!c)return;const s=c.rule?[c.rule.guide,c.rule.legal].map(id=>SRC[id]).filter(Boolean).map(x=>`${x.source_id}: ${x.title} (${x.scope_and_limitations})`).join('\n'):'none';
 ask(`You are GlowBridge AI's compliance explainer for a small skincare business. Explain this screening result to a non-expert founder in under 160 words: what was checked, what the result means, what to do next, and what has NOT been checked.\n${GUARD}\n\nProduct: ${prod(c.product).product_name} (${prod(c.product).application_type}, ${prod(c.product).intended_use}).\nIngredient: ${c.ing.inci_name} (${c.ing.function}). Concentration: ${isNum(c.val)?c.val+'% w/w':'not provided'}.\nResult: ${c.status} – ${c.title}. ${c.msg}\nRule: ${c.rule?`limit ${c.rule.limit}% w/w; scope ${c.rule.scope}; jurisdiction ${c.rule.jur}`:'no rule in database'}.\nSources:\n${s}`,$('#cExplain'),$('#btnExplain'))});

/* ---------- labels ---------- */
function draftLabel(){const p=prod($('#lProd').value);$('#lText').value=`MAPLE GLOW NATURALS\n${p.product_name}\n${p.intended_use}. ${p.size_value} ${p.size_unit}\nIngredients: ${ingOf(p.product_id).map(i=>i.inci_name).join(', ')}\nMade in ${p.manufacturing_country}. Maple Glow Naturals, ${CO.city}, BC\nLot: MG-2611-04`}
$('#btnDraftLabel').addEventListener('click',draftLabel);$('#lProd').addEventListener('change',draftLabel);
$('#btnLabel').addEventListener('click',()=>{const id=$('#lProd').value,t=$('#lText').value.trim();if(!t){$('#lOut').textContent='Paste or draft the label text first.';return}
 ask(`Check this cosmetic label for sale in Great Britain against these essentials: name and UK address of the Responsible Person; nominal content; date of minimum durability or period-after-opening; precautions for use (consider the ingredients); batch number; function; ingredient list (INCI). Also flag any wording that conflicts with the claims to avoid, and Canadian vs British spelling.\n${GUARD}\nReply as: a verdict line (Ready / Not ready), then "Present:" list, "Missing or to fix:" list with a concrete fix for each. Under 220 words. Guidance, not legal advice; label requirements per REF007.\n\n${prodContext(id)}\n\nLABEL:\n${t}`,$('#lOut'),$('#btnLabel'))});

/* ---------- landed cost ---------- */
const ids=['iCost','iWeight','iFreight','iFx','iDuty','iComp','iDm','iRm'];
function setCost(){const p=prod($('#pProd').value);$('#iCost').value=Number(p.unit_cost_cad).toFixed(2);$('#iWeight').value=p.packed_weight_g;calc()}
function calc(){const p=prod($('#pProd').value);if(!p)return;
 const v=Object.fromEntries(ids.map(i=>[i,Math.max(0,parseFloat($('#'+i).value)||0)]));
 const rrp=Number(p.rrp_gbp);
 const L=landedCost({costCad:v.iCost,weightG:v.iWeight,freightCadPerKg:v.iFreight,fx:v.iFx,dutyPct:v.iDuty,complianceGbp:v.iComp,distributorPct:v.iDm,retailerPct:v.iRm,rrpGbp:rrp});
 const goods=L.goods,frt=L.freight,customs=L.customsValue,duty=L.duty,landed=L.landed,exVat=L.exVat,toRet=L.toRetailer,toDist=L.toDistributor,mg=L.margin;
 $('#rrpIn').textContent='£'+rrp.toFixed(2);$('#mgMargin').textContent=gbp(mg);$('#mgMargin').style.color=mg<0?'var(--maple)':'var(--ok)';
 $('#landedLine').innerHTML=`Landed cost <b>${gbp(landed)}</b> a unit. Maple Glow sells to the distributor at <b>${gbp(toDist)}</b>, a gross margin of <b>${toDist>0?Math.round(mg/toDist*100):0}%</b>.`;
 const parts=[['Product',goods],['Freight + insurance',frt],['Import duty',duty],['GB compliance',v.iComp],['Maple Glow margin',mg],['Distributor margin',toRet-toDist],['Retailer margin',exVat-toRet],['VAT 20%',rrp-exVat]];
 let acc=0;$('#wf').innerHTML=parts.map(([l,n])=>{const w=Math.max(Math.abs(n)/rrp*100,.5),left=(n<0?acc+n:acc)/rrp*100;const s=`<span>${l}</span><span style="position:relative;height:22px"><span class="b" style="left:${Math.max(left,0)}%;width:${w}%;${n<0?'background:var(--maple)':l.includes('margin')?'background:var(--sage)':l==='VAT 20%'?'background:var(--maple)':''}"></span></span><span class="n">${gbp(n)}</span>`;acc+=n;return s}).join('');
 const c=CMP.filter(x=>x.related_product_id===p.product_id).map(x=>Number(x.benchmark_price_gbp)),lo=Math.min(...c),hi=Math.max(...c),max=Math.max(hi,rrp)*1.15;
 $('#cmpLine').textContent=`Boots benchmarks £${lo.toFixed(2)}–£${hi.toFixed(2)} vs proposed £${rrp.toFixed(2)}: ${rrp>hi?'priced above both competitors, so it needs stronger differentiation.':rrp<lo?'priced below both competitors.':'within the competitor range.'}`;
 $('#rng').innerHTML=`<div class="ln"></div><div class="band" style="left:${lo/max*100}%;width:${(hi-lo)/max*100}%"></div>${c.map(x=>`<div class="pt" style="left:${x/max*100}%;background:var(--sage)"></div>`).join('')}<div class="pt" style="left:${rrp/max*100}%;background:var(--maple)"><span>Maple Glow £${rrp}</span></div>`;
 $('#vatNote').textContent=`Import VAT of about ${gbp((customs+duty)*0.2)} a unit is paid when goods enter GB; a VAT-registered importer normally reclaims it, so it affects cash flow rather than margin.`}
$('#pProd').addEventListener('change',setCost);ids.forEach(i=>$('#'+i).addEventListener('input',calc));

/* ---------- market ---------- */
function renderCmp(){const id=$('#mProd').value;
 $('#cmpRows').innerHTML=CMP.filter(x=>x.related_product_id===id).map(x=>`<tr><td><b>${esc(x.brand)}</b><br><span class="small">${esc(x.product_name)}</span></td><td class="num">${esc(x.size_value)} ${esc(x.size_unit)}</td><td class="num">£${Number(x.benchmark_price_gbp).toFixed(2)}</td><td class="num">£${Number(x.benchmark_gbp_per_100ml).toFixed(2)}</td><td class="small">${esc(x.positioning_summary)}</td><td>${safeUrl(x.source_url)?`<a href="${esc(x.source_url)}">${esc(x.source_id)}</a>`:esc(x.source_id)}</td></tr>`).join('')+(()=>{const p=prod(id);return `<tr><td><b>Maple Glow</b><br><span class="small">${esc(p.product_name)} (proposed)</span></td><td class="num">${esc(p.size_value)} ${esc(p.size_unit)}</td><td class="num">£${Number(p.rrp_gbp).toFixed(2)}</td><td class="num">£${(p.rrp_gbp/p.size_value*100).toFixed(2)}</td><td class="small">${esc(CO.positioning)}</td><td>${badge('ASSUMPTION')}</td></tr>`})()}
$('#mProd').addEventListener('change',renderCmp);
$('#mTool').addEventListener('change',()=>{const c=$('#mTool').value==='claims';$('#mExtraL').textContent=c?'Paste the marketing copy to screen':'Extra context (optional)';$('#mExtra').placeholder=c?'e.g. Clinically proven to clear breakouts in 7 days…':'e.g. Meeting with a Manchester boutique chain next Tuesday'});
const TOOLS={
 brief:'Write a market research brief for launching this product in Great Britain: target customer, how the product compares on price per 100 mL and positioning with each listed competitor, whether the proposed RRP is justified, differentiation options, and a "Research gaps" list naming the market research items marked NOT_COLLECTED.',
 content:'Write (1) a GB product page description of about 90 words and (2) a short Instagram caption, in the brand voice. Use the proposed message, stay strictly within claims Maple Glow can support, and avoid every claim listed under claims to avoid. Finish with a "Claims check" line listing any statement that would still need evidence.',
 claims:'Screen the marketing copy supplied by the user. For each sentence say OK / Review / Remove, with the reason, based on the claims to avoid, the claim evidence status and the GB rule that cosmetic claims need evidence and must not be medicinal. Then give a compliant rewrite.',
 distributor:'Give (1) a checklist of what to look for in a GB skincare distributor, including questions for the first call, and (2) a short, warm outreach email from the Maple Glow founder introducing this product and proposing a call.',
 negotiate:'Write a negotiation brief for a meeting with a GB retailer about this product: etiquette, what the retailer will likely ask for (margin, exclusivity, promotions, payment terms), our walk-away points given the competitor prices, concessions we can offer, and 5 useful phrases.',
 supply:'List the key supply-chain risks for shipping this product from Vancouver to Great Britain (transit time, temperature, customs delays, documentation, origin proof, currency, single supplier) with likelihood, impact and one mitigation each.'};
$('#btnMarket').addEventListener('click',()=>{const id=$('#mProd').value,tool=$('#mTool').value,ex=$('#mExtra').value.trim();if(tool==='claims'&&!ex){$('#mEmpty').style.display='none';$('#mOut').textContent='Paste the marketing copy you want screened first.';return}
 $('#mEmpty').style.display='none';$('#mTitle').textContent=$('#mTool').selectedOptions[0].textContent;
 const research=MR.map(r=>`${r.research_id} ${r.topic}: ${r.finding||'NOT_COLLECTED'} (status ${r.data_status}${r.source_id?', '+r.source_id:''})`).join('\n');
 ask(`COMPANY: ${CO.company_name}, ${CO.city}, ${CO.country}; target market ${CO.target_market}; positioning ${CO.positioning}; philosophy ${CO.product_philosophy}; target customers ${CO.target_customers}; brand voice ${CO.brand_voice}; RRP range £${CO.rrp_min_gbp}–£${CO.rrp_max_gbp}.\n${prodContext(id)}\nMARKET RESEARCH:\n${research}\n${ex?(tool==='claims'?'MARKETING COPY TO SCREEN:\n':'EXTRA CONTEXT FROM USER: ')+ex+'\n':''}\nTASK: ${TOOLS[tool]}\n${GUARD}\nShort headings, under 380 words.`,$('#mOut'),$('#btnMarket'))});
copy($('#copyMarket'),$('#mOut'));

/* ---------- distributor & retailer finder ---------- */
const TYPE_LBL={MAJOR_RETAILER:'Major retailer',WHOLESALE_MARKETPLACE:'Wholesale marketplace',DISTRIBUTOR:'Distributor',INDIE_RETAILER:'Indie retailer'};
function renderPartners(){
 const id=$('#drProd')?.value,type=$('#drType')?.value,p=prod(id);if(!p)return;
 const m=MKT.find(x=>x.product_id===id),list=DR.filter(r=>!type||r.type===type);
 $('#drProdNote').textContent=`${p.product_id} · ${p.product_name} (${p.category}, ${p.application_type}, ${p.size_value} ${p.size_unit}, proposed RRP £${Number(p.rrp_gbp).toFixed(2)}). Proposed messaging: ${m?.proposed_message||'none on record'}.`;
 const valOrGap=v=>v?esc(v):'<span class="mute">Not collected (null)</span>';
 $('#drCards').innerHTML=list.length?list.map(r=>{
  const fit=derivePartnerFit(p,r,CMP,TC);
  const url=safeUrl(r.source_url);
  const extraUrls=(Array.isArray(r.additional_source_urls)?r.additional_source_urls:[]).map(safeUrl).filter(Boolean);
  const srcLinks=[];
  if(url)srcLinks.push(`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(r.source_url)}</a>`);
  extraUrls.forEach((u,i)=>srcLinks.push(`<a href="${esc(u)}" target="_blank" rel="noopener">Additional source${extraUrls.length>1?' '+(i+1):''}</a>`));
  const warn=r.data_status==='PENDING_VERIFICATION'?'<div class="dr-warn">Unverified details: confirm terms, fees and contact route before relying on this partner record.</div>':r.data_status==='NOT_COLLECTED'?'<div class="dr-warn">Placeholder row: named partner details have not been collected yet.</div>':'';
  return `<div class="card">
   <div class="dr-head">
    <div class="dr-title"><h3 style="margin:0">${esc(r.name)}</h3><span class="tag">${esc(TYPE_LBL[r.type]||r.type)}</span></div>
    <div class="dr-status">
     ${badge(r.data_status)}
     ${r.status_note?`<p class="small mute" style="margin:4px 0 0">${esc(r.status_note)}</p>`:''}
    </div>
   </div>
   ${warn}
   <p class="small" style="margin:10px 0">${r.description?esc(r.description):'<span class="mute">Not collected (null)</span>'}</p>
   <dl class="facts small">
    <dt>Derived fit</dt><dd><b>${esc(fit.label)}:</b> ${esc(fit.summary)}</dd>
    <dt>Price positioning</dt><dd>${valOrGap(r.price_positioning)}</dd>
    <dt>Requirements</dt><dd>${valOrGap(r.typical_requirements)}</dd>
    <dt>Contact route</dt><dd>${valOrGap(r.contact_route)}</dd>
    <dt>Source</dt><dd>${srcLinks.length?srcLinks.join(' · '):'<span class="mute">Not collected (null)</span>'}</dd>
   </dl>
   <div class="row" style="margin-top:12px">
    <button class="pri" data-dr="${esc(r.partner_id)}" ${r.data_status==='NOT_COLLECTED'?'disabled':''}>${r.data_status==='NOT_COLLECTED'?'Partner details not collected':'Draft outreach email'}</button>
   </div>
  </div>`;
 }).join(''):'<p class="mute">No partners match this type filter.</p>';
}
$('#drProd').addEventListener('change',renderPartners);
$('#drType').addEventListener('change',renderPartners);
$('#drCards').addEventListener('click',async e=>{
 const btn=e.target.closest('[data-dr]');if(!btn)return;
 const r=DR.find(x=>x.partner_id===btn.dataset.dr),id=$('#drProd').value,p=prod(id);if(!r||!p)return;
 const fit=derivePartnerFit(p,r,CMP,TC);
 const tcList=TC.filter(t=>t.product_id===id).map(t=>`${t.test_case_id} (${t.scenario}): ingredient ${ING[t.ingredient_id]?.inci_name||t.ingredient_id}, input ${t.input_concentration_pct_ww??'null'}%, limit ${t.limit_pct_ww}%, expected ${t.expected_status} – ${t.expected_message} [${t.guidance_source_id}, ${t.legal_source_id}]`).join('\n');
 const extraUrls=(Array.isArray(r.additional_source_urls)?r.additional_source_urls:[]).map(safeUrl).filter(Boolean);
 const old=btn.textContent;btn.disabled=true;btn.textContent='Drafting…';
 const out=$('#drEmailOut');out.value='Drafting outreach email…';
 $('#drEmailTitle').textContent=`Outreach email draft · ${r.name} (${p.product_id})`;
 $('#drEmailNote').textContent=r.data_status==='VERIFIED'?'Verified partner route — review and edit placeholders before sending.':'Unverified partner info — verify terms, fees and contact route before sending.';
 const prompt=`Write an editable B2B outreach email from ${CO.company_name} (${CO.city}, ${CO.country}; positioning: ${CO.positioning}; brand voice: ${CO.brand_voice}; target customers: ${CO.target_customers}) to ${r.name}.
${GUARD}
Additional outreach rules:
- Use ONLY the product, marketing reference, compliance test status and partner data below. Never invent contacts, wholesale margins, minimum orders, certifications or trade eligibility. Use [to confirm] for missing commercial details.
- Do not state that GB compliance items (CPSR, SCPN, UK RP, labelling) or margin checks are requirements of this partner unless explicitly stated in typical_requirements below.
- Stay strictly within the Marketing Reference proposed message and avoid every claim listed under claims to avoid.
- Never claim regulatory approval, safety or compliance.
- If the product is MG004 (or has compliance test cases listed below), NEVER say the product is compliant or safe; refer only to the compliance test status in the data (e.g. a 1% salicylic acid synthetic baseline screened within the scoped 2% w/w limit in test case TC001, with full safety assessment and regulatory compliance unassessed).
- If partner data_status is PENDING_VERIFICATION or NOT_COLLECTED, or if status_note flags unverified/outdated items, begin the draft with a clear label: "[UNVERIFIED PARTNER INFO – verify terms, fees and contact route before sending]" and explicitly flag any caveats from status_note.
- Include a concise Subject line and email body in plain text (no markdown symbols), British spelling, under 250 words.

${prodContext(id)}
DERIVED PRODUCT FIT: ${fit.label} – ${fit.summary}
COMPLIANCE TEST CASES ON RECORD FOR ${id}: ${tcList||'None on record.'}
PARTNER ${r.partner_id}: name ${r.name}; type ${r.type}; data_status ${r.data_status}; status_note: ${r.status_note||'none'}; description: ${r.description||'NOT_COLLECTED'}; price_positioning: ${r.price_positioning||'NOT_COLLECTED'}; typical_requirements: ${r.typical_requirements||'NOT_COLLECTED'}; contact_route: ${r.contact_route||'NOT_COLLECTED'}; source_url: ${r.source_url||'NOT_COLLECTED'}; additional_source_urls: ${extraUrls.length?extraUrls.join(', '):'none'}.`;
 try{
  out.value=await generate(prompt);
  out.scrollIntoView({behavior:'smooth',block:'nearest'});
 }catch(err){
  out.value=(err&&err.message)||'Something went wrong with the AI request. Please try again.';
 }finally{
  btn.disabled=r.data_status==='NOT_COLLECTED';btn.textContent=old;
 }
});
$('#copyDrEmail').addEventListener('click',async()=>{
 const b=$('#copyDrEmail');
 try{await navigator.clipboard.writeText($('#drEmailOut').value);b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1500)}
 catch{b.textContent='Copy failed'}
});

/* ---------- knowledge + onboarding ---------- */
function kbText(){return DOCS.map(d=>`### ${d.t}\n${d.b}`).join('\n\n')+`\n\n### Brand profile (database CO001)\nPositioning ${CO.positioning}; philosophy ${CO.product_philosophy}; values ${CO.brand_values}; target customers ${CO.target_customers}; voice ${CO.brand_voice}.\n\n`+P.map(p=>`### Product profile ${p.product_id}\n`+prodContext(p.product_id)).join('\n\n')}
function renderKDocs(){$('#kDocs').innerHTML=DOCS.map(d=>`<details style="margin:6px 0"><summary>${esc(d.t)}</summary><p class="mute" style="margin:6px 0 0">${esc(d.b)}</p></details>`).join('')+`<p style="margin:6px 0">Plus the brand profile and ${P.length} product profiles from the shared database.</p>`}
$('#btnAsk').addEventListener('click',()=>{if(!D)return;const q=$('#kQ').value.trim()||'Which product contains salicylic acid, and what claims must we avoid?';$('#kQ').value=q;
 ask(`You are Maple Glow Naturals' internal knowledge-base assistant. Answer the staff question using ONLY the documents below. Keep it short and practical. End with "Source:" and the document title(s) or product ID used. If the documents do not answer it, say so and suggest who to ask.\n${GUARD}\n\nDOCUMENTS:\n${kbText()}\n\nQUESTION: ${q}`,$('#kOut'),$('#btnAsk'))});
$('#kQ').addEventListener('keydown',e=>{if(e.key==='Enter')$('#btnAsk').click()});
$('#btnOnb').addEventListener('click',()=>{if(!D)return;if($('#oTool').value==='job'){ask(`Write a job description for a ${$('#oRole').value} at ${CO.company_name}, a small Vancouver skincare brand (${CO.positioning}) launching in Great Britain. Sections: About us (2 sentences, brand voice: ${CO.brand_voice}), The role, What you will do (5 bullets), What you bring (5 bullets), Nice to have (2), How to apply. Use inclusive language, British spelling, plain text without markdown symbols, under 300 words. Do not invent salary, benefits or locations; write [to confirm] where they belong.`,$('#oOut'),$('#btnOnb'));return}ask(`Create a practical 2-week onboarding plan for a new ${$('#oRole').value}${$('#oName').value.trim()?' named '+$('#oName').value.trim():''} at ${CO.company_name}, a small Vancouver skincare brand launching in Great Britain. Day-by-day for week 1, grouped for week 2. Include product training on ${P.map(p=>p.product_id+' '+p.product_name).join(', ')} (what each is for and which claims to avoid), which documents to read (${DOCS.map(d=>d.t).join('; ')}), who they shadow, one small real task per day and a check-in at the end of each week. Plain text, British spelling, under 320 words.\n\nPRODUCT FACTS:\n${P.map(p=>prodContext(p.product_id)).join('\n')}`,$('#oOut'),$('#btnOnb'))});
copy($('#copyOnb'),$('#oOut'));

/* ---------- tasks + compliance (Firestore when signed in, else this browser) ---------- */
let tasks=[],comp={},unsub=()=>{};
const sync=t=>$('#syncNote').textContent=t;
$('#tArea').innerHTML=AREAS.map(a=>`<option>${a}</option>`).join('');
$('#fArea').innerHTML='<option value="">All areas</option>'+AREAS.map(a=>`<option>${a}</option>`).join('');
const store={add:addTask,upd:updateTask,del:deleteTask,comp:next=>{comp=next;renderComp();return setCompliance(next)}};
const open=()=>tasks.filter(t=>t.status!=='done');
const isLate=t=>t.due&&t.status!=='done'&&t.due<today();
const groups=()=>groupBlockers(tasks);
function renderDash(){
 const o=open(),late=o.filter(isLate),gs=groups(),done=COMP.filter(c=>comp[c[0]]).length;
 const over=P.filter(p=>{const c=CMP.filter(x=>x.related_product_id===p.product_id).map(x=>Number(x.benchmark_price_gbp));return c.length&&Number(p.rrp_gbp)>Math.max(...c)}).length;
 const k=[['Open tasks',o.length],['Overdue',late.length],['Decisions blocking work',gs.length],['Compliance ready',Math.round(done/COMP.length*100)+'%'],['Products priced above competitors',P.length?over+' of '+P.length:'…']];
 $('#kpis').innerHTML=k.map(([l,v])=>`<div class="kpi"><span class="small mute">${l}</span><b>${esc(v)}</b></div>`).join('');
 $('#digest').innerHTML=gs.length?gs.map(([k,ts])=>{const due=ts.map(t=>t.due).filter(Boolean).sort()[0];return `<div class="digest"><h3>${esc(k)}</h3><p style="margin:0">Blocking <b>${ts.length}</b> task${ts.length>1?'s':''}${due?` · earliest due ${esc(fmtD(due))}`:''}</p><p class="small mute" style="margin:4px 0 0">${ts.map(t=>esc(t.title)).join(' · ')}</p></div>`}).join(''):'<p class="mute">Nothing is waiting on a decision right now.</p>'}
function renderTasks(){
 const f=$('#fArea').value,rows=tasks.filter(t=>!f||t.area===f).sort((a,b)=>(a.status==='done')-(b.status==='done')||(a.due||'9').localeCompare(b.due||'9'));
 $('#taskEmpty').style.display=tasks.length?'none':'block';
 $('#taskRows').innerHTML=rows.map(t=>`<tr><td>${esc(t.title)}</td><td><span class="tag">${esc(t.area)}</span></td><td>${esc(t.owner)||'<span class="late">No owner</span>'}</td><td class="${isLate(t)?'late':''}">${t.due?esc(fmtD(t.due))+(isLate(t)?' · late':''):'<span class="late">No date</span>'}</td><td>${esc(t.waitingOn)}</td><td><select class="st" data-id="${esc(t.id)}" aria-label="Status">${['todo','doing','done'].map(s=>`<option value="${s}" ${t.status===s?'selected':''}>${{todo:'To do',doing:'In progress',done:'Done'}[s]}</option>`).join('')}</select></td><td><button class="x" data-del="${esc(t.id)}">Delete</button></td></tr>`).join('')}
function renderComp(){
 const n=COMP.filter(c=>comp[c[0]]).length;$('#cBar').style.width=(n/COMP.length*100)+'%';$('#cPct').textContent=`${n} of ${COMP.length} steps complete`;
 $('#cList').innerHTML=COMP.map(([id,t,d])=>`<label class="chk"><input type="checkbox" data-c="${id}" ${comp[id]?'checked':''}><span><b>${t}</b><br><span class="mute small">${d}</span></span></label>`).join('');renderDash()}
function renderAll(){renderDash();renderTasks()}
renderComp();renderAll();
$('#fArea').addEventListener('change',renderTasks);
$('#taskRows').addEventListener('change',e=>{if(e.target.dataset.id)store.upd(e.target.dataset.id,{status:e.target.value}).catch(err=>sync('Could not save: '+err.message))});
$('#taskRows').addEventListener('click',e=>{const id=e.target.dataset.del;if(id)store.del(id)});
$('#cList').addEventListener('change',e=>{const id=e.target.dataset.c;if(id)store.comp({...comp,[id]:e.target.checked})});
$('#taskForm').addEventListener('submit',async e=>{e.preventDefault();const t={title:$('#tTitle').value.trim(),area:$('#tArea').value,owner:$('#tOwner').value.trim(),due:$('#tDue').value,waitingOn:$('#tWait').value.trim(),status:'todo'};if(!t.title)return;try{await store.add(t);e.target.reset()}catch(err){sync('Could not save. You may have view-only access.')}});
function resubscribe(){unsub();
 sync(isOnline()?'Connecting to Firebase…':'Not signed in: changes are saved in this browser only');
 unsub=subscribe(t=>{tasks=t;if(isOnline())sync('Saved to Firebase for the whole team');renderAll()},c=>{comp=c;renderComp()},e=>{console.error(e);sync('Firebase error: check your security rules and sign-in')});}
$('#btnStatus').addEventListener('click',()=>{
 const list=tasks.map(t=>`- [${t.status}] ${t.title} | area: ${t.area} | owner: ${t.owner||'NONE'} | due: ${t.due||'NONE'}${isLate(t)?' (OVERDUE)':''}${t.waitingOn?' | waiting on: '+t.waitingOn:''}`).join('\n')||'(no tasks)';
 const cs=COMP.map(c=>`- ${comp[c[0]]?'done':'not done'}: ${c[1]}`).join('\n');
 ask(`Today is ${today()}. Write a concise weekly status report for the founder of Maple Glow Naturals on the Great Britain launch project, in plain English with British spelling. Structure: one-line overall RAG status (Red/Amber/Green) with the reason; "Done this week"; "Coming up"; "Decisions needed" (group tasks waiting on the same decision and say how many each unblocks); "Risks" (overdue tasks, tasks with no owner or date). Under 250 words. Use only the data below; do not invent tasks. Plain text, no markdown symbols.\n\nTASKS:\n${list}\n\nCOMPLIANCE CHECKLIST:\n${cs}`,$('#statusOut'),$('#btnStatus'))});
copy($('#copyStatus'),$('#statusOut'));

/* ---------- meetings ---------- */
let acts=[];
$('#btnSampleNotes').addEventListener('click',()=>$('#mNotes').value=SAMPLE_NOTES);
$('#btnExtract').addEventListener('click',async()=>{
 const notes=$('#mNotes').value.trim(),out=$('#actOut');if(!notes){out.innerHTML='<p class="mute">Paste some notes first.</p>';return}
 const tmp=document.createElement('div');
 const txt=await ask(`Extract every action item from these meeting notes for Maple Glow Naturals' GB launch. Today is ${today()} (use it to turn "Wednesday", "next week" etc. into YYYY-MM-DD dates). Return ONLY a JSON array, no prose, each item: {"task": short imperative, "owner": name or "", "due": "YYYY-MM-DD" or "", "area": one of ${JSON.stringify(AREAS)}, "waitingOn": decision/approval it depends on or ""}. Do not invent owners or dates.\n\nNOTES:\n${notes}`,tmp,$('#btnExtract'),{json:true});
 if(txt===null){out.innerHTML=`<p class="mute">${esc(tmp.textContent)}</p>`;return}
 try{const m=txt.match(/\[[\s\S]*\]/);acts=JSON.parse(m?m[0]:txt);if(!Array.isArray(acts))throw 0}catch(e){acts=[];out.innerHTML='<p class="mute">The AI reply could not be read. Please try again.</p>';return}
 const miss=acts.filter(a=>!a.owner||!a.due).length;
 out.innerHTML=(miss?`<div class="digest" style="border-color:var(--warn)"><b>${miss} action${miss>1?'s':''} missing an owner or date.</b> Fix them before the next call.</div>`:'')+acts.map((a,i)=>`<label class="chk"><input type="checkbox" data-a="${i}" checked><span><b>${esc(a.task)}</b><br><span class="small">${a.owner?esc(a.owner):'<span class="late">No owner</span>'} · ${a.due?esc(fmtD(a.due)):'<span class="late">No date</span>'} · <span class="tag">${esc(a.area)}</span>${a.waitingOn?` · <span class="mute">waiting on ${esc(a.waitingOn)}</span>`:''}</span></span></label>`).join('');
 $('#btnAddActs').disabled=!acts.length});
$('#btnAddActs').addEventListener('click',async()=>{
 const sel=$$('#actOut input[data-a]:checked').map(i=>acts[+i.dataset.a]);const b=$('#btnAddActs');b.disabled=true;
 try{for(const a of sel){await store.add({title:String(a.task||'').slice(0,200),area:AREAS.includes(a.area)?a.area:'Partners',owner:String(a.owner||''),due:/^\d{4}-\d{2}-\d{2}$/.test(a.due||'')?a.due:'',waitingOn:String(a.waitingOn||''),status:'todo'})}b.textContent=`Added ${sel.length} to project`}catch(e){b.textContent='Could not save'}
 setTimeout(()=>{b.textContent='Add selected to project';b.disabled=false},2000)});

/* ---------- get started: sign-in, database setup, company profile ---------- */
let user=null;
function renderStart(){
 const st=$('#authState');
 if(!firebaseEnabled){st.innerHTML='<b>Firebase is not configured.</b> The app runs in demo mode and saves tasks in this browser only. Add your Firebase settings to <code>.env</code> to enable sign-in and shared storage.';$('#btnSignIn').hidden=true;$('#btnSignOut').hidden=true}
 else if(user){st.innerHTML=`Signed in as <b>${esc(user.displayName||user.email)}</b>. Tasks, checklist progress and the product database are stored in Firebase Firestore.`;$('#btnSignIn').hidden=true;$('#btnSignOut').hidden=false}
 else{st.innerHTML='Sign in with Google to share tasks and data with your team through Firebase.';$('#btnSignIn').hidden=false;$('#btnSignOut').hidden=true}
 $$('.needs-auth').forEach(b=>b.disabled=!user);
 if(CO){$('#coName').value=CO.company_name||'';$('#coPos').value=CO.positioning||'';$('#coVoice').value=CO.brand_voice||'';$('#coCust').value=CO.target_customers||''}
}
$('#btnSignIn').addEventListener('click',()=>signIn().catch(e=>$('#startOut').textContent='Sign-in failed: '+e.message));
$('#btnSignOut').addEventListener('click',()=>signOutUser());
$('#btnSeed').addEventListener('click',async()=>{const b=$('#btnSeed');b.disabled=true;$('#startOut').textContent='Copying the product database into Firestore…';try{const n=await seedReferenceData();const r=await loadReferenceData();applyData(r.data,r.from);$('#startOut').textContent=`Done: ${n} records written to Firestore.`}catch(e){$('#startOut').textContent='Could not seed: '+e.message}finally{b.disabled=!user}});
$('#btnSeedTasks').addEventListener('click',async()=>{const b=$('#btnSeedTasks');b.disabled=true;try{await seedSampleTasks();$('#startOut').textContent='Sample GB launch tasks added.'}catch(e){$('#startOut').textContent='Could not add tasks: '+e.message}finally{b.disabled=!user}});
$('#coForm').addEventListener('submit',async e=>{e.preventDefault();if(!CO)return;const next={...CO,company_name:$('#coName').value.trim()||CO.company_name,positioning:$('#coPos').value.trim(),brand_voice:$('#coVoice').value.trim(),target_customers:$('#coCust').value.trim()};
 try{await saveCompanyProfile(next);D.company[0]=next;applyData(D,'firestore');$('#startOut').textContent='Company profile saved. Every AI feature now uses it.'}catch(err){$('#startOut').textContent='Could not save: '+err.message+' (sign in and seed the database first).'}});

/* ---------- boot ---------- */
async function boot(){
 aiStatus().then(s=>{$('#aiNote').textContent=s.ai?`AI features use Google Gemini (${s.model}) through the GlowBridge server. Maple Glow Naturals, its products, costs and test values are fictional classroom data for the BUSI 654 final project.`:'AI is offline: set GEMINI_API_KEY on the server to enable reports, recaps, explanations and briefs. Everything else works without it.'});
 onUser(async u=>{user=u;const r=await loadReferenceData();applyData(r.data,r.from);resubscribe();renderStart()});
}
boot();
