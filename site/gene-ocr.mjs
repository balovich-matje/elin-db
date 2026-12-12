const maxBytes = 20 * 1024 * 1024;
const maxPixels = 25_000_000;

export async function decodeScreenshot(file) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, or WebP screenshot.');
  if (file.size > maxBytes) throw new Error('Choose a screenshot under 20 MB.');
  let image;
  try { image = await createImageBitmap(file); }
  catch { throw new Error('This image could not be opened. Try a different screenshot.'); }
  if (image.width * image.height > maxPixels) {
    image.close();
    throw new Error('This screenshot is too large to read. Crop it around the tooltip first.');
  }
  return image;
}

// Locate large, mostly rectangular parchment regions without reading scene text.
export function findTooltipRegions({width,height,data}) {
  const size=width*height, mask=new Uint8Array(size), queue=new Int32Array(size), regions=[];
  for(let i=0;i<size;i++){
    const offset=i*4, r=data[offset],g=data[offset+1],b=data[offset+2],a=data[offset+3];
    if(a>=200&&r>=183&&g>=162&&b>=119&&r-g>=3&&r-g<=36&&g-b>=10&&g-b<=55) mask[i]=1;
  }
  for(let i=0;i<size;i++){
    if(!mask[i]) continue;
    mask[i]=0;queue[0]=i;
    let tail=1,left=width,right=0,top=height,bottom=0;
    for(let j=0;j<tail;j++){
      const p=queue[j],x=p%width,y=Math.floor(p/width);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(x>0&&mask[p-1]){mask[p-1]=0;queue[tail++]=p-1;}
      if(x+1<width&&mask[p+1]){mask[p+1]=0;queue[tail++]=p+1;}
      if(p>=width&&mask[p-width]){mask[p-width]=0;queue[tail++]=p-width;}
      if(p+width<size&&mask[p+width]){mask[p+width]=0;queue[tail++]=p+width;}
    }
    const w=right-left+1,h=bottom-top+1;
    if(w<26||h<32||h/w<.65||h/w>5||tail/(w*h)<.58||w*h>size*.89) continue;
    const x=Math.max(0,left-2),y=Math.max(0,top-2);
    regions.push({x,y,w:Math.min(width,right+3)-x,h:Math.min(height,bottom+3)-y,area:tail});
  }
  return regions.sort((a,b)=>b.area-a.area).slice(0,4).map(({area,...box})=>box);
}

function screenshotRegions(image) {
  const canvas=document.createElement('canvas'), scale=Math.min(1,900/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale)); canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return findTooltipRegions(ctx.getImageData(0,0,canvas.width,canvas.height)).map(({x,y,w,h})=>{
    const left=Math.floor(x*image.width/canvas.width),top=Math.floor(y*image.height/canvas.height);
    return {x:left,y:top,w:Math.ceil((x+w)*image.width/canvas.width)-left,h:Math.ceil((y+h)*image.height/canvas.height)-top};
  });
}

export async function recognizeTooltip(image, crop, onProgress, isComplete) {
  const {default: {createWorker}} = await import('./ocr/tesseract.mjs');
  const url = file => new URL('./ocr/' + file, import.meta.url).href;
  const worker = await createWorker('eng', 1, {
    workerPath: url('worker.min.js'), corePath: url('tesseract-core-lstm.wasm.js'), langPath: url(''),
    workerBlobURL: false, cacheMethod: 'none', logger: onProgress,
  });
  try {
    await worker.setParameters({tessedit_pageseg_mode: '6'});
    const whole={x:0,y:0,w:image.width,h:image.height};
    const regions=crop?[crop]:Math.max(image.width,image.height)>640?[...screenshotRegions(image),whole]:[whole];
    const canvas=document.createElement('canvas');
    let best={text:'',region:null,score:-1};
    for(const region of regions){
      const {x,y,w,h}=region, scale=Math.min(1,2000/Math.max(w,h));
      canvas.width=Math.max(1,Math.round(w*scale)); canvas.height=Math.max(1,Math.round(h*scale));
      canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,canvas.width,canvas.height);
      const {data:{text}}=await worker.recognize(canvas);
      const result={text,region:region===whole?null:region};
      if(isComplete(text)) return result;
      const score=[/gene of/i,/feat points?/i,/gene slots?/i,/memory of/i].filter(re=>re.test(text)).length;
      if(score>best.score)best={...result,score};
    }
    return best;
  } finally { await worker.terminate(); }
}
