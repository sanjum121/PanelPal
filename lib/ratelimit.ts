import { supabaseServer } from './supabase-server'

export async function checkAndIncrementRateLimit(userId: string): Promise<boolean> {
  const today = new Date().toISOString().split('T')[0]

  const { data: usage, error } = await supabaseServer
    .from('usage')
    .select('sessions_started, llm_calls')
    .eq('user_id', userId)
    .eq('day', today)
    .single()

  const limit = parseInt(process.env.DAILY_SESSION_LIMIT || '5', 10)

  if (error && error.code !== 'PGRST116') {
    // Error other than not found
    console.error('Rate limit check error:', error)
    return true // fail open but log
  }

  if (!usage) {
    const { error: insertError } = await supabaseServer
      .from('usage')
      .insert({ user_id: userId, day: today, sessions_started: 1, llm_calls: 0 })

    if (insertError) {
      console.error('Rate limit insert error:', insertError)
    }
    return true
  }

  if (usage.sessions_started >= limit) {
    return false
  }

  const { error: updateError } = await supabaseServer
    .from('usage')
    .update({ sessions_started: usage.sessions_started + 1 })
    .eq('user_id', userId)
    .eq('day', today)

  if (updateError) {
    console.error('Rate limit update error:', updateError)
  }

  return true
}
