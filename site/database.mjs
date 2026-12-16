export const categories = {all: "All entries", attribute: "Attributes & stats", skill: "Skills", spell: "Spells", ability: "Abilities", gear: "Gear", creature: "Creatures", npc: "Unique NPCs", location: "Locations", god: "Gods", plant: "Plants & fungi", material: "Materials", resource: "Loose resources", food:"Food & drink", fish:"Fish", seed:"Seeds", furniture:"Furniture", building:"Construction", station:"Stations", tool:"Tools", book:"Books & scrolls", item:"Other items", character:"Character records", race:"Races", job:"Classes", status:"Conditions", effect:"Feats & effects", object:"Map objects", process:"Processing"};

const nameOrder = (a,b) => a.name.localeCompare(b.name, 'en');
const subgroup = entry => entry.category || entry.locationType || entry.family || 'General';
export {subgroup};

export function sortEntries(entries, key = 'name', direction = 1) {
  return [...entries].sort((a,b) => direction * (key === 'name' ? nameOrder(a,b) :
    (key === 'category' ? categories[a.kind].localeCompare(categories[b.kind], 'en') : subgroup(a).localeCompare(subgroup(b), 'en'))) || nameOrder(a,b));
}

export function findEntries(data, query, kind = 'all') {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return Object.entries(data.database).map(([id, entry]) => ({id, ...entry})).filter(entry => {
    if (kind !== 'all' && entry.kind !== kind) return false;
    const text = [entry.id, entry.name, entry.nameJa, categories[entry.kind], entry.category, entry.family,
      entry.race, entry.job, entry.locationType, entry.biome, entry.service?.label, ...entry.aliases].join(' ').toLowerCase();
    if (terms.every(term => text.includes(term))) return true;
    if (!entry.mapSites || terms.length < 2 || !terms.some(term => text.includes(term))) return false;
    return entry.mapSites.some(ref => {
      const town = data.database[ref].name.toLowerCase();
      return terms.every(term => text.includes(term) || town.includes(term));
    });
  }).sort(nameOrder);
}

export function rankedEntries(data, query, kind = 'all') {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return [];
  const score = entry => {
    const name = entry.name.toLowerCase();
    const aliases = [entry.nameJa, ...entry.aliases].filter(Boolean).map(x => x.toLowerCase());
    if (name === q) return 0;
    if (aliases.includes(q)) return 1;
    if (name.startsWith(q)) return 2;
    if (name.includes(q)) return 3;
    if (aliases.some(x => x.includes(q))) return 4;
    if (q.split(' ').every(term => name.includes(term))) return 5;
    return 6;
  };
  return findEntries(data, q, kind).sort((a,b) => score(a) - score(b) || nameOrder(a,b));
}

export function getEntry(data, id) {
  return Object.hasOwn(data.database, id) ? {id, ...data.database[id]} : null;
}

export function databaseLink(id = '', category = 'all', query = '', group = '', sort = '', direction = 1) {
  const params = new URLSearchParams({view: 'database'});
  if (category !== 'all') params.set('category', category);
  if (query) params.set('q', query);
  if (group) params.set('group', group);
  if (sort) params.set('sort', sort);
  if (direction === -1) params.set('dir', 'desc');
  if (id) params.set('entry', id);
  return `#${params}`;
}
