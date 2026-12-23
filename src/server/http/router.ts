/**
 * Minimal router for the API catch-all route. Patterns look like `/people/:id/jobs/:job`;
 * a `:name` segment matches one path segment and is passed to the handler in `params`.
 */
export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
export type RouteContext = { req: Request; url: URL; params: Record<string, string> };
export type RouteHandler = (ctx: RouteContext) => Promise<Response> | Response;

type Route = { method: Method; segments: string[]; handler: RouteHandler };

export class Router {
  private readonly routes: Route[] = [];

  on(method: Method, pattern: string, handler: RouteHandler): this {
    this.routes.push({ method, segments: pattern.split('/').filter(Boolean), handler });
    return this;
  }
  get = (pattern: string, handler: RouteHandler) => this.on('GET', pattern, handler);
  post = (pattern: string, handler: RouteHandler) => this.on('POST', pattern, handler);
  put = (pattern: string, handler: RouteHandler) => this.on('PUT', pattern, handler);
  delete = (pattern: string, handler: RouteHandler) => this.on('DELETE', pattern, handler);

  /** The first route that matches, in registration order. */
  match(method: string, path: string[]): { handler: RouteHandler; params: Record<string, string> } | null {
    for (const route of this.routes) {
      if (route.method !== method || route.segments.length !== path.length) continue;
      const params: Record<string, string> = {};
      const matches = route.segments.every((segment, i) => {
        if (segment.startsWith(':')) {
          params[segment.slice(1)] = path[i];
          return true;
        }
        return segment === path[i];
      });
      if (matches) return { handler: route.handler, params };
    }
    return null;
  }
}
