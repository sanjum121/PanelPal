export interface MetricsResult {
  word_count: number
  duration_s: number
  wpm?: number
  filler_count?: number
  filler_rate?: number
}

/**
 * Calculate metrics from answer text and timing
 * @param answer - The student's answer text
 * @param startTime - Timestamp when answer started (ms)
 * @param endTime - Timestamp when answer ended (ms)
 * @param practiceMode - 'text' | 'voice' | 'video'
 */
export function calculateMetrics(
  answer: string,
  startTime: number,
  endTime: number,
  practiceMode: 'text' | 'voice' | 'video'
): MetricsResult {
  // Word count: split on whitespace
  const words = answer.trim().split(/\s+/).filter(w => w.length > 0)
  const word_count = words.length

  // Duration in seconds
  const duration_s = Math.max(0, (endTime - startTime) / 1000)

  // WPM only for voice/video modes
  let wpm: number | undefined
  if (practiceMode !== 'text' && duration_s > 0) {
    wpm = Math.round((word_count / duration_s) * 60)
  }

  // Filler words list
  const fillerWords = [
    'um', 'uh', 'umm',
    'like', 'you know', 'basically', 'actually', 'so',
    'matlab', 'yaani', 'haan', 'toh', 'bas'
  ]

  // Count fillers
  // For 'like', 'so', 'actually' - count only as standalone words
  // For multi-word fillers ('you know') - count as phrase
  let filler_count = 0
  const lowerAnswer = answer.toLowerCase()

  // Count multi-word fillers first
  const multiWordFillers = ['you know']
  for (const filler of multiWordFillers) {
    const regex = new RegExp(`\\b${filler.replace(' ', '\\s+')}\\b`, 'gi')
    const matches = lowerAnswer.match(regex)
    if (matches) filler_count += matches.length
  }

  // Count single-word fillers
  // For 'like', 'so', 'actually' - only as standalone words (word boundaries)
  const standaloneFillers = ['like', 'so', 'actually']
  const otherFillers = fillerWords.filter(f => !multiWordFillers.includes(f) && !standaloneFillers.includes(f))

  // Count other fillers with word boundaries
  for (const filler of otherFillers) {
    const regex = new RegExp(`\\b${filler}\\b`, 'gi')
    const matches = lowerAnswer.match(regex)
    if (matches) filler_count += matches.length
  }

  // Count standalone fillers with word boundaries
  for (const filler of standaloneFillers) {
    const regex = new RegExp(`\\b${filler}\\b`, 'gi')
    const matches = lowerAnswer.match(regex)
    if (matches) filler_count += matches.length
  }

  // Filler rate per 100 words
  let filler_rate: number | undefined
  if (word_count > 0) {
    filler_rate = Math.round((filler_count / word_count) * 100 * 10) / 10 // 1 decimal place
  }

  return {
    word_count,
    duration_s: Math.round(duration_s * 10) / 10, // 1 decimal place
    wpm,
    filler_count,
    filler_rate,
  }
}