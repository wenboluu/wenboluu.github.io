// Both renderers use this compact byline. Full author names live in the catalogue.
export function byline(paper) {
  return paper.authors.split(', ').map(name => ({
    name,
    highlight: name === 'Wenbo Lu',
    equal: paper.equalContributors?.includes(name) ?? false,
  }));
}
