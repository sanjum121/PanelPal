import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { fillerGuidance, wpmGuidance } from "@/lib/metrics"
import type { AnswerMetrics, PracticeMode, StoredEvaluation } from "@/lib/types"
import { cn } from "@/lib/utils"

function ScoreRow({ label, value, previous }: { label: string; value: number; previous?: number }) {
  const delta = previous !== undefined ? value - previous : undefined
  return (
    <div className="flex items-center gap-3">
      <span className="w-20 text-sm font-medium text-slate-700">{label}</span>
      <div
        className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200"
        role="meter"
        aria-label={`${label} score`}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={value}
      >
        <div
          className={cn("h-full rounded-full", value >= 4 ? "bg-emerald-500" : value === 3 ? "bg-amber-500" : "bg-red-500")}
          style={{ width: `${(value / 5) * 100}%` }}
        />
      </div>
      <span className="w-10 text-right text-sm font-semibold tabular-nums">{value}/5</span>
      {delta !== undefined && delta !== 0 && (
        <span className={cn("w-8 text-xs font-semibold", delta > 0 ? "text-emerald-700" : "text-red-700")}>
          {delta > 0 ? "+" : ""}
          {delta}
        </span>
      )}
    </div>
  )
}

interface Props {
  evaluation: StoredEvaluation
  metrics?: AnswerMetrics | null
  practiceMode: PracticeMode
  /** Earlier attempt (for "Retry this question"): shows improvement. */
  previous?: StoredEvaluation | null
  title?: string
}

/** Per-answer feedback: rubric scores, one-line comment, stronger answer outline, and non-AI metrics. */
export function FeedbackCard({ evaluation: e, metrics, practiceMode, previous, title = "Examiner feedback" }: Props) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <Badge variant="outline">Practice feedback, not a grade</Badge>
        </div>

        <div className="space-y-2">
          <ScoreRow label="Clarity" value={e.clarity} previous={previous?.clarity} />
          <ScoreRow label="Structure" value={e.structure} previous={previous?.structure} />
          <ScoreRow label="Relevance" value={e.relevance} previous={previous?.relevance} />
        </div>

        {previous && (
          <p className="rounded-md bg-emerald-50 p-2 text-sm text-emerald-900">
            Compared with your previous attempt (average{" "}
            {((previous.clarity + previous.structure + previous.relevance) / 3).toFixed(1)} → {((e.clarity + e.structure + e.relevance) / 3).toFixed(1)}). Both attempts are saved.
          </p>
        )}

        <p className="text-sm text-slate-800">{e.comment}</p>

        <div>
          <p className="text-sm font-semibold text-slate-900">A stronger answer could…</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-700">
            {e.better_outline.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ol>
        </div>

        {metrics && (
          <div className="flex flex-wrap gap-2 border-t pt-3 text-xs text-slate-700">
            <Badge variant="secondary">{metrics.word_count} words</Badge>
            <Badge variant="secondary" title={fillerGuidance(metrics.filler_rate, metrics.filler_count)}>
              {metrics.filler_count} filler {metrics.filler_count === 1 ? "word" : "words"}
            </Badge>
            {practiceMode !== "text" && metrics.wpm !== undefined && (
              <Badge variant="secondary" title={wpmGuidance(metrics.wpm)}>
                {metrics.wpm} WPM
              </Badge>
            )}
            {practiceMode !== "text" && metrics.duration_s !== undefined && <Badge variant="secondary">{Math.round(metrics.duration_s)}s</Badge>}
            {practiceMode !== "text" && metrics.pause_count !== undefined && (
              <Badge variant="secondary">
                {metrics.pause_count} pauses{metrics.longest_pause_s ? ` (longest ${metrics.longest_pause_s}s)` : ""}
              </Badge>
            )}
          </div>
        )}
        {metrics && <p className="text-xs text-slate-500">{fillerGuidance(metrics.filler_rate, metrics.filler_count)}{practiceMode !== "text" && metrics.wpm !== undefined ? ` ${wpmGuidance(metrics.wpm)}` : ""}</p>}
      </CardContent>
    </Card>
  )
}
