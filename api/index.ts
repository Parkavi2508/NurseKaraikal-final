import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server.js';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const rawUrl = req.url || '/';

  try {
    const parsed = new URL(rawUrl, 'http://localhost');

    if (parsed.pathname === '/api/index') {
      const rewrittenPath = parsed.searchParams.get('__ns_rw_path');

      if (
        rewrittenPath &&
        !rewrittenPath.startsWith('//') &&
        !rewrittenPath.includes('\\') &&
        !rewrittenPath.includes('?') &&
        !rewrittenPath.includes('#') &&
        (rewrittenPath === '/dataset' || rewrittenPath === '/api' || rewrittenPath.startsWith('/api/'))
      ) {
        parsed.searchParams.delete('__ns_rw_path');
        const remainingQuery = parsed.searchParams.toString();
        req.url = remainingQuery ? `${rewrittenPath}?${remainingQuery}` : rewrittenPath;
      }
    }
  } catch {
    // Fall back to existing req.url if URL parsing fails
  }

  return app(req as any, res as any);
}
