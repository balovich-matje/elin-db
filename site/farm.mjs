export function visibleMethods(data, id, {showSpoilers = false, repeatableOnly = false} = {}) {
  const methods = Object.hasOwn(data.farm.methods, id) ? data.farm.methods[id] : [];
  return methods.filter(method => (showSpoilers || !method.spoiler) &&
    (!repeatableOnly || method.repeatability === 'repeatable'));
}

export function cropYield(max,{day,excess}) {
  const rolls=day>=5 && excess>0 ? 2+Math.floor(excess/20) : 1;
  let total=0,lost=0;
  for(let base=1;base<=max;base++) {
    const kept=Math.min(rolls,base);
    lost+=rolls-kept;
    total+=kept*base-kept*(kept-1)/2;
  }
  return {mean:total/(max*rolls),loss:lost/(max*rolls)};
}

export function seedOdds(chance,{field,withered,excess}) {
  const n=((field?400:1000)+10*excess)/(withered?5:1);
  // For each possible second roll j, min(j,n) first rolls win.
  const k=Math.min(n,chance);
  return (k*(k-1)/2+(chance-k)*n)/(n*chance);
}

export function findTargets(data, query, filters = {}) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return Object.entries(data.farm.targets).map(([id, target]) => ({id, ...target})).filter(target => {
    const methods = visibleMethods(data, target.id, filters);
    if (filters.repeatableOnly && !methods.length) return false;
    if(terms.length===1 && Object.hasOwn(data.farm.targets,terms[0])) return target.id===terms[0];
    const words = [target.id, target.name, target.nameJa, target.kind, ...target.aliases,
      ...methods.flatMap(method => [method.title, method.kind, data.records[method.place]?.name,
        data.records[method.station]?.name])];
    const text = words.join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

export function farmSearchLink(data, query) {
  const q = query.trim();
  return q && findTargets(data, q).length ? `#${new URLSearchParams({view: 'farm', q})}` : null;
}

// Conditional on the specified ore/gem crawl already reaching material selection.
export function veinSelection(data,id,danger) {
  if (!Number.isInteger(danger)||danger<0||danger>10000) throw new RangeError('Invalid danger');
  const target=data.farm.targets[id], pool=data.farm.veinPools?.[target?.veinGroup];
  const row=pool?.find(r=>r.id===id);
  if (!row) return null;
  const upper=Math.trunc(danger/10)+1;
  const floor=danger>=60?2:danger>=25?1:0;
  const tiers=Array(5).fill(0);
  // Suffix sums of the two outer uniform mixtures avoid cubic enumeration.
  const first=1/(upper+1);
  let middle=0, outer=0;
  for(let n=upper;n>=0;n--) {
    middle+=first/(n+1);
    outer+=middle/(n+1);
    tiers[Math.max(floor,Math.min(4,n))]+=outer;
  }
  const same=pool.filter(x=>x.tier===row.tier);
  const weight=same.reduce((a,x)=>a+x.weight,0), copies=same.reduce((a,x)=>a+x.copies,0);
  const chance=(tiers[row.tier]??0)*(weight?row.weight/weight:row.copies/copies);
  const firstEligible=row.tier>4||(!row.weight&&weight)?null:Math.max(0,(row.tier-1)*10);
  return {chance,firstEligible,status:chance>0?'eligible':'excluded'};
}

export function rateText(rate) {
  return Number.isFinite(rate) ? `${rate * 100}%` : 'Unknown';
}
