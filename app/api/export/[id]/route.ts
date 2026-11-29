import { errorResponse, requireUser } from "@/lib/api"
import { loadProfile, loadSession, loadTurns } from "@/lib/server-data"
import { questionBankMarkdown } from "@/lib/transcript"

export const runtime = "nodejs"

/** GET -> Markdown question bank (all questions + your scores + stronger-answer outlines) for revision. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requireUser()
    const { id } = await ctx.params
    const session = await loadSession(supabase, id, user.id)
    const turns = await loadTurns(supabase, id)
    const profile = await loadProfile(supabase, session.project_id, user.id).catch(() => null)
    const md = questionBankMarkdown(session, profile, turns)
    return new Response(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="question-bank-${id.slice(0, 8)}.md"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (e) {
    return errorResponse(e)
  }
}
