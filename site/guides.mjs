const guides = [
  {id:"tips", title:"Tips and tricks", summary:"Small decisions that save a trip or a wasted craft.", sections:[
    {title:"Use a station before building one", text:"If you are missing a workstation, check towns first. A community facilities list points to a stonecutter and anvil at Tinker’s Camp and an oven at the Old Keep. Check access before making a trip; using a station and taking it are different actions.", links:[
      {label:"Fixed-map facilities — community list", href:"https://ylvapedia.wiki/wiki/User:Sakumashiki/Fixed_map_facilities"},
      {label:"Compare known recipes and stations", href:"#view=crafting"}]},
    {title:"Secure crop seeds before harvesting everything", text:"Use a sickle on ripe plants to gather seeds, then grow the crop on your own land. The farming reference lists wheat at Yowyn and notes that harvesting town crops can cost karma.", links:[
      {label:"Farming reference — pinned revision", href:"https://ylvapedia.wiki/index.php?title=Elin:Farming&oldid=49727"},
      {label:"Wheat source card", href:"#dish=recipe%3A734&ingredient=thing%3Awheat"}]},
    {title:"Check hardness separately from spawn eligibility", text:"A mine being able to generate obsidian does not mean your current pick can mine it. A material’s hardness and a vein’s source-row requirement are not the same as a player skill threshold.", links:[
      {label:"Check obsidian in Farm picker", href:"#view=farm&q=obsidian"}]},
    {title:"Advanced fiber farming is a separate project", text:"Erang’s November 2026 Steam guide describes a Dark Spider Queen setup. Treat it as a player report, not a guaranteed rate or a recommendation for early gathering.", links:[
      {label:"Erang’s Steam guide", href:"https://steamcommunity.com/sharedfiles/filedetails/?id=3843152111"},
      {label:"Dark Spider Queen habitat lead", href:"#view=farm&q=spider+queen"}]},
  ]},
  {id:"hammer", title:"Hammer alchemy", summary:"Change an item’s form without assuming its material changes too.", sections:[
    {title:"Scrap → nails → bone", text:"Choose scrap in the nail recipe at the tinker’s table. Hammer the resulting nails, not the scrap. The first declared input is bone, even when you craft with the scrap alternative; the normal dismantling branch can return bone of the nail’s material. Try a small batch: the return can be zero, and this route is not a guaranteed one-for-one exchange.", links:[
      {label:"Z_’s hammer-alchemy guide on Steam", href:"https://steamcommunity.com/sharedfiles/filedetails/?id=3614810732"},
      {label:"Resource conversion reference — pinned revision", href:"https://ylvapedia.wiki/index.php?title=Elin:Resources/Resource_Conversion&oldid=40944"}]},
    {title:"Destructive Dark Matter leads", text:"Community reports describe a Lumiest wall and soil-ramp route. It alters a named place and neither the route nor its yields have been validated on this Stable build. The Japanese wiki also records that older instructions to buy Dark Matter dye from a dye merchant are stale. Treat this as a research lead, not a walkthrough.", spoiler:true, links:[
      {label:"Community discussion about tool upgrades", href:"https://steamcommunity.com/app/2135150/discussions/0/838376127177311689/"},
      {label:"Japanese wiki revision noting the dye change", href:"https://ylvapedia.wiki/index.php?oldid=45066"}]},
  ]},
  {id:"cooking", title:"Cooking with ingredient trees", summary:"Trace what you need, then try it in the calculator.", sections:[
    {title:"Start with pizza", text:"Open the cooking atlas and expand bread dough. The millstone recipe takes wheat or a rice plant in its grain slot, plus yeast. Select an ingredient or open its source card to see what the preview can verify.", links:[
      {label:"Open the Cooking Atlas and expandable ingredients", href:"#dish=recipe%3A734"},
      {label:"Cooking reference", href:"https://ylvapedia.wiki/wiki/Elin:Cooking"}]},
    {title:"Try two seasonings", text:"On the pizza page, scroll to the calculator. Compare yeast and sugar while keeping the other inputs the same. The result separates the failure roll from nutrition on success. It does not yet predict the full in-game tooltip or support every topping.", links:[
      {label:"Open pizza and its calculator", href:"#dish=recipe%3A734"}]},
  ]},
];

export function listGuides() {
  return guides.map(({id, title, summary}) => ({id, title, summary}));
}

export function guideSections(id, showSpoilers = false) {
  return (guides.find(guide => guide.id === id)?.sections ?? []).filter(section => showSpoilers || !section.spoiler);
}
