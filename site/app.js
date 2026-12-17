import { defaults, calculate, encode, decode, cookingSlots } from "./cooking.mjs";

import { findRecipes, enhancementOdds, craftQuality, harvestCheck, splitLog } from "./crafting.mjs";

import { findTargets, visibleMethods, rateText, farmSearchLink, veinSelection, cropYield, seedOdds } from "./farm.mjs";

import {listGuides, guideSections} from "./guides.mjs";

import {conditionPreview} from "./condition.mjs";
import {categories as databaseCategories, findEntries, rankedEntries, sortEntries, subgroup, getEntry, databaseLink} from "./database.mjs";

import {faithAt, breakpoints, MAX_PREVIEW_PIETY, groupedBonuses, apostleAction, aiUseExplanation, earthquakeProc, earthquakeDamage} from "./gods.mjs";

import {MAX_INPUT, weaponMode, weaponPreview} from "./weapons.mjs";

import {lessonFees, providerPrice, copyCheck, dualWield, evade, literacy, resources, castingChance, mitigation, recovery, charismaProfile, combatProtection, avoidanceChecks, criticalCheck, servicePrice, investmentPrice, swimming, riding, symbiosis, travelStep, detection, appraisal, spellStock, lockpickCheck, disarmCheck, pickpocketCheck, musicCheck, anatomyCheck, fishingCheck, seedUpgrade, milkTraining, brushingCheck, shieldCheck, strategyDamage, spellSplash, arrowSpell, healingSpell, speedAction, combatCondition, areaDamageAction} from "./mechanics.mjs";
import {hitChance} from "./weapons.mjs";
import {parseGene, resolveGene, gradeGene, findGenes, normalizeGeneOCR, exportGeneLibrary, importGeneLibrary, geneBackupLimit, recipientLimit} from "./genes.mjs";

const cookingStates = new Map();
const farmState = { query: "", selected: "material:55", repeatableOnly: false, showSpoilers: false };
const craftingState = { query: "", selected: "recipe:bed" };

const main = document.querySelector("main");
const search = document.querySelector("#search");
const results = document.querySelector("#results");
let data;
const publicPreview = document.documentElement.hasAttribute("data-public-preview");
const iconIds = new Set(["thing:734", "thing:dough_bread", "thing:wheat", "thing:rice_plant", "thing:yeast"]);
const scope = { branches: new Set(), returnTo: null };
const current = () => new URLSearchParams(location.hash.slice(1));
const recipeLink = id => `#${new URLSearchParams({ dish: id })}`;
const ingredientLink = (dish, item) => `#${new URLSearchParams({ dish, ingredient: item })}`;

function el(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text !== null) node.textContent = text;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function attributeLabel(alias, text) {
  return getEntry(data, `attribute:${alias}`)
    ? link(text, databaseLink(`attribute:${alias}`, "attribute")) : el("span", text);
}

function skillLabel(alias, text) {
  return getEntry(data, `skill:${alias}`)
    ? link(text, databaseLink(`skill:${alias}`, "skill")) : el("span", text);
}

function glyph(id) {
  if (publicPreview) return "";
  if (!iconIds.has(id)) {
    const icon=getEntry(data,id)?.icon;
    return icon?el("img",null,{class:"icon",src:`icons/${icon}.png`,alt:""}):"";
  }
  const image = el("img", null, { class: "icon", src: `icons/${id.split(":")[1]}.png`, alt: "" });
  image.addEventListener("error", () => image.replaceWith(el("span", "Icon unavailable", { class: "badge" })), { once: true });
  return image;
}

function name(id) { return data.records[id]?.name || id.split(":").at(-1); }
function link(text, href, attrs = {}) { return el("a", text, { href, ...attrs }); }
function evidence(ref, label) {
  const url = new URL(ref.url);
  if (url.protocol !== "https:") throw new Error("Invalid evidence URL");
  return link(label, url.href);
}

function navigateSearch() {
  const q = search.value.toLowerCase().trim();
  const scrollTop=results.scrollTop;
  const active = current().get("dish") || "recipe:734";
  const matches = Object.entries(data.recipes).filter(([id, recipe]) => {
    if (!id.startsWith("recipe:")) return false;
    const names = [name(recipe.output), data.records[recipe.output]?.nameJa];
    for (const slot of recipe.slots) {
      names.push(slot.match.id, ...slot.documentedCandidates.map(name));
      for (const [key, nested] of Object.entries(data.recipes)) {
        if (key.startsWith("processor:") && slot.documentedCandidates.includes(nested.output)) {
          names.push(...nested.slots.flatMap(s => s.options.map(name)));
        }
      }
    }
    return names.join(" ").toLowerCase().includes(q);
  });
  results.replaceChildren(...matches.map(([id, recipe]) => {
    const item = link("", recipeLink(id), id === active ? { "aria-current": "page" } : {});
    item.append(glyph(recipe.output), el("span", name(recipe.output)));
    return item;
  }));
  results.scrollTop=scrollTop;
  if (!q) {
    const selected=results.querySelector('[aria-current="page"]');
    if (selected) {
      const top=selected.getBoundingClientRect().top-results.getBoundingClientRect().top+results.scrollTop;
      if (top<results.scrollTop || top+selected.offsetHeight>results.scrollTop+results.clientHeight) results.scrollTop=top;
    }
  }
  const farmURL = farmSearchLink(data, search.value);
  if (farmURL) results.append(link(`Find ${search.value.trim()} in Farm picker`, farmURL));
  document.querySelector("#search-status").textContent = matches.length ?
    `${matches.length} ${matches.length === 1 ? "dish" : "dishes"} in this preview` : "No matching dish.";
}

function acquisition(item) {
  const area = el("div", null, { class: "source-box" });
  const methods = (data.acquisition[item] || []).filter(method => !method.spoiler);
  const processor = Object.entries(data.recipes).find(([key, r]) => key.startsWith("processor:") && r.output === item)?.[1];
  if (processor) {
    const inputs = processor.slots.map(slot => slot.options.map(name).join(" or "));
    area.append(el("h3", name(processor.station)), el("p", `Process ${inputs.map(text => text.includes(" or ") ? `(${text})` : text).join(" + ")}.`),
      evidence(processor.evidence, "Pinned processor recipe"));
  }
  const harvests=visibleMethods(data,item).filter(m=>m.kind==="harvest" || m.kind==="removal");
  for(const m of harvests) area.append(el("h3",m.title),el("p",m.details[0].split(". ")[0].replace(/\.$/,"")+"."));
  if (!methods.length && !processor && !harvests.length) area.append(el("p", "No specific acquisition method verified here."));
  if (getEntry(data,item)) area.append(link("Open database entry →",databaseLink(item)));
  if (Object.hasOwn(data.farm.targets,item)) area.append(el("span"," · "),link("Open in Farm Picker →",`#${new URLSearchParams({view:"farm",q:item})}`));
  for (const method of methods) {
    area.append(el("h3", name(method.place)), el("p", method.method),
      el("p", method.caveat, { class: "muted small" }),
      evidence(method.evidence, "Source: Ylvapedia farming reference"));
  }
  return area;
}

function choice(dish, item, path) {
  const wrap = el("div");
  const row = el("div", null, { class: "choice" });
  const details = link(name(item), ingredientLink(dish, item), { id: `item-${path}` });
  details.addEventListener("click", () => { scope.returnTo = details.id; });
  const trigger = el("button", "Where to get it", {
    type: "button", "aria-label": `Where to get ${name(item)}`,
    "aria-expanded": "false", "aria-controls": `source-${path}`,
  });
  const panel = acquisition(item);
  panel.id = `source-${path}`;
  panel.classList.add("source-popover");
  panel.setAttribute("popover", "manual");
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", `Where to get ${name(item)}`);
  attachPreview(trigger, panel, {hover:false, action:panel.querySelector("a")});
  row.append(glyph(item), details, trigger);
  wrap.append(row, panel);
  return wrap;
}

function slotsFor(dish, recipe, path = "dish") {
  const list = el("ul", null, { class: "slots" });
  recipe.slots.forEach((slot, i) => {
    const slotPath = `${path}-${i}`;
    const li = el("li");
    const options = slot.options || slot.documentedCandidates;
    const label = slot.optional ? "Optional" : "Required";
    const fallback = slot.match ? name(`thing:${slot.match.id}`) : "Ingredient";
    li.append(el("span", options.length ? `${label}${slot.amounts?"":` · ${slot.quantity}`}${options.length > 1 ? " · choose one" : ""}` : `${label} · ${fallback}`, { class: "badge" }));
    let more;
    if(options.length>4) {
      more=el("details",null,{class:"ingredient-options"});
      more.append(el("summary",`Other ingredients (${options.length-2})`));
    }
    options.forEach((item, j) => {
      const container=more && j>=2?more:li;
      const itemPath = `${slotPath}-${j}`;
      const option=choice(dish,item,itemPath);
      if(slot.amounts) option.querySelector("a").prepend(`${slot.amounts[item]} × `);
      container.append(option);
      const processor = Object.entries(data.recipes).find(([key, r]) => key.startsWith("processor:") && r.output === item);
      if (!processor || path !== "dish") return;
      const [, nested] = processor;
      const branch = el("details", null, { class: "recipe-branch" });
      branch.open = scope.branches.has(itemPath);
      branch.append(el("summary", `Make ${name(item)} at a ${name(nested.station)}`), slotsFor(dish, nested, itemPath));
      branch.addEventListener("toggle", () => { if (branch.open) scope.branches.add(itemPath); else scope.branches.delete(itemPath); });
      container.append(branch);
      if(more && container===more && branch.open) more.open=true;
    });
    if(more) li.append(more);
    if (!options.length) li.append(el("p", `Source requirement: ${slot.raw}. Eligible choices not yet catalogued.`, { class: "small" }));
    list.append(li);
  });
  return list;
}

function cookingTraits(result) {
  const box=el("section",null,{class:"meal-traits"});
  const rows=Object.entries(result.traitLevels).sort((a,b)=>result.mainTraitContributions[b[0]]-result.mainTraitContributions[a[0]]);
  box.append(el("h4","Attribute traits before display limits"));
  if(!rows.length) box.append(el("p","No known attribute contributions."));
  else box.append(resultFacts(rows.map(([key,level])=>{
    const id=key.replace(/^sustain_/,""), attr=getEntry(data,`attribute:${id}`);
    const label=attributeLabel(id,`${attr?.name??id} ${key===id?"XP":"potential"}`);
    if(attr?.icon) label.prepend(el("img",null,{class:"stat-icon",alt:"",src:`icons/${attr.icon}.png`}));
    return [label,`Lv. ${level} (${result.mainTraitContributions[key]} raw)`];
  })));
  if(rows.filter(([,v])=>v>0).length>5) box.append(el("p","The limited display shows only five positive main traits."));
  return box;
}

function cookingEditor(dish,saved) {
  let inputError = "";
  if (saved !== null) {
    try { cookingStates.set(dish,decode(data,saved,dish)); }
    catch (error) { cookingStates.set(dish,defaults(data,dish)); inputError = `${error.message}. Showing defaults.`; }
  }
  if (!cookingStates.has(dish)) cookingStates.set(dish,defaults(data,dish));
  const state=cookingStates.get(dish);
  const emptySlot=()=>({item:null,raw:null,decayed:false});
  const area = el("section", null, { class: "cook-editor", "aria-labelledby": "cook-title" });
  const form = el("form");
  form.addEventListener("submit", event => event.preventDefault());
  const output = el("div", null, { class: "source-box", "aria-live": "polite" });
  const share = el("input", null, { type: "text", readonly: "", id: "cook-share" });
  const showShare = el("button", "Show share link", { type: "button" });
  const shareArea = el("div", null, { hidden: "" });
  shareArea.append(el("label", "Build-pinned link (copy from this field)", { for: "cook-share" }), share);
  showShare.addEventListener("click", () => { shareArea.hidden = false; share.select(); });

  function update() {
    try {
      const result = calculate(data,state,dish);
      output.replaceChildren(el("h3", "Code-derived result"),
        el("p", result.nutrition===null?"Enter raw nutrition for each manual ingredient to see the total.":`Nutrition if successful: ${result.nutrition}`),
        el("p", `Chance of failure: ${(result.failure * 100).toFixed(2)}%`),
        el("p",`Quality ceiling: ${result.qualityCap} raw points · actual quality depends on ingredients.`),
        cookingTraits(result),
        ...(result.spoiled?[el("p","A successful dish spoils with these inputs.")]:[]));
      const url = new URL(location.href);
      url.hash = new URLSearchParams({ dish, cook: encode(data,state,dish) }).toString();
      share.value = url.href;
      showShare.disabled = false;
    } catch (error) {
      output.textContent = error.message;
      share.value = "";
      showShare.disabled = true;
    }
  }
  function number(id, label, value, max, apply) {
    const group = el("div");
    const field = el("input", null, { id, type: "number", min: "0", max, step: "1", value });
    field.addEventListener("input", () => { apply(field.value === "" ? null : field.valueAsNumber); update(); });
    group.append(el("label", label, { for: id }), field);
    return {group, field};
  }
  const settings = el("div", null, { class: "cook-settings" });
  settings.append(number("cook-skill", "Effective Cooking", state.skill, 100000, value => { state.skill = value; }).group,
    number("cook-familiarity", "Known recipe level", state.familiarity??1, 10000, value => { state.familiarity = value; }).group,
    number("cook-gourmet", "Gourmet rank (0–3)", state.gourmet, 3, value => { state.gourmet = value; drawSlots(); }).group);
  form.append(settings);
  const slotArea=el("div");
  form.append(slotArea);
  function drawSlots() {
    const rules=cookingSlots(data,dish,state.gourmet);
    state.slots.length=Math.min(state.slots.length,rules.length);
    while(state.slots.length<rules.length) state.slots.push(emptySlot());
    slotArea.replaceChildren();
    rules.forEach(({options:items,optional,match,amounts}, i) => {
    const slot = state.slots[i];
    const box = el("fieldset");
    const label=amounts?"Choose one":match.kind==="unresolved"?match.id: getEntry(data,`thing:${match.id}`)?.name??match.id;
    box.append(el("legend", `${label} · ${optional ? "optional" : "required"}`));
    if (!items.length) {
      box.append(el("p", "Empty in this preview — substitutions not modeled.", { class: "muted small" }));
    } else {
      const choose = el("select", null, { id: `cook-item-${i}` });
      if (optional) choose.append(el("option", "Leave empty", { value: "" }));
      for (const id of items) choose.append(el("option", id==="manual"?"Enter in-game value":amounts?`${amounts[id]} × ${name(id)}`:name(id), { value: id }));
      choose.value = slot.item ?? "";
      const tier=el("select",null,{id:`cook-tier-${i}`});
      ["Base", "Tier 1 · ×1.8", "Tier 2 · ×4", "Tier 3+ · ×6"].forEach((text,n)=>tier.append(el("option",text,{value:n})));
      tier.value=String(slot.tier??0);
      tier.addEventListener("change",()=>{slot.tier=Number(tier.value);update();});
      const raw = number(`cook-nut-${i}`, "Override raw nutrition (optional)", slot.raw ?? "", 100000, value => { slot.raw = value; });
      const decay = el("input", null, { type: "checkbox", id: `cook-decay-${i}` });
      decay.checked = slot.decayed;
      decay.addEventListener("change", () => { slot.decayed = decay.checked; update(); });
      const decLabel = el("label", "Decayed", { for: decay.id, class: "cook-check" });
      decLabel.prepend(decay);
      function sync() {
        tier.disabled=!slot.item || slot.item==="manual";
        raw.field.disabled = decay.disabled = slot.item === null;
        raw.group.querySelector("label").textContent=slot.item==="manual"?"Raw nutrition per ingredient":"Override raw nutrition (optional)";
        raw.field.placeholder = slot.item === null ? "No ingredient" : slot.item==="manual"?"Required for total":`Default: ${data.records[slot.item].rawNutrition}`;
      }
      choose.addEventListener("change", () => {
        slot.item = choose.value || null;
        delete slot.tier;
        tier.value="0";
        slot.raw = null;
        slot.decayed = false;
        raw.field.value = "";
        decay.checked = false;
        sync(); update();
      });
      sync();
      const fields=el("div",null,{class:"cook-settings"});
      const ingredient=el("div"), tierGroup=el("div");
      ingredient.append(el("label","Ingredient",{for:choose.id}),choose);
      tierGroup.append(el("label","Ingredient tier",{for:tier.id}),tier);
      fields.append(ingredient,tierGroup,raw.group);
      box.append(fields,decLabel);
    }
    slotArea.append(box);
    });
  }
  drawSlots();
  area.append(el("h2", `Cooking calculator · ${name(data.recipes[dish].output)}`, { id: "cook-title" }),
    el("p", "Base ingredients only. Manual entries omit traits. Creative Cooking, unique ingredient modifiers and failed-dish stats are excluded.", { class: "muted small" }));
  if (inputError) area.append(el("p", inputError, { role: "alert" }));
  const rules=el("details",null,{class:"weapon-formulas"});
  rules.append(el("summary","Formulas in this preview"),
    el("p","Tier multiplies each base XP and potential trait by 1, 1.8, 4 or 6. Truncate toward zero, then add matching traits. Dystopia lunch reverses ingredient signs. Nonzero totals use one level per 10 raw points, truncated, plus one level away from zero."),
    el("p","Quality is capped by the recipe skill and familiarity bonus. Nutrition starts at 5, plus 6 for weed stew. Each ingredient contributes its nutrition scaled by 100% minus 5 points per extra slot (including empty slots), minus 10 points at Gourmet 3. Truncate each contribution separately."),
    el("p","Stable: Card.SetTier, CraftUtil.MixIngredients, Thing inspection, Recipe.GetQualityBonus."));
  area.append(form, output, rules, showShare, shareArea);
  update();
  return area;
}

function craftDetail(recipe) {
  const box = el("article", null, { class: "craft-entry" });
  const title = el("h2", name(recipe.output), { id: "craft-recipe-title", tabindex: "-1" });
  const rows = el("dl", null, { class: "craft-facts" });
  const learning = {
    always_known: "You already know this recipe. You still need the listed workstation.",
    inspiration_candidate: "You might learn this recipe through inspiration, even while you sleep. Your chances depend on your skill and which other recipes you could learn.",
    unknown: "No learning method confirmed in this preview.",
  };
  for (const [label, value] of [
    ["Station", recipe.quickCraft ? "Quick craft — no station" : name(recipe.station)],
    ["Recipe level", `${recipe.recipeLevel}${recipe.skill ? ` (${recipe.skill})` : ""} — difficulty, not a hard craft lock`],
    ["How to learn", learning[recipe.learning]],
  ]) rows.append(el("dt", label), el("dd", value));
  const requirements = el("ul");
  for (const slot of recipe.slots) {
    const ingredient = slot.item ? name(slot.item) : `${slot.category} (any eligible item)`;
    const amounts=slot.options?.map(option=>`${option.quantity} × ${name(option.item)}`).join(" or ") ?? `${slot.quantity} × ${ingredient}`;
    requirements.append(el("li", `${amounts}${slot.optional ? " — optional" : ""}${slot.color ? " — sets the color" : ""}`));
  }
  box.append(title, rows, el("h3", "Ingredients"), requirements, evidence(recipe.evidence, "Stable recipe source"));
  if(recipe.stationSites?.length) {
    const sites=el("ul");
    for(const id of recipe.stationSites) {
      const row=el("li");row.append(link(getEntry(data,id).name,databaseLink(id,"location")));sites.append(row);
    }
    box.append(el("h3","Stations on fixed maps"),sites);
  }
  if (recipe.output !== "thing:734") box.append(craftQualityPanel(recipe.recipeLevel,recipe));
  return box;
}

// Render one sample per tool visit; keep it stable while selecting entries.
function toolResults(label, describe, select) {
  const shell=el("div",null,{class:"tool-results-shell"});
  const list=el("div",null,{class:"tool-results","aria-label":label,role:"region"});
  shell.append(list);
  function updateEdges() {
    const horizontal=list.classList.contains("tool-suggestions");
    const offset=horizontal?list.scrollLeft:list.scrollTop;
    const max=horizontal?list.scrollWidth-list.clientWidth:list.scrollHeight-list.clientHeight;
    shell.classList.toggle("horizontal-edges",horizontal);
    shell.classList.toggle("has-start-edge",offset>1);
    shell.classList.toggle("has-end-edge",max-offset>1);
    shell.style.setProperty("--scrollbar-width",`${list.offsetWidth-list.clientWidth}px`);
    shell.style.setProperty("--scrollbar-height",`${list.offsetHeight-list.clientHeight}px`);
  }
  list.addEventListener("scroll",updateEdges,{passive:true});
  const observer=new ResizeObserver(()=>{
    if (!shell.isConnected) { observer.disconnect(); return; }
    updateEdges();
  });
  observer.observe(list);
  let sample;
  return {list:shell, reset:()=>{sample=undefined;}, update(entries, selected, searching, keepScroll) {
    if (!searching && !sample) {
      const pool=[...entries];
      sample=[];
      for (let i=0;i<10 && pool.length;i++) {
        const index=Math.floor(Math.random()*pool.length);
        sample.push(pool[index]);
        pool[index]=pool.at(-1);
        pool.pop();
      }
    }
    const visible=searching?entries:sample;
    const {scrollLeft,scrollTop}=list;
    list.classList.toggle("tool-suggestions",!searching);
    list.setAttribute("aria-label",searching?`Matching ${label}`:`Random ${label}`);
    shell.hidden=!visible.length;
    list.replaceChildren(...visible.map(entry=>{
      const button=el("button",describe(entry),{type:"button","aria-pressed":String(entry.id===selected?.id)});
      button.addEventListener("click",()=>select(entry.id));
      return button;
    }));
    list.scrollLeft=keepScroll?scrollLeft:0;
    list.scrollTop=keepScroll?scrollTop:0;
    updateEdges();
  }};
}

function renderCrafting() {
  const desk = el("section", null, { class: "crafting" });
  const input = el("input", null, { id: "craft-search", type: "search", autocomplete: "off", placeholder: "Try bed, dye, or workbench" });
  input.value = craftingState.query;
  const hits = toolResults("recipes",recipe=>name(recipe.output),id=>{craftingState.selected=id;update(true);});
  const status = el("p", null, { role: "status", class: "small" });
  const detail = el("div");
  function update(focusDetail = false) {
    const recipes = findRecipes(data, input.value);
    const selected = recipes.find(recipe => recipe.id === craftingState.selected) ?? recipes[0];
    const searching=!!input.value.trim();
    hits.update(recipes,selected,searching,focusDetail);
    status.textContent = !recipes.length ? "No matching recipe in this preview." : searching ? `${recipes.length} ${recipes.length === 1 ? "recipe" : "recipes"} found.` : "";
    detail.replaceChildren(...(selected ? [craftDetail(selected)] : []));
    if (focusDetail) detail.querySelector("h2")?.focus();
  }
  input.addEventListener("input", () => { craftingState.query = input.value; update(); });
  desk.append(el("p", "Crafting / Recipe lookup", { class: "eyebrow" }), el("h1", "Crafting assistant", { tabindex: "-1" }),
    el("p", "Search by item, ingredient or workstation. Some recipes and stations are still missing.", { class: "muted" }),
    el("label", "Find a recipe", { for: input.id }), input, status, hits.list, detail);
  main.replaceChildren(desk);
  update();
}

const festivalMonths={3:"March",6:"June",9:"September",12:"December"};
function festivalLink(ref) {
  const town=data.database[ref];
  return link(`${town.name} (${festivalMonths[town.festival.month]})`,databaseLink(ref,"location"));
}

function stockItemLink(item,group,suffix="") {
  const {name,kind}=data.database[item];
  const duplicate=group.some(r=>r.item!==item && data.database[r.item].name===name);
  const label=duplicate?`${name} (#${item.split(":")[1]})`:name;
  return link(label+suffix,databaseLink(item,kind));
}

function martUpgrades(picks) {
  const section=el("section",null,{class:"mart-upgrades"});
  const level=el("select",null,{id:"mart-level"});
  for(const label of ["Unupgraded","+1","+2"]) level.append(el("option",label));
  level.selectedIndex=2;
  const results=el("div",null,{"aria-live":"polite"});
  function refresh() {
    results.replaceChildren();
    if(!level.selectedIndex) {
      results.append(el("p","The machine can sell tickets and locked chests without upgrades. Its random picks come from the junk shop list."));
      return;
    }
    results.append(el("p","For each random pick, the machine checks these items in order and stops at the first success. Each chance applies only if it gets that far."));
    const list=el("ol");
    for(const {item,oneIn} of picks.filter(x=>x.upgrade===1)) {
      const line=el("li");
      line.append(stockItemLink(item,picks),` · 1 in ${oneIn}`);
      list.append(line);
    }
    results.append(list);
    if(level.selectedIndex===2) {
      results.append(el("p","If all five checks fail, there’s a 1 in 10 chance to try a magic item. Some spells are more likely than others. These are the known forms at +2."));
      const magic=el("div",null,{class:"map-roster"});
      for(const {item,form} of picks.filter(x=>x.upgrade===2)) magic.append(stockItemLink(item,picks,` · ${form}`));
      results.append(magic);
    }
    results.append(el("p","Otherwise, the machine draws from the junk shop list. A pick can still fail the shop’s sale requirements.",{class:"small muted"}));
  }
  level.addEventListener("change",refresh);
  section.append(el("h3","Random stock"),el("label","Loytel Mart upgrade",{for:"mart-level"}),level,results);
  refresh();
  return section;
}

function tradeLinks(entry) {
  const box=el("section",null,{class:"shop-trade"});
  if(entry.shops) {
    box.append(el("h2","Shops that accept this currency"));
    const list=el("div",null,{class:"map-roster"});
    for(const id of entry.shops) {
      const shop=data.database[id];
      list.append(link(shop.name,databaseLink(id,shop.kind)));
    }
    box.append(list);
    return box;
  }
  const {currency,buysItems,allowsCriminal}=entry.trade;
  const payment=el("p","Pay with ");
  payment.append(link(currency==="thing:money2"?"gold bars":"orens",databaseLink(currency,data.database[currency].kind)),
    buysItems?". You can also sell items here.":". This shop won’t buy your items.");
  box.append(el("h2","Trading"),payment,el("p",allowsCriminal?"Being a criminal doesn’t stop you from trading here. The shop’s other requirements still apply.":
    "If you’re a criminal, you can only trade here in your own territory or in areas that allow criminals."));
  return box;
}

