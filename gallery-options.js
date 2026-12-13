// Public defaults live here. Earlier studies are explicit overrides.
export function galleryOptions(search) {
  const params = new URLSearchParams(search);
  const requested = params.get('papers');
  const papers = ['column','lift','folio','desk','stack'].includes(requested) ? requested : 'list';
  return {
    papers,
    project: papers === 'list' && params.get('show') !== 'map',
    concept: params.get('figures') !== 'source',
    nativeScroll: params.get('scroll') !== 'webgl',
    screening: params.get('light') !== 'daylight',
  };
}
