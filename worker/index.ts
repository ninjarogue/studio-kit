import { STUDIO_META } from '../src/studioMeta';
import { CollabRoom, type Env } from './CollabRoom';
import { handleMcpRequest } from './mcp';

export { CollabRoom };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        service: STUDIO_META.id,
        element: STUDIO_META.elementSlug,
        mcp: '/mcp',
        collab: '/api/collab/:roomId/state',
      });
    }

    if (url.pathname === '/mcp') {
      return handleMcpRequest(request, env);
    }

    const collabMatch = /^\/api\/collab\/([a-zA-Z0-9_-]{1,40})(\/.*)$/.exec(url.pathname);
    if (collabMatch) {
      const roomId = collabMatch[1];
      const subPath = collabMatch[2];
      const stub = env.COLLAB_ROOM.getByName(roomId);
      const forwardUrl = new URL(subPath + url.search, url.origin);
      forwardUrl.searchParams.set('roomId', roomId);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    return env.ASSETS.fetch(request);
  },
};
