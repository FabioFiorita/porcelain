export const PREVIEW_BRIDGE_SCRIPT =
  "(function(){var s=document.currentScript;if(s)s.remove();addEventListener('click',function(e){var t=e.target,a=t&&t.closest?t.closest('a[href],area[href]'):null;if(!a)return;var h=a.getAttribute('href')||'';e.preventDefault();if(h.charAt(0)==='#'){var i='';try{i=decodeURIComponent(h.slice(1))}catch(x){}var n=i?document.getElementById(i)||document.getElementsByName(i)[0]:null;if(n)n.scrollIntoView();else if(!i)scrollTo(0,0);return}top.postMessage({porcelainPreviewLink:h},'*')},true);var y=Number(name),q=0;if(y>0)addEventListener('load',function(){scrollTo({top:y,behavior:'instant'})});addEventListener('scroll',function(){if(q)return;q=1;requestAnimationFrame(function(){q=0;top.postMessage({porcelainPreviewScroll:scrollY},'*')})},{passive:true});new ResizeObserver(function(){top.postMessage({porcelainPreviewHeight:Math.ceil(document.documentElement.getBoundingClientRect().height)},'*')}).observe(document.documentElement)})()";

const MAX_HREF_LENGTH = 4096;
const MAX_HEIGHT = 200_000;

export function previewLinkHref(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const href: unknown = Reflect.get(data, 'porcelainPreviewLink');
  return typeof href === 'string' && href.length <= MAX_HREF_LENGTH
    ? href
    : undefined;
}

export function previewScrollTop(data: unknown): number | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const top: unknown = Reflect.get(data, 'porcelainPreviewScroll');
  return typeof top === 'number' && Number.isFinite(top) && top >= 0
    ? top
    : undefined;
}

export function previewHeight(data: unknown): number | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const height: unknown = Reflect.get(data, 'porcelainPreviewHeight');
  return typeof height === 'number' && height > 0 && height <= MAX_HEIGHT
    ? height
    : undefined;
}
