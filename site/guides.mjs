const guides = [
  {id:"tips", title:"Tips and tricks", summary:"Where to find workstations, get seeds and check what you can mine.", sections:[
    {title:"Use a town workstation", text:"Need an anvil or a stonecutter? Try Tinker’s Camp. For an oven, try the Old Keep. Check whether you can use the station before making the trip. Using it and taking it home are different things.", links:[
      {label:"Fixed-map facilities — community list", href:"https://ylvapedia.wiki/wiki/User:Sakumashiki/Fixed_map_facilities"},
      {label:"Compare known recipes and stations", href:"#view=crafting"}]},
    {title:"Save seeds before you harvest", text:"Use a sickle on ripe plants to collect seeds for your farm. You can find wheat in Yowyn, but harvesting town crops can cost you karma.", links:[
      {label:"Farming reference — pinned revision", href:"https://ylvapedia.wiki/index.php?title=Elin:Farming&oldid=49727"},
      {label:"Wheat source card", href:"#dish=recipe%3A734&ingredient=thing%3Awheat"}]},
    {title:"Can you mine obsidian?", text:"You can find obsidian before you can mine it. Check your pickaxe and Mining skill against the rock’s hardness.", links:[
      {label:"Check obsidian in Farm picker", href:"#view=farm&q=obsidian"}]},
    {title:"Farming fiber with a Dark Spider Queen", text:"Erang’s Steam guide explains the setup. It’s for later in the game, and your yield may vary.", links:[
      {label:"Erang’s Steam guide", href:"https://steamcommunity.com/sharedfiles/filedetails/?id=3843152111"},
      {label:"Dark Spider Queen habitat lead", href:"#view=farm&q=spider+queen"}]},
  ]},
  {id:"hammer", title:"Hammer alchemy", summary:"How to get bone from scrap and what happens to the material.", sections:[
    {title:"Scrap → nails → bone", text:"Make nails from scrap at a tinker’s table. Use the hammer on the nails, not the scrap. The recipe lists bone first, so you can get bone made of the same material as the nails. Try a few first. You can get zero bone back.", links:[
      {label:"Z_’s hammer-alchemy guide on Steam", href:"https://steamcommunity.com/sharedfiles/filedetails/?id=3614810732"},
      {label:"Resource conversion reference — pinned revision", href:"https://ylvapedia.wiki/index.php?title=Elin:Resources/Resource_Conversion&oldid=40944"}]},
    {title:"Dark Matter in Lumiest", text:"Players report getting Dark Matter by breaking a wall in Lumiest and using a soil ramp. This changes the town, and we haven’t confirmed it works in this version. The Japanese wiki says the old trick of buying Dark Matter dye from a dye merchant no longer works.", spoiler:true, links:[
      {label:"Community discussion about tool upgrades", href:"https://steamcommunity.com/app/2135150/discussions/0/838376127177311689/"},
      {label:"Japanese wiki revision noting the dye change", href:"https://ylvapedia.wiki/index.php?oldid=45066"}]},
  ]},
  {id:"cooking", title:"Cooking with ingredient trees", summary:"See what goes into pizza and compare seasonings.", sections:[
    {title:"Making bread dough", text:"Expand bread dough in the pizza recipe. At a millstone, combine yeast with either wheat or a rice plant. Select an ingredient to see where to get it.", links:[
      {label:"Open the Cooking Atlas and expandable ingredients", href:"#dish=recipe%3A734"},
      {label:"Cooking reference", href:"https://ylvapedia.wiki/wiki/Elin:Cooking"}]},
    {title:"Yeast or sugar?", text:"Switch from yeast to sugar in the pizza calculator. Leave the other ingredients alone and compare the chance of failure and the nutrition you get if the pizza turns out well. The calculator doesn’t cover every topping or show every in-game effect.", links:[
      {label:"Open pizza and its calculator", href:"#dish=recipe%3A734"}]},
  ]},
];

export function listGuides() {
  return guides.map(({id, title, summary}) => ({id, title, summary}));
}

export function guideSections(id, showSpoilers = false) {
  return (guides.find(guide => guide.id === id)?.sections ?? []).filter(section => showSpoilers || !section.spoiler);
}
