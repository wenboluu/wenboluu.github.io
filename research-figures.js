import {PUBLICATIONS} from './publications.js?v=2';

// The original three stay first. Additional papers follow catalogue order.
const featured = ['proprio','toma','hilberta'];
const notes = {
  proprio: {
    summary: 'Omitting pose input helped in new layouts.',
    alt: 'A vision-based policy adapts to new object positions without an explicit end-effector pose input.',
    study: {
      image: 'proprio-shirt.jpg',
      alt: 'Both robot arms moved 15 cm from their training positions. With end-effector pose input the shirt stays flat (left). With vision alone the arms fold it (right).',
    },
  },
  toma: {
    summary: 'Merging tokens cut SDXL latency by up to 24%.',
    image: 'toma-architecture.png',
    alt: 'ToMA selects representative tokens, merges them for attention or MLP computation, and restores the original layout.',
  },
  hilberta: {
    summary: 'Hilbert curves group nearby image tokens.',
    image: 'hilberta-pipeline.png',
    alt: 'HilbertA reorders image tokens, shifts the attention windows along the Hilbert curve, and groups tokens into tiles for self-attention.',
  },
  directwam: {
    summary: 'Action errors train a one-step world model.',
    alt: 'DirectWAM predicts a future representation, then an action, in one step each.',
  },
  intra: {
    summary: 'Alternating groups link distant tokens.',
    alt: 'An attention map, the mask applied to a block, and its output.',
    study: {
      image: 'intra-fig3.png',
      alt: 'Scatter samples distant neighborhoods. Gather connects those groups in the next layer.',
    },
  },
  raptb: {
    summary: 'RapTB with SubM increased molecular diversity.',
    alt: 'Three approaches to assigning rewards along a branching trajectory.',
  },
  slip: {
    summary: 'Co-purchase links improved image retrieval.',
    alt: 'SLIP aligns images and descriptions using links between related products.',
    study: {
      image: 'slip-fig4.jpg',
      alt: 'For an Alaska atlas query, the correct cover rises from rank 12 without graph supervision to first with it. The top four results are shown.',
    },
  },
};

export function researchWorks(catalogue=PUBLICATIONS,concept=false){
  const byId=new Map(catalogue.map(p=>[p.id,p]));
  const order=new Set([...featured,...byId.keys()]);
  return Array.from(order).filter(id=>byId.has(id)).map(id=>{
    const paper=byId.get(id);
    const {summary,alt=paper.title,study,image}=notes[id]??{};
    const variant=concept ? study : undefined;
    const asset=variant?.image??image;
    const src=asset?'./assets/research/'+asset:'./data/publications/images/'+paper.image;
    return {...paper,summary,alt:variant?.alt??alt,src,concept:!!variant};
  });
}

// Preserve native source pixels. The shader samples these static prints at the
// actual display size, with mipmaps available as the camera turns away.
export function figureLayout(work,w,h){
  const [x,y,cw,ch]=work.id==='proprio'&&!work.concept ? [48,150,1440,800] : [0,0,w,h];
  const height=Math.max(Math.ceil(cw/2),ch);
  return {width:height*2,height,cells:[[x,y,cw,ch,height-Math.floor(cw/2),Math.floor((height-ch)/2)]]};
}

export function createFigure(work,image){
  const {width,height,cells}=figureLayout(work,image.naturalWidth,image.naturalHeight);
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle=work.id==='proprio'&&!work.concept?'#ffd05b':'#fff';
  ctx.fillRect(0,0,width,height);
  for(const [x,y,w,h,dx,dy] of cells)ctx.drawImage(image,x,y,w,h,dx,dy,w,h);
  if(work.concept&&work.id==='proprio'){
    // The authors' paired video has no captions inside the frame.
    // Keep the input labels on the empty tabletop below the two shirts.
    const shade=ctx.createLinearGradient(0,height*.845,0,height);
    shade.addColorStop(0,'rgba(15,25,33,0)');
    shade.addColorStop(1,'rgba(15,25,33,.88)');
    ctx.fillStyle=shade;
    ctx.fillRect(0,height*.845,width,height*.155);
    ctx.fillStyle='white';
    ctx.font='600 '+height*.078+'px Arial,sans-serif';
    ctx.textAlign='center';
    ctx.fillText('Vision + pose',width*.25,height*.968);
    ctx.fillText('Vision only',width*.75,height*.968);
  }
  return canvas;
}
