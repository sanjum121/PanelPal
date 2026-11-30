"use client"

import { Button } from "@/components/ui/button"
import { Modal } from "@/components/ui/modal"

interface Props {
  open: boolean
  onAccept: () => void
  onDecline: () => void
}

/** Shown when the student selects Video practice mode. Camera is opt-in per session. */
export function ConsentDialog({ open, onAccept, onDecline }: Props) {
  return (
    <Modal
      open={open}
      onClose={onDecline}
      title="Use your camera for delivery practice?"
      description="Video mode rehearses a real panel by adding a few delivery measurements on top of Voice mode."
      footer={
        <>
          <Button variant="outline" onClick={onDecline}>
            Use Voice mode instead
          </Button>
          <Button onClick={onAccept}>I understand, use Video</Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-slate-700">
        <div>
          <p className="font-semibold text-slate-900">What is measured</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>An <b>eye-contact estimate</b> (how often your face is turned toward the camera)</li>
            <li><b>Head steadiness</b> (how much your head moves)</li>
            <li><b>Face in frame</b> (whether you stay visible and centred)</li>
          </ul>
        </div>
        <div className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
          <p className="font-semibold">Your video never leaves your device.</p>
          <p className="mt-1">
            Analysis runs inside your browser. No video, photos or frames are uploaded or saved. Only three numbers per answer are stored.
          </p>
        </div>
        <p>
          We do <b>not</b> try to read emotions or &quot;confidence&quot;. These are rough estimates and can be affected by glasses, lighting and camera angle.
        </p>
        <p>The camera only turns on in Video sessions, and you can switch to Voice mode any time between sessions.</p>
      </div>
    </Modal>
  )
}
