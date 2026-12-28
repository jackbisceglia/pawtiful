/** Builds the full address of a page, for links that leave the app. It uses the address the app is open at. */
export const absoluteUrl = (href: string) => new URL(href, document.baseURI);