function stockLinks(entry) {
  const box=el("section",null,{class:"shop-stock"});
  const selling=!!entry.stock;
  box.append(el("h2",selling?"What this shop can sell":"Where to buy"));
  const rows=selling?entry.stock:entry.sellers.map(id=>({
    ...data.database[id].stock.find(row=>row.item===entry.id),seller:id
  }));
  if(entry.stockAccess) box.append(el("p",entry.stockAccess));
  if(entry.chestRolls) box.append(el("p",entry.chestRolls));
  const draws=rows.filter(row=>row.weight);
  if(draws.length && selling) {
    box.append(el("p","During a festival in a listed town, each random shop pick has a 2 in 3 chance to use that town’s list. These odds apply to one pick, not the whole shop."));
    if(entry.service?.trait==="MerchantFestival") box.append(el("p","If no town item is picked, the festival merchant has a 1 in 2 chance to use the shared list, even outside festivals."));
    else if(entry.service?.trait==="MerchantLamp") box.append(el("p","If no town item is picked, the lamp artisan has a 1 in 2 chance to use the shared list, but only during festivals."));
    for(const town of new Set(draws.map(row=>row.town))) {
      const heading=el("h3");
      heading.append(town?festivalLink(town):"Shared choices");
      const list=el("div",null,{class:"map-roster"});
      const group=draws.filter(row=>row.town===town);
      for(const {item,weight,choices} of group) {
        list.append(stockItemLink(item,group,` · ${weight}/${choices}`));
      }
      box.append(heading,list);
    }
    box.append(el("p","Fractions show the chance of each item once the game picks that list.",{class:"small muted"}));
    if(rows.length!==draws.length) box.append(el("h3","Festival extras"));
  }
  const upgrades=rows.filter(row=>row.upgrade);
  const goods=rows.filter(row=>row.amount).length>10?el("div",null,{
    class:"shop-goods",role:"region",tabindex:"0","aria-label":"Shop items"
  }):box;
  if(goods!==box) box.append(goods);
  for(const {item,seller,amount,condition,form,weight,choices,town,upgrade,oneIn} of rows) {
    if(upgrade && selling) continue;
    if(weight && selling) continue;
    const id=seller||item, target=data.database[id];
    const line=el("p");
    if(upgrade) {
      line.append(link(target.name,databaseLink(id,target.kind)),` +${upgrade} · `,
        oneIn?`1 in ${oneIn} if the machine reaches this check.`:`${form}. One possible magic pick.`,
        " "+target.stockAccess);
      box.append(line);
      continue;
    }
    if(weight) {
      line.append(link(target.name,databaseLink(id,target.kind))," · ");
      if(town) line.append("During the festival in ",festivalLink(town),". ");
      else line.append(target.service.trait==="MerchantLamp"?"During festivals. ":"Shared shop list. ");
      line.append(`${weight} in ${choices} when the shop picks from this list.`);
      box.append(line);
      continue;
    }
    if(form) line.append(el("span",seller?`${form} sold by `:`${form}: `));
    line.append(selling?stockItemLink(item,rows):link(target.name,databaseLink(id,target.kind)),el("span",` × ${amount}`));
    if(seller && target.stockAccess) line.append(". "+target.stockAccess);
    if(seller && target.mapSites?.length) {
      const towns=el("span",null,{class:"small"});
      towns.append(" · ");
      target.mapSites.forEach((ref,i)=>{
        if(i) towns.append(", ");
        towns.append(link(data.database[ref].name,databaseLink(ref,"location")));
      });
      line.append(towns);
    }
    if(condition) line.append((seller && target.stockAccess?" ":". ")+condition);
    goods.append(line);
  }
  if(selling && upgrades.length) box.append(martUpgrades(upgrades));
  if(rows.some(row=>row.amount)) box.append(el("p","These are starting amounts for selected items. Stack sizes and what’s left in the shop can vary.",{class:"small muted"}));
  return box;
}

function farmDetail(target) {
  const box = el("article", null, { class: "craft-entry" });
  box.append(el("h2", target.name, { tabindex: "-1" }));
  if (target.form) {
    box.append(el("p", `Material tier ${target.tier} · Hardness ${target.hardness} · Loose item form: ${name(target.form)}`, { class: "small" }));
  }
  box.append(evidence(target.evidence, "Stable record"));
  if (getEntry(data, target.id)) {
    box.append(el("span", " · "), link("Open database entry", databaseLink(target.id)));
  }
  const methods = visibleMethods(data, target.id, farmState);
  const item=getEntry(data,target.id);
  if(item?.sellers) box.append(stockLinks(item));
  if (!methods.length && !item?.sellers) box.append(el("p", target.veinGroup ? "No specific location verified." : "No verified acquisition method."));
  if (target.veinGroup) box.append(mechanicsPanel("Generic vein material roll",
    `When the game picks a material for a ${target.veinGroup === "ore" ? "metal ore" : "gem"} vein, how often does it pick this one? This won’t tell you how often you’ll find the vein or whether you can mine it.`,
    {danger:["Floor danger level",6]}, ({danger})=>{
      const r=veinSelection(data,target.id,danger);
      return [resultFacts([["At this danger",r.status==="eligible"?percent(r.chance):"Excluded from this roll"],
        ["Earliest eligible danger",r.firstEligible??"Not in the generic roll"]]),
        el("p","This applies only to procedural maps that run the generic vein pass. It does not rule out fixed placements or other sources.",{class:"small"})];
    },["The ore/gem branch is already chosen. Roll three nested uniform integers starting from floor(danger/10)+2. Clamp the final tier to at most 4 and at least 0, 1 from danger 25, or 2 from danger 60. Then select using the pinned material weights within that group and tier."]));
  const methodNames = { removal:"Plant removal", harvest:"Ripe produce", seedRoll:"Seed recovery", gather:"Gathering route", processor:"Processor recipe", directCraft:"Direct recipe", procedural: "Procedural vein", access: "Access warning", habitat: "Habitat report", craft: "Crafting outcome" };
  for (const method of methods) {
    const card = el("section", null, { class: "farm-method" });
    card.append(el("p", methodNames[method.kind], { class: "eyebrow" }), el("h3", method.title));
    if (method.kind === "processor") {
      card.append(el("p", `Output per recipe: ${method.outputQuantity} × ${target.name}`, {class:"small"}));
    } else if (method.kind !== "access" && !method.plant) {
      card.append(el("p", `Repeatability: ${method.repeatability} · Acquisition rate: ${rateText(method.rate)}`, { class: "small" }));
    }
    for (const text of method.details) card.append(el("p", text));
    if(method.plant) {
      const refs=el("p");
      refs.append(link(getEntry(data,method.plant).name,databaseLink(method.plant)));
      if(method.kind!=="seedRoll") refs.append(" · ",link("Seed recovery →",farmSearchLink(data,method.seed)));
      else {
        const product=getEntry(data,method.plant).harvestProduct;
        if(product) refs.append(" · ",link(`Harvest ${getEntry(data,product).name} →`,farmSearchLink(data,product)));
      }
      card.append(refs,evidence(method.evidence,"Stable plant record"));
      const excess=["Soil cost above capacity",0];
      if(method.yieldMax) card.append(mechanicsPanel("Manual harvest",
        `Base yield: ${method.yieldMax===1?1:`1–${method.yieldMax}`} per ripe plant. Excess soil cost can spoil the harvest from day 5.`,
        {day:["Game day",5,1,100000],excess},values=>{
          const r=cropYield(method.yieldMax,values);
          return [resultFacts([["Average items per plant",r.mean.toFixed(2)],["Chance of no produce",percent(r.loss)]])];
        },["GrowSystem.PopHarvest rolls the base yield uniformly. From day 5, if over capacity, subtract a uniform roll from 0 to 1 + floor(excess / 20). Zero or less gives nothing. Excludes automatic collection."]));
      else if(method.kind==="seedRoll") card.append(mechanicsPanel("Manual seed roll",
        "Your chance to get seeds when you remove the plant by hand. This doesn’t cover seed upgrades, automatic farming or maps with rewards turned off.",
        {excess,field:["Farm field",true],withered:["Withered plant",false]},
        values=>[resultFacts([["Seed chance",percent(seedOdds(method.seedChance,values))]])],
        [`GrowSystem.TryPopSeed: start with 400 on a field or 1,000 elsewhere. Add 10 per excess soil point, then divide by 5 if withered. A roll from zero to one below this bound must be strictly lower than an independent roll from 0 to ${method.seedChance-1}.`]));
    }
    if(method.hugeRock) card.append(mechanicsPanel("Huge rock mining check",
      "For a normal pickaxe at full efficiency. Iron starts at 56 hardness. Use effective tool power for an upgraded pickaxe.",
      {skill:["Mining skill",30,0,10000],toolHardness:["Pickaxe power",56,0,10000]},({skill,toolHardness})=>{
        const check=harvestCheck({skill,toolHardness,base:50,hardness:target.hardness,hard:true});
        return [resultFacts([["Required power",check.required],["Your power",check.power],["Result",check.passes?"Passes":"Too hard"],["Minimum Mining",check.minSkill]])];
      },["Huge rock (object 100): 3 × material hardness + 50. Mining adds floor(skill × 1.5) to pickaxe power. Not a spawn threshold."]));
    if (method.inputs) {
      const inputs = el("ul");
      for (const slot of method.inputs) {
        const row=el("li");
        (slot.options??[slot]).forEach((choice,index)=>{
          const ref=typeof choice==="string"?choice:choice.item;
          const item=getEntry(data,ref);
          if(index) row.append(" or ");
          row.append(`${choice.quantity??slot.quantity} × `,item?link(item.name,databaseLink(ref)):ref?name(ref):slot.category);
        });
        if(slot.optional) row.append(" — optional");
        inputs.append(row);
      }
      card.append(inputs);
    }
    if (method.plant) { box.append(card); continue; }
    if (method.kind === "directCraft") card.append(evidence(method.evidence,"Pinned recipe row"),el("span"," · "),
      link("Open in Crafting Assistant →",`#${new URLSearchParams({view:"crafting",q:target.id.split(":").at(-1),recipe:target.id.replace("thing:","recipe:")})}`));
    else if (method.kind === "processor") {
      card.append(evidence(method.evidence,"Pinned processor row"));
      const processId=`process:${method.evidence.key}`;
      if(getEntry(data,processId)) card.append(el("span"," · "),link("View processing recipe →",databaseLink(processId)));
    }
    else if (method.evidence.kind === "community") card.append(evidence(method.evidence, method.evidence.label??"Community report on Steam"));
    else card.append(el("p", `Code-derived, not playtested: ${method.evidence.symbols.join("; ")}`, { class: "small" }));
    if (method.stationSites?.length) {
      const sites=el("ul");
      for(const id of method.stationSites) {
        const row=el("li");row.append(link(getEntry(data,id).name,databaseLink(id,"location")));sites.append(row);
      }
      card.append(el("h4","Stations on fixed maps"),sites);
    }
    for (const ref of method.references ?? []) card.append(evidence(ref, `${ref.table} · ${ref.key}`), el("span", " "));
    box.append(card);
  }
  return box;
}

function renderFarm() {
  const desk = el("section", null, { class: "crafting" });
  const input = el("input", null, { id: "farm-search", type: "search", autocomplete: "off", placeholder: "Try obsidian, spider queen, or sword" });
  input.value = farmState.query;
  const filters = el("div", null, { class: "farm-filters" });
  for (const [key, label] of [["repeatableOnly", "Repeatable only"], ["showSpoilers", "Reveal spoilers"]]) {
    const filter = el("input", null, { type: "checkbox" });
    filter.checked = farmState[key];
    filter.addEventListener("change", () => { farmState[key] = filter.checked; hits.reset(); update(); });
    const line = el("label", label);
    line.prepend(filter);
    filters.append(line);
  }
  const hits = toolResults("targets",target=>target.name,id=>{farmState.selected=id;update(true);});
  const status = el("p", null, { role: "status", class: "small" });
  const detail = el("div");
  function update(focusDetail = false) {
    const targets = findTargets(data, input.value, farmState);
    const chosen = targets.find(t => t.id === farmState.selected) ?? targets[0];
    const searching=!!input.value.trim();
    hits.update(targets,chosen,searching,focusDetail);
    status.textContent = !targets.length ? "No matching target in this preview." : searching ? `${targets.length} ${targets.length === 1 ? "target" : "targets"} found.` : "";
    detail.replaceChildren(...(chosen ? [farmDetail(chosen)] : []));
    if (focusDetail) detail.querySelector("h2")?.focus();
  }
  input.addEventListener("input", () => { farmState.query = input.value; update(); });
  desk.append(el("p", "Acquisition / Stable preview", { class: "eyebrow" }), el("h1", "Farm picker"),
    el("p", "Find out where to look for materials, creatures and gear.", { class: "muted" }),
    el("label", "Find a target", { for: input.id }), input, filters, status, hits.list, detail);
  main.replaceChildren(desk);
  update();
}

function renderGuides(guideId) {
  const page = el("section", null, {class: "crafting guides"});
  const index = listGuides();
  const guide = index.find(item => item.id === guideId);
  page.append(el("p", "Field guide / Stable preview", {class: "eyebrow"}));
  if (!guide) {
    page.append(el("h1", "Guides"));
    if (guideId) page.append(el("p", "Guide not found."));
    for (const item of index) {
      const card = el("article", null, {class: "craft-entry"});
      const title = el("h2");
      title.append(link(item.title, `#${new URLSearchParams({view:"guides", guide:item.id})}`));
      card.append(title, el("p", item.summary));
      page.append(card);
    }
  } else {
    page.append(link("← All guides", "#view=guides", {class: "back"}), el("h1", guide.title), el("p", guide.summary));
    const body = el("div");
    function sections(reveal) {
      body.replaceChildren(...guideSections(guide.id, reveal).map(section => {
        const block = el("section", null, {class: "farm-method"});
        block.append(el("h2", section.title), el("p", section.text));
        const links = el("ul");
        for (const ref of section.links) {
          const li = el("li");
          li.append(ref.href.startsWith("#") ? link(ref.label, ref.href) : evidence({url:ref.href}, ref.label));
          links.append(li);
        }
        block.append(links);
        return block;
      }));
    }
    if (guide.id === "hammer") {
      const toggle = el("input", null, {type:"checkbox"});
      const label = el("label", "Reveal destructive-route spoilers", {class:"cook-check"});
      label.prepend(toggle);
      toggle.addEventListener("change", () => sections(toggle.checked));
      page.append(label);
    }
    sections(false);
    page.append(body);
  }
  main.replaceChildren(page);
}

let dismissPreview;

function attachPreview(trigger, panel, {hover=true, action, revealAction=false} = {}) {
  panel.classList.add("anchored-preview");
  let pinned = false;
  let closeTimer;
  function place() {
    const r = trigger.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, innerWidth - panel.offsetWidth - 8));
    const below = r.bottom + 5;
    const top = below + panel.offsetHeight <= innerHeight - 8 ? below : Math.max(8, Math.min(r.top - panel.offsetHeight - 5, innerHeight - panel.offsetHeight - 8));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }
  function close(restoreFocus = false) {
    clearTimeout(closeTimer);
    if (!panel.matches(":popover-open")) return;
    pinned = false;
    close.pinned = false;
    panel.hidePopover();
    trigger.setAttribute("aria-expanded", "false");
    window.removeEventListener("resize", place);
    window.removeEventListener("scroll", place, true);
    document.removeEventListener("pointerdown", outside);
    document.removeEventListener("keydown", escape);
    if (dismissPreview === close) dismissPreview = undefined;
    if (restoreFocus && panel.contains(document.activeElement)) {
      trigger.removeEventListener("focus", show);
      trigger.focus({preventScroll:true});
      if (hover) trigger.addEventListener("focus", show);
    }
  }
  function outside(event) { if (!panel.contains(event.target) && !trigger.contains(event.target)) close(); }
  function escape(event) { if (event.key === "Escape") { event.preventDefault(); close(true); } }
  function show() {
    clearTimeout(closeTimer);
    if (panel.matches(":popover-open")) return;
    if (dismissPreview?.pinned) return;
    dismissPreview?.();
    dismissPreview = close;
    if (revealAction) action.hidden = true;
    panel.showPopover();
    trigger.setAttribute("aria-expanded", "true");
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
  }
  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!pinned && !panel.matches(":hover") && !trigger.matches(":hover") && !panel.contains(document.activeElement) && document.activeElement !== trigger) close();
    }, 140);
  }
  if (hover) {
    trigger.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") show(); });
    trigger.addEventListener("pointerleave", scheduleClose);
    trigger.addEventListener("focus", show);
    trigger.addEventListener("blur", scheduleClose);
    panel.addEventListener("pointerleave", scheduleClose);
    panel.addEventListener("focusout", scheduleClose);
  }
  trigger.addEventListener("click", event => {
    if (pinned) { close(); return; }
    if (dismissPreview && dismissPreview !== close) dismissPreview();
    show();
    if (!panel.matches(":popover-open")) return;
    pinned = true;
    close.pinned = true;
    if (revealAction) action.hidden = false;
    place();
    if (event.detail === 0) action?.focus({preventScroll:true});
  });
}

let infoTipId=0;
function infoTip(label,text) {
  const id=`info-tip-${++infoTipId}`;
  const wrap=el("span",null,{class:"info-tip"});
  const button=el("button","[i]",{type:"button","aria-label":label,"aria-expanded":"false","aria-controls":id});
  const bubble=el("span",text,{id,class:"info-tip-popover",popover:"manual",role:"tooltip"});
  wrap.append(button,bubble);
  attachPreview(button,bubble);
  return wrap;
}

