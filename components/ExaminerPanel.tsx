import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { STAGE_LABELS } from "@/lib/prompts"

interface Props {
  question: string
  stage: string | null
  isFollowup: boolean
  isRetry: boolean
  number: number
  total: number
}

/** The examiner's question, shown as text. */
export function ExaminerPanel({ question, stage, isFollowup, isRetry, number, total }: Props) {
  return (
    <Card className="border-blue-200 bg-white">
      <CardContent className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            Question {Math.min(number, total)} of {total}
          </Badge>
          {stage && <Badge variant="outline">{STAGE_LABELS[stage] ?? stage}</Badge>}
          {isFollowup && <Badge variant="warning">Follow-up</Badge>}
          {isRetry && <Badge variant="success">Retry</Badge>}
        </div>
        <p className="text-xl font-medium leading-relaxed text-slate-900" aria-live="polite">
          {question}
        </p>
      </CardContent>
    </Card>
  )
}
