/** URL absoluta de un binario servido desde public/vendor (los workers la necesitan completa). */
export const vendorUrl = (path: string) => new URL(`${import.meta.env.BASE_URL}vendor/${path}`, document.baseURI).href