function worshipPanel(worship) {
  const root = el("section", null, {class: "worship"});
  const state = {piety: 0, days: 0, devout: 0, twilight: 0};
  let cap = 30;
  let points = [];
  const label = el("output", null, {for:"piety-slider", class:"piety-value"});
  const slider = el("input", null, {id:"piety-slider", type:"range", min:"0", step:"1", value:"0", "aria-label":"Piety breakpoint"});
  const checkpoints = el("div", null, {class:"piety-jumps"});
  const bonusRows = el("div", null, {class:"piety-bonuses"});
  const stats = el("div", null, {"aria-live":"polite"});
  const milestones = el("div");
  const rewards = el("div", null, {class:"god-rewards"});
  function sprite(id) {
    if (publicPreview) return "";
    const image = el("img", null, {src:`icons/${id}.png`, alt:"", class:"god-icon"});
    image.addEventListener("error", () => image.remove(), {once:true});
    return image;
  }
  const attributeIcons = new Set(["STR", "END", "DEX", "PER", "LER", "WIL", "MAG", "CHA", "SPD"]);
  function facts(pairs) {
    const dl = el("dl", null, {class:"craft-facts"});
    for (const [k,v] of pairs) {
      if (v === "" || v == null) continue;
      const term = el("dt", typeof k === "string" ? k : null);
      if (typeof k !== "string") term.append(k);
      dl.append(term, el("dd", String(v)));
    }
    return dl;
  }
  function traitList(title, values) {
    if (!values.length) return document.createDocumentFragment();
    const part = el("section");
    const list = el("ul");
    for (const value of values) {
      const li = el("li", `${value.name}: ${value.value}${value.unit ?? ""}`);
      const notes = value.notes.filter(note => !/[@#]/.test(note));
      if (notes.length) li.append(el("span", ` — ${notes.join("; ")}`, {class:"small"}));
      list.append(li);
    }
    part.append(el("h4", title), list);
    return part;
  }
  function sources(refs) {
    const row = el("p", "Sources: ", {class:"small"});
    refs.forEach((ref,i) => {if (i) row.append(el("span", " · ")); row.append(evidence(ref, ref.table));});
    return row;
  }
  function earthHammerEffects(artifact) {
    const block = el("section", null, {class:"hammer-effects"});
    const values = Object.fromEntries([...artifact.traits, ...artifact.materialTraits].map(stat => [stat.alias, stat.value]));
    const labels = {
      EDR: `+${values.EDR} percentage points of Elemental Damage Reduction`,
      PDR: `+${values.PDR} percentage points of Physical Damage Reduction`,
      STR: `+${values.STR} Strength`, resMind: `+${values.resMind} Mind Resistance (resistance points, not a percent)`,
      negateBlind: "Immunity to blindness", negateFear: "Immunity to fear",
      mining: `+${values.mining} Mining`, r_life: `+${values.r_life}% Life (the stat used to scale maximum HP)`,
      END: `+${values.END} Endurance from adamantite at +0, or +${Math.trunc(values.END * 140 / 100)} at +4.`,
    };
    const faction = el("ul");
    for (const effect of artifact.traits.filter(x => x.faction)) faction.append(el("li", labels[effect.alias]));
    const wielder = el("ul");
    for (const alias of ["mining", "r_life", "END"]) wielder.append(el("li", labels[alias]));
    const rating = values.SpEarthquake;
    const example = earthquakeProc(rating, 100);
    const maxRoll = example.dice * example.sides;
    const midpointRoll = example.dice * (example.sides + 1) / 2;
    const worked = el("details");
    const exampleList = el("ul");
    for (const [label, flags] of [["Grounded", {}], ["Levitating", {levitating:true}], ["Under Gravity", {gravity:true}]]) {
      exampleList.append(el("li", `${label}: ${earthquakeDamage(example, midpointRoll, 6, flags)} Impact damage before mitigation.`));
    }
    worked.append(el("summary", "Worked damage example and scaling"),
      el("p", `At 100 effective Mace with no two-handed bonus, the quake uses ${example.dice}d${example.sides}: the equivalent of adding ${example.dice} dice that each range from 1 to ${example.sides}. The game approximates the sum with a bell curve at this many dice. ${example.dice} × ${example.sides} = ${maxRoll} is the maximum, not the normal roll.`),
      el("p", `Against a normal-sized target 6 tiles away, using the midpoint roll of ${midpointRoll}:`),
      exampleList, el("p", `Gravity replaces the roll with ${2 * maxRoll} before distance scaling, roughly ${(2 * maxRoll / midpointRoll).toFixed(1)}× this midpoint example. It's not a fixed multiplier on the ordinary roll. Impact Resistance, elemental reduction, and other combat modifiers can change actual HP loss.`, {class:"small"}),
      el("p", "When using the Two Hand attack style, effective Two Hand skill 15–29 increases the Mace contribution by 25%; skill 30 or more increases it by 50%. This changes damage dice, not the trigger chance.", {class:"small"}));
    const quake = el("details", null, {class:"earthquake-effect"});
    quake.append(el("summary", `Triggers Earthquake (${rating})`),
      facts([
        ["Trigger", `An enchantment rating of ${rating} gives a ${example.chance}% base chance per eligible attack (10 + floor(${rating} ÷ 5)). A miss can still trigger it if the target is valid; a hit that kills the target skips the normal trigger check.`],
        ["Damage type", "Impact (elemental), separate from the hammer’s blunt hit. It rolls its own dice based on the enchantment rating and effective Mace skill, with a bonus for the Two Hand style. It does not copy the weapon’s damage roll."],
        ["Area", "Targets hostile creatures in line of sight in a circle centered on the wielder, strictly less than 12 tiles away. This weapon trigger does not hit allies or the wielder."],
        ["Levitating", "Halves the rolled damage (rounded down), before distance scaling."],
        ["Under Gravity", "Replaces the roll with twice the maximum possible roll, before distance scaling. This overrides levitation."],
        ["Distance", "Multiply by 100 ÷ (90 + 5 × distance), then round down. The game rounds tile distance down: 100% at 2 tiles, about 83% at 6, and 69% at 11."],
        ["Multi-tile targets", "Take half damage after distance scaling, rounded down, before other modifiers."],
      ]), worked, el("p", "Mechanics traced in Stable EA 23.362 Patch 1, using the game’s attack, area damage, and artifact reforge code.", {class:"small"}));
    const quakeItem = el("li");
    quakeItem.append(quake);
    wielder.append(quakeItem);
    block.append(el("h4", "Faction effects · Requires worship of Opatos", {class:"hammer-faction-heading"}),
      el("p", "While you worship Opatos and a faction member has the hammer equipped, these bonuses apply to your faction."), faction,
      el("h4", "Wielder effects · No worship required"), wielder);
    return block;
  }
  function rewardContent() {
    const pet = worship.pet;
    const contents = el("div", null, {class:"reward-content"});
    const apostle = el("section", null, {id:"god-apostle", tabindex:"-1", class:"god-detail"});
    function rewardTitle(kind, reward) {
      const heading = el("h3");
      heading.append(sprite(reward.id), el("span", `${kind} · ${reward.name}`));
      return heading;
    }
    const attributes = pet.attributes.filter(stat => stat.alias !== "INT").map(stat => [attributeLabel(stat.alias, stat.name), stat.min === stat.max ? stat.min : `${stat.min}–${stat.max}`]);
    const intelligence = pet.attributes.find(stat => stat.alias === "INT");
    const npcStats = el("details", null, {class:"small"});
    if (intelligence) npcStats.append(el("summary", "Internal NPC stat: Intelligence"),
      el("p", `${intelligence.min === intelligence.max ? intelligence.min : `${intelligence.min}–${intelligence.max}`}. ${intelligence.help}`),
      attributeLabel("INT", "Intelligence reference →"));
    const combat = el("ul", null, {class:"god-actions"});
    for (const raw of pet.abilities) {
      const action = apostleAction(pet, raw);
      const row = el("li", null, {class:"god-action"});
      const id = `god-action-${action.alias}`;
      const trigger = el("button", action.name, {type:"button", "aria-controls":id, "aria-expanded":"false"});
      const tooltip = el("div", null, {id, class:"god-tooltip", popover:"manual", role:"region", "aria-label":`${action.name} details`});
      const info = el("span", null, {class:"ai-help"});
      info.append(el("span", "[i]", {tabindex:"0", "aria-label":aiUseExplanation(action.aiUse)}),
        el("span", aiUseExplanation(action.aiUse), {class:"ai-note"}));
      const ai = el("p", `AI use setting: ${action.aiUse} `);
      ai.append(info);
      tooltip.append(el("h5", action.name), el("p", `Type: ${action.type} · Cost: ${action.cost}`), el("p", action.effectText), ai);
      if (action.castChance !== null) tooltip.append(el("p", `Base cast success: ${action.castChance}% for a normal, unmounted apostle. Status effects and target resistance are separate.`));
      if (action.healing) tooltip.append(el("p", `At the recruit baseline (Power ${action.power}): ${action.duration} turns, healing ${action.healing} HP each turn before healing modifiers.`));
      appendApostleDetails(tooltip, action);
      const openPage = link("Open ability reference →", `#${new URLSearchParams({view:"ability", god:current().get("entry"), action:action.listedAlias})}`);
      openPage.hidden = true;
      tooltip.append(openPage);
      attachPreview(trigger, tooltip, {action:openPage, revealAction:true});
      row.append(trigger, el("span", `${action.type} · ${action.cost}`, {class:"small"}),
        el("p", action.effectText, {class:"action-summary small"}), tooltip);
      combat.append(row);
    }
    apostle.append(rewardTitle("Apostle", pet),
      facts([["Level", pet.level], ["Race", pet.race], ["Job", pet.job], ["AI tactics", pet.tactics]]),
      el("h4", "Level-10 attributes before equipment"),
      el("p", "These are code-derived bounds from the race, job and character rows. A specific recruit can roll differently; gear, feat effects and derived HP/MP are not included.", {class:"small"}),
      facts(attributes), npcStats, traitList("Companion traits · source values", pet.traits),
      ...(pet.id === "defender" ? [el("p", "Lay on Hands can save a qualifying ally on the same map from a fatal hit, restoring full HP and granting brief invulnerability. It requires the Defender to still worship Jure and can trigger once per in-game day. This is not the Resurrection spell.")] : []),
      ...(pet.id === "black_angel" ? [el("p", "Boost can trigger after surviving damage below one-third HP while off cooldown. It applies the Boost condition, clears certain ailments and heals half of maximum HP. Levitation and Rapid Arrow are separate traits.")] : []),
      ...(pet.id === "android" ? [el("p", "Reboot can prevent a fatal hit when available, curing certain ailments, setting HP to one-third of maximum and granting brief invulnerability. Arcane Core and Rapid Arrow are separate traits.")] : []),
      ...(pet.id === "white_vixen" ? [el("p", "Miko consumes eligible cursed equipment given as a gift for experience. Doomed equipment doubles the base award; ammunition and copies do not qualify. The item is destroyed, so don’t gift anything you want to keep.")] : []),
      ...(pet.id === "fox_maid" ? [el("p", "Celestial Fox gains a rank when levelling up at the required level: 15 for rank 2, then five more character levels per rank, up to rank 9 at level 50.")] : []),
      ...(pet.id === "militant" ? [el("p", "Frontline Commander strengthens allies based on the enemy count on the current map. The scaling is not modeled here.")] : []),
      el("h4", "Combat actions"), ...(pet.abilities.length
        ? [combat]
        : [el("p", "No dedicated actions in the Android’s base combat list. This does not prevent weapon attacks or actions learned later.", {class:"small"})]),
      traitList("Race traits · source values", pet.raceTraits),
      traitList("Job skills and feats · source values", pet.jobTraits), sources(pet.evidence));
    contents.append(apostle, ...worship.artifacts.map((artifact, index) => artifactContent(artifact, index, rewardTitle)));
    return contents;
  }
  function artifactContent(artifact, index, rewardTitle) {
    const gift = el("section", null, {id:index === 0 ? "god-artifact" : `god-artifact-${artifact.id}`, tabindex:"-1", class:"god-detail"});
    const [count, sides, hit, damage] = artifact.offense;
    gift.append(rewardTitle("Artifact", artifact),
      ...(artifact.description ? [el("p", artifact.description, {class:"small"})] : []),
      facts([["Item level", artifact.level],["Type",artifact.category],["Material",artifact.material],
        ["Source weight",`${artifact.weightGrams / 1000}s`],["Protection","Fireproof and acidproof"],
        ...(artifact.offense.length ? [["Attack type",artifact.attackType],["Source range field",artifact.range],
          ["Damage dice",`${count}d${sides}`],["Hit modifier",hit],["Damage modifier",damage],["Penetration",`${artifact.penetration}%`]] : []),
        ["DV",artifact.defense[0] ?? 0],["PV",artifact.defense[1] ?? 0]]));
    if (artifact.id === "blunt_earth") gift.append(earthHammerEffects(artifact));
    else {
      const changes = {
        staff_element: "Force Weapon makes melee attacks with the staff use Magic Device instead of Staff skill. It adds Fire, Cold and Lightning damage components. Elemental Scar can trigger against the target; its rating of 40 is not a 40% chance.",
        pole_holy: "Melee Distance lets the wielder attack from two tiles away with the lance. It adds Holy damage, and its Holy Veil effect can trigger on the wielder. The Holy Veil rating of 50 is not a 50% chance.",
        shirt_wind: "This torso piece grants Speed, Levitation, Perfect Evasion, paralysis immunity and Travel Speed as faction effects while you worship Lulwy. Its resistances, Riding, Stealth and Charisma are not tied to worship.",
        windbow: "Converts attacks to Lightning and sets aside 80% of the pre-protection damage for the conversion branch. Target resistance still matters. The bow’s effects do not require worship of Lulwy.",
        cloak_mani: "Despite its name, Ring of Void goes in the back slot. Its Gun bonus, Sound Resistance, neck-hunt immunity, God Bane and Hardware Upgrade are faction effects tied to Mani worship. Levitation and Elemental Damage Reduction are not tied to worship.",
        gun_mani: "Converts attacks to Impact and sets aside 50% of the pre-protection damage for the conversion branch. It also has Scatter and a chance to trigger Silence; 40 is the spell’s rating, not its trigger percentage. The gun’s effects do not require worship of Mani.",
        kogitsunemaru: "Forbid Violence sets player-origin HP damage to zero while the effect is active; Favor of Trickery still lets elemental status effects be attempted. Recursive Curse remains an item effect even without Kizuami worship.",
        sword_muramasa2: "Levitation, the Nether damage effect and mana absorption are faction effects tied to Horome worship. Enhance Spell, resistances, Human Bane and critical bonus are not tied to worship.",
        warmonger: "Fear immunity and the five Bane effects are tied to Yevan worship. Neck Hunt, Cut damage, Cut Resistance and Flurry remain ordinary item effects.",
      }[artifact.id];
      if (changes) gift.append(el("h4", "What it changes"), el("p", changes));
      gift.append(
        traitList("Faction effects · matching worship required", artifact.traits.filter(effect => effect.faction)),
        traitList("Other item effects · source values", artifact.traits.filter(effect => !effect.faction)),
        traitList("Material effects · source values", artifact.materialTraits),
        el("p", "These are item and material values, not the character’s final equipped stats. Ratings beside triggered spells are not percentages.", {class:"small"}));
    }
    gift.append(sources(artifact.evidence));
    return gift;
  }
  function draw() {
    state.piety = points[Number(slider.value)] ?? 0;
    const result = faithAt(worship, state);
    label.value = `Piety ${state.piety} / ${cap}`;
    slider.setAttribute("aria-valuetext", `${state.piety} piety, preview cap ${cap}`);
    const groups = groupedBonuses(worship, result);
    function numeric(title, values) {
      const group = el("section");
      const list = el("dl", null, {class:"craft-facts"});
      for (const stat of values) {
        const name = el("dt", null, {class:"god-stat"});
        if (attributeIcons.has(stat.alias)) name.append(sprite(`ele_${stat.alias}`));
        name.append(stat.group === "skill" ? skillLabel(stat.alias, stat.name) : attributeLabel(stat.alias, stat.name));
        list.append(name, el("dd", `+${stat.value}`));
      }
      group.append(el("h3", title), list);
      return group;
    }
    const other = numeric("Other modifiers", groups.otherStats);
    for (const item of groups.other) other.append(el("p", item.name, {class:"god-perk"}), el("p", item.text));
    bonusRows.replaceChildren(numeric("Attribute modifiers", groups.attribute), numeric("Skill modifiers", groups.skill), other);
    milestones.textContent = worship.voidFaith && !state.twilight ? "Eyth’s bonuses require Sacred Twilight." :
      worship.petAt != null ? "Piety thresholds do not indicate whether rewards have been claimed." : "There are no standard prayer rewards in this profile.";
    root.querySelectorAll(".god-jump").forEach(jump => {
      const isPet = jump.dataset.reward === "apostle";
      const reached = isPet ? result.petEligible : result.artifactReady;
      jump.dataset.reached = String(reached);
      jump.querySelector(".reward-check").hidden = !reached;
      jump.querySelector(".reward-gate").textContent = `${isPet ? worship.petAt : worship.artifactAt} piety${reached ? " · Threshold reached" : ""}`;
    });
  }
  function seek(piety) {
    const i = points.findIndex(p => p > piety);
    slider.value = String(i < 0 ? points.length - 1 : Math.max(0, i - 1));
    draw();
  }
  function refresh() {
    points = breakpoints(worship, cap, state);
    slider.max = String(points.length - 1);
    slider.disabled = points.length < 2;
    checkpoints.replaceChildren(...[...new Set([0, worship.petAt, worship.artifactAt, cap])].filter(p => p != null && p <= cap).map(p => {
      const button = el("button", String(p), {type:"button", "aria-label":`Jump to piety ${p}`});
      button.addEventListener("click", () => seek(p));
      return button;
    }));
    seek(state.piety);
  }
  slider.addEventListener("input", draw);
  const options = el("div", null, {class:"cook-settings"});
  for (const [key, title, initial, max] of [["cap","Effective Faith skill (sets piety cap)",30,MAX_PREVIEW_PIETY],["days","In-game days with this god",0,1000000],["devout","Devout rank",0,5],["twilight","Sacred Twilight rank",0,5]]) {
    const wrap = el("div");
    const field = el("input", null, {id:`god-${key}`,type:"number",min:key === "cap" ? "1" : "0",max,step:"1",value:initial,required:""});
    wrap.append(el("label", title, {for:field.id}), field);
    field.addEventListener("input", () => {
      if (!field.validity.valid) return;
      if (key === "cap") cap = field.valueAsNumber; else state[key] = field.valueAsNumber;
      refresh();
    });
    options.append(wrap);
  }
  const jumpCards = el("div", null, {class:"god-jumps"});
  const destinations = [
    ["apostle", worship.pet, "god-apostle"],
    ...(worship.artifacts ?? []).map((reward, index) => ["artifact", reward, index === 0 ? "god-artifact" : `god-artifact-${reward.id}`]),
  ];
  for (const [kind, reward, destination] of destinations.filter(([,reward])=>reward)) {
    const card = el("button", null, {type:"button", class:"god-jump", "data-reward":kind});
    const info = el("span");
    info.append(el("span", kind === "apostle" ? "Apostle" : "Artifact", {class:"eyebrow"}),
      el("strong", reward.name), el("span", "", {class:"reward-gate small"}));
    card.append(sprite(reward.id), info, el("span", "✓", {class:"reward-check", "aria-hidden":"true", hidden:""}));
    card.addEventListener("click", () => {
      const section = root.querySelector(`#${destination}`);
      section.focus({preventScroll:true});
      section.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    });
    jumpCards.append(card);
  }
  if (worship.pet && worship.artifacts?.length) rewards.append(rewardContent());
  const rail = el("div", null, {class:"piety-rail"});
  rail.append(el("span", "0"), slider, el("span", "Max"));
  const layout = el("div", null, {class:"piety-layout"});
  stats.append(label, bonusRows, milestones, checkpoints, jumpCards);
  layout.append(rail, stats);
  root.append(el("h2", "Worship and piety"), el("p", "Move the slider through this god’s stat changes and reward thresholds. Assumes active worship without excommunication.", {class:"muted"}), el("p", "The default assumes 0 in-game days with this god. Enter your effective Faith and worship history to compare bonuses.", {class:"small"}),
    options, layout, rewards,
    el("p", "Code-derived: Chara.GetPietyValue / RefreshFaithElement, TraitAltar, Religion.GetGiftRank, and ActPray. Not verified in a live save.", {class:"small"}));
  root.querySelectorAll(".god-jump").forEach(jump => {
    const gate = jump.dataset.reward === "apostle" ? worship.petAt : worship.artifactAt;
    jump.querySelector(".reward-gate").textContent = `${gate} piety`;
  });
  refresh();
  return root;
}

function renderWorshipGuide() {
  const page = el("article", null, {class:"crafting"});
  page.append(link("← Browse gods", databaseLink("", "god"), {class:"back"}), el("h1", "Worship mechanics"));
  for (const [title, body] of [
    ["Faith vs. piety", "Piety is your standing with your current god. Raise it by offering items your god likes at their altar. Your Faith skill usually sets the limit. The bonuses you get depend on your god, how long you’ve worshipped them and which feats you have."],
    ["Prayer and gifts", "Use Pray yourself at 15 piety to recruit your god’s apostle, then again at 30 to claim the artifact. Some gods give you two artifacts at once. Automatic prayers won’t collect rewards. Eyth, Yakasha and Elin don’t offer these rewards."],
    ["Switching gods", "Worship at another god’s altar to switch. If you leave Opatos, Kumiromi or Ehekatl, you normally lose your piety and your old god may punish you. You keep your Faith skill. Other gods can have different rules."],
    ["Converting an altar", "You can claim an altar for your god without switching religions. Make an offering your god likes at an unclaimed altar. If the altar belongs to another god, a more valuable offering improves your chances. You risk punishment if you fail. Some altars can’t be converted."],
  ]) page.append(el("h2", title), el("p", body));
  page.append(evidence({url:"https://ylvapedia.wiki/wiki/Elin:Gods"}, "Further reading: Ylvapedia worship reference"));
  main.replaceChildren(page);
}

function appendApostleDetails(container, action) {
  if (action.ward) {
    const {turns,str,dex}=action.ward;
    container.append(el("p", `Recruit baseline: ${turns} turns${str?`, with +${str} Strength and +${dex} Dexterity`:""} on a fresh successful cast.`));
  }
  if (action.speed) {
    const {modifier,turns}=action.speed;
    container.append(el("p", `Recruit baseline: ${modifier>0?"+":"−"}${Math.abs(modifier)} Speed for ${turns} turns if the condition takes effect.`));
  }
  if (action.projectiles > 1) container.append(el("p", `Rapid Cast fires up to ${action.projectiles} projectiles on one successful cast without paying the MP cost twice. The second shot is skipped if the target is no longer alive in the zone.`));
  if (action.party) {
    const unit = action.spell ? "MP" : "stamina";
    const [one, two, three] = [1, 2, 3].map(n => Math.trunc(action.baseNpcCost * (50 + n * 50) / 100));
    container.append(el("p", `Party cast: ${one} ${unit} for one target, ${two} ${unit} for two, ${three} ${unit} for three, before other cost modifiers.`));
  }
}

function renderAbilityReference(route) {
  const entry = getEntry(data, route.get("god"));
  const pet = entry?.worship?.pet;
  const raw = pet?.abilities.find(action => action.alias === route.get("action"));
  const page = el("article", null, {class:"crafting"});
  page.append(link("← Back to god profile", databaseLink(entry?.id, "god"), {class:"back"}));
  if (!raw) page.append(el("h1", "Ability not found"));
  else {
    const action = apostleAction(pet, raw);
    page.append(el("h1", action.name), el("p", `${action.type} · ${action.cost} for ${pet.name}`), el("p", action.effectText));
    if (action.castChance !== null) page.append(el("p", `Base cast success: ${action.castChance}% when used by an unmounted apostle under normal conditions.`));
    if (action.healing) page.append(el("p", `Recruit baseline: ${action.duration} turns, ${action.healing} HP healed each turn before healing modifiers.`));
    appendApostleDetails(page, action);
    if (action.evidence) page.append(evidence(action.evidence, "Pinned action row"));
    const ai=el("p",`AI use setting: ${action.aiUse} `);
    ai.append(infoTip("What the AI use setting means",aiUseExplanation(action.aiUse)));
    page.append(ai);
    const dbId=`${action.spell?"spell":"ability"}:${action.alias}`;
    if (getEntry(data,dbId)?.action?.preview) page.append(link(`Compare a player cast →`, databaseLink(dbId,action.spell?"spell":"ability")));
    else page.append(el("p", "This reference covers the apostle’s baseline, not a player cast.", {class:"small"}));
  }
  main.replaceChildren(page);
}

const guideRoute = id => `#${new URLSearchParams({view:"guides", guide:id})}`;
let closeHeaderPanels = () => {};

function initHeader() {
  const field = document.querySelector("#quick-search");
  const category = document.querySelector("#quick-category");
  const panel = document.querySelector("#quick-panel");
  const list = document.querySelector("#quick-results");
  const status = document.querySelector("#quick-status");
  const menus = [...document.querySelectorAll(".nav-drop")];
  let active = -1;
  for (const [key,label] of Object.entries(databaseCategories)) {
    if (key !== "all") category.append(el("option", label, {value:key}));
  }
  for (const guide of listGuides()) document.querySelector("#guide-menu").append(link(guide.title, guideRoute(guide.id)));
  document.querySelector("#guide-menu").append(link("Worship mechanics", "#view=worship"));
  field.disabled = category.disabled = false;
  function select(index) {
    active = index;
    for (const [i,row] of [...list.children].entries()) row.setAttribute("aria-selected", String(i === index));
    const row = list.children[index];
    if (row) {
      field.setAttribute("aria-activedescendant", row.id);
      if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop;
      if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight;
    } else field.removeAttribute("aria-activedescendant");
  }
  function close() {
    panel.hidden = true;
    field.setAttribute("aria-expanded", "false");
    select(-1);
  }
  closeHeaderPanels = () => { close(); menus.forEach(menu => menu.open = false); };
  function refresh() {
    const q = field.value.trim();
    const kind = category.value;
    if (!q && kind === "all") { close(); return; }
    menus.forEach(menu => menu.open = false);
    const matches = rankedEntries(data, q, kind);
    const options = q ? matches.slice(0, 10).map(entry => [entry.name, databaseCategories[entry.kind], databaseLink(entry.id, kind, q)])
      : [[`Browse all ${databaseCategories[kind]}`, "", databaseLink("", kind)]];
    list.replaceChildren(...options.map(([title, group, href], i) => {
      const a = link(title, href, {id:`quick-option-${i}`, role:"option", tabindex:"-1", "aria-selected":"false"});
      if (group) a.append(el("span", group, {class:"small"}));
      return a;
    }));
    status.textContent = !q ? "" : matches.length ? (matches.length > 10 ? `Showing 10 of ${matches.length}. Press Enter for all results.` : "") : "No matching pages.";
    status.hidden = !status.textContent;
    panel.scrollTop = 0;
    panel.hidden = false;
    field.setAttribute("aria-expanded", "true");
    select(-1);
  }
  field.addEventListener("focus", refresh);
  field.addEventListener("input", refresh);
  category.addEventListener("change", refresh);
  field.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) { event.preventDefault(); close(); }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (panel.hidden) refresh();
      if (list.children.length && !panel.hidden) select(event.key === "ArrowDown"
        ? (active + 1) % list.children.length : (active <= 0 ? list.children.length - 1 : active - 1));
    }
  });
  field.form.addEventListener("submit", event => {
    event.preventDefault();
    const href = list.children[active]?.getAttribute("href") ?? databaseLink("", category.value, field.value.trim());
    close();
    location.hash = href;
  });
  list.addEventListener("mousedown", event => event.preventDefault());
  list.addEventListener("click", close);
  field.form.addEventListener("focusout", event => { if (!field.form.contains(event.relatedTarget)) close(); });
  for (const menu of menus) {
    menu.querySelector("summary").addEventListener("click", () => {
      close();
      menus.filter(other => other !== menu).forEach(other => other.open = false);
    });
    menu.addEventListener("click", event => { if (event.target.closest("a")) menu.open = false; });
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
    });
  }
  document.addEventListener("pointerdown", event => {
    if (!field.form.contains(event.target)) close();
    menus.filter(menu => !menu.contains(event.target)).forEach(menu => menu.open = false);
  });
  const header = document.querySelector(".top");
  new ResizeObserver(() => document.documentElement.style.setProperty("--mast-height", `${header.offsetHeight}px`)).observe(header);
}

const directoryPaths = {
  process:"M3 7h17l-4-4m5 14H4l4 4M3 7v5m18 5v-5",
  character:"M3 20v-3a5 5 0 0 1 10 0v3zM8 10a3 3 0 1 0 0-6 3 3 0 1 0 0 6zm7-5a3 3 0 0 1 0 6m1 2q5 0 5 7h-5", race:"M3 4q16 0 16 11a6 6 0 0 1-12 0zM8 10l6 7", job:"M3 8h18v12H3zM8 8V4h8v4M3 13h18m-9-2v4",
  status:"M2 12h5l3-8 4 16 3-8h5",effect:"M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z",object:"M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 18l10 5 10-5",
  furniture:"M5 11V5h14v6M3 10v8h18v-8h-4v4H7v-4zM6 18v3m12-3v3", building:"M3 21V10l9-7 9 7v11H3zm6 0v-8h6v8",
  tool:"M4 20l10-10m-3-5 4-3 7 7-3 4zM3 19l2 2", station:"M2 8h20v4H2zM5 12v9m14-9v9M5 17h14M7 8V4h10v4",
  food:"M3 12h18c-1 6-4 8-9 8s-8-2-9-8zM7 8c3-2-2-3 1-5m4 5c3-2-2-3 1-5m4 5c3-2-2-3 1-5", fish:"M3 12q7-11 14-2l5-3v10l-5-3q-7 9-14-2zM8 11v1",
  book:"M5 20V5q0-2 2-2h12v15H7q-4 0-2 3h14M9 7h6", seed:"M12 21V9m0 4Q1 13 3 4q9-1 9 9zm0 3q0-9 9-9 1 9-9 9z",
  item:"M4 8h16l1 13H3zM8 8V6a4 4 0 0 1 8 0v2",
  attribute:"M3 19h18M5 19v-5h3v5m3 0V9h3v10m3 0V5h3v14", skill:"M4 20l5-5m2-2 7-7m-6-2 3 3m1-4 5 5m-8 9 4 4M3 5l2-2 6 6-2 2z",
  spell:"M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4zM19 3v4m-2-2h4", ability:"M13 2 4 14h7l-1 8 10-12h-7z",
  gear:"M3 21l4-4m-2-2 4 4m-3-3L17 5l4-2-2 4L8 18M2 7l5-5 4 4-5 5zM8 9l2 2m4 4 6 6 1-1-6-6", creature:"M8 13c-2 2-4 5-1 7 2 1 4-1 5-1s3 2 5 1c3-2 1-5-1-7-2-2-6-2-8 0zM5 10c-2 0-3-4-1-5s4 4 1 5zm5-2C8 8 7 3 9 3s3 5 1 5zm4 0c-2 0-1-5 1-5s1 5-1 5zm5 2c-3-1-1-6 1-5s1 5-1 5z",
  npc:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 8a8 6 0 0 1 16 0z", location:"M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16",
  god:"M19 15A8 8 0 0 1 9 5a8 8 0 1 0 10 10ZM17 3v6m-3-3h6", plant:"M12 21v-8M12 14C4 14 3 9 3 5c5 0 9 3 9 9zm0 2c0-6 4-9 9-9 0 5-3 9-9 9z",
  material:"M3 9l4-5h10l4 5-9 12zM3 9h18M7 4l2 5 3 12 3-12 2-5", resource:"M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4m-8 4v10M8 5l8 4",
  tools:"M4 20l10-10m-3-5 4-3 7 7-3 4zM3 19l2 2", guides:"M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3zM12 6v15", all:"M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
};
function directoryIcon(kind) {
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg"), path=document.createElementNS(ns,"path");
  for(const [k,v] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.45",
    "stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",focusable:"false"})) svg.setAttribute(k,v);
  path.setAttribute("d",directoryPaths[kind]??directoryPaths.all);
  svg.append(path);
  const badge=el("span",null,{class:"directory-icon"});badge.append(svg);return badge;
}

