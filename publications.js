// One record per work. Use the full byline from the linked publication in
// structured data and a compact version on screen. See research/visual-abstracts.md.
function publication({authorNames, displayNames = {}, equalContributors = [], ...paper}) {
  const visible = authorNames.slice(0, 4).map(name => displayNames[name] ?? name);
  if (visible.length < authorNames.length) visible.push('et al.');
  return {...paper, authorNames, authors: visible.join(', '), equalContributors};
}

// PMLR uses this spelling for the last author of both ICML 2026 papers.
// Retain the name used in the bio and the authors' preprints on the page.
const icml2026DisplayNames = {'Shenji Wan': 'Shengjie Wang'};

export const PUBLICATIONS = [
  {
    id: 'directwam',
    short: 'De-Diffusing WAMs',
    title: 'De-Diffusing WAMs: Action-Sufficient Direct Prediction for Robot Control',
    authorNames: ['Shaoyi Zheng', 'Zhongtao Jiang', 'Yue Peng', 'Wenbo Lu', 'Shunchi Zhang', 'Xi Wang', 'Shengji Wan'],
    year: 2026, venue: 'arXiv', topic: 'Robot learning', selected: false,
    image: 'directwam-display.jpg',
    url: 'https://arxiv.org/abs/2610.28122',
  },
  {
    id: 'intra',
    short: 'INTRA',
    title: 'INTRA: Interleaved Non-contiguous Token spaRse Attention',
    authorNames: ['Yuxuan Xia', 'Wenbo Lu', 'Shaoyi Zheng', 'Shengjie Wang'],
    year: 2026, venue: 'arXiv', topic: 'Efficient ML', selected: false,
    image: 'intra.png',
    url: 'https://arxiv.org/abs/2610.34056',
  },
  {
    id: 'hilberta',
    short: 'HilbertA',
    equalContributors: ['Shaoyi Zheng', 'Wenbo Lu'],
    title: 'HilbertA: Hilbert-Curve–Aligned Sparse Attention for 2D Structured Data',
    authorNames: ['Shaoyi Zheng', 'Wenbo Lu', 'Yuxuan Xia', 'Shenji Wan'],
    displayNames: icml2026DisplayNames,
    year: 2026, venue: 'ICML', topic: 'Efficient ML', selected: true,
    image: 'hilberta-display.jpg',
    url: 'https://proceedings.mlr.press/v306/zheng26m.html',
  },
  {
    id: 'raptb',
    short: 'RapTB',
    title: 'Rooted Absorbed Prefix Trajectory Balance with Submodular Replay for GFlowNet Training',
    authorNames: ['Xi Wang', 'Wenbo Lu', 'Shenji Wan'],
    displayNames: icml2026DisplayNames,
    year: 2026, venue: 'ICML', topic: 'Generative models', selected: false,
    image: 'raptb-display.jpg',
    url: 'https://proceedings.mlr.press/v306/wang26fi.html',
  },
  {
    id: 'toma',
    short: 'ToMA',
    title: 'ToMA: Token Merge with Attention for Diffusion Models',
    authorNames: ['Wenbo Lu', 'Shaoyi Zheng', 'Yuxuan Xia', 'Shengjie Wang'],
    equalContributors: ['Wenbo Lu', 'Shaoyi Zheng'],
    year: 2025, venue: 'ICML', topic: 'Efficient ML', selected: true,
    image: 'toma.jpg',
    url: 'https://proceedings.mlr.press/v267/lu25v.html',
  },
  {
    id: 'proprio',
    short: 'Proprioceptive States',
    title: 'Do You Need Proprioceptive States in Visuomotor Policies?',
    authorNames: [
      'Juntu Zhao', 'Wenbo Lu', 'Di Zhang', 'Yufeng Liu', 'Yushen Liang',
      'Tianluo Zhang', 'Yifeng Cao', 'Junyuan Xie', 'Yingdong Hu', 'Shengjie Wang',
      'Junliang Guo', 'Dequan Wang', 'Yang Gao',
    ],
    equalContributors: ['Juntu Zhao', 'Wenbo Lu'],
    year: 2025, venue: 'arXiv', topic: 'Robot learning', selected: true,
    image: 'proprio.jpg',
    url: 'https://arxiv.org/abs/2509.18644',
  },
  {
    id: 'slip',
    short: 'SLIP',
    title: 'SLIP: Structural-aware Language-Image Pretraining for Vision-Language Alignment',
    authorNames: ['Wenbo Lu'],
    year: 2025, venue: 'arXiv', topic: 'Vision-language learning', selected: false,
    image: 'slip.jpg',
    url: 'https://arxiv.org/abs/2511.03019',
  },
].map(publication);

export function publicationGroups(filter = 'all', publications = PUBLICATIONS) {
  const items = publications.filter(p => filter !== 'selected' || p.selected);
  const years = [...new Set(items.map(p => p.year))].sort((a, b) => b - a);
  return years.map(year => ({year, items: items.filter(p => p.year === year)}));
}
