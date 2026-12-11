"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ProblemData } from "@/lib/types";

interface Props {
  problem: ProblemData | null;
  onClose: () => void;
  onComplete: (problem?: ProblemData) => Promise<void>;
  /** Solved のあと自動で閉じるときだけ呼ぶ。手で閉じたときは呼ばない（issue#44） */
  onSolvedClose?: () => void;
}

export function FocusModal({ problem, onClose, onComplete, onSolvedClose }: Props) {
  const [completing, setCompleting] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  // 新しい問題が開かれたら状態をリセット（前回の problem と比べ、レンダー中に調整する）
  const [prevProblem, setPrevProblem] = useState(problem);
  if (problem !== prevProblem) {
    setPrevProblem(problem);
    if (problem) {
      setDoneMessage(null);
      setCompleting(false);
    }
  }

  // Solved のあと2秒で閉じる。自分で閉じたときや別の問題に切り替わったとき（doneMessage が消える）は取り消す（issue#31）
  // onClose は親の描画のたびに作り直されるため、タイマーは張り直さず、最新の onClose を呼ぶ
  const onCloseRef = useRef(onClose);
  const onSolvedCloseRef = useRef(onSolvedClose);
  useEffect(() => {
    onCloseRef.current = onClose;
    onSolvedCloseRef.current = onSolvedClose;
  }, [onClose, onSolvedClose]);
  // 開く・閉じる・切り替えるたびに増える番号。同じ問題を開き直しても、前の確認と区別できる
  const openCountRef = useRef(0);
  useEffect(() => {
    openCountRef.current += 1;
  }, [problem]);
  useEffect(() => {
    if (!doneMessage) return;
    const timer = setTimeout(() => {
      onSolvedCloseRef.current?.();
      onCloseRef.current();
    }, 2000);
    return () => clearTimeout(timer);
  }, [doneMessage]);

  const MESSAGES = [
    "お疲れさまでした。",
    "着実に積み上がっています。",
    "その一問が、力になります。",
    "よい集中でした。",
    "また一つ、越えましたね。",
    "続けていることが、何より大切です。",
  ];

  const fireConfetti = () => {
    const burst = (x: number) =>
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { x, y: 0.6 },
        colors: ["#facc15", "#34d399", "#60a5fa", "#f472b6", "#a78bfa"],
      });
    burst(0.35);
    setTimeout(() => burst(0.65), 150);
  };

  const handleComplete = async () => {
    const openCount = openCountRef.current;
    setCompleting(true);
    try {
      await onComplete(problem ?? undefined);
    } catch {
      // 確認に失敗したら Solved に戻し、もう一度押せるようにする（issue#35）
      return;
    } finally {
      setCompleting(false);
    }
    fireConfetti();
    // 確認中に手で閉じた・別の問題に切り替えた場合は、自動で閉じる流れに入らない（issue#44）
    if (openCountRef.current !== openCount) return;
    const msg = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
    setDoneMessage(msg);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setDoneMessage(null);
      onClose();
    }
  };

  return (
    <Dialog open={!!problem} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm">
        {problem && (
          <>
            <DialogHeader>
              <DialogTitle className="text-base">Focus</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-1">
              {/* 問題情報 */}
              <div className="rounded-lg bg-muted/50 px-4 py-3 space-y-0.5">
                <p className="text-xs text-muted-foreground font-mono">
                  {problem.contestId.toUpperCase()} — {problem.index}
                </p>
                <p className="font-semibold">{problem.title}</p>
              </div>

              <div className="h-14 w-full">
                {doneMessage ? (
                  <div className="flex h-full items-center justify-center text-sm font-medium">
                    {doneMessage}
                  </div>
                ) : (
                  <Button
                    className="w-full h-full text-base"
                    onClick={handleComplete}
                    disabled={completing}
                  >
                    {completing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Checking...
                      </>
                    ) : (
                      "Solved"
                    )}
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
