import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {researchWorks} from './research-figures.js';
import {byline} from './publication-byline.js';
import {LIFE_STORIES} from './life-stories.js';

const site = 'https://wenboluu.github.io/';
const person = site + '#wenbo-lu';
const works = researchWorks(undefined,true);
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

function metadata() {
  const profile = {
    '@type':'Person', '@id':person, name:'Wenbo Lu', url:site,
    jobTitle:'PhD student in Computer Science',
    affiliation:{'@type':'CollegeOrUniversity',name:'New York University'},
    sameAs:['https://scholar.google.com/citations?user=upqvnNYAAAAJ','https://github.com/wenboluu','https://www.linkedin.com/in/wenbo-lu/'],
  };
  const papers = works.map(work => ({
    '@type':'ScholarlyArticle', headline:work.title, url:work.url,
    datePublished:String(work.year),
    isPartOf:{'@type':'CreativeWorkSeries',name:work.venue},
    author:work.authorNames.map(name => name===profile.name ? {'@id':person} : {'@type':'Person',name}),
  }));
  const graph = {'@context':'https://schema.org','@graph':[profile,...papers]};
  return '<script type="application/ld+json">'+JSON.stringify(graph).replaceAll('<','\\u003c')+'</script>';
}

function entry(paper) {
  const authors = byline(paper).map(({name,highlight,equal})=>{
    const label = highlight ? '<strong>'+escape(name)+'</strong>' : escape(name);
    return label+(equal?'<sup title="Equal contribution" aria-label="Equal contribution">*</sup>':'');
  }).join(', ');
  return `    <article>
      <h3><a href="${escape(paper.url)}">${escape(paper.title)}</a></h3>
      <p>${escape(paper.summary)}</p>
      <p class="authors">${authors} · ${escape(paper.venue)} ${paper.year}</p>
    </article>`;
}

function photograph(story) {
  return `    <figure>
      <img src="${escape(story.photo)}" alt="${escape(story.title)}" loading="lazy" decoding="async">
      <figcaption><strong>${escape(story.title)}</strong> ${escape(story.note)}</figcaption>
    </figure>`;
}

function insert(html,name,body) {
  const [start,end]=['start','end'].map(tag=>'<!-- '+name+' '+tag+' -->');
  const a=html.indexOf(start), b=html.indexOf(end);
  if(a<0||b<a)throw new Error('Missing HTML markers for '+name);
  return html.slice(0,a+start.length)+'\n'+body+'\n  '+html.slice(b);
}

// Only update marked blocks. The source HTML is also the source for the intro.
export function render(html) {
  const content = `  <section class="reading" id="research" aria-labelledby="publications">
    <h2 id="publications">Publications</h2>
${works.map(entry).join('\n')}
    <p class="authors">* Equal contribution</p>
  </section>
  <section class="reading" id="life" aria-labelledby="travel">
    <h2 id="travel">Life</h2>
${LIFE_STORIES.filter(s=>s.photo).map(photograph).join('\n')}
  </section>`;
  return insert(insert(html,'metadata','  '+metadata()),'reading',content);
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const file=new URL('./source.html',import.meta.url);
  writeFileSync(file,render(readFileSync(file,'utf8')));
}
