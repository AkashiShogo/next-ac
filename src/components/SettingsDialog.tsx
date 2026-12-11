"use client";

import { Settings } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { useCloseProblemWindow } from "@/hooks/useCloseProblemWindow";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** ヘッダーの歯車から開く設定の小窓（#26）。今後の設定項目もここに足していく */
export function SettingsDialog() {
  const { resolvedTheme, setTheme } = useTheme();
  const [closeWindow, setCloseWindow] = useCloseProblemWindow();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="設定">
          <Settings className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>設定</DialogTitle>
          <DialogDescription className="sr-only">表示の設定を変更します</DialogDescription>
        </DialogHeader>
        <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
          <span>ダークモード</span>
          <input
            type="checkbox"
            className="h-4 w-4 accent-foreground cursor-pointer"
            checked={resolvedTheme === "dark"}
            onChange={(e) => setTheme(e.target.checked ? "dark" : "light")}
          />
        </label>
        <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
          <span>AC 後に問題の窓を閉じる</span>
          <input
            type="checkbox"
            className="h-4 w-4 accent-foreground cursor-pointer"
            checked={closeWindow}
            onChange={(e) => setCloseWindow(e.target.checked)}
          />
        </label>
      </DialogContent>
    </Dialog>
  );
}
