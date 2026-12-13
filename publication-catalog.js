import {PUBLICATIONS,publicationGroups} from './publications.js';

export function createPublicationCatalog({onPreview,onLeave}) {
  const root=document.createElement('section');
  root.className='publication-catalog';root.hidden=true;
  root.setAttribute('aria-label','Publications');root.dataset.ui='';
  const head=document.createElement('div');head.className='catalog-head';
  const title=document.createElement('h2');title.textContent='Publications';head.append(title);
  const filters=document.createElement('div');filters.className='catalog-filters';
  filters.setAttribute('aria-label','Publication collection');
  for(const [value,label]of [['selected','Selected'],['all','All']]){
    const button=document.createElement('button');button.type='button';button.dataset.filter=value;button.textContent=label;
    button.addEventListener('click',()=>{filter=value;if(filter==='selected'&&!PUBLICATIONS.find(p=>p.id===active)?.selected){active=PUBLICATIONS.find(p=>p.selected).id;onPreview(active);}draw();});filters.append(button);
  }
  head.append(filters);root.append(head);
  const list=document.createElement('div');list.className='catalog-list';list.dataset.scrollRegion='';
  list.tabIndex=0;list.setAttribute('aria-label','Browse publications by year');root.append(list);
  let filter='all',active='toma',timer=null;
  function choose(id){clearTimeout(timer);active=id;onPreview(id);mark();}
  function mark(){
    for(const row of list.querySelectorAll('[data-publication]')){
      const chosen=row.dataset.publication===active;row.classList.toggle('is-current',chosen);
      const link=row.querySelector('a');if(chosen)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');
    }
    for(const button of filters.children)button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
  }
  function draw(){
    list.replaceChildren();
    for(const group of publicationGroups(filter)){
      const section=document.createElement('section');section.className='publication-year';
      const heading=document.createElement('h3');heading.textContent=group.year;section.append(heading);
      const rows=document.createElement('div');rows.className='publication-rows';
      for(const p of group.items){
        const row=document.createElement('article');row.className='publication-row';row.dataset.publication=p.id;
        const link=document.createElement('a');link.href=p.url;link.target='_blank';link.rel='noopener';link.className='publication-title';link.textContent=p.title;
        const arrow=document.createElement('span');arrow.textContent='↗';arrow.className='publication-arrow';arrow.setAttribute('aria-hidden','true');link.append(arrow);
        const authors=document.createElement('p');authors.className='publication-authors';authors.textContent=p.authors;authors.title=p.authors;
        const venue=document.createElement('p');venue.className='publication-venue';venue.textContent=p.venue;
        row.append(link,authors,venue);
        row.addEventListener('pointerenter',()=>{clearTimeout(timer);timer=setTimeout(()=>choose(p.id),150);});
        row.addEventListener('pointerleave',()=>clearTimeout(timer));
        link.addEventListener('focus',()=>choose(p.id));
        rows.append(row);
      }
      section.append(rows);list.append(section);
    }
    mark();
  }
  root.addEventListener('pointerleave',()=>{clearTimeout(timer);onLeave?.();});
  draw();document.body.append(root);
  return {
    root,
    setVisible(visible){root.hidden=!visible;if(!visible){clearTimeout(timer);onLeave?.();}},
    setActive(id){active=id;mark();},
  };
}
