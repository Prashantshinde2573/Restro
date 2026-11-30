// page-flip (StPageFlip) ships no types; only what the brochure book uses.
declare module "page-flip" {
  export class PageFlip {
    constructor(el: HTMLElement, settings: Record<string, unknown>);
  }
}
