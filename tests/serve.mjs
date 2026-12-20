import { context } from 'esbuild'
const ctx = await context({ write: false })
await ctx.serve({ host: '127.0.0.1', port: 4197, servedir: 'site' })
