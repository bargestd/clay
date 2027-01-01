// Where Adam's files are fetched from, for the page's thread (the workers are told theirs): the city's own folder unless a page that carries
// its people elsewhere says so before it loads the kit (a project's: src/player/packs/people.ts). Read when a file is asked for, so the one
// call reaches every one of them.
const CITY = '/data/v1/npc/';
export let HUMAN_PACK_URL = `${CITY}human/`, PEOPLE_PACK_URL = CITY, GARMENTS_URL = `${CITY}garments/`, SHOES_URL = `${CITY}shoes/`, FABRICS_URL = `${CITY}fabrics/`, JEWELLERY_URL = `${CITY}jewellery/`, UNIFORMS_URL = `${CITY}uniforms/`;
/** `root`: the folder that holds human/, garments/ and the rest, and the clips (ends in a slash) */
export function peopleFrom(root: string): void {
  HUMAN_PACK_URL = `${root}human/`; PEOPLE_PACK_URL = root; GARMENTS_URL = `${root}garments/`; SHOES_URL = `${root}shoes/`; FABRICS_URL = `${root}fabrics/`; JEWELLERY_URL = `${root}jewellery/`; UNIFORMS_URL = `${root}uniforms/`;
}