function renderHome() {
  const page = el("section", null, {class:"home-directory"});
  const title = el("div", null, {class:"directory-title"});
  const intro=el("div");
  intro.append(el("p", "Unofficial reference", {class:"eyebrow"}), el("h1", "Elin Field Guide"),
    el("p", "Look up a mechanic, find a resource, or plan your next craft."));
  const shortcuts=el("nav",null,{class:"directory-shortcuts","aria-label":"Quick links"});
  shortcuts.append(link("Browse database →",databaseLink(),{class:"directory-primary"}),link("Farm Picker →","#view=farm"),link("Cooking Atlas →",recipeLink("recipe:734")));
  title.append(intro,shortcuts);
  const grid = el("div", null, {class:"directory-grid directory-topics"});
  for (const [kind,label] of Object.entries(databaseCategories)) {
    if (kind === "all") continue;
    const entries = findEntries(data, "", kind);
    if (!entries.length) continue;
    const card = el("section", null, {class:"directory-group"});
    const heading = el("h3",null,{id:`directory-${kind}`});
    const headerLink=link("",databaseLink("",kind),{class:"directory-category"});
    const text=el("span",null,{class:"directory-label"});
    text.append(el("strong",label),el("small",`${entries.length} entries`,{class:"directory-count"}));
    headerLink.append(directoryIcon(kind),text,el("span","→",{class:"directory-arrow","aria-hidden":"true"}));
    heading.append(headerLink);
    const counts=new Map();
    for (const entry of entries) {
      const group=subgroup(entry);
      if(group!=="General") counts.set(group,(counts.get(group)??0)+1);
    }
    const groups=[...counts].sort(([a],[b])=>a.localeCompare(b,"en"));
    const scroll=groups.length>4;
    const links=el("ul",null,{class:"directory-list",...(scroll?{tabindex:"0","aria-label":`${label} subcategories`}:{})});
    if (scroll) links.addEventListener("keydown",event=>{
      if(event.target!==links || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const offsets={ArrowDown:40,ArrowUp:-40,PageDown:links.clientHeight,PageUp:-links.clientHeight,Home:-links.scrollHeight,End:links.scrollHeight};
      if(!Object.hasOwn(offsets,event.key)) return;
      event.preventDefault();
      links.scrollTop+=offsets[event.key];
    });
    for (const [name,href,count] of groups.length>1 ? groups.map(([name,count])=>[name,databaseLink("",kind,"",name),count])
      : entries.slice(0,4).map(entry=>[entry.name,databaseLink(entry.id,kind),null])) {
      const row=link(name,href);
      if(count!==null) row.append(el("span",String(count),{class:"directory-row-count"}));
      const item=el("li");item.append(row);links.append(item);
    }
    card.append(heading,links);
    grid.append(card);
  }
  const extras = el("div", null, {class:"directory-grid directory-extras"});
  for (const [kind,label,items] of [["tools","Tools", [["Cooking calculator", recipeLink("recipe:734")], ["Crafting assistant", "#view=crafting"], ["Farm picker", "#view=farm"], ["DNA evaluator","#view=genes"]]],
    ["guides","Guides", [...listGuides().map(guide => [guide.title, guideRoute(guide.id)]), ["Worship mechanics", "#view=worship"]]]]) {
    const section = el("section", null, {class:"directory-group"});
    const links = el("ul");
    for (const [text,href] of items) { const item = el("li"); item.append(link(text,href)); links.append(item); }
    const heading=el("h2",null,{class:"directory-extra-title"});heading.append(directoryIcon(kind),el("span",label));
    links.classList.add("directory-list");
    section.append(heading,links);
    extras.append(section);
  }
  page.append(title, el("h2", "Database topics"), grid, extras);
  main.replaceChildren(page);
}

function calculatorControls() {
  const root = el("div", null, {class:"weapon-inputs"});
  const groups = {};
  for (const [kind,label] of [["numbers","Numeric inputs"],["choices","Dropdown settings"],["toggles","On/off settings"]]) {
    groups[kind] = el("div", null, {class:`calculator-group calculator-${kind}`, role:"group", "aria-label":label, hidden:""});
    root.append(groups[kind]);
  }
  return {root, add(control, kind = "numbers") {
    groups[kind].append(control);
    groups[kind].hidden = false;
  }};
}

function weaponSkillPanel(entry, mode) {
  const panel = el("section", null, {class:"weapon-preview"});
  const parent = getEntry(data, entry.governingAttribute)?.name ?? "Governing attribute";
  const ranged = mode === "ranged", martial = mode === "martial", thrown = mode === "throw";
  const combatName = ranged ? "Marksman" : "Tactics";
  panel.append(el("h2", `${entry.name} calculator`), el("p", `Enter effective values from your character sheet. Skill 0 is a comparison baseline with every other input held fixed. This models ${martial ? "unarmed attacks (no shield or martial weapon)" : thrown ? "player-faction throws" : ranged ? "ordinary shots with no range enchantment" : "ordinary melee weapon attacks"}.`));
  const {root:controls, add:place} = calculatorControls();
  const fields = {};
  function input(key, label, value, min=0) {
    const id = `weapon-${key}`;
    const field = el("input", null, {type:"number", min, max:MAX_INPUT, step:1, id, value});
    const wrap = el("div");
    wrap.append(el("label",label,{for:id}),field);
    place(wrap);
    fields[key] = field;
  }
  input("skill", `Effective ${entry.name} skill`, 50);
  input("governing", thrown ? "Strength" : parent, 30);
  input("dexterity", "Dexterity", 20);
  input("combat", combatName, 0);
  input("flatHit", "Flat Hit modifier (total)", 0, -MAX_INPUT);
  input("targetEvasion", "Target evasion score (not a %)", 50, -MAX_INPUT);
  if (ranged) { input("distance", "Distance to target (tiles)",1); input("bestDistance", "Weapon's best distance (tiles)",1); }
  let style, purpose;
  if (!ranged && !thrown) {
    style = el("input", null, {type:"checkbox", id:"weapon-style"});
    const row = el("label", "Use Two Hand attack style", {for:"weapon-style", class:"weapon-check"});
    row.prepend(style); place(row, "toggles");
    input("twoHand", "Two Handed skill",0);
    fields.twoHand.disabled = true;
  }
  if (thrown) {
    input("weight","Item weight (1s = 1,000 game units)",1000);
    input("hardness","Material hardness",40);
    purpose = el("input",null,{type:"checkbox",id:"weapon-purpose"});
    const row = el("label","Item is a designated throwing weapon",{for:"weapon-purpose",class:"weapon-check"});
    row.prepend(purpose); place(row, "toggles");
  }
  const results = el("div", null, {class:"weapon-results", "aria-live":"polite"});
  const pct = new Intl.NumberFormat("en", {style:"percent", minimumFractionDigits:2, maximumFractionDigits:2});
  const signed = n => `${n >= 0 ? "+" : ""}${n.toFixed(2)}`;
  function update() {
    if (style) fields.twoHand.disabled = !style.checked;
    const values = {};
    for (const [k,v] of Object.entries(fields)) {
      if (v.disabled) continue;
      if (!v.value || !v.validity.valid) {
        results.replaceChildren(el("p", "Enter a whole number within range in each active field."));
        return;
      }
      values[k] = v.valueAsNumber;
    }
    const {current,baseline} = weaponPreview(mode,{...values,purposeBuilt:purpose?.checked});
    const table = el("table",null,{class:"db-table", "aria-label":"Weapon skill comparison"});
    const head = el("thead");
    const heading = el("tr");
    for (const label of ["Result", "At skill 0", `At skill ${values.skill}`]) heading.append(el("th",label,{scope:"col"}));
    head.append(heading); table.append(head);
    const body = el("tbody");
    const rows = [["Damage multiplier", `×${baseline.damageMultiplier.toFixed(2)}`, `×${current.damageMultiplier.toFixed(2)}`],
      ["Hit score", baseline.hitScore, current.hitScore], ["Hit chance vs. target",pct.format(baseline.chance),pct.format(current.chance)]];
    if (current.dice) {
      const diceLabel = d => `${d.count}d${d.sides}${d.bonus >= 0 ? "+" : ""}${d.bonus}`;
      rows.unshift(["Damage dice",diceLabel(baseline.dice),diceLabel(current.dice)]);
    }
    for (const [label,a,b] of rows) {
      const row = el("tr"); row.append(el("th",label,{scope:"row"}),el("td",String(a)),el("td",String(b))); body.append(row);
    }
    table.append(body);
    const delta = current.damageMultiplier / baseline.damageMultiplier - 1;
    results.replaceChildren(table, el("p", `From the skill alone: ${thrown ? "the damage dice change instead of the multiplier" : `${pct.format(delta)} more damage from the same roll (${signed(current.damageMultiplier-baseline.damageMultiplier)} to the multiplier)`}; ${signed((current.chance-baseline.chance)*100)} percentage points to hit chance.`));
  }
  controls.addEventListener("input", update);
  const formulas = el("details",null,{class:"weapon-formulas"});
  const formula = (label, text) => {const line=el("p",`${label}: `);line.append(el("code",text));formulas.append(line);};
  formulas.append(el("summary","Formulas in this preview"), el("p", `S = effective ${entry.name} skill; A = ${thrown ? "Strength" : parent}; D = Dexterity; C = ${combatName}. Round down at each ⌊ ⌋.`));
  formula("Damage multiplier before style and distance", thrown ? "1 + C / 500" : martial ? "0.60 + (⌊A/2⌋ + ⌊S/2⌋ + ⌊C/2⌋) / 50" : "0.60 + (A + ⌊S/2⌋ + C) / 50");
  formula("Base hit score", thrown ? "75 + curve(⌊D/4⌋ + ⌊A/2⌋ + S)" : martial ? "50 + curve(⌊D/3⌋ + ⌊A/3⌋ + S)" : "50 + curve(⌊D/4⌋ + ⌊A/3⌋ + S)");
  if (martial) {
    formula("Unarmed dice count", "2 + min(⌊S/10⌋, 4)");
    formula("Unarmed dice sides", "5 + ⌊√⌊S/3⌋⌋");
    formula("Skill and Strength bonus", "⌊√(⌊A/5⌋ + ⌊S/4⌋)⌋");
  }
  if (thrown) {
    formula("Throw power", "⌊clamp(3 × √weight + 25 + throwing bonus, 10, 400 + 50 × √A)⌋");
    formula("Thrown dice sides", "max(1, ⌊⌊⌊(A + S) × power / 100⌋ × hardness / 100⌋ / 2⌋)");
    formulas.append(el("p", "Throws roll two dice with +3 before gear. Designated throwing weapons add 75 to throw power and raise the minimum hardness from 20 to 40; hardness is capped at 200."));
  }
  if (!ranged && !thrown) formulas.append(el("p","Two Hand style multiplies the damage multiplier by 1.5, then adds 0.1 × √(Two Handed skill). It adds 25 + ⌊√(2 × Two Handed skill)⌋ to hit score."));
  if (ranged) formulas.append(el("p","The distance modifier is max(115 − 10 × |distance − best distance|, 80)%. It scales damage and hit score after flat Hit is added."));
  formulas.append(el("p", "The accuracy curve starts at 50. For up to 10 steps, increase the threshold by 25 each step and keep 75% of the excess (rounded down), stopping when the score is at or below the threshold."),
    el("p", "The target’s evasion score is curve(⌊Perception/3⌋ + Evasion) + DV + 25, using thresholds 50, 60, 70… rather than 50, 75, 100…. The preview takes that combined score as an input."),
    el("p", `After a 5% auto-hit check and then a separate 5% auto-miss check, the attacker rolls from 0 to Hit score − 1 and the defender from 0 to ⌊${ranged ? "1.50" : "1.25"} × target evasion⌋ − 1. The attacker wins ties. A nonpositive hit score loses this contest; otherwise, nonpositive defense gives an automatic win in the contest.`),
    el("p", "Overall chance = 5% + 95% × 95% × chance of winning the contested roll. For damage dice, multiply the rolled total by the damage multiplier before later combat modifiers."),
    el("p", "This is a baseline combat scenario, not a prediction against every enemy. It excludes critical damage, protection and resistances, special feats (including Long Sword bonuses), forced attacks, dual wielding, status effects, and special weapons. Flat Hit includes normal gear and ammo as applicable. Damage is before target mitigation.", {class:"small"}),
    el("p", "Source: Stable EA 23.362 Patch 1 · AttackProcess.Prepare / GetRawDamage / CalcHit; EClass.curve.", {class:"small"}));
  panel.append(controls,results,formulas);
  update();
  return panel;
}

const resourceFields = {
  str:["Strength",20], end:["Endurance",20], wil:["Will",20], mag:["Magic",20], ler:["Learning",20], level:["Character level",25,1],
  life:["Life",100], mana:["Mana",100], vigor:["Vigor",100], antiMagic:["Anti Magic",0],
  weightlifting:["Weightlifting",0], skills:["Total trained skill levels (base)",0], cha:["Charisma",20],
  carryFeat:["Use the 5× carrying feat modifier",false], summonBonus:["Other summon limit bonus",0],
};
const resourceOutputs = {
  hp:["Maximum HP",["level","str","end","wil","life"], "Base HP = ⌊(2 × Endurance + Strength + ⌊Will/2⌋) × min(level, 25)/25⌋ + Endurance + 10. Maximum HP = ⌊Base HP × Life/100⌋, clamped to 1–1,000,000,000."],
  mp:["Maximum MP",["level","mag","wil","ler","mana","antiMagic"], "Base MP = ⌊(2 × Magic + Will + ⌊Learning/2⌋) × min(level, 25)/25⌋ + Magic + 10. Maximum MP = ⌊Base MP × (Mana − Anti Magic)/100⌋, clamped to 1–100,000,000."],
  stamina:["Maximum stamina",["end","skills","vigor"], "Base stamina = 15 + max(10, curve(Endurance + total trained base skill levels)). Start the curve at 30, raise its threshold by 10 each step, and keep 60% of the excess, truncated, for up to 10 steps. Multiply the result by Vigor/100 and truncate."],
  carry:["Carrying capacity",["str","end","weightlifting","carryFeat"], "Capacity in s = (0.50 × Strength + 0.25 × Endurance + 2 × Weightlifting) × feat multiplier + 45. The feat multiplier is 1 normally or 5 with the feat. The game clamps in its internal weight units."],
  summons:["Summon limit",["cha","summonBonus"], "Summon limit = max(1, ⌊√Charisma⌋) + other summon limit bonuses for the player."],
};
const attributeExamples = {STR:["hp","carry"],END:["hp","stamina","carry"],WIL:["hp","mp"],MAG:["mp"],LER:["mp"],life:["hp"],mana:["mp"],vigor:["stamina"],antiMagic:["mp"],CHA:["summons"],weightlifting:["carry"]};

function mechanicsPanel(title, intro, fields, calculate, formulaLines) {
  const panel = el("section",null,{class:"weapon-preview"});
  const {root:controls, add:place} = calculatorControls();
  const output = el("div",null,{class:"mechanics-results","aria-live":"polite"});
  const details = el("details",null,{class:"weapon-formulas"});
  details.append(el("summary","Formulas in this preview"),...formulaLines.map(line=>el("p",line)));
  const inputs = Object.entries(fields).map(([key,[label,value,min=0,max=10000]])=>{
    const id = `mechanic-${title.toLowerCase().replace(/[^a-z0-9]+/g,"-")}-${key}`;
    const labelEl = el("label",label,{for:id});
    let input;
    if (Array.isArray(value)) {
      input = el("select",null,{id});
      for (const [v,text] of value) input.append(el("option",text,{value:v}));
    } else if (typeof value === "boolean") {
      input = el("input",null,{type:"checkbox",id});
      input.checked = value;
      labelEl.prepend(input);
      labelEl.className="weapon-check";
      place(labelEl, "toggles");
      return [key,input];
    } else input = el("input",null,{type:"number",id,value,min,max,step:1,required:""});
    const row = el("div");
    row.append(labelEl,input); place(row, Array.isArray(value) ? "choices" : "numbers");
    return [key,input];
  });
  function update() {
    if (inputs.some(([,input])=>!input.validity.valid)) {
      output.replaceChildren(el("p","Enter whole numbers within the stated ranges.")); return;
    }
    const values=Object.fromEntries(inputs.map(([key,input])=>[key,input.type==="checkbox"?input.checked:input.type==="number"?input.valueAsNumber:input.value]));
    output.replaceChildren(...calculate(values));
  }
  controls.addEventListener("input",update);
  panel.append(el("h2",title),el("p",intro),controls,output,details);
  update();
  return panel;
}
const percent = value => {
  const n = value * 100;
  if (n > 0 && n < 0.01) return `${n.toPrecision(3)}%`;
  if (n < 100 && n >= 99.995) return ">99.99%";
  return `${n.toFixed(2)}%`;
};
function resultFacts(rows) {
  const dl=el("dl",null,{class:"craft-facts"});
  for(const [label,value] of rows) {
    const detail=el("dd");
    detail.append(value instanceof Node ? value : String(value));
    const term=el("dt");term.append(label);dl.append(term,detail);
  }
  return dl;
}

function craftOddsView(recipe,bonus) {
  const odds=enhancementOdds(recipe,bonus);
  if (!odds) {
    const reason={artifact:"Fixed Artifact rarity overrides the normal craft roll.",
      category:"This item category does not roll furniture prefixes.",
      static:"This recipe skips the quality roll.",
      ordinary:`Reach ${recipe.recipeLevel} effective skill for a positive quality bonus. A normal craft with zero bonus skips the roll.`};
    return el("p",`No roll · ${reason[recipe.enhancementRule]}`);
  }
  const section=el("div",null,{class:"craft-fixture"});
  const table=el("table"), header=el("tr"), body=el("tbody"), head=el("thead");
  for(const label of ["Enhancement","Chance","Exact share"]) header.append(el("th",label,{scope:"col"}));
  head.append(header);
  table.append(el("caption","Furniture roll at creation"),head,body);
  for(const [level,count] of Object.entries(odds.counts)) {
    const row=el("tr");
    const prefix=data.furniturePrefixes?.[Number(level)-1];
    row.append(el("th",level==="0"?"None":`+${level}${prefix?" · "+prefix:""}`,{scope:"row"}),
      el("td",percent(count/odds.denominator)),el("td",`${count}/${odds.denominator}`));
    body.append(row);
  }
  section.append(table,el("p",bonus<0?"Below difficulty by at least 5: a Crude craft can still roll +1.":
    bonus>=60?"At the cap: more skill or familiarity won’t improve this roll.":"A higher bonus improves the possible levels, not the chance of rolling one."));
  return section;
}
function craftQualityPanel(difficulty,recipe) {
  const fields = {skill:["Effective crafting skill",difficulty ?? 20, -100], familiarity:["Known recipe level (familiarity)",1]};
  if (difficulty == null) {
    fields.difficulty = ["Recipe difficulty",20];
    fields.staticLevel = ["Recipe uses static levels",false];
  }
  const intro=recipe?"Enhancement is separate from rarity. Results refer to a newly crafted item before stacking or renaming.":"Compare your effective skill with recipe difficulty. The quality bonus is not an item rarity.";
  return mechanicsPanel("Craft quality calculator",intro,fields,values=>{
      const target=difficulty??values.difficulty, bonus=craftQuality({...values,difficulty:target});
      const results=[resultFacts([["Skill above / below difficulty",values.skill-target],["Craft quality bonus",`${bonus>0?"+":""}${bonus}`]])];
      if(recipe) results.push(craftOddsView(recipe,bonus));
      return results;},
    [...(recipe?.enhancementRule==="ordinary"?["Fresh item with zero initial enhancement. Positive bonuses: 1 in 6 rolls min(8, bonus ÷ 10 + 2) plus a random offset. Choose a width from 1 to 5 uniformly, then an integer from zero to width minus one uniformly. Negative bonuses: 1 in 6 followed by 1 in 3 for +1. Percentages rounded to two decimals. Stable: RecipeCard.Craft, Card.Create, Thing.OnCreate."]:[]),"Static-level recipes return zero. Otherwise, a skill deficit of 1–4 returns zero; a deficit of 5 or more gives −10 × (deficit − 4), regardless of familiarity.","At or above difficulty, start with the skill surplus. Apply up to 10 curve steps at thresholds 10, 30, 50, and so on. If above the threshold, keep 80% of the excess, truncated; otherwise stop. Round the result down to a multiple of 10 and add 10. For positive familiarity, also add 10 × ⌊√(familiarity − 1)⌋.","Recipe data and the station determine which skill to use. The normal non-dish branch starts with Crude rarity when the quality bonus is negative, but exceptions and item generation can change the outcome. Dishes have their own failure check. Stable source: Recipe.GetQualityBonus / IsStaticLV, RecipeSource.GetReqSkill, RecipeCard.Craft."]);
}

function harvestPanel(entry, alias) {
  const mine=alias==="mining", gather=alias==="gathering", chop=alias==="lumberjack";
  const ex=entry.harvestExample;
  const fields={skill:[`Effective ${entry.name}`,mine?29:10,-100],base:["Target’s base harvest requirement",ex?.base??1],hardness:["Target material hardness",ex?.hardness??20]};
  if (mine||gather||chop) fields.objectHp=["Object HP or growth HP (100 for an unscaled target)",ex?.objectHp??100];
  if (!gather) Object.assign(fields,{toolHardness:["Tool material hardness",ex?.toolHardness??20],enhancement:["Tool enhancement",0,-100]});
  if (mine) fields.efficiency=["Tool match (%)",[["100","Pickaxe on ore or stone (100%)"],["50","Pickaxe on organic material or skin (50%)"],["25","Pickaxe on grass, fiber, or wood (25%)"],["20","Minimum material match (20%)"]]];
  if (chop) fields.efficiency=["Axe match by target material",[["100","Wood, fiber, grass, organic, skin, soil or water (100%)"],["50","Bone (50%)"],["25","Ore, crystal, rock or gem (25%)"]]];
  if (!gather) fields.blessing=["Tool blessing",[["0","Normal"],["1","Blessed (+1)"],["-1","Cursed (−1)"],["-2","Doomed (−2)"]]];
  fields.hard=["Target material has the hard tag",ex?.hard??false];
  if (!gather && !chop) fields.specialTile=["Mining a block or digging a floor made of void",false];
  return mechanicsPanel(chop?"Tree felling calculator":`${entry.name} calculator`,chop?"Check whether your axe and effective Lumberjacking can fell a target and how efficiently you’ll work. The defaults use an oak stump and a normal iron axe. For live trees, use the growth stage’s HP as the target HP.":gather?"For gathering by hand, skill makes eligible targets quicker to harvest. Gathering skips the ‘too hard’ check, but the object still has to support a harvest action.":mine?"Check whether a compatible tool and your effective Mining can work the target. The defaults model an Obsidian ore vein and a normal iron pickaxe; the item’s raw hardness is only part of the requirement.":"Check whether your Digging and a compatible tool meet a floor or bridge’s hardness requirement. The preview does not check whether the tile can legally be dug or removed.",fields,
    values=>{const r=harvestCheck({...values,efficiency:Number(values.efficiency??100),blessing:Number(values.blessing??0),gathering:gather,hasTool:!gather});
      return [resultFacts([["Target difficulty",r.required],["Working power",r.power],...(gather?[["Hardness gate","Not applied to Gathering"]]:[["Hardness gate",r.passes?"Passes":"Too hard"],["Minimum effective skill with this tool (nonnegative)",r.minSkill]]),["Work efficiency",`${r.workEfficiency}%`]])];},
    ["Start with target hardness. For a map object, multiply by object or growth HP ÷ 100 and truncate. The hard material tag triples this; void floors and blocks multiply it by 100. Add the target’s base harvest requirement to get difficulty.",gather?"For gathering by hand, working power = truncate(3 × effective Gathering/2). No minimum working power is required by this hardness check.":"Working power = truncate(tool hardness × material match/100) + enhancement + blessing adjustment + truncate(3 × effective skill/2). A strictly negative result becomes 1; zero stays zero. A tool-required target passes when working power meets or exceeds difficulty.","Work efficiency is max(50, truncate((working power + 5) × 100 / truncate((difficulty + 5) × 140/100))). It feeds the progress calculation; it is not a success or yield percentage. Verify tool and target compatibility separately. Stable source: BaseTaskHarvest.SetTarget / IsTooHard / GetToolEfficiency; TaskMine, TaskDig, TaskHarvest."]);
}

function advancedMechanics(entry, branch) {
  const alias=branch ?? entry.id.split(":")[1];
  if (["mining","digging","gathering"].includes(alias)) return harvestPanel(entry,alias);
  if (entry.kind==="skill" && entry.category==="Crafting" && !["cooking","building"].includes(alias)) return craftQualityPanel();
  if (alias==="shield") return mechanicsPanel("Shield style calculator", "Shield style gains physical damage reduction at Shield 5 and can add a bash to eligible melee attacks at Shield 10. The unlock checks exclude linked bonuses; effective Shield and Shield Tyrant then scale the bash.",
    {base:["Shield level without linked bonuses",10],skill:["Effective Shield",30],tyrant:["Shield Tyrant rating",0]},
    v=>{const r=shieldCheck(v);return [resultFacts([["Physical damage taken at the Shield step",`${r.physical}%`],["Bash chance on an eligible attack",percent(r.bash)],["Bash damage as a share of the attack reference damage",r.bash?`${r.ratio}%`:"Not unlocked"],["Bash penetration",r.bash?`${r.penetration}%`:"Not unlocked"]])];},
    ["At unlinked Shield 5, multiply eligible physical damage by 90% and truncate. At unlinked Shield 10, bash when a roll from 0 to 99 is strictly below clamp(√effective Shield − 2, 8, 15) + min(√Shield Tyrant, 25). The preview counts the winning integers.","Bash damage starts at the attack reference damage × [min(50 + effective Shield + Shield Tyrant, 200) + truncate(min(√Shield Tyrant, 100))]%. Penetration is truncate(√Shield Tyrant), plus 20 if Tyrant is nonzero, capped at 100%. The target’s protection still applies to the portion not bypassed. Stable source: Card.DamageHP and AttackProcess.Perform."]);
  if (alias==="strategy") return mechanicsPanel("Auto-combat damage calculator", "Strategy reduces damage taken by your party while the player is using auto-combat. Auto-combat already reduces damage even with no Strategy.",
    {skill:["Player’s effective Strategy",50,-1000],damage:["Incoming damage at this step",110]},
    v=>[resultFacts([["Damage at Strategy 0",strategyDamage(v.damage,0)],["Damage with your Strategy",strategyDamage(v.damage,v.skill)]])],
    ["During GoalAutoCombat, the party member takes truncate(damage × 100 ÷ clamp(105 + truncate(Strategy/10), 10, 110)) at this step. With nonnegative Strategy the divisor starts at 105 and caps at 110 at skill 50. The result is not total HP lost; earlier and later modifiers still apply. Stable source: Card.DamageHP."]);
  if (alias==="controlmana") return mechanicsPanel("Friendly spell splash calculator", "Control Magic can spare a friend from eligible area spell damage. If the first roll fails, it can still reduce that damage to zero or to a smaller amount.",
    {skill:["Caster’s effective Control Magic",10],damage:["Splash damage before this check",150],playerSkill:["Player’s Control Magic (added for allied casters)",0],ally:["Caster is a non-player faction member or minion",false],precision:["Caster has Magic Precision",false],playerPrecision:["Player has Magic Precision (for allied casters)",false]},
    v=>{const r=spellSplash(v);return [resultFacts([["Chance of no damage from this check",percent(r.skip)],["Maximum remaining damage at this step",r.max]])];},
    ["Combine caster skill with player skill for a non-player faction caster or minion. Double Control Magic if the caster has Magic Precision. For positive control C and damage D, a roll from 0 to D below 10 × C skips the hit. Otherwise roll a replacement from 0 to truncate(100 × D ÷ (101 + 10 × C)) − 1. A nonpositive bound returns zero; zero damage skips the hit.","If still not skipped, Magic Precision on the caster (or on the player for a faction caster or minion) has a separate 80% skip chance. This models the friendly multi-tile area branch, not every spell or later damage mitigation. Stable source: ActEffect.DamageEle."]);
  if (alias==="taming") return [mechanicsPanel("Brushing affinity calculator", "Your Taming and Charisma help you gain affinity while brushing. This models one affinity check while the target is still interested, not the chance to tame it. Taming a new ally also requires an eligible target, sufficient affinity, and your Charisma strictly above its highest recruitment attribute.",
    {skill:["Your effective Taming",20],charisma:["Your Charisma",20],targetCharisma:["Recipient’s Charisma",10],animal:["Recipient counts as an animal",true],human:["Recipient counts as human",false],combat:["Recipient is in combat",false],faction:["Recipient is a faction member",false],minion:["Recipient is a minion",false],love:["Recipient’s affinity is Love or higher",false]},
    v=>{const r=brushingCheck(v);return [resultFacts([["Chance of gaining affinity per check",percent(r.chance)],["Affinity gain on success",`+${r.gain}`],["Affinity change otherwise",r.miss]])];},
    ["For brushing another character, start the recipient multiplier at 100%; add 50 points for a non-animal, 50 for a human and 100 if it is in combat. Roll from 0 to ⌊Charisma/2⌋ + Taming − 1 against a roll from 0 to truncate(recipient Charisma × multiplier/100) − 1. Nonpositive bounds roll zero. Ties fail.","Set D = ⌊your Charisma/2⌋ + Taming − 2 × recipient Charisma. A win gives 5 + clamp(truncate(D/20), 0, 20) affinity. A loss gives −5, plus clamp(truncate(D/10), −30, 0) when directly brushing a non-faction target. The faction/minion Love override instead gives +4 one-third of the time and otherwise 0. This preview is for a direct, single target; it excludes area brushing and hostility checks. Stable source: brushing and finish branches used by AI_TendAnimal; TraitToolBrush.IsTamePossible."]),
    mechanicsPanel("Baby milk stat-transfer calculator", "When an eligible baby drinks milk, the game creates a temporary model of the milk donor to calculate the baby’s gains. Taming raises the level cap for that model; it does not set the baby’s actual level.",
    {skill:["Effective Taming of the baby’s master (or player if none)",20],enhancement:["Milk enhancement (+ level)",5]},
    v=>{const r=milkTraining(v);return [resultFacts([["Level requested by the milk",r.requested],["Donor model’s level cap",r.cap],["Donor model level used",r.level]])];},
    ["Donor model level = clamp(5 + 5 × milk enhancement, 1, 20 + effective Taming). It uses the character referenced by the milk, not the baby’s race or level.","For the donor’s ranked top attributes, multiply the donor’s value by the baby’s potential without temporary modifiers, then divide by 100 for the first rank, 150 for the second, and so on, then halve, truncating each division. The analogous skill calculation skips skills the baby doesn’t currently have at a nonzero value. Positive amounts are added to base values; exact gains depend on the donor and recipient. Stable source: TraitDrinkMilkMother.OnDrink."])];
  if (alias==="lumberjack") return [harvestPanel(entry,alias), mechanicsPanel("Log splitting calculator", "Turning a loose log into planks uses the axe material’s hardness, not your Lumberjacking level. A harder axe reduces the required progress, but doesn’t change how many planks you get.",
    {hardness:["Axe material hardness",entry.harvestExample.toolHardness]},
    ({hardness})=>{const r=splitLog(hardness);return [resultFacts([["Required progress per log",r.progress[0]===r.progress[1]?r.progress[0]:r.progress.join("–")],["Planks per log",r.planks.join("–")],["Stamina spent per completed log",1]])];},
    ["Roll R uniformly from 15 to 34. Required progress = max(2, ⌊100 × R ÷ (100 + 3 × axe material hardness)⌋). This sets the task’s progress requirement, not a measured elapsed time. Skill, axe enhancement and the log’s hardness aren’t inputs.","Each completion consumes one log and gives one or two planks with equal probability, using the log’s material. Splitting requires a lumberjacking tool. Stable source: TaskChopWood.CanProgress / OnCreateProgress."])];
  if (alias==="fishing") return mechanicsPanel("Fishing calculator", "Fishing improves your chance of a bite and can increase your haul. The preview separates a waiting check, the empty roll after reeling in, and stack size when the catch is an ordinary fish.",
    {skill:["Effective Fishing",20],fishLevel:["Fish’s base item level (not the generated level)",5],tier:["Catch quality tier (0–3)",0,0,3],habitat:["Combined Beach, Sea and Under Sea land-feat values",0],spot:["Fishing Spot land-feat value",0],kapul:["Fishing in Kapul",false],firstCatch:["First Catch fever is active",false]},
    values=>{const r=fishingCheck(values);return [resultFacts([["Bite chance per eligible waiting check",percent(r.bite)],["Empty loot roll after reeling in",percent(r.empty)],["Item generation level roll for fish",r.generationRange.join("–")],["Big Catch roll for an ordinary fish",percent(r.big)],["Ordinary stack when Big Catch misses",r.normalStack[0]===r.normalStack[1]?r.normalStack[0]:r.normalStack.join("–")],["Stack on Big Catch",r.bigStack]])];},
    ["From progress 10 onward, while waiting for a bite, roll K uniformly from 0 to effective Fishing. The bite chance for that K is 1 ÷ clamp(10 − ⌊K/5⌋, 2, 10); the preview averages over K. The fight after a bite is separate. Once reeling succeeds, one bait is spent for a player before the empty roll of 1 in (3 + Fishing). First Catch fever skips the empty roll; this does not remove earlier failure checks.","The ordinary fish branch rolls an item generation level from 1 to 2 × Fishing (1 at skill zero). It does not roll a species uniformly from that range. Set S = max(1, ⌊Fishing ÷ (2 × fish base item level + 10)⌋). A Big Catch uses S; otherwise it rolls from 0 to S − 1. Divide the result by (tier + 1), round down, and add 1.","The Big Catch roll is 0–99 inclusive and succeeds on a roll at or below 5 + 20 × combined Beach/Sea/Under Sea values + 25 × Fishing Spot value. Kapul replaces that threshold with 35, so it has 36% rather than 35%. Values refer to applicable settlement effects. This excludes treasure, junk, golden fish substitution and First Catch’s seeded results. Stable source: AI_Fish.ProgressFish and Makefish; Rand.rnd."]);
  if (alias==="farming") return mechanicsPanel("Seed improvement calculator", "Farming helps improve the seeds you reap from an eligible planted crop. Watered growth, fertilizer and Favor of the Harvest can raise the chance. Automatic farming trades lower odds and smaller gains for automation.",
    {skill:["Your effective Farming",20],seedItemLevel:["Parent seed’s item level (not its + enhancement)",1],enhancement:["Parent seed enhancement (+ level)",0],water:["Watered growth ticks recorded for this plant",0],home:["Player-faction land or tent",true],fertilized:["Plant has fertilizer recorded",false],favor:["Favor of the Harvest is active",false],auto:["Automatic farming",false]},
    values=>{const r=seedUpgrade(values);return [resultFacts([["Improvement chance if an eligible seed is produced",percent(r.chance)],["Gain when it improves",r.gain?`+${r.gain[0]} to +${r.gain[1]}`:"No improvement"],["Seed enhancement cap at this Farming level",`+${r.cap}`]])];},
    ["This applies to a produced seed from a crop that can level seeds and has a stored parent seed. User zones ignore the parent; the upgrade also requires player-faction land or a tent. It is not the chance to get a seed from a wild plant or normal produce harvest.","Set D = 10 + 2 × clamp(Farming − parent seed item level, 0, 50) + 2 × watered growth ticks + 20 if fertilized + 25 with Favor of the Harvest. The roll bound is ⌊220/D⌋, or 2 + 2 × that bound for auto-farming. A zero roll improves the seed. Bounds of 0 or 1 always roll zero.","The cap is max(5, Farming). If the cap exceeds the seed’s current enhancement by G, roll 0 to G − 1, subtract 5, and clamp to 1–10 (manual) or 1–3 (auto). Water is counted on growth ticks while watered, not each watering-can use; watered ticks also give twice the ordinary stage progress. Stable source: TraitSeed.MakeSeed / LevelSeed, GrowSystem.Grow / TryPopSeed and Rand.rnd."]);
  if (alias==="stealing") return mechanicsPanel("Pickpocket calculator", "Pickpocket and Strength let you steal heavier stacks. Pickpocket and Dexterity also make you harder to notice. This preview checks weight and shows the odds for one eligible witness on one progress check, not the entire attempt.",
    {skill:["Your effective Pickpocket",10],str:["Your Strength",20],dex:["Your Dexterity",20],per:["Witness’s Perception",20],weight:["Total stack and contents weight (1s = 1,000 units)",5000,0,10000000],
      gear:["Target item",[["ordinary","Ordinary item (not equipped, ranged, or thrown)"],["gear","Equipped, ranged, or thrown: below Legendary"],["legendary","Equipped, ranged, or thrown: Legendary or Mythical"],["artifact","Equipped, ranged, or thrown: Artifact or higher"]]],
      hidden:["Witness cannot see you",false],unique:["Witness is unique",false],protectedTarget:["Target has theft protection bypassed by Golden Finger",false]},
    values=>{const r=pickpocketCheck(values);return [resultFacts([["Maximum weight",`${r.maxWeight/1000}s`],["Weight check",r.fits?"Within the limit":"Too heavy"],["Chance this witness notices on one check",r.fits?percent(r.noticed):"No roll"]])];},
    ["Weight limit in s = 1 + 0.2 × Pickpocket + 0.1 × Strength. An item exactly at the limit passes. The game counts the entire stack and the contents of containers.","Start the witness roll bound at ⌊2.5 × witness Perception⌋. Equipped items, ranged weapons and thrown weapons double it; for those items, double again at Legendary and again at Artifact. A unique witness doubles it, and an eligible target’s protection doubles it when Golden Finger bypasses that protection.","The witness notices if a uniform integer roll from 0 to bound − 1 exceeds Pickpocket + your Dexterity (+30 if that witness cannot see you). A nonpositive bound rolls zero. Each eligible witness can roll; any detection cancels the attempt. The game checks again as the action progresses. This does not decide which items or witnesses are eligible or whether you stay in range. Stable source: AI_Steal.Run and Point.ListWitnesses / TryWitnessCrime."]);
  if (alias==="music") return [mechanicsPanel("Audience reaction calculator", "Better Music and an instrument’s Music bonus help you impress higher-level listeners. These odds apply when the game actually checks a listener’s reaction; interest, nearby listeners and performance progress affect whether that check happens.",
    {skill:["Your effective Music",10],instrument:["Instrument’s Music bonus",0,-1000],listener:["Listener level",10,1]},
    values=>{const r=musicCheck({...values,toolLevel:1,songLevel:0});return [resultFacts([["Performance rating",r.rating],["Chance of a bad reaction on this check",percent(r.bad)],["Chance of a good reaction on this check",percent(r.good)]])];},
    ["Performance rating = truncate((effective Music + instrument Music bonus) × 101/100). The standard performance action initializes its internal instrument level to 1.","If rating is below listener level, a bad reaction happens with probability 1 ÷ (2 + ⌊(listener level − rating)/50⌋). At or above their level this branch cannot happen. If it does not happen, roll from 0 to rating + 4 against a listener roll from 0 to 5 × listener level. Your roll must be strictly higher; ties do not earn a good reaction. A nonpositive roll bound rolls zero.","A bad reaction can lead to a thrown punishment; a good one can earn a reward from a non-minion. Music quests can scale up their score target based on unlinked Music, and song practice improves performance reliability separately. These are not whole-performance reward odds. Stable source: AI_PlayMusic.Run / ThrowReward and QuestMusic.OnInit."]),
    mechanicsPanel("Combat song power calculator", "Combat songs also scale with Music, but use the song’s own effective level instead of your instrument’s performance rating.",
    {skill:["Your effective Music",10],songLevel:["Effective level of the combat song",10],enhance:["Enhance Spell rating",0,-1000],diva:["Diva feat rank",0]},
    values=>{const r=musicCheck({...values,instrument:0,toolLevel:1,listener:1});return [resultFacts([["Music multiplier",`${r.songBonus}%`],["Combat song power",r.songPower]])];},
    ["Start with 8 × effective song level + 50. Apply the 75% curve to excess above thresholds 400, 500, and so on. For Music, apply a 50% curve at thresholds 50, 60, and so on. Both curves truncate the excess at each step, stop when the value no longer exceeds the threshold, and run at most 10 steps.","Multiply the curved song power by max(1, 100 + truncate(Enhance Spell ÷ 3))%, then clamp(50 + 2 × curved Music, 1, 300)%, then (100 + 20 × Diva rank)%. Truncate after each multiplication. Final power is capped at 214748364. This is the player formula; individual songs use that power differently. Stable source: Ability.GetPower (Song branch) and EClass.curve."])];
  if (alias==="anatomy") return mechanicsPanel("Anatomy calculator", "Anatomy gives eligible kills another chance to drop a corpse item if the usual rolls fail. It also boosts standard slaughter yield and the chance that slaughtered meat is marbled.",
    {skill:["Effective Anatomy",100],corpseRating:["Race’s corpse drop rating (20 for a yeek)",20],learned:["Killer has Anatomy",true],animal:["Target counts as an animal",false],home:["Death occurs in a player-faction zone",false]},
    values=>{const r=anatomyCheck(values);return [resultFacts([["Ordinary corpse chance without Anatomy",percent(r.without)],["Ordinary corpse chance with these settings",percent(r.corpse)],["Standard slaughter yield",`${r.slaughterRange.join("–")} items`],["Marbling chance for eligible slaughtered meat",percent(r.marbled)]])];},
    ["The race’s corpse rating is the number of winning outcomes on a 1,500-outcome roll. An eligible animal also gets a separate 1-in-5 roll (1-in-3 in a player-faction zone). If both miss and the killer has Anatomy, roll again with the same rating against ⌊150000 ÷ (100 + 5 × ⌊√Anatomy⌋)⌋ outcomes. The example rating is from the pinned races table; a corpse item need not be meat.","For ordinary slaughter, set N = ⌊(4 + 10 × (50 + ⌊√(10 × Anatomy)⌋)) ÷ 100⌋ and H = ⌊N/2⌋. The yield is uniform from H to 2 × H − 1. The slaughterer’s Anatomy is used. Eligible meat rolls 10% + min(⌊√Anatomy⌋, 20) percentage points for marbling, up to 30%, before later substitutions.","The ordinary-kill estimates exclude guaranteed corpse sources and ineligible targets, such as minions for the Anatomy roll. Certain enemies and zones suppress or replace drops, and some products override the standard yield. Ordinary item drops, such as fangs and skin, use their own rolls. Stable source: Card.SpawnLoot, AI_Slaughter and EClass.rndHalf."]);
  if (alias==="lockpicking") return mechanicsPanel("Lockpicking calculator", "Your lockpicking power must beat the lock level before you get a roll. A lockpick raises your power and normally spends one charge per eligible attempt.",
    {skill:["Effective Lockpicking",11],level:["Lock level",20],pick:["Have a usable lockpick",true],practice:["Practice chest",false]},
    values=>{const r=lockpickCheck(values);return [resultFacts([["Lockpicking power",r.power],["Lock level used",r.level],["Skill check",r.passed?"Can attempt":"Not enough skill"],["Chance to open on one check",percent(r.chance)],["Lockpick charges used per check",r.charges]])];},
    ["Power = effective Lockpicking + 10 with a lockpick, or ⌊Lockpicking/2⌋ + 2 without one. A practice chest replaces its lock level with 3 × ⌊power/4⌋ − 1 and doesn’t consume charges.","The player needs power strictly greater than the lock level. Once eligible, roll from 0 to power + 5. A roll above lock level + 5 succeeds. If that fails, there is a separate 1-in-200 chance. The displayed probability is for one check, not the entire lockpicking action, which can run up to three checks.","Eligible successes and failures train Lockpicking. A failed check can cost stamina. Prying and NPC lockpicking use different rules. Stable source: Trait.TryOpenLock and AI_OpenLock."]);
  if (alias==="disarmTrap") return mechanicsPanel("Disarm Trap calculator", "Disarming compares your Dexterity and Disarm Trap skill against the zone’s danger level. A failed manual attempt can set off the trap, or jam it on the third failure.",
    {skill:["Effective Disarm Trap",10],dex:["Your Dexterity",20],danger:["Zone danger level",10],failures:["Previous failed attempts by party members",0,0,3],feat:["Scavenger feat rank",0]},
    values=>{const r=disarmCheck(values);return [resultFacts([["Disarm chance on this attempt",r.alreadyJammed?"Already jammed":percent(r.chance)],["Chance the trap activates",percent(r.activation)],["Chance the trap jams on this attempt",percent(r.jam)]])];},
    ["Roll from 0 to 15 × Disarm Trap + 19 + Dexterity. The trap independently rolls from 0 to 12 × zone danger level + 99. Your roll must be strictly higher; ties fail.","On a failed manual disarm, the game has a 50% chance to activate an unjammed trap if the feat is below rank 3. The third failed party attempt jams the trap before activation. Rank 3 prevents activation through this failure branch, not through every way of triggering a trap.","Success and failure both train the skill. This models manual disarming in an eligible zone, not finding traps, walking onto them, or the loot from disarming. Stable source: TraitSwitch.TrySetAct / TryDisarmTrap / ActivateTrap; TraitTrap.CanDisarmTrap."]);
  if (alias==="travel") return mechanicsPanel("World-map travel calculator", "Travel reduces the in-game time spent on each world-map step. It does not change how many tiles away the destination is. Weather, water, and Fast Journey can change the time for the same step.",
    {skill:["Effective Travel",40,-20],fast:["Fast Journey modifier",0,-5],weather:["Weather",[["clear","Clear"],["rain","Rain"],["heavyRain","Heavy rain"],["snow","Snow"],["heavySnow","Heavy snow"]]],water:["Water tile",false],protectedWeather:["Protection from weather",false]},
    values=>{const r=travelStep(values),base=travelStep({...values,skill:0});return [resultFacts([["In-game time per step",`${r.minutes} minutes`],["At Travel 0, same conditions",`${base.minutes} minutes`],["Condition ticks per party member",r.conditionTicks]])];},
    ["Start with 30 time units. Add 5 in rain, 10 in heavy rain or snow, or 15 in heavy snow. Weather protection removes that addition. Water adds 20 separately.","Divide 100 × time units by (100 + signed floor square root of [10 × max(−20, Travel)] + 5 × max(−5, Fast Journey)), then truncate. Multiply by 6 for in-game minutes, or by 4 for the number of condition ticks.","When you enter a different local zone after traveling more than two tiles, the game awards Travel experience to party members. Character XP on that arrival is based on distance, not multiplied by Travel skill in this branch. Stable source: Chara._Move and Player zone transition."]);
  if (["stealth","spotting"].includes(alias)) return mechanicsPanel("Enemy detection calculator", "This compares a sneaking character’s Stealth with an observer’s Perception and Spot Hidden. It models one enemy search roll, after the target is within sight range. Trap discovery is a separate check.",
    {stealth:["Sneaking character’s Stealth",20],perception:["Observer’s Perception",20],spotting:["Observer’s Spot Hidden",5],distance:["Distance between them (tiles)",3,0,100],combat:["Observer is already in combat mode",false]},
    values=>{const r=detection(values);return [resultFacts([["Observer’s detection score",r.observer],["Chance to avoid detection on this check",percent(r.avoids)],["Chance the observer passes this check",percent(1-r.avoids)]])];},
    ["The observer’s score is Perception + 2 × Spot Hidden, doubled if the observer is in combat mode. Roll an integer from zero to one below that score. If the score is zero or lower, the roll is zero.","The target rolls from 0 to Stealth + 4. Multiply the roll by (100 + 10 × distance²)/100 and truncate. Stealth wins only when its adjusted roll is strictly higher. A tie favors the observer.","Winning the observer’s roll does not bypass line of sight or AI restrictions. This is not a detection radius or the chance of staying hidden for several turns. Successful stealth can train Stealth when the observer is the first character on its tile. Stable source: Chara.FindNewEnemy."]);
  if (alias==="appraising") return mechanicsPanel("Appraising calculator", "Appraising can identify eligible items in your accessible inventory during the hourly check. Higher item levels are harder. Passing the roll does not always fully identify the item: rarity still matters.",
    {skill:["Effective Appraising",20],level:["Item level (not rarity)",10],rarity:["Item rarity",[["normal","Normal or below"],["superior","Superior"],["legendary","Legendary"],["mythical","Mythical or higher"]]],gear:["Equipment, ranged weapon, or ammunition",false]},
    ({rarity,gear,...values})=>{const r=appraisal(values);const partial=rarity==="mythical" || (gear&&(rarity==="legendary" || (rarity==="superior" && values.skill<20)));return [resultFacts([["Chance to pass one eligible appraisal roll",percent(r.chance)],["If the roll succeeds",values.skill===0?"No roll at skill 0":partial?"Partial identification":"Full identification"],["First equipment rarity that stays partial",values.skill===0?"Not applicable":r.partialAt]])];},
    ["At skill 0 the check does not run. Otherwise roll from 0 to Appraising² + 4, and separately from 0 to item level² − 1 (zero at level 0). The first roll must be strictly greater than 20 times the second.","Below effective skill 20, a successful roll only partly identifies Superior-or-higher equipment. At 20+, the threshold moves to Legendary. Mythical-or-higher items remain partial even if they aren’t equipment.","A successful roll awards min(1,000, 50 + 10 × max(0, item level − Appraising)) base skill experience, including partial successes. The hourly automatic check targets items in the eligible unidentified state, not items already partially identified by this skill. Stable source: Player.OnAdvanceHour, Chara.TryIdentify, Thing.Identify."]);
  if (alias==="memorization") return mechanicsPanel("Spell stock calculator", "Memorization increases the spell stock gained after successful reading. It does not help you pass the reading checks; use Literacy for that. Spells with a stock value of 1 always grant exactly 1.",
    {skill:["Effective Memorization",50],charge:["Spell’s base stock value (e.g. 10 for Nature’s Embrace)",10,1,1000],attenuation:["Book’s stock reduction (%)",0,0,100],learned:["Memorization is known or present",true]},
    values=>{const r=spellStock(values);return [resultFacts([["Bonus after the book’s reduction",`${r.bonus}%`],["Spell stock gained",r.min===r.max?r.min:`${r.min}–${r.max}`]])];},
    ["Apply the game’s curve to Memorization: start at threshold 50 and raise it by 20 each step, keeping 75% of excess and rounding down, for up to 10 steps. Add 20 if the skill is present, then scale this bonus by (100 − book stock reduction)/100, truncating.","For a spellbook, calculate A = ⌊base stock × (100 + adjusted bonus)/100⌋. The game adds ⌊A/2⌋ to a roll from 0 to ⌊A/2⌋ − 1, with a minimum grant of 1. Spells with base stock 1 override the grant to 1.","Successful spellbook reading trains Memorization as well as Literacy. Stable source: Chara.GainAbility, EClass.rndHalf, TraitBaseSpellbook.OnRead."]);
  if (alias==="swimming") return mechanicsPanel("Swimming calculator", "Swimming helps you keep your Speed in water and slows suffocation. Aquatic changes both; Water Breathing prevents suffocation but doesn’t remove the water Speed penalty by itself.",
    {skill:["Effective Swimming",25,0],danger:["Zone danger level",100,0],speed:["Speed before water modifiers",100,1],aquatic:["Aquatic feat rank",0,0],large:["Powerful or multi-tile creature",false],breathing:["Water Breathing active",false]},
    values=>{const r=swimming(values);return [resultFacts([["Water Speed modifier",`${r.speedFactor}%`],["Speed with only the water modifier",r.speed],["Suffocation added on a risky world-map step",r.suffocation]])];},
    ["Let R = ⌊√Swimming⌋. Water Speed % = 50 + clamp(5R − ⌊danger/50⌋, L, 50) + min(R, 25) + 20 × Aquatic rank. The lower bound L is 50 with Aquatic, 40 for a Powerful or multi-tile creature, and 0 otherwise.","The water modifier applies underwater or while standing in exposed, non-floating top water. The calculator isolates this modifier: burden, fatigue, and other modifiers can change your actual Speed. The displayed isolated Speed uses the game’s minimum of 10.","On a water world-map step that can cause suffocation, add 30 at skill 0; otherwise add ⌊2000/(100 + 10 × Swimming)⌋ for nonnegative skill. Aquatic or Water Breathing prevents buildup. On local maps the Suffocation condition deals damage once its value reaches 100; this is not a countdown until drowning.","Stable source: Chara.RefreshSpeed and world-map movement; ConSuffocation; condition row 25."]);
  if (alias==="riding") return mechanicsPanel("Riding calculator", "While mounted, you use the mount’s Speed. Riding skill offsets the mount’s burden penalty and improves your accuracy. The mount’s own attacks use its Strength instead.",
    {skill:["Rider’s effective Riding",30],speed:["Mount’s effective Speed before riding",120],strength:["Mount’s Strength",20],quality:["Mount suitability",[["normal","Normal"],["good","Good mount"],["bad","Poor mount"]]],peaky:["Mount’s Peaky rank",0],saddle:["Mount has Rider Friendly",false],broom:["Way of Witch rider on a transformed broom mount",false],riderHit:["Rider accuracy before riding",200],mountHit:["Mount accuracy before riding",200]},
    values=>{const r=riding(values);return [resultFacts([["Riding value used",r.skill],["Mount Speed after the riding penalty",r.speed],["Rider hit score after riding",r.riderHit],["Mount hit score after riding",r.mountHit]])];},
    ["For the special broom setup, use R = 25 + ⌊1.25 × Riding⌋; otherwise R is effective Riding. The mount’s burden divisor is clamp(100 + ⌊Speed × suitability factor × max(1, Peaky)/F⌋ − mount Strength − 2R − good-mount bonus, 100, 1000). A poor mount uses factor 5 instead of 1; a good mount subtracts 50. Rider Friendly makes F = 3 instead of 1.","Mount Speed at this step = ⌊100 × Speed ÷ divisor⌋. Later checks, including the mount’s own minimum Speed floor, terrain, and both characters’ other modifiers, can change the final Speed.","For the rider, accuracy = truncate(100 × pre-riding accuracy / [100 + ⌊500/max(5, 10 + R)⌋]). For the mount, use 1000 and the mount’s Strength instead. These are hit scores, not hit probabilities.","Stable source: Chara.RefreshSpeed / EvalueRiding / Ridability; AttackProcess.Prepare."]);
  if (alias==="parasite") return mechanicsPanel("Symbiosis calculator", "Host attaches an ally to you. Symbiosis offsets the host’s Speed and accuracy penalties and helps the attached ally act more often. The ally’s own accuracy depends on their Dexterity.",
    {skill:["Host’s effective Symbiosis",20],speed:["Host Speed before attachment penalty",100],hostRawSpeed:["Host’s effective Speed stat",100],allyRawSpeed:["Ally’s effective Speed stat",100],strength:["Host’s Strength",20],level:["Attached ally’s level",40,1],dexterity:["Attached ally’s Dexterity",30],saddle:["Host has Rider Friendly",false],hostHit:["Host accuracy before attachment",200],allyHit:["Ally accuracy before attachment",200]},
    values=>{const r=symbiosis(values);return [resultFacts([["Host Speed after the attachment penalty",r.speed],["Ally’s starting Speed before later modifiers",r.allySpeed],["Host hit score after attachment",r.hostHit],["Ally hit score after attachment",r.allyHit],["Chance ally skips an eligible combat action",percent(r.skipChance)]])];},
    ["Host Speed is multiplied by 100 / clamp(120 + ⌊2 × ally level/F⌋ − host Strength − 2 × Symbiosis, 100, 1000), then truncated. Rider Friendly on the host makes F = 3; otherwise F = 1. The ally starts from ⌊(host Speed stat + ally Speed stat)/2⌋. Minimum Speed, terrain, and other effects are applied later.","Host accuracy = truncate(100 × pre-attachment accuracy / [100 + ⌊1000/max(5, 10 + Symbiosis)⌋]). For ally accuracy, use 2000 and ally Dexterity instead.","If the attached ally has an enemy and hasn’t already spent the turn, it skips the action when a roll from 0 to 9 is greater than a roll from 0 to 9 + Symbiosis. For nonnegative skill, that is 45/[10 × (10 + Symbiosis)]. Other AI decisions can still prevent an attack.","Stable source: ActParasite / ActRide; Chara.RefreshSpeed and turn processing; AttackProcess.Prepare."]);
  if (alias==="twowield") return mechanicsPanel("Dual Wield calculator", "At Dual Wield level 25, the penalty for each weapon drops from 15 to 12. At level 50, it drops to 10. These numbers are part of the accuracy formula, not percentages. After the first attack, you also take an extra penalty that gets smaller as your skill improves.",
    {skill:["Effective Dual Wield",25,-10], accuracy:["Hit score before dual-wield penalty",200], attack:["Attack number (first = 1)",2,1,20], target:["Target evasion score",50]},
    ({skill,accuracy,attack,target})=>{const r=dualWield(skill,accuracy,attack);const bound=Math.trunc(target*125/100);return [resultFacts([["Adjusted hit score",r.score],["Hit score lost",accuracy-r.score],["Hit chance before penalty",percent(hitChance(accuracy,bound))],["Hit chance after penalty",percent(hitChance(r.score,bound))]])];},
    ["Let n be the attack number (one-based), and S = max(−10, effective Dual Wield). Use P = 15 below 25, 12 at 25–49, or 10 at 50 and above.", "Hit score = truncate(100 × pre-penalty hit score ÷ [100 + n × P + (n − 1) × clamp(truncate(2000 ÷ (20 + S)), 0, 100)]). Nonpositive hit scores are unchanged.", "At pre-penalty score 200, the first attack scores 173 at level 24, 178 at 25, and 181 at 50. The second scores 119 at 25 and 135 at 50. Hit percentages assume an ordinary melee roll with no higher-priority exceptions.", "Stable source: AttackProcess.Prepare and CalcHit."]);
  if (["evasion","PER","DV"].includes(alias)) return mechanicsPanel("Evasion calculator", "Evasion uses the defender’s Perception. Compare your evasion against an enemy’s accuracy to see how often you’ll dodge an ordinary attack.",
    {skill:["Defender’s Evasion",40],perception:["Defender’s Perception",30],dv:["Defender’s DV",5,-1000],hit:["Enemy accuracy (hit score, not a percent)",100,-1000],ranged:["Ranged attack",false],blind:["Defender is blind",false],dazed:["Defender is dazed",false],highGround:["Defender has higher ground",false]},
    values=>{const r=evade(values);return [resultFacts([["Defender evasion score",r.score],["Chance to avoid the attack",percent(r.chance)],["Chance the attacker hits",percent(1-r.chance)]])];},
    ["Evasion score = curve(⌊defender Perception/3⌋ + defender Evasion) + defender DV + 25. Curve thresholds are 50, 60, 70…; keep 75% of excess and round down, for up to 10 steps.", "Halve the score for blindness, halve it again for daze, then multiply by 1.20 for higher ground if applicable. Truncate after each step.", "Defender rolls against 125% of their score for melee or 150% for ranged, rounded down. Attacker wins ties. A 5% auto-hit check runs first, followed by a separate 5% auto-miss check. The preview excludes special outcomes such as Greater Evasion, Perfect Evasion, and forced critical hits.", "Stable source: AttackProcess.Prepare and CalcHit."]);
  if (alias==="reading" && entry.books?.length) {
    const bookMap=new Map(entry.books.map(book=>[book.id,book]));
    const first=entry.books.find(book=>book.title==="Nature's Embrace") ?? entry.books[0];
    const bookOptions=[first,...entry.books.filter(b=>b!==first)].map(b=>[b.id,`${b.title} · difficulty ${b.difficulty}`]);
    const panel = mechanicsPanel("Literacy calculator", "Choose a spellbook from the pinned random spellbook pool. Enter the reader’s effective Literacy and the spell’s governing attribute. A reading attempt can make several checks; every one must pass. These are odds for an uninterrupted attempt, not book drop rates.",
      {book:["Spellbook",bookOptions],skill:["Effective Literacy",10],attribute:["Reader’s governing attribute value",20],blessed:["Book state",[["normal","Normal"],["blessed","Blessed"],["cursed","Cursed or doomed"]]],confused:["Reader is confused or dazed",false],blind:["Reader is blind",false]},
      ({book,...values})=>{
        const b=bookMap.get(book), r=literacy({difficulty:b.difficulty,...values});
        const others=entry.books.filter(x=>x.attribute===b.attribute && x.id!==b.id)
          .map(x=>({...x,result:literacy({difficulty:x.difficulty,...values})}))
          .sort((a,b)=>b.result.completion-a.result.completion || a.difficulty-b.difficulty || a.title.localeCompare(b.title));
        const compare=el("details",null,{class:"weapon-formulas"});
        compare.append(el("summary",`Compare ${others.length} other books that use the same attribute`));
        const table=el("table",null,{class:"db-table", "aria-label":"Other spellbooks using the same attribute"});
        const head=el("thead"), header=el("tr"), body=el("tbody");
        for(const label of ["Spellbook","Base difficulty","Chance to finish"]) header.append(el("th",label,{scope:"col"}));
        head.append(header);
        for(const other of others){const row=el("tr");row.append(el("td",other.title),el("td",String(other.difficulty)),el("td",percent(other.result.completion)));body.append(row);}
        table.append(head,body);compare.append(table);
        return [resultFacts([["Attribute to enter",getEntry(data,`attribute:${b.attribute}`)?.name ?? b.attribute],["Adjusted difficulty",r.difficulty],["Reading progress steps",r.duration],["Checks in the attempt",r.checks],["Success per check",r.checks?percent(r.chance):"No check"],["Chance to finish",percent(r.completion)]]),compare];
      },
      ["Spellbook base difficulty = 10 + spell level. For the check, multiply by 0.75 if blessed or 3 if cursed/doomed, truncate, and clamp to at least 1. Reading time uses the unadjusted difficulty.", "Reading score = clamp(⌊governing attribute × (100 + 10 × Literacy)/100⌋, 1, 21,474,836). Above three times adjusted difficulty, the normal roll always passes. Otherwise per-check success = max(0, 1 − adjusted difficulty/(30 × score)). Confusion or daze leaves only 25% of that chance; blindness blocks reading.", "Progress steps = ⌊max(base difficulty, 100) × max(100 − 7 × ⌊√Literacy⌋, 10)/400⌋. Checks start at progress 0 and occur every two steps. The chance to finish is per-check chance raised to the number of checks.", "Successfully completing a spellbook trains Literacy. This models random spellbooks with identified spell contents; ancient books, skill books, and special no-failure items are not covered.", "Stable source: TraitSpellbook.Difficulty, TraitBaseSpellbook.TryProgress / GetActDuration / OnRead, AI_Read, AIProgress, and ElementSelecter."]);
    return panel;
  }
  if (["casting","armorLight","armorHeavy"].includes(alias)) return mechanicsPanel("Spell success calculator", "Casting is the skill that reduces the difficulty penalty. Use the spell’s effective rank, source difficulty and base MP cost—not the discounted cost shown after mana-cost modifiers. This is the player formula; NPCs use a different check.",
    {skill:["Effective Casting",13,-100],rank:["Effective spell rank",1,-100],difficulty:["Spell difficulty",4],cost:["Spell base MP cost",12],armor:["Effective skill for the armor worn",0],heavy:["Heavy armor",alias==="armorHeavy"],shield:["Shield style",false],dual:["Dual Wield style",false],riding:["Riding",false],parasite:["Hosting a symbiote",false],confused:["Confused",false],dazed:["Dazed",false],feat:["Casting penalty reduction feat rank",0],count:["Number of casts in the check",1,1]},
    values=>{const r=castingChance(values);return [resultFacts([["Success chance",`${r.chance}%`],["Difficulty penalty factor",r.penalty],["Maximum possible chance",`${r.cap}%`]])];},
    ["Base penalty factor = max(5, (heavy armor ? 20 : 10) − truncate(armor skill/5)). Add 5 riding, 10 hosting a symbiote, 5 dual wield, 10 shield, 10,000 confusion, or 2,500 daze (1,500 with feat rank 3+), as applicable. If casting more than once, add 5 × the count.","The cap is 100 minus the combined heavy-armor penalty (10 − 4 × feat rank) and shield penalty (20 − 8 × feat rank), with the combined penalty at least zero. Select only your actual weapon style.","Success % = clamp(90 + effective rank − truncate(spell difficulty × base cost × penalty factor / max(1, 10 + 10 × Casting)), 0, cap). Stable source: Chara.CalcCastingChance."]);
  if (["regeneration","meditation"].includes(alias)) {
    const hp=alias==="regeneration", name=hp?"HP":"MP";
    return mechanicsPanel(`${entry.name} calculator`, `When this passive recovery check runs and ${name} is below its maximum, the skill increases the amount restored per trigger. It does not increase the trigger chance. Other regeneration effects are separate.`,
      {skill:[`Effective ${entry.name}`,30]},({skill})=>{const r=recovery(alias,skill);return [resultFacts([["Trigger chance per eligible check",percent(r.trigger)],[`${name} per trigger`,`1–${r.max}`],[`Average ${name} per trigger`,r.mean]])];},
      [`Roll a uniform integer from 1 to 1 + ⌊skill/${hp?3:2}⌋. The trigger is 1 in ${hp?25:8} when the resource is missing and this recovery block runs. The recovery branch also trains the skill. Stable source: Chara passive recovery.`]);
  }
  if (["PDR","EDR","FPV","penetration","dmgDealt"].includes(alias)) {
    const descriptions={PDR:"Physical damage reduction",EDR:"Elemental damage reduction",FPV:"Fatal PV",penetration:"Penetration",dmgDealt:"All Damage"};
    const formulas={PDR:"Output = truncate(damage × max(0, 100 − min(stat, 100))/100). For redirected damage, halve the capped stat and truncate before subtracting. Finishing blows skip this step.",FPV:"If Fatal PV is positive and the damage reaches floor(max HP/10), keep that first portion and add truncate((damage − portion) × 100/(200 + 10 × Fatal PV)). Finishing blows skip this step.",penetration:"Bypassing damage = truncate(damage × min(100, Penetration)/100). Enter the part of the damage to which the attack applies armor penetration. Later mitigation can still affect it.",dmgDealt:"Output = truncate(damage × (100 + All Damage)/100). This is an outgoing multiplier, before later resistance and mitigation."};
    const fields={damage:["Damage entering this step",100],stat:[descriptions[alias],10,alias==="penetration"?0:-100]};
    if(alias==="FPV")fields.hp=["Defender maximum HP",500,1];
    if(alias==="PDR"||alias==="EDR")fields.splash=["Redirected damage (half reduction)",false];
    return mechanicsPanel(`${descriptions[alias]} calculator`, "Enter damage before this one step, not the attack’s tooltip damage. This isolates the stat and does not model the rest of the combat pipeline.",fields,values=>[resultFacts([[alias==="penetration"?"Damage bypassing protection":"Damage after this step",mitigation(alias,values)]])],
      [formulas[alias==="EDR"?"PDR":alias],"Stable source: Card.DamageHP; AttackProcess.Perform for Penetration."]);
  }
  if (["tactics","marksman","twohand","magicDevice"].includes(alias)) {
    const ranged=alias==="marksman", two=alias==="twohand", device=alias==="magicDevice";
    return mechanicsPanel(`${entry.name} calculator`, two ? "Two Handed changes weapon damage, hit score, and enchantment strength when the Two Hand attack style is active." : device ? "This example covers an ordinary cane attack. It does not model charges or the effects of individual devices." : "This is the damage multiplier contribution for an ordinary weapon attack. It doesn’t modify the hit score directly.",
      {skill:[`Effective ${entry.name}`,30],base:[two?"Damage multiplier before style (×100)":"Damage multiplier without this skill (×100)",120]},
      ({skill,base})=>{
        const v=base/100;
        const result=two?v*1.5+.1*Math.sqrt(skill):v+(device?Math.trunc(skill/2):skill)/50;
        return [resultFacts([["Damage multiplier",`×${result.toFixed(2)}`],["Increase over the entered baseline",`+${(result-v).toFixed(2)}`],...(two?[["Added hit score",25+Math.trunc(Math.sqrt(2*skill))],["Weapon enchantment strength bonus",`+${Math.min(2,Math.trunc(skill/15))*25}%`]]:[])])];
      },[two?"Damage multiplier = 1.5 × baseline + 0.1 × √skill. Hit score increases by 25 + floor(√(2 × skill)); the weapon enchantment bonus is +25% at 15–29, and +50% at 30+.":device?"For a cane, Magic Device is the weapon skill. Its direct damage multiplier term is floor(skill/2)/50. Magic, Casting, accuracy and other inputs affect the rest of the attack.":`Add effective ${ranged?"Marksman":"Tactics"}/50 to the ordinary ${ranged?"ranged":"melee"} damage multiplier. Unarmed, thrown and some special attacks have different formulas.`,"Stable source: AttackProcess.Prepare / GetTwoHandEncBonus."]);
  }
  if (alias==="manaCapacity") return mechanicsPanel("Magic Capacity calculator", "If spending mana takes your MP below zero, the game calculates backfire damage using the total deficit, not just the cost of the last spell. The number here is before any HP damage mitigation.",
    {deficit:["MP below zero",20],skill:["Effective Magic Capacity",30,-5],feat:["Use the one-third backfire modifier",false]},
    ({deficit,skill,feat})=>[resultFacts([["Backfire damage before mitigation",Math.trunc(Math.trunc(deficit*400/(100+10*skill))/(feat?3:1))]])],
    ["For the player, damage = truncate(deficit × 400 / (100 + 10 × max(−5, Magic Capacity))). The modifier divides the result by three, rounding down. Surviving backfire can train Magic Capacity. Stable source: StatsMana.Mod."]);
  if (["PV","armorProtection","DEX"].includes(alias)) {
    const light=entry.id==="skill:armorLight", heavy=entry.id==="skill:armorHeavy";
    return mechanicsPanel("Protection calculator", "PV, Dexterity, and the armor skill in use reduce the part of a hit that doesn’t bypass protection. The result is a damage range because the game also subtracts a protection roll.",
      {damage:["Damage entering protection",200],pv:["Defender’s PV",30,-1000],armor:[light?"Effective Light Armor":heavy?"Effective Heavy Armor":"Armor skill in use",18,-1000],dex:["Defender’s Dexterity",20],penetration:["Attacker’s penetration (%)",25,0,100]},
      values=>{const r=combatProtection(values);return [resultFacts([["Effective protection",r.effective],["Damage bypassing protection",r.bypass],["Remaining damage before the roll",r.scaled],["Protection roll",`${r.dice}d${r.sides}`],["Damage after protection",`${r.min}–${r.max}`]])];},
      ["The game uses Light Armor at 30s of equipped armor or less, or 6s or less with Tiny Body. Above that it uses Heavy Armor. Weapon weight is not part of this armor check.","Effective protection P = PV + effective armor skill + ⌊Dexterity/10⌋. First set aside ⌊damage × penetration/100⌋. If P is positive, scale the rest by 100/(100 + P) and truncate.","For positive P, set Q = ⌊P/4⌋. Roll (⌊Q/10⌋ + 1) dice, each with ⌊Q/dice⌋ + 1 sides. If P is nonpositive, the roll is 1d1. Subtract the roll, clamp at zero, then add back bypassed damage.","The range excludes later damage reductions, resistances, and any separate conversion of the attack into elemental damage. Stable source: Card.ApplyProtection, Chara.GetArmorSkill, AttackProcess.Perform."]);
  }
  if (["evasionPlus","evasionPerfect"].includes(alias)) return mechanicsPanel(`${entry.name} calculator`, "Greater Evasion is strongest when your evasion score is much higher than the enemy’s accuracy. Perfect Evasion is a separate check. Both happen before the ordinary hit roll.",
    {hit:["Enemy accuracy (hit score)",100],score:["Your evasion score (from the Evasion calculator)",301],greater:["Effective Greater Evasion",20],perfect:["Perfect Evasion",10,-100,100],ranged:["Ranged attack",false]},
    values=>{const r=avoidanceChecks(values);return [resultFacts([["Greater Evasion chance",percent(r.greater)],[values.perfect<0?"Forced hit if the next check runs":"Perfect Evasion chance if its check runs",percent(r.perfect)],["Overall chance to avoid an ordinary attack",percent(1-r.chance)]])];},
    ["Greater Evasion needs a nonzero skill and enemy hit score < 10 × skill. Compare 100 × your evasion score ÷ max(1, enemy hit score) with 300, 200, and 150, in that order. Each threshold strictly exceeded enables a separate roll.","Those rolls each use integers 0 through skill + 249. A roll above 100, 150, or 200 respectively dodges the attack and skips the later checks. If all Greater Evasion rolls fail, positive Perfect Evasion gives a dodge chance equal to its value in percent, capped at 100%; a negative value can force a hit instead.","The overall result includes the ordinary auto-hit, auto-miss and contested rolls if the earlier checks don’t end the attack. Forced critical hits and other special branches are excluded. Stable source: AttackProcess.CalcHit."]);
  if (alias==="eyeofmind") return mechanicsPanel("Critical hit calculator", "Perception and Mind’s Eye both help you land critical hits. The game checks Perception first, then Mind’s Eye and your Critical modifier if that roll fails.",
    {perception:["Attacker’s Perception",20],mindsEye:["Effective Mind’s Eye",30],flat:["Total Critical modifier",5,-1000]},
    values=>{const r=criticalCheck(values);return [resultFacts([["Perception check",percent(r.perception)],["Mind’s Eye check if Perception fails",percent(r.mindsEye)],["Combined chance after the ordinary hit contest",percent(r.chance)]])];},
    ["Perception checks whether a roll from 0 to 4,999 is below Perception + 50. The next check rolls from 0 to 199 and succeeds below Critical + √Mind’s Eye. Since the roll is an integer and the comparison is strict, round that threshold up when counting successful rolls.","Combined chance = first chance + (1 − first chance) × second chance. Critical includes the attacker and the weapon’s non-faction Critical modifier. This excludes attacks that end early (including the automatic hit roll) and other critical branches.","Landing eligible critical hits can train Mind’s Eye. Stable source: AttackProcess.CalcHit / Perform."]);
  if (["negotiation","investing"].includes(alias)) {
    const invest=alias==="investing";
    const fields=invest?{charisma:["Your effective Charisma",40],skill:["Effective Investing",20],level:["Current shop investment count or town development",10],town:["Town investment instead of shop",false],member:["Merchant Guild member (shops only)",false],rank:["Merchant Guild rank",0]}:
      {charisma:["Your effective Charisma",40],skill:["Effective Negotiation",20],base:["Service price before Negotiation (orens)",750,1]};
    return mechanicsPanel(invest?"Investment cost calculator":"Service discount calculator",invest?"Investing and Charisma cut the cost of the next investment. Shop upgrades and town development use different price curves.":"Higher Negotiation and Charisma make services like healing and identification cheaper. Shops use a different formula for items.",fields,
      values=>{const price=invest?investmentPrice(values):servicePrice(values);return[resultFacts([["Cost",`${price.toLocaleString('en')} orens`],["Without this skill, at the same Charisma",`${(invest?investmentPrice({...values,skill:0}):servicePrice({...values,skill:0})).toLocaleString('en')} orens`]])];},
      invest?["For a shop at N previous investments, calculate 700N and 80N² + 200, then take the higher discounted result. Merchant Guild members first scale each shop price by 100/(110 + ⌊rank/2⌋), truncating. For a town at development D, use 50D and ⌊D²/4⌋ + 500; the guild shop discount does not apply.","Scale each price by 100/[100 + 2 × max(0, ⌊Charisma/2⌋ + Investing)], truncate, and cap at 100,000,000 orens. Shop investment trains the skill; the town branch does not award that same skill XP.","Stable source: CalcMoney.Invest / InvestShop / InvestZone; GuildMerchant.InvestPrice; DramaCustomSequence."]:
      ["Service price = truncate(base × 100/[100 + 1.5 × max(0, ⌊Charisma/2⌋ + Negotiation)]), with a minimum of 1 oren. Enter the base after any separate guild service modifier.","Buying items with money can train Negotiation. That does not mean every item uses this service price formula. Stable source: CalcMoney.Negotiate; ShopTransaction."]);
  }
  if (alias==="CHA") return mechanicsPanel("Charisma calculator", "Party allies and summons use separate limits. The recruitment result checks Charisma only; it doesn’t guarantee the NPC will join.",
    {cha:["Your effective Charisma",30], partyAnimal:["Party Animal bonus slots",0],summonBonus:["Other summon limit bonus",0],npcBest:["NPC’s highest primary attribute (without temporary effects)",30,1]},
    values=>{const r=charismaProfile(values);return [resultFacts([["Normal party ally limit",r.allies],["Summon limit",r.summons],["Standard recruitment Charisma check",r.passes?"Passes":"Does not pass"]])];},
    ["Ally limit = clamp(⌊Charisma/10⌋, 1, 5) + Party Animal. The player does not consume an ally slot; Deviant party members can count as more than one. If you exceed the limit, the party’s Speed calculation subtracts 10 percentage points plus 10 per excess slot, before later modifiers.","Summon limit = max(1, ⌊√Charisma⌋) + summon bonus.", "Normal invitations pass the Charisma check when your effective Charisma is at least the NPC’s highest of eight primary attributes, after their temporary attribute effects are removed. A tie passes. Quest- or item-based recruits can use different rules.","Stable source: Player.MaxAlly / RefreshEmptyAlly; Party.Count; Chara.MaxSummon / RefreshSpeed; DramaCustomSequence invitation; Card.GetBestAttribute."]);
  const keys=attributeExamples[alias];
  if (!keys) return null;
  const allFields=[...new Set(keys.flatMap(k=>resourceOutputs[k][1]))];
  return mechanicsPanel("Stat calculator", "Use effective attributes to preview the player’s resource or capacity. HP and MP exclude special companion-slot bonuses. The stamina calculation uses base trained skill levels, not equipment bonuses to those levels.",
    Object.fromEntries(allFields.map(k=>[k,resourceFields[k]])), values=>{const r=resources(values);return [resultFacts(keys.map(k=>[resourceOutputs[k][0],k==="carry"?`${r[k]}s`:r[k]]))];},
    [...keys.map(k=>resourceOutputs[k][2]),"Stable source: Chara.MaxHP / WeightLimit / MaxSummon / CalculateMaxStamina; StatsMana.max; StatsStamina.max."]);
}

const teachers={combat:"Combat",weapon:"Weapons",general:"General",craft:"Crafting",labor:"Labor",mind:"Mind",stealth:"Stealth",
  "guild:fighter":"Fighter Guild","guild:mage":"Mage Guild","guild:thief":"Thief Guild","guild:merchant":"Merchant Guild"};

function lessonList(groups) {
  const box=el("section",null,{class:"weapon-preview"});
  const select=el("select",null,{id:"trainer-specialty"});
  for(const [key,label] of Object.entries(teachers)) select.append(el("option",label,{value:key}));
  const list=el("div",null,{class:"map-roster","aria-live":"polite"});
  function update() {
    list.replaceChildren(...groups[select.value].map(id=>link(data.database[id].name,databaseLink(id,"skill"))));
  }
  select.addEventListener("change",update);
  box.append(el("h2","Skills you can learn"),el("p","A town can have trainers with different specialties. Inside a guild, trainers teach only that guild’s skills."),
    el("label","Specialty or guild",{for:select.id}),select,list);
  update();
  return box;
}

function trainingPanel(entry) {
  const guild=entry.teacher.startsWith("guild:");
  const teacher=teachers[entry.teacher];
  const fields={level:["Skill level before bonuses",10],potential:["Temporary potential (not total)",0,0,1000],
    ...(guild?{rank:["Guild rank",0]}:{}),fast:["Fast Learner",false]};
  const panel=mechanicsPanel("Trainer fees",guild?`Join the ${teacher} and talk to a trainer there. Lessons cost twice as much below rank 2.`:
    `Look for a trainer who teaches ${teacher} skills outside the guilds.`,fields,values=>{
      const fees=lessonFees({...values,guild});
      return [resultFacts([["Learn the skill",`${fees.learn} platinum`],["Raise potential",fees.train===null?"Already at the limit":`${fees.train} platinum`]])];
    },["Learning costs 5 platinum before discounts. For training, divide your base skill level (including innate levels) by 10 and round down. Add 5, multiply by 100 plus temporary potential, then divide by 500 and round down. You can’t train at 1,000 temporary potential.",
      "Fast Learner reduces the cost by 20%. Round down to a minimum of 1 platinum before applying any guild surcharge."]);
  panel.append(link("Find a trainer",databaseLink("chara:trainer","character")));
  return panel;
}

function renderDatabase(route) {
  const page = el("section", null, {class: "crafting database"});
  const category = Object.hasOwn(databaseCategories, route.get("category")) ? route.get("category") : "all";
  const query = route.get("q") ?? "";
  const group = route.get("group") ?? "";
  let sort = ["name", "category", "group"].includes(route.get("sort")) ? route.get("sort") : category === "all" ? "name" : "group";
  let direction = route.get("dir") === "desc" ? -1 : 1;
  const id = route.get("entry");
  page.append(el("p", "Reference / Stable preview", {class: "eyebrow"}));
  if (id) {
    const entry = getEntry(data, id);
    page.append(link("← Back to database results", databaseLink("", category, query, group, sort, direction), {class: "back"}));
    const heading = el("h1", entry?.name ?? "Database entry not found", {tabindex: "-1"});
    if (entry?.icon) {
      const icon = el("img", null, {src:`icons/${entry.icon}.png`, alt:"", class:"god-icon"});
      icon.addEventListener("error", () => icon.remove(), {once:true});
      heading.classList.add("attribute-heading");
      heading.prepend(icon);
    } else if(entry) {
      heading.classList.add("attribute-heading");heading.prepend(directoryIcon(entry.kind));
    }
    page.append(heading);
    if (entry) {
      const rows = el("dl", null, {class: "craft-facts"});
      const fields = [
        ["Section", databaseCategories[entry.kind]], ["Japanese name", entry.nameJa],
        ["Also called", entry.aliases.join(", ")], ["Type", entry.category], ["Slot", entry.slot],
        [entry.kind === "gear" ? "Governing skill" : "Skill ID", entry.skill], ["Source level", entry.baseLevel], ["Race", entry.race], ["Job", entry.job],
        ["Location type", entry.locationType], ["Biome", entry.biome],
        ["Material tier", entry.tier], ["Hardness", entry.hardness], ["Base harvest field", entry.harvestField],
        ["Reference ID", entry.id],
      ];
      for (const [label, value] of fields) {
        if (value !== null && value !== undefined && value !== "") rows.append(el("dt", label), el("dd", String(value)));
      }
      page.append(rows);
      if (entry.description) {
        const source = el("section",null,{class:"game-description", "aria-label":"In-game description"});
        source.append(el("p", "In-game description", {class:"eyebrow"}), el("p",entry.description));
        page.append(source);
      }
      if(entry.effectText || entry.notes?.length && entry.kind==="effect") {
        page.append(el("h2","What it changes"));
        if(entry.effectText) page.append(el("p",entry.effectText));
        else entry.notes.forEach((text,i)=>page.append(el("p",(entry.notes.length>1?`Variant ${i+1}: `:"")+text.replace(/,\s*/g," · "))));
      }
      if(entry.condition) {
        const c=entry.condition, speed=c.alias==="ConBuffStats";
        const adjusted=["ConWeakness","ConBane"].includes(c.alias);
        if(conditionPreview(c,100,"SpSpeedUp")) {
          const fields={power:[adjusted?"Adjusted power after target modifiers":"Effect power",100,1,10000]};
          if(speed) fields.variant=["Effect",[["SpSpeedUp","Speed"],["SpSpeedDown","Slow"]]];
          page.append(mechanicsPanel("Fresh effect duration","Assumes a successful application. Does not predict resistance or refresh an existing effect.",fields,
            ({power,variant})=>[resultFacts([["Turns",conditionPreview(c,power,variant).duration]])],
            [`Base turns: ${c.duration}, with integer division. p = the entered power.`,speed?"Only Slow caps the base at 999. Both then halve the result, rounding down.":c.durationMax==="999"?"Maximum 999 turns.":"No duration cap in the source row."]));
        } else if(c.duration) page.append(resultFacts([["Source duration expression",c.duration]]),el("p","Special application rules have not been verified.",{class:"small muted"}));
      }
      if(entry.process) {
        const p=entry.process;
        const target=id=>link(data.database[id].name,databaseLink(id,data.database[id].kind));
        const inputs=p.inputs.map((slot,i)=>{
          const choices=el("span");
          slot.forEach((id,j)=>{if(j) choices.append(" or ");choices.append(getEntry(data,id)?target(id):id);});
          return [`Input ${i+1}`,choices];
        });
        page.append(resultFacts([["Station",p.station?target(p.station):entry.category],...inputs,
          ["Output",p.output?target(p.output):"Special operation"],["Quantity field",p.rawYield]]));
        if(p.literal && p.quantity) {
          page.append(mechanicsPanel("Batch planner","Uses the fixed output per operation. Each input row is one separate slot.",
            {needed:["Desired output",10,1,100000]},({needed})=>{
              const runs=Math.ceil(needed/p.quantity);
              const totals=new Map();
              for(const options of p.inputs) {
                const key=options.map(ref=>data.database[ref].name).join(" or ");
                totals.set(key,(totals.get(key)??0)+runs);
              }
              return [resultFacts([["Operations",runs],["Total output",runs*p.quantity],["Surplus",runs*p.quantity-needed],...totals])];
            },["Operations = desired output divided by the fixed recipe yield, rounded up. Repeated slots add together. No speed or skill modifiers assumed."]));
        } else page.append(el("p",p.unavailable?"This source row is marked not implemented.":"Special selectors or variable output: a fixed batch calculation is not verified."));
      }
      if(entry.stationPeers) {
        if(entry.noBaseTile) page.append(el("p","No standalone sprite is assigned in the source table. Availability in play is unconfirmed."));
        if(["thing:cauldron","thing:cauldron2"].includes(id)) page.append(el("p","The cauldron accepts both cauldron and camp pot recipes. Both records use this rule."));
        if(["thing:467","thing:469","thing:oven"].includes(id)) page.append(el("p","These ovens have distinct artwork. Recipe access depends on the station’s base ID, not its appearance."));
        const peers=el("div",null,{class:"catalog-links"});
        for(const ref of entry.stationPeers) peers.append(link(`${entry.name} · ${ref.slice(6)}`,databaseLink(ref,"station")));
        page.append(el("h2","Other records with this name"),peers);
      }
      if(entry.seedOf) {
        const plant=getEntry(data,entry.seedOf);
        page.append(resultFacts([["Grows into",link(plant.name,databaseLink(entry.seedOf,plant.kind))],
          ["Standard random seed pool",entry.randomSeed?"Eligible":"Excluded"],
          ["Base item",link("Seed",databaseLink("thing:seed","seed"))]]));
      }
      if(entry.seedVariant) page.append(link(getEntry(data,entry.seedVariant).name,databaseLink(entry.seedVariant,"seed")));
      if(id==="thing:seed") page.append(el("p","The plant stored on a seed determines what grows. Named seeds are variants of this item."),link("Browse seeds",databaseLink("","seed")));
      if(entry.baseStats) {
        page.append(el("h2","Base attribute fields"),resultFacts(Object.entries(entry.baseStats).map(([id,value])=>{
          const attr=getEntry(data,`attribute:${id}`), label=attributeLabel(id,attr?.name??id);
          if(attr?.icon) label.prepend(el("img",null,{class:"stat-icon",alt:"",src:`icons/${attr.icon}.png`}));
          return [label,value];
        })),el("p","Source values, not the final stats of a generated character.",{class:"small muted"}));
      }
      if(entry.service) {
        const service=entry.service;
        page.append(el("h2",service.label));
        if(service.access) page.append(el("p",service.access));
        if(entry.lessons) page.append(lessonList(entry.lessons));
        const {trait}=service;
        const meal=["Party meal","70"];
        const fee={Chef:meal,Innkeeper:meal,Healer:["Party healing","100"],Appraiser:["Identification per item","50 regular or 750 superior"],
          Informer:["Lock opening","65 × lock level + 75"],Bartender:["Revival","3 × (target level + 5)²"]}[trait];
        if(fee) {
          const fields={charisma:["Charisma",10],skill:["Negotiation",0]};
          const formulas=[`Base: ${fee[1]} orens.`];
          if(trait==="Bartender") fields.level=["Target level",5,1];
          else {
            if(trait==="Informer") fields.level=["Lock level",5,1];
            if(trait==="Appraiser") fields.superior=["Superior appraisal",false];
            fields.member=["Fighter Guild member",false];
            fields.rank=["Guild rank (members only)",0];
            formulas.push("For members, first multiply by 100 / (125 + 2 × rank) and round down.");
          }
          formulas.push("Multiply by 100 / (100 + 1.5 × (half Charisma rounded down + Negotiation)). Round down, minimum 1 oren.");
          page.append(mechanicsPanel("Service price",fee[0],fields,values=>[
            resultFacts([["Cost",`${providerPrice({trait,...values}).toLocaleString('en')} orens`]])
          ],formulas));
        }
        if(service.trait==="Kettle") {
          page.append(link("Loytel · Gold Beneath",databaseLink("chara:loytel","npc")),
            mechanicsPanel("Copy eligibility","Kettle can copy a stolen figure, but not a stolen seed.",{
              kind:["Item type",[["other","Other item"],["seed","Seed"],["figure","Figure"],["slice","Fish slice"]]],
              completed:["Gold Beneath complete",false],survival:["Survival mode",false],crafted:["Crafted",false],
              noSell:["Cannot be sold",false],stolen:["Stolen",false],rune:["Has a rune",false],littleOne:["Little One (1229)",false],
              attuned:["Attuned",false],noCopy:["Has a no-copy effect",false],socket:["Has a nonzero socket value",false]
            },values=>{
              const r=copyCheck(values);
              return [resultFacts([["Shop",r.open?"Unlocked":"Locked"],["Item",r.eligible?"Eligible":"Ineligible"],
                ["Can copy",r.open && r.eligible?"Yes":"No"]])];
            },["Kettle can copy any figure, even a stolen one. For everything else, Kettle won’t take stolen or unsellable items, attuned items, or anything with a rune or Little One (1229). Seeds have no other restrictions. Other items must be crafted and can’t have a no-copy effect or a socket with a nonzero value. Fish slices never qualify. Debug mode unlocks the shop without the quest."]));
        }
        if(!entry.stock && trait.startsWith("Merchant")) page.append(el("p","The shop may be closed or out of stock when you visit.",{class:"small muted"}));
      }
      if(entry.trade || entry.shops) page.append(tradeLinks(entry));
      if(entry.stock || entry.sellers) page.append(stockLinks(entry));
      if(entry.mapSites?.length) {
        const sites=el("div",null,{class:"catalog-links map-sites"});
        for(const ref of entry.mapSites) {
          const town=getEntry(data,ref), count=town.mapCharacters[entry.id];
          sites.append(link(town.name+(count>1?` × ${count}`:""),databaseLink(ref,town.kind)));
        }
        page.append(el("h2","Where to look"),sites,el("p","These are starting locations. Characters may move or be missing in your save.",{class:"small muted"}));
      }
      if(entry.examples?.length) {
        const gallery=el("div",null,{class:"examples",role:"region","aria-label":"Example characters",tabindex:"0"});
        for(const ref of entry.examples) {
          const person=getEntry(data,ref), card=link(person.name,databaseLink(ref,person.kind));
          if(person.icon) card.prepend(el("img",null,{src:`icons/${person.icon}.png`,alt:"",loading:"lazy"}));
          gallery.append(card);
        }
        page.append(el("h2",`Example characters (${entry.examples.length})`),gallery);
      }
      if(entry.identityLinks?.length) {
        const refs=el("div",null,{class:"catalog-links"});
        for(const ref of entry.identityLinks) {
          const target=getEntry(data,ref);refs.append(link(`${target.kind==="race"?"Race":"Class"}: ${target.name}`,databaseLink(ref,target.kind)));
        }
        page.append(refs);
      }
      if(entry.baseWeight!=null) page.append(resultFacts([["Base weight",`${entry.baseWeight/1000} s`]]));
      const links=el("div",null,{class:"catalog-links"});
      if(entry.craftRecipe) links.append(link("Crafting recipe →",`#${new URLSearchParams({view:"crafting",recipe:entry.craftRecipe,q:entry.name})}`));
      if(entry.dishRecipe) links.append(link("Cooking tree →",recipeLink(entry.dishRecipe)));
      if(links.childElementCount) page.append(links);
      for(const [label,ids] of [["Inherited by",entry.innateRaces],["Racial feats",entry.innateFeats],["Fixed-map placements",entry.craftSites],["Produced by",entry.madeBy],["Used in recipes",entry.usedBy]]) {
        if(!ids?.length) continue;
        const list=el("ul",null,{class:"catalog-uses"});
        for(const ref of ids) {
          const item=el("li"), target=getEntry(data,ref);
          item.append(link(target.name,databaseLink(ref,target.kind)));list.append(item);
        }
        page.append(el("h2",`${label} (${ids.length})`),list);
      }
      if (entry.kind === "attribute") {
        page.append(el("h2", "What it changes"), ...entry.mechanics.map(text => el("p", text)));
        const calculator = advancedMechanics(entry);
        if (calculator) page.append(calculator);
        if (entry.id === "attribute:PER") page.append(advancedMechanics(entry, "eyeofmind"));
        if (entry.linkedSkillIds?.length) {
          const skills = el("ul", null, {class:"attribute-skills"});
          for (const id of entry.linkedSkillIds) {
            const skill = getEntry(data, id);
            if (!skill) continue;
            const item = el("li");
            item.append(link(skill.name, databaseLink(id, "skill")));
            skills.append(item);
          }
          page.append(el("h2", "Skills governed by this stat"), skills);
        }
        if (entry.id === "attribute:piety") page.append(link("Worship mechanics →", "#view=worship"));
        page.append(el("p", `Stable runtime reference: ${entry.runtime}. The examples describe individual formula steps, not every modifier.`, {class:"small"}));
      }
      if (entry.kind === "skill") {
        const parent = getEntry(data, entry.governingAttribute);
        page.append(el("h2", "What it changes"));
        if (parent) {
          const line = el("p", "Governing attribute: ");
          line.append(link(parent.name, databaseLink(parent.id, "attribute")));
          page.append(line);
        }
        const weapon = weaponMode(entry.evidence.key);
        const calculator = advancedMechanics(entry);
        if (weapon) page.append(weaponSkillPanel(entry, weapon));
        if (calculator) page.append(...[calculator].flat());
        if (["skill:armorLight","skill:armorHeavy"].includes(entry.id)) page.append(advancedMechanics(entry, "armorProtection"));
        if (entry.mechanics.length) page.append(...entry.mechanics.map(text => el("p", text)));
        else if (!weapon && !calculator) page.append(el("p", "Exact effects and training conditions haven’t been verified for this profile yet.", {class:"small"}));
        const practice = entry.practice ?? (entry.category === "Crafting" && entry.id !== "skill:building" ? "Craft a recipe that uses this skill. The standard crafting task awards practice during work and again after making an item." : null) ?? ({digging:"Dig eligible floors or bridges. Digging practice is awarded during progress; some completed floor removals also give an award based on material hardness.", gathering:"Harvest eligible objects. When the game uses Gathering for that action, completing it grants Gathering experience. Reaping seeds also awards separate Farming experience.",twowield:"Land an eligible first attack while using the Dual Wield style. The attack code awards style experience on that strike; later attacks in the same sequence do not each give the same style award.", reading:"Finish reading a spellbook. The game awards Literacy experience on completion, not on the individual progress rolls.", swimming:"Move through water that can cause suffocation. The game can award Swimming experience on those steps and while the Suffocation condition ticks on local maps.", riding:"At Riding 1, use Ride on an eligible faction ally. While mounted, Riding receives a periodic award every 50 turns; the base award is lower on the world map, and the mount’s affinity stage adds to it.", parasite:"At Symbiosis 1, use Host on an eligible faction ally. While hosting an ally, Symbiosis receives a periodic award every 50 turns; the base award is lower on the world map, and the ally’s affinity stage adds to it."})[entry.id.split(":")[1]];
        if (practice) page.append(el("h2", "How to train it"), el("p", practice));
        if (calculator && !practice && !["skill:regeneration","skill:meditation","skill:manaCapacity","skill:travel","skill:stealth","skill:appraising","skill:memorization","skill:lockpicking","skill:disarmTrap"].includes(entry.id)) {
          page.append(el("p", "The calculator covers the effect; this page does not yet document its training conditions.", {class:"small"}));
        }
        if (entry.teacher) page.append(trainingPanel(entry));
        if (entry.milestones.length && entry.id !== "skill:twowield") {
          const list = el("ul");
          for (const milestone of entry.milestones) list.append(el("li", `Level ${milestone.level} — ${milestone.label}`));
          page.append(el("h2", "Skill milestones"), list);
        }
        if (["skill:reading","skill:memorization","skill:stealth","skill:spotting"].includes(entry.id)) {
          const counterpart = {reading:["memorization","Memorization: how much spell stock you gain"],memorization:["reading","Literacy: check your odds of reading a spellbook"],stealth:["spotting","Spot Hidden: the observer’s skill"],spotting:["stealth","Stealth: the target’s skill"]}[entry.id.split(":")[1]];
          const related = el("p",null);
          related.append(link(counterpart[1],databaseLink(`skill:${counterpart[0]}`,"skill")));
          page.append(related);
        }
        if (entry.links.length) {
          const list = el("ul");
          for (const item of entry.links) {
            const row = el("li");
            row.append(link(item.label, item.href));
            list.append(row);
          }
          page.append(el("h2", "Tools and guides"), list);
        }
        if (entry.runtime) page.append(el("p", `Stable runtime reference: ${entry.runtime}.`, {class:"small"}));
      }
      if (entry.action) {
        const a = entry.action;
        if (a.preview === "combatCondition") {
          const alias=entry.id.split(":")[1], bane=alias==="SpBane", weak=alias==="SpWeakness", hex=bane||weak, hero=alias==="SpHero";
          const fields={level:["Effective spell level",20],enhance:["Enhance Spell",0,-1000],antiMagic:["Anti Magic",0]};
          if(hex) Object.assign(fields,{casterLearning:["Caster Learning",40],will:["Target Will",40],veilPower:["Target Holy Veil power (0 if absent)",0],powerful:["Target uses the powerful-status rule",false]});
          if(bane) fields.learning=["Target Learning",40];
          if(weak) Object.assign(fields,{pv:["Target PV without Weakness",100,-10000],dv:["Target DV without Weakness",60,-10000]});
          const intro=hero?"Hero grants Strength and Dexterity and clears or blocks fear and confusion. This preview shows the initial effect of a fresh player cast.":
            !hex?"Holy Veil clears or blocks fear, helps resist ordinary hexes, and has an 80% chance to block a curse when that check is reached.":
            bane?"Bane lowers Luck and weapon hit score. The chance shown is for the hex roll after a successful cast, not the chance of hitting with a weapon or overcoming every defense.":
            "Weakness halves positive PV and DV, but doubles negative values. The chance shown is for the hex roll after a successful cast, not a guarantee of application.";
          const math=hero?"Duration = truncate(power/4) + 10; each attribute bonus = truncate(power/30) + 5.":
            !hex?"Duration = truncate(power/6) + 5. Holy Veil adds 5 × its power to the defense numerator of the ordinary hex roll, and divides the fallback threshold by five.":
            `Initial hex defense = truncate((target Will × (powerful ? 20 : 5) + 5 × Holy Veil power) / 20). If the power roll is below defense, make a 0–99 fallback roll; it passes on a result at or below its threshold. Start that threshold at 10 + truncate(curved caster Learning / 10); halve for powerful targets, divide by five for Holy Veil, then cap at 40 for powerful targets or 90 otherwise. If the hex roll passes, scale condition power by 100 / (100 + target ${bane?"Learning":"Will"}) and truncate. At positive condition power, duration = min(999, truncate(condition power/50) + 10).`;
          page.append(mechanicsPanel(`${entry.name} calculator`,intro,fields,v=>{
            const r=combatCondition({...v,alias});
            return [resultFacts([[hex?"Condition power if applied":"Spell power",r.power],
              ...(hex?[["Chance to pass the hex roll",percent(r.hexPass)]]:[]),["Initial duration",r.turns?`${r.turns} turns`:"No effect"],
              ...(hero?[["Strength bonus",r.str],["Dexterity bonus",r.dex]]:bane?[["Luck modifier",r.luck],["Weapon hit-score multiplier",`×${r.hitFactor}`]]:
                weak?[["PV with Weakness",r.pv],["DV with Weakness",r.dv]]:[["Curse block when checked",percent(r.curseBlock)]])])];
          },["Uses the same ordinary player spell-power calculation as Speed. Outputs assume a fresh successful cast and ordinary application, with no accumulated condition resistance or special effects that cancel the status.",math,
            ...(hex?[bane?"Bane applies −50 − truncate(condition power/3) Luck and truncates weapon hit score × 0.75 at its combat step. Learning uses the game's curve starting at 100, stepping by 50 with 75% retained excess.":"Weakness divides positive PV and DV by two, truncating, and doubles nonpositive values. Learning uses the game's curve starting at 100, stepping by 50 with 75% retained excess."]:[]),
            "Stable sources: Ability.GetPower, ActEffect.ProcAt, Chara.AddCondition, AttackProcess.Prepare and the pinned condition row."]),evidence(a.conditionEvidence,"Pinned condition row"));
        }
        if (a.preview === "speed") {
          const alias=entry.id.split(":")[1], possession=alias==="ActLulwyTrick";
          const fields=possession?{level:["Effective Possession level",5]}:
            {level:["Effective spell level",20],enhance:["Enhance Spell",0,-1000],antiMagic:["Anti Magic",0]};
          page.append(mechanicsPanel("Speed effect calculator", possession
            ? "Lulwy’s Possession grants a larger Speed bonus for seven turns. Enter the effective technique level shown in game; this calculator does not determine your level from piety."
            : "Preview the Speed change and initial duration from a successful player cast on a target without an existing copy of the effect. This is a Speed stat change, not a percentage or a cast-success prediction.", fields,
            v=>{const r=speedAction({...v,alias});return [resultFacts([["Action power",r.power],
              ["Speed modifier",`${r.modifier>0?"+":"−"}${Math.abs(r.modifier)}`],["Initial duration",`${r.turns} turns`]])];},
            ["Start with 8 × effective action level + 50. At each threshold 400, 500, and so on, retain 75% of excess and truncate; stop when the threshold is not exceeded or after 10 steps.",
              possession? "Possession is a technique: Enhance Spell and Anti Magic do not multiply its power. Speed bonus = 100 + 2 × truncated square root of power; duration is always 7 turns."
                : "Multiply power by max(1, 100 + Enhance Spell − Anti Magic) ÷ 100, truncate, and cap at 214748364. Speed adds and Slow subtracts truncate(1.5 × √power + 20) Speed. Start with truncate(power ÷ 8) + 5 turns, cap at 999 for Slow only, then halve and truncate.",
              "Stable runtime: Ability.GetPower, ActEffect.ProcAt, ConBuffStats.CalcValue/EvaluateTurn and BaseCondition.EvaluateTurn."]),
            evidence(a.conditionEvidence,"Pinned Speed condition row"));
        }
        if (a.preview === "heal") page.append(mechanicsPanel("Healing spell calculator", "Preview the healing roll from a normal player cast, before the recipient’s healing modifiers or missing-HP limit. This does not model casting against an undead target, item-based healing, or condition removal.",
          {level:["Effective spell level",20],attribute:["Caster’s effective Will",40],enhance:["Enhance Spell",0,-1000],antiMagic:["Anti Magic",0],healing:["Caster’s healing enhancement",0,-1000]},
          v=>{const r=healingSpell({...v,alias:entry.id.split(":")[1]});return [resultFacts([["Spell power",r.power],["Healing dice before enhancement",`${r.dice}d${r.sides}${r.bonus?`+${r.bonus}`:""}`],["HP roll bounds after caster enhancement",`${r.min}–${r.max}`]])];},
          ["Start with 8 × effective spell level + 50. Above thresholds 400, 500, and so on, retain 75% of excess and truncate; stop when the threshold is not exceeded or after 10 steps. Multiply by max(1, 100 + Enhance Spell − Anti Magic) ÷ 100 and truncate, then cap at 214748364.",`This spell’s dice use count ${a.diceFields[0]}, sides ${a.diceFields[1]}, and bonus ${a.diceFields[2]}. Here p is spell power, e is caster Will, and divisions truncate. After rolling, multiply by max(0, 100 + healing enhancement) ÷ 100 and truncate. Stable source: Ability.GetPower, ActEffect.ProcAt (Heal), Dice.Create and calc.csv.`]));
        if (["missile","breath"].includes(a.preview)) {
          const breath=a.preview==="breath";
          page.append(mechanicsPanel(breath?"Breath damage calculator":"Missile damage calculator", breath
            ? "Raw roll per affected target, before resistance and friendly-fire rules. Breath is an ability, not a spell. It projects forward in a cone."
            : "Raw roll per missile hit, before resistance. The barrage can revisit a tile or spread across the selected tile and nearby visible targets; this is not total damage for one cast.",
            {level:["Effective action level",20],attribute:[`Caster’s effective ${a.attribute || "governing stat"}`,30],enhance:["Enhance Spell",0,-1000],...(!breath?{antiMagic:["Anti Magic",0]}:{})},
            v=>{const r=areaDamageAction({...v,family:a.preview});return [resultFacts([["Action power",r.power],["Damage dice",`${r.dice}d${r.sides}${r.bonus?`+${r.bonus}`:""}`],["Raw damage roll bounds",`${r.min}–${r.max}`]])];},
            [breath?"Apply the player power curve to 8 × effective action level + 50, then multiply by max(1, 100 + Enhance Spell) ÷ 100 and truncate. Anti Magic does not subtract from this ability’s power.":"Use ordinary player spell power, including both Enhance Spell and Anti Magic. The barrage checks the 6 + random(7) loop bound anew on each iteration, rather than rolling one uniform barrage size.",
              `Pinned dice formula: count ${a.diceFields[0]}, sides ${a.diceFields[1]}, bonus ${a.diceFields[2]||"0"}. Here p is power and e is the caster’s effective governing stat. Divisions truncate.`,"Stable source: Ability.GetPower, ActEffect.ProcAt/DamageEle and Dice.Create."]),evidence(a.calcEvidence,"Pinned damage calculation"));
        }
        if (a.preview === "arrow") page.append(mechanicsPanel("Arrow spell damage calculator", `Preview the raw ${a.element || "elemental"} damage roll when a player casts this spell. The target’s resistance and later damage modifiers still apply.`,
          {level:["Effective spell level",20],attribute:[`Caster’s effective ${a.attribute || "governing stat"}`,30],enhance:["Enhance Spell",0,-1000],antiMagic:["Anti Magic",0]},
          v=>{const r=arrowSpell(v);return [resultFacts([["Spell power",r.power],["Damage dice",`${r.dice}d${r.sides}${r.bonus?`+${r.bonus}`:""}`],["Raw damage roll bounds",`${r.min}–${r.max}`]])];},
          ["Start with 8 × effective spell level + 50. Above thresholds 400, 500, and so on, retain 75% of the excess and truncate; stop when the threshold is not exceeded or after 10 steps. Multiply by max(1, 100 + Enhance Spell − Anti Magic) ÷ 100 and truncate, then cap at 214748364. This is the player formula, not the NPC floor or the power from a device.","With spell power P and effective governing stat E, roll max(1, 1 + truncate(P/160) + truncate(E/30)) dice of max(1, 8 + truncate(P/12)) sides and add truncate(P/25). This is the raw roll, not a hit or cast-success prediction. Luck changes roll selection; large dice counts use a bounded approximation. Stable source: Ability.GetPower, ActEffect.DamageEle, Dice.Create and calc.csv:arrow_."]));
        page.append(el("h2","Action reference"), resultFacts([["Class",a.engineType],["Element",a.element || "Not specified"],["Governing stat or skill",a.attribute || "Not specified"],["Target field",a.target || "Not specified"],["Base cost field",a.baseCost ?? "Not specified"]]),
          el("p","These are base values. The actual cost, damage and range can change.",{class:"small"}));
      }
      if (entry.gearSource) {
        const g=entry.gearSource;
        page.append(el("h2","Equipment reference"), resultFacts([["Gear family",entry.family],["Default material",g.material],
          ["Source weight field",`${g.weight/1000} s`],["Attack type",g.attackType],["Offense fields",g.offense],["Defense fields",g.defense]]),
          el("p","These are item-row values, before material, quality, upgrades or rolled modifiers. A blank field is not a zero stat, and source level is not an equip requirement.",{class:"small"}),
          evidence(g.materialEvidence,"Pinned default material"));
      }
      if (entry.kind === "creature") page.append(el("p", "Source level is not a confirmed minimum spawn level. Drop tables are not verified in this slice."));
      if (entry.npcReference) {
        const npc=entry.npcReference, zone=npc.location && getEntry(data,npc.location);
        page.append(el("h2","Role and dialogue"),el("p",npc.role),
          resultFacts([["Early dialogue location", zone ? link(zone.name,databaseLink(zone.id,"location")) : "Not verified"],
            ["Stable dialogue source",`${npc.workbook}${npc.branch ? ` · ${npc.branch}` : ""}`]]));
        if(zone) page.append(el("p","They may move later in the story.",{class:"small muted"}));
      }
      if (entry.kind === "location") {
        page.append(el("p", entry.locationType === "Random Nefia type"
          ? "This type of dungeon can appear in different places. The listed level isn’t a minimum danger level or an entry requirement."
          : "The listed level doesn’t tell you how dangerous each floor is or what level you need to enter."));
      }
      if(entry.festival) {
        const {month,shops}=entry.festival;
        const section=el("section",null,{class:"festival-calendar"});
        section.append(el("h2",`${festivalMonths[month]} festival`),
          el("p","The festival runs all month on the ground level. These shops can sell local festival items if you find them here."));
        for(const ref of shops) {
          const shop=data.database[ref];
          const row=el("p");
          row.append(link(shop.name,databaseLink(ref,shop.kind))," · ");
          const local=shop.stock.filter(x=>x.town===entry.id);
          local.forEach(({item},i)=>{
            if(i) row.append(", ");
            const target=data.database[item];
            row.append(stockItemLink(item,local));
          });
          section.append(row);
        }
        page.append(section);
      }
      if(entry.mapCharacters) {
        const people=Object.entries(entry.mapCharacters).map(([ref,count])=>({ref,count,person:getEntry(data,ref)}))
          .sort((a,b)=>a.person.name.localeCompare(b.person.name,"en"));
        const filter=el("input",null,{type:"search",placeholder:"Find a character or role","aria-label":"Filter map characters",id:"map-filter"});
        const services=el("input",null,{type:"checkbox",id:"map-services"});
        const toggle=el("label"," Documented services only",{class:"weapon-check"});
        toggle.prepend(services);
        const list=el("div",null,{class:"map-roster",role:"region","aria-label":"Map characters",tabindex:"0"});
        function showRoster() {
          const q=filter.value.trim().toLowerCase();
          list.replaceChildren();
          for(const {ref,count,person} of people) {
            if(services.checked && !person.service) continue;
            if(![person.name,ref,person.service?.label,...person.aliases].join(" ").toLowerCase().includes(q)) continue;
            const card=link(person.name+(count>1?` × ${count}`:""),databaseLink(ref,person.kind));
            if(person.service) card.append(el("span",person.service.label,{class:"small muted"}));
            if(person.icon) card.prepend(el("img",null,{class:"catalog-sprite",src:`icons/${person.icon}.png`,alt:"",loading:"lazy"}));
            list.append(card);
          }
          if(!list.childElementCount) list.append(el("p","No matching character."));
          list.scrollTop=0;
        }
        filter.addEventListener("input",showRoster);
        services.addEventListener("change",showRoster);
        showRoster();
        page.append(el("h2",`Characters (${people.length} types)`),filter,toggle,list,
          el("p",`Who you’ll find here can change as you play.`,{class:"small muted"}));
      }
      if (entry.stations?.length) {
        const routes={"thing:millstone":"thing:dough_bread","thing:smelter":"thing:ingot"};
        page.append(el("h2","Stations on the fixed map"),resultFacts(entry.stations.map(({item,count})=>{
          const label=`${name(item)} × ${count}`;
          const route=routes[item]?link("See processing route →",`#${new URLSearchParams({view:"farm",q:routes[item]})}`)
            : ["thing:factory_tinker","thing:factory_wood"].includes(item)?link(item==="thing:factory_tinker"?"See tinkering recipes →":"See carpentry recipes →",`#${new URLSearchParams({view:"crafting",q:item})}`):"Placed station";
          return [label,route];
        })),el("p",`Verified in ${entry.stationMap.map}. Ownership, access, and changes in your save can affect use. This is not a full list of town services.`,{class:"small muted"}));
      }
      if (entry.kind === "plant" && entry.id.startsWith("obj:")) page.append(el("p", "This is a map object, not the item in your pack. The base harvest field is not a player skill threshold or a yield guarantee."));
      if (entry.kind === "material") page.append(el("p", "Material tier and hardness are source values, not mining level or a promise of availability."));
      if (entry.id === "thing:wheat") {
        page.append(link("Wheat acquisition and cooking notes", "#dish=recipe%3A734&ingredient=thing%3Awheat"));
      }
      if (entry.related?.length) {
        page.append(el("h2", "Related entries"));
        const relatedList = el("ul");
        for (const related of entry.related) {
          const record = getEntry(data, related);
          if (!record) continue;
          const row = el("li");
          row.append(link(`${record.name} — ${record.category ?? databaseCategories[record.kind]}`, databaseLink(record.id, category, query)));
          relatedList.append(row);
        }
        page.append(relatedList);
      }
      if (entry.kind === "god") {
        page.append(el("h2", "Offering categories"));
        const offerings = el("ul");
        for (const item of entry.offerings) offerings.append(el("li", item));
        page.append(offerings, el("p", "These are source categories, not a complete list of every eligible offering."));
        page.append(link("Worship mechanics →", "#view=worship"));
        if (entry.worshipAccess === "notJoinable") {
          page.append(el("h2", "Worship availability"),
            el("p", "You cannot join this faith through the normal altar worship interaction in this build."),
            el("h3", "Bonus coefficients in the game data"),
            el("p", "These are source coefficients, not active player bonuses or obtainable rewards.", {class:"small"}),
            resultFacts(entry.nominalBonuses.map(stat => [stat.name,stat.value])),
            el("h3", "Prayer rewards"), el("p", "No standard apostle or artifact reward is defined."));
        } else if (entry.worshipAccess === "sacredTwilight") {
          page.append(el("h2", "Worshipping the Void"),
            el("p", "Without Sacred Twilight, Eyth grants no faith bonuses and blocks ordinary offerings at non-branch altars. Set Sacred Twilight to at least rank 1 to preview the bonuses."),
            el("h3", "Artifacts and offerings"),
            el("p", "There is no standard apostle or artifact prayer reward. With Sacred Twilight, a Void follower can offer an existing divine artifact at a Void altar to reforge it and retune it to Eyth. This is not a way to receive a new reward at 30 piety."),
            worshipPanel(entry.faithPreview));
        }
        if (entry.worship) {
          const altar = entry.worship.altar;
          page.append(el("h2", "Altars"), el("p", `Documented altar locations: ${altar.locations.join(" and ")}.`),
            el("p", `Standard altar material: ${altar.material} · Typical standard altar weight: ${altar.weight} s`),
            ...(altar.fixedVariant ? [el("p", `Fixed map variant: ${altar.fixedVariant.name} (${altar.fixedVariant.material}). The standard altar weight does not describe this fixed variant.`, {class:"small"}),
              evidence(altar.fixedVariant.evidence, "Fixed altar item row")] : []),
            ...(altar.maps?.length ? [el("p", `Placement verified in installed map data: ${altar.maps.join(", ")}.`, {class:"small"})] : []),
            evidence({url:altar.source}, "Altar location reference"),
            worshipPanel(entry.worship));
        }
      }
      if (entry.farmTarget) {
        for(const m of visibleMethods(data,entry.farmTarget).filter(m=>m.kind==="harvest" || m.kind==="removal")) {
          page.append(el("h2",m.title),el("p",m.details[0]),link(getEntry(data,m.seed).name,databaseLink(m.seed)),el("span"," · "));
        }
        const routes=visibleMethods(data,entry.farmTarget).filter(m=>m.kind==="gather");
        if(routes.length) {
          page.append(el("h2","Where to gather"));
          for(const m of routes) page.append(el("h3",m.title),el("p",m.details[0]),evidence(m.evidence,m.evidence.label));
          if(routes.some(m=>m.hugeRock)) page.append(el("p","Area danger requirement unknown. Check your pickaxe in Farm Picker."));
        }
        const label = {gear:"How to obtain it", creature:"Where to look for it", location:"Obsidian source notes", material:"Check acquisition notes"}[entry.kind];
        page.append(link(label??"Acquisition notes", `#${new URLSearchParams({view:"farm", q:entry.farmTarget})}`), el("span", " · "));
      } else if (!entry.sellers && (entry.kind === "gear" || entry.kind === "creature")) page.append(el("p", "We haven’t confirmed where to find this yet.", {class:"small"}));
      page.append(evidence(entry.evidence, "Pinned Stable row"));
      if (entry.categoryEvidence) page.append(el("span", " · "), evidence(entry.categoryEvidence, "Category and slot source"));
    }
    main.replaceChildren(page);
    heading.focus();
    return;
  }
  const search = el("input", null, {id:"db-search", type:"search", autocomplete:"off", placeholder:"Filter these entries…"});
  search.value = query;
  const filter = el("select", null, {id:"db-category"});
  for (const [key,label] of Object.entries(databaseCategories)) filter.append(el("option", label, {value:key}));
  filter.value = category;
  const sub = el("select", null, {id:"db-group"});
  function syncGroups(preferred) {
    const groups = [...new Set(findEntries(data, "", filter.value).map(subgroup))].sort((a,b) => a.localeCompare(b,"en"));
    sub.replaceChildren(el("option", "All subcategories", {value:""}), ...groups.map(x => el("option", x, {value:x})));
    sub.value = groups.includes(preferred) ? preferred : "";
  }
  syncGroups(group);
  const status = el("p", null, {role:"status", class:"small"});
  const table = el("table", null, {class:"db-table", "aria-label":"Database entries"});
  const header = el("tr");
  const body = el("tbody");
  const head = el("thead");
  head.append(header);
  table.append(head,body);
  const headings = [["name", "Page title"], ["category", "Category"], ["group", "Subcategory"]].map(([key,title]) => {
    const th = el("th", null, {scope:"col"});
    const button = el("button", null, {type:"button"});
    button.addEventListener("click", () => { direction = sort === key ? -direction : 1; sort = key; update(); });
    th.append(button);
    header.append(th);
    return {key,title,th,button};
  });
  const title = el("h1", null, {tabindex:"-1"});
  const pager=el("div",null,{class:"catalog-links"});
  let offset=0;
  const pageSize=80;
  function update(keepPage=false) {
    if(keepPage!==true) offset=0;
    const kind = filter.value;
    const query = search.value.trim();
    const group = sub.value;
    const entries = sortEntries(findEntries(data, query, kind).filter(entry => !group || subgroup(entry) === group), sort, direction);
    title.textContent = kind === "all" ? "Database" : databaseCategories[kind];
    pager.replaceChildren();
    if(entries.length>pageSize) {
      for(const [label,delta] of [["← Previous",-pageSize],["Next →",pageSize]]) {
        const button=el("button",label,{type:"button"});
        button.disabled=offset+delta<0 || offset+delta>=entries.length;
        button.addEventListener("click",()=>{offset+=delta;update(true);status.focus({preventScroll:true});});
        pager.append(button);
      }
    }
    body.replaceChildren(...entries.slice(offset,offset+pageSize).map(entry => {
      const row = el("tr");
      const name = el("td");
      const titleLink=link(entry.name, databaseLink(entry.id, kind, query, group, sort, direction));
      if(entry.icon) {
        const sprite=el("img",null,{class:"catalog-sprite",src:`icons/${entry.icon}.png`,alt:"",loading:"lazy",decoding:"async"});
        sprite.addEventListener("error",()=>sprite.remove(),{once:true});titleLink.prepend(sprite);
      }
      name.append(titleLink);
      if(entry.stationPeers || entry.seedOf && ["weed seed","mushroom tree seed","white flower seed"].includes(entry.name))
        name.append(el("small",` · ${entry.id.split(":")[1]}${entry.noBaseTile?" · no base sprite":""}`,{class:"muted"}));
      row.append(name, el("td", databaseCategories[entry.kind]), el("td", subgroup(entry)));
      return row;
    }));
    for (const {key,title,th,button} of headings) {
      button.textContent = `${title}${sort === key ? (direction === 1 ? " ↑" : " ↓") : ""}`;
      if (sort === key) th.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    }
    status.tabIndex=-1;
    status.textContent = entries.length>pageSize ? `${offset+1}–${Math.min(offset+pageSize,entries.length)} of ${entries.length} entries` : entries.length ? `${entries.length} ${entries.length === 1 ? "entry" : "entries"}` : "No matching entries.";
  }
  search.addEventListener("input", update);
  filter.addEventListener("change", () => { syncGroups(""); update(); });
  sub.addEventListener("change", update);
  const controls = el("div", null, {class:"db-controls"});
  for (const [input,text] of [[search, "Filter results"], [filter,"Category"], [sub,"Subcategory"]]) {
    const group = el("div");
    group.append(el("label",text,{for:input.id}), input);
    controls.append(group);
  }
  page.append(title, controls, status, pager, table);
  main.replaceChildren(page);
  update();
}

let genePasteController;
function renderGenes() {
  const store="elin.gene-library.v1";
  const page=el("section",null,{class:"crafting gene-page"});
  const input=el("textarea",null,{id:"gene-text",rows:"8",placeholder:"Recognized tooltip text will appear here."});
  const picker=el("input",null,{id:"gene-screenshot",type:"file",accept:"image/png,image/jpeg,image/webp"});
  const imageStatus=el("p",null,{role:"status",class:"gene-image-status"});
  const preview=el("canvas",null,{class:"gene-crop-preview","aria-label":"Tooltip preview. Drag around the tooltip to crop."});
  const scan=el("button","Read screenshot",{type:"button"});
  const clearCrop=el("button","Use whole image",{type:"button"});
  const imageTools=el("div",null,{class:"gene-image-tools",hidden:""});
  const scanActions=el("div",null,{class:"gene-actions"});scanActions.append(scan,clearCrop);
  scanActions.append(infoTip("How to crop a DNA tooltip","Drag a box around the tooltip, then select Read screenshot."));
  imageTools.append(preview,scanActions);
  let image=null, crop=null, start=null, busy=false;
  const review=el("div",null,{"aria-live":"polite"});
  const library=el("div",null,{"aria-live":"polite"});
  const status=el("p",null,{role:"status"});
  const search=el("input",null,{type:"search",id:"gene-search",placeholder:"e.g. Ice Arrow"});
  const filter=el("select",null,{id:"gene-filter"});
  for(const [value,name] of [["all","All genes"],["available","Available"],["implanted","Implanted"]]) filter.append(el("option",name,{value}));
  const grade=el("select",null,{id:"gene-grade"});
  for(const [value,name] of [["all","All grades"],...["S","A","B","C","D"].map(t=>[t,t]),["pending","Not graded"]])
    grade.append(el("option",name,{value}));
  const libraryStatus=el("p",null,{role:"status",class:"gene-library-status small"});
  const save=el("button","Save reviewed gene",{type:"button",disabled:""});
  let records=[], staged=null;
  try {const raw=JSON.parse(localStorage.getItem(store)??"[]");if(Array.isArray(raw))records=raw;} catch {libraryStatus.textContent="Could not read the local library.";}
  function write(next) {
    try {localStorage.setItem(store,JSON.stringify(next)); records=next; drawLibrary();return true;}
    catch {libraryStatus.textContent="The browser could not save this change. The library was not modified.";return false;}
  }
  function tierBadge(tier, overall=false) {
    return el("span",tier??"—",{class:`gene-tier${overall?" gene-tier-overall":""}`,"data-tier":tier??"pending",role:"img","aria-label":tier?`${overall?"Overall grade":"Trait grade"} ${tier}`:"Not graded"});
  }
  function details(gene) {
    const evaluation=gradeGene(resolveGene(gene,data.geneEffects));
    const block=el("div",null,{class:"gene-result"});
    const heading=el("header",null,{class:"gene-result-heading"});
    const text=el("div");
    const cost=gene.cost==null?"Feat points unknown":`${gene.cost} feat points`;
    const slots=gene.slots==null?"Gene slots unknown":`${gene.slots} gene ${gene.slots===1?"slot":"slots"}`;
    const state=gene.implanted===undefined?"":gene.implanted?" · Implanted":" · Available";
    text.append(el("h3",gene.title??"Gene title not recognized"),el("p",`${cost} · ${slots}${state}`,{class:"gene-meta"}));
    heading.append(tierBadge(evaluation.tier,true),text);
    if(!evaluation.tier) heading.append(infoTip("Why this gene is not graded",evaluation.reason));
    block.append(heading);
    const list=el("ul",null,{class:"gene-traits",role:"list"});
    for(const e of evaluation.effects) {
      const li=el("li",null,{class:"gene-trait"}), match=e.match;
      const name=`${e.name}${e.value==null||match?.group==="slot"?"":` ${e.value>=0?"+":""}${e.value}`}`;
      const title=el("div",null,{class:"gene-trait-heading"});
      title.append(tierBadge(e.uncertain?null:e.tier),match?.route?link(name,databaseLink(match.route)):el("strong",name));
      if(!e.uncertain && (e.match?.group !== "slot" || e.match.id === 35))
        title.append(infoTip(`Grading tip for ${e.name}`,e.reason));
      li.append(title);
      const explanation=e.explanation || (match?.group!=="attribute"&&match?.notes?.length&&match.notes.every(n=>!/^@|#calc|#ele|#1/.test(n))?match.notes.join("; "):match?.description);
      if(explanation) li.append(el("p",explanation));
      if(e.uncertain) li.append(el("p",`Check reading: ${e.raw}`,{class:"gene-warning"}));
      list.append(li);
    }
    for(const raw of gene.unclassified) list.append(el("li",`Check reading: ${raw}`,{class:"gene-trait gene-warning"}));
    if(list.childElementCount) block.append(list);
    return block;
  }
  function drawLibrary(){
    dismissPreview?.();
    const resolved=records.map(g=>resolveGene(g,data.geneEffects));
    const results=findGenes(resolved,search.value,filter.value,grade.value);
    library.replaceChildren(el("p",`${results.length} of ${records.length} saved genes`));
    for(const gene of results){
      const item=el("section",null,{class:"gene-saved"});
      const implant=el("button",gene.implanted?"Mark available":"Mark implanted",{type:"button"});
      const remove=el("button","Delete gene",{type:"button"});
      implant.addEventListener("click",()=>write(records.map(g=>g.id===gene.id?{...g,implanted:!g.implanted}:g)));
      remove.addEventListener("click",()=>{if(confirm(`Delete ${gene.title}?`))write(records.filter(g=>g.id!==gene.id));});
      const actions=el("div",null,{class:"gene-actions"});actions.append(implant,remove);
      const note=el("input",null,{type:"text",maxlength:String(recipientLimit),value:gene.recipient??"",placeholder:"e.g. Mia — planned"});
      const saveNote=el("button","Save note",{type:"submit"});
      const form=el("form",null,{class:"gene-recipient"});
      const label=el("label","Recipient note");label.append(note);
      form.append(label,saveNote);
      form.addEventListener("submit",event=>{
        event.preventDefault();
        if(write(records.map(g=>g.id===gene.id?{...g,recipient:note.value.trim()}:g))) {
          libraryStatus.textContent="Recipient note saved.";
          const next=[...library.querySelectorAll('.gene-saved')].find(item=>item.dataset.id===gene.id);
          (next?.querySelector('.gene-recipient input')??search).focus({preventScroll:true});
        }
      });
      item.dataset.id=gene.id;
      item.append(details(gene),form,actions);library.append(item);
    }
  }
  const analyze=el("button","Review tooltip",{type:"button"});
  function reviewText(){
    dismissPreview?.();
    staged=resolveGene(parseGene(input.value),data.geneEffects);
    review.replaceChildren(details(staged));
    save.disabled=!staged.title||!staged.effects.length||staged.cost==null||staged.slots==null;
  }
  analyze.addEventListener("click",reviewText);
  async function readImage(forceWhole=false){
    if(!image || busy) return;
    busy=true;picker.disabled=scan.disabled=clearCrop.disabled=true;
    imageStatus.textContent="Loading local text recognition…";
    try {
      const {recognizeTooltip}=await import("./gene-ocr.mjs");
      const result=await recognizeTooltip(image,forceWhole?{x:0,y:0,w:image.width,h:image.height}:crop,({status,progress})=>{
        if(status==="recognizing text") imageStatus.textContent=`Reading screenshot… ${Math.round(progress*100)}%`;
      },text=>{const parsed=parseGene(normalizeGeneOCR(text));return parsed.title&&parsed.cost!=null&&parsed.slots!=null&&parsed.effects.length;});
      input.value=normalizeGeneOCR(result.text);
      if(!forceWhole&&result.region){crop=result.region;repaint();}
      reviewText();
      imageStatus.textContent=save.disabled?"Couldn’t locate a complete gene tooltip. Crop around it and try again.":"Screenshot read. Check the detected effects before saving.";
      correction.open=save.disabled;
    } catch (error) {
      console.warn("Gene OCR could not finish",error);
      imageStatus.textContent="Couldn’t read this screenshot. Try again or choose a cropped image.";
    } finally {busy=false;picker.disabled=scan.disabled=clearCrop.disabled=false;}
  }
  function repaint(){
    const ctx=preview.getContext("2d");ctx.drawImage(image,0,0,preview.width,preview.height);
    if(!crop)return;
    const scale=preview.width/image.width;const x=crop.x*scale,y=crop.y*scale,w=crop.w*scale,h=crop.h*scale;
    ctx.fillStyle="#090f1a99";ctx.fillRect(0,0,preview.width,preview.height);ctx.drawImage(image,crop.x,crop.y,crop.w,crop.h,x,y,w,h);
    ctx.strokeStyle="#d4e5ff";ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
  }
  function imagePoint(event){
    const r=preview.getBoundingClientRect();const clamp=(p)=>Math.max(0,Math.min(1,p));
    return {x:Math.round(clamp((event.clientX-r.left)/r.width)*image.width),y:Math.round(clamp((event.clientY-r.top)/r.height)*image.height)};
  }
  preview.addEventListener("pointerdown",e=>{if(busy)return;start=imagePoint(e);preview.setPointerCapture(e.pointerId);});
  preview.addEventListener("pointerup",e=>{
    if(!start)return;const end=imagePoint(e);const w=Math.abs(end.x-start.x),h=Math.abs(end.y-start.y);
    if(w>=12&&h>=12){crop={x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),w,h};repaint();}
    start=null;
  });
  preview.addEventListener("pointercancel",()=>{start=null;});
  scan.addEventListener("click",()=>readImage());
  clearCrop.addEventListener("click",()=>{crop=null;repaint();readImage(true);});
  async function loadImage(file){
    if(!file || busy)return;
    busy=true;picker.disabled=true;
    try {
      const {decodeScreenshot}=await import("./gene-ocr.mjs");
      const next=await decodeScreenshot(file);
      image?.close();image=next;crop=null;start=null;
      const scale=Math.min(1,900/Math.max(image.width,image.height));preview.width=Math.round(image.width*scale);preview.height=Math.round(image.height*scale);
      repaint();imageTools.hidden=false;
      staged=null;input.value="";review.replaceChildren();save.disabled=true;
    } catch(error){imageStatus.textContent=error.message;return;}
    finally{busy=false;picker.disabled=false;picker.value="";}
    await readImage();
  }
  picker.addEventListener("change",()=>loadImage(picker.files[0]));
  genePasteController=new AbortController();
  document.addEventListener("paste",event=>{
    const file=Array.from(event.clipboardData?.items??[]).find(item=>item.kind==="file"&&item.type.startsWith("image/"))?.getAsFile();
    if(file){event.preventDefault();loadImage(file);}
  },{signal:genePasteController.signal});
  input.addEventListener("input",()=>{dismissPreview?.();staged=null;save.disabled=true;review.replaceChildren();});
  save.addEventListener("click",()=>{
    if(!staged)return;
    if(records.some(g=>g.raw===input.value)&&!confirm("This tooltip is already saved. Keep another copy?"))return;
    if(write([...records,{...staged,id:crypto.randomUUID(),raw:input.value,implanted:false}])) status.textContent="Saved to this browser’s gene library.";
  });
  const reset=el("button","Reset gene library",{type:"button"});
  reset.addEventListener("click",()=>{if(records.length&&confirm("Permanently delete all saved genes in this browser?"))write([]);});
  const backup=el("button","Export backup",{type:"button"});
  const restore=el("button","Import backup",{type:"button"});
  const backupFile=el("input",null,{type:"file",accept:".json,application/json",hidden:""});
  backup.addEventListener("click",()=>{
    try {
      const blob=new Blob([exportGeneLibrary(records)],{type:"application/json"});
      if(blob.size>geneBackupLimit) throw new RangeError("This library is too large for a single backup.");
      const url=URL.createObjectURL(blob);
      link("",url,{download:"elin-gene-library.json"}).click();
      setTimeout(()=>URL.revokeObjectURL(url),30_000);
    } catch (error) {libraryStatus.textContent=error.message;}
  });
  restore.addEventListener("click",()=>backupFile.click());
  backupFile.addEventListener("change",async()=>{
    const file=backupFile.files[0];backupFile.value="";
    if(!file) return;
    restore.disabled=true;
    try {
      if(file.size>geneBackupLimit) throw new RangeError("The backup exceeds the size limit.");
      const text=await file.text();
      if(!page.isConnected) return;
      const next=importGeneLibrary(text,records,data.geneEffects);
      const count=next.length-records.length;
      if(!count) libraryStatus.textContent="No new genes in this backup.";
      else if(write(next)) libraryStatus.textContent=`Imported ${count} ${count===1?"gene":"genes"}. Existing entries were kept.`;
    } catch (error) {libraryStatus.textContent=error.message;}
    finally {restore.disabled=false;}
  });
  search.addEventListener("input",drawLibrary);filter.addEventListener("change",drawLibrary);grade.addEventListener("change",drawLibrary);
  const editor=el("section",null,{class:"gene-editor"});
  const editorActions=el("div",null,{class:"gene-actions"});editorActions.append(save);
  const correction=el("details",null,{class:"gene-correction"});
  correction.append(el("summary","Review or correct recognized text"),el("label","Tooltip text",{for:input.id}),input,analyze);
  editor.append(el("label","Choose a DNA tooltip screenshot",{for:picker.id}),picker,imageStatus,imageTools,review,editorActions,correction,status);
  const controls=el("div",null,{class:"gene-controls"});
  const searchField=el("div",null,{class:"gene-field"});searchField.append(el("label","Search saved genes",{for:search.id}),search);
  const statusField=el("div",null,{class:"gene-field"});statusField.append(el("label","Status",{for:filter.id}),filter);
  const gradeField=el("div",null,{class:"gene-field"});gradeField.append(el("label","Grade",{for:grade.id}),grade);
  controls.append(searchField,statusField,gradeField);
  const backupActions=el("div",null,{class:"gene-actions gene-backup"});
  backupActions.append(backup,restore,reset,backupFile,infoTip("How import works","Imports add new genes without replacing existing entries. Backups include recipient notes, but not screenshots."));
  const collection=el("section",null,{class:"gene-library"});collection.append(el("h2","Local gene library"),controls,backupActions,libraryStatus,library);
  page.append(el("h1","DNA evaluator"),el("p","Paste a screenshot with Ctrl+V or ⌘V, or choose an image file. The screenshot is read in your browser and never sent to a server."),editor,collection);
  main.replaceChildren(page);drawLibrary();
}

function render() {
  genePasteController?.abort();
  dismissPreview?.();
  const route = current();
  const isCrafting = route.get("view") === "crafting";
  const isFarm = route.get("view") === "farm";
  const isGuides = route.get("view") === "guides";
  const isGenes = route.get("view") === "genes";
  const isWorship = route.get("view") === "worship";
  const isAbility = route.get("view") === "ability";
  const isDatabase = route.get("view") === "database" || isWorship || isAbility;
  const isPatches = route.get("view") === "patches";
  const isCooking = route.has("dish") || route.has("cook");
  closeHeaderPanels();
  main.parentElement.classList.toggle("wide-layout", !isCooking);
  document.querySelector("#atlas-sidebar").hidden = !isCooking;
  for (const [id, active] of [["nav-cooking", isCooking], ["nav-crafting", isCrafting], ["nav-farm", isFarm], ["nav-genes", isGenes], ["nav-guides", isGuides], ["nav-patches", isPatches]]) {
    const tab = document.getElementById(id);
    if (active) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
  }
  if (isGenes) { renderGenes(); return; }
  if (isWorship) { renderWorshipGuide(); return; }
  if (isAbility) { renderAbilityReference(route); return; }
  if (isDatabase) {
    renderDatabase(route);
    return;
  }
  if (isGuides) {
    renderGuides(route.get("guide"));
    return;
  }
  if (isFarm) {
    if (route.has("q")) {
      farmState.query = route.get("q");
      farmState.repeatableOnly = false;
    }
    renderFarm();
    return;
  }
  if (isCrafting) {
    if(route.has("q")) craftingState.query=route.get("q");
    if(route.has("recipe")) craftingState.selected=route.get("recipe");
    renderCrafting();
    return;
  }
  if (isPatches) {
    const page = el("section", null, {class:"crafting"});
    page.append(el("p", "Updates", {class:"eyebrow"}), el("h1", "Patch notes"),
      el("p", "Patch notes aren’t imported yet. This page is reserved for the patch history."));
    main.replaceChildren(page);
    return;
  }
  if (!isCooking) { renderHome(); return; }
  const dish = route.get("dish") || "recipe:734";
  const item = route.get("ingredient");
  const recipe = data.recipes[dish];
  if (!recipe || !dish.startsWith("recipe:") || (item && (!item.startsWith("thing:") || !Object.hasOwn(data.records, item)))) {
    main.replaceChildren(el("h1", "Entry not found"), link("Open the pizza recipe", recipeLink("recipe:734")));
    return;
  }
  navigateSearch();
  const title = el("div", null, { class: "title" });
  const heading = el("h1", name(item || recipe.output), { tabindex: "-1" });
  title.append(glyph(item || recipe.output), heading);
  if (item) {
    const back = link(`← Back to ${name(recipe.output)}`, recipeLink(dish), { class: "back" });
    main.replaceChildren(back, el("p", "Ingredient reference", { class: "eyebrow" }), title,
      el("h2", "Where to get it"), acquisition(item));
    heading.focus();
    return;
  }
  main.replaceChildren(el("p", "Cooking atlas / Dish", { class: "eyebrow" }), title,
    el("p", `Station: ${name(recipe.station)} · Recipe level: ${recipe.sourceLevel}`),
    el("h2", "Ingredients"), slotsFor(dish, recipe),
    el("p", "Ingredient choices cover documented examples, not every possible substitution.", { class: "muted small" }),
    evidence(recipe.evidence, "Pinned recipe data"),
    ...(recipe.slots.some(s=>s.match.id==="dough")?[el("span"," · "),evidence(data.origins["thing:dough_bread"].evidence,"Inferred dough origin")]:[]),
    ...(Object.hasOwn(data.cooking,dish)?[cookingEditor(dish,route.get("cook"))]:[el("p","Ingredient reference only. A calculator is not yet verified for this dish.",{class:"small"})]));
  if (scope.returnTo) {
    (document.getElementById(scope.returnTo) || heading).focus();
    scope.returnTo = null;
  }
}

document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  main.focus();
});

fetch("ingredients.json").then(response => {
  if (!response.ok) throw new Error(`Ingredient data: HTTP ${response.status}`);
  return response.json();
}).then(value => {
  data = value;
  document.querySelector("#build").textContent = `${data.snapshot.channel} · ${data.snapshot.build}`;
  initHeader();
  search.disabled = false;
  search.addEventListener("input",()=>{results.scrollTop=0;navigateSearch();});
  let routeFade;
  window.addEventListener("hashchange", () => {
    routeFade?.cancel();
    render();
    if (matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      routeFade=main.animate([{opacity:.78},{opacity:1}],{duration:160,easing:"ease-out"});
    }
  });
  render();
}).catch(error => {
  console.error(error);
  main.replaceChildren(el("h1", "Ingredient data unavailable"), el("p", "Rebuild the local site and open it through the localhost server."));
}).finally(() => main.removeAttribute("aria-busy"));
