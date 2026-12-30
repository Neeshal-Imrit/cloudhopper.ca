// Opens entvi, including its API, only to visitors in Canada and the United States.
// The rest of cloudhopper.ca is not affected.
import { blockedPage, countryOf, isAllowed } from '../lib/region.mjs';

export default (request, context) => {
  if (isAllowed(countryOf(request, context.geo))) return; // Carry on to the page or the API.
  const headers = { 'Cache-Control': 'no-store' };
  if (new URL(request.url).pathname.startsWith('/interviewer/api/')) {
    return Response.json({ error: 'failed' }, { status: 403, headers });
  }
  return new Response(blockedPage, { status: 403, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
};

export const config = {
  path: ['/interviewer', '/interviewer/*'],
  excludedPath: ['/interviewer/*.js', '/interviewer/*.css'],
};
