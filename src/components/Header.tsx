"use client";

import { useState } from "react";
import { BookOpen, RotateCcw, Sun, Moon } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { UserIdForm } from "./UserIdForm";
import { CoffeeACIcon } from "./CoffeeACIcon";
import { useHydrated } from "@/hooks/useHydrated";

interface Props {
  /** 未入力のときは null。ヘッダーに入力欄を常設する（#12） */
  userId: string | null;
  onChangeUserId: (id: string) => void;
  onReset: () => void;
}

export function Header({ userId, onChangeUserId, onReset }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useHydrated();

  const handleSave = (newId: string) => {
    onChangeUserId(newId);
    setIsEditing(false);
  };

  return (
    <header className="border-b bg-background sticky top-0 z-10">
      <div className="mx-auto max-w-5xl flex items-center justify-between gap-2 px-4 h-14">
        <div className="flex shrink-0 items-center gap-4">
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 shrink-0">
            <CoffeeACIcon size={28} />
            {/* 狭い画面では ID 入力欄の幅を確保するため、ロゴの文字を隠してアイコンだけにする */}
            <span className="hidden sm:inline text-xl font-bold tracking-tight">
              <span className="text-slate-800 dark:text-slate-100">Next</span>
              <span className="text-slate-400 mx-0.5">-</span>
              <span className="text-[#2ecc71]">AC</span>
            </span>
          </Link>
          <Link
            href="/guide"
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              title="テーマ切り替え"
            >
              {resolvedTheme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </Button>
          )}
          {!userId ? (
            <UserIdForm onSubmit={handleSave} isEdit autoFocus={false} />
          ) : isEditing ? (
            <UserIdForm
              onSubmit={handleSave}
              defaultValue={userId}
              isEdit
              onCancel={() => setIsEditing(false)}
            />
          ) : (
            <>
              <button
                onClick={() => setIsEditing(true)}
                className="text-sm font-medium leading-none hover:text-muted-foreground transition-colors"
                title="ID変更"
              >
                {userId}
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={onReset}
                title="リセット"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
