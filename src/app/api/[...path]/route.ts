import { handleApiRequest } from '../../../server/http/api.ts';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };
const handler = async (req: Request, ctx: Context) => handleApiRequest(req, (await ctx.params).path);

export { handler as DELETE, handler as GET, handler as POST, handler as PUT };
