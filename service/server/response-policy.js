// The 3D map embeds its own /app/ document. The public experience also
// supports the Metamoa listing. Do not apply an incompatible X-Frame-Options.
const standard = {
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
};
export const commonsPolicy = "base-uri 'self'; object-src 'none'; form-action 'self'; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' data: blob:";
const monitor = "script-src 'self' 'wasm-unsafe-eval'; report-uri /api/commons/policy-report";
const frame = "frame-ancestors 'self'";
const experience = {
  'Content-Security-Policy':commonsPolicy+"; "+frame+" https://metamoa.com https://www.metamoa.com",
  'Content-Security-Policy-Report-Only':monitor,
};
export function protect(response,pathname) {
  const headers = new Headers(response.headers);
  for (const [key,value] of Object.entries(standard)) if(!headers.has(key))headers.set(key,value);
  if (/^text\/html\b/i.test(headers.get('Content-Type')||'')) {
    if (/^\/commons(?:\/index\.html|\/)?$/.test(pathname)) {
      for (const [key,value] of Object.entries(experience)) headers.set(key,value);
    } else if(!headers.has('Content-Security-Policy')) {
      headers.set('Content-Security-Policy',frame+"; base-uri 'self'; object-src 'none'");
    }
  }
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
// Static-asset delivery can precede the Worker. Generate equivalent edge rules.
export function staticHeaders(){
  const rule=(route,entries)=>route+'\n'+Object.entries(entries).map(([k,v])=>'  '+k+': '+v).join('\n')+'\n';
  return rule('/*',standard)+['/commons','/commons/','/commons/index.html'].map(path=>rule(path,experience)).join('');
}
