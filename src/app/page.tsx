"use client";

import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { LayoutDashboard, TableProperties } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Header } from "@/components/Header";
import { TableView } from "@/components/TableView";
import { Dashboard } from "@/components/Dashboard";
import { FocusModal } from "@/components/FocusModal";
import { useAtCoderData } from "@/hooks/useAtCoderData";
import { useCloseProblemWindow } from "@/hooks/useCloseProblemWindow";
import { useHydrated } from "@/hooks/useHydrated";
import type { ProblemData } from "@/lib/types";

const STORAGE_KEY = "atcoder_user_id";

// localStorage に保存したユーザー ID を読む外部ストア。書き込みはこのページの操作だけなので、通知もここから出す
const storageListeners = new Set<() => void>();
const subscribeStorage = (listener: () => void) => {
  storageListeners.add(listener);
  return () => {
    storageListeners.delete(listener);
  };
};
const notifyStorage = () => storageListeners.forEach((listener) => listener());
const getStoredUserId = () => localStorage.getItem(STORAGE_KEY) || null;
const getServerUserId = () => null;

export default function Home() {
  const userId = useSyncExternalStore(subscribeStorage, getStoredUserId, getServerUserId);
  const hydrated = useHydrated();

  const handleSetUserId = (id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    notifyStorage();
  };

  const handleReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    notifyStorage();
  };

  const { isLoading, error, tableData, trying, todo, stats, refresh, justConfirmed, clearConfirmed } =
    useAtCoderData(userId);

  useEffect(() => {
    if (!justConfirmed) return;
    const timer = setTimeout(clearConfirmed, 5000);
    return () => clearTimeout(timer);
  }, [justConfirmed, clearConfirmed]);

  const [focusProblem, setFocusProblem] = useState<ProblemData | null>(null);

  const [closeWindow] = useCloseProblemWindow();
  // 設定がオンのときに開いた、直近の問題の窓（issue#44）
  const problemWindow = useRef<Window | null>(null);

  const handleFocus = (problem: ProblemData) => {
    // 閉じるには opener を残して開く必要がある。開いた先からこのタブを操作できるようになるため、設定がオンの人だけにする
    const features = closeWindow ? "width=1200,height=800" : "noopener,noreferrer,width=1200,height=800";
    problemWindow.current = window.open(problem.url, "_blank", features);
    setFocusProblem(problem);
  };

  // SSRとのhydration不一致を避けるため、クライアント側の準備が整うまで何も表示しない
  if (!hydrated) return null;

  // ID が無くても最初から問題一覧を表示する（ID はヘッダーで任意入力 #12）
  return (
    // 高さは中身に合わせて伸び、足りなければページごとスクロールする（#23）
    <div className="min-h-screen bg-background">
      <Header
        userId={userId}
        onChangeUserId={handleSetUserId}
        onReset={handleReset}
      />

      {/* 幅は画面いっぱい（#23） */}
      <main className="px-4 py-2">
        {error && (
          <div className="mb-4 rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">
            データの取得中にエラーが発生しました。しばらく待ってから再読み込みしてください。
          </div>
        )}

        <Tabs defaultValue="dashboard">
          <TabsList>
            <TabsTrigger value="dashboard" className="gap-1.5">
              <LayoutDashboard className="h-3.5 w-3.5" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="table" className="gap-1.5">
              <TableProperties className="h-3.5 w-3.5" />
              Log
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            {isLoading ? (
              <LoadingState message="提出データを読み込み中..." />
            ) : (
              <Dashboard trying={trying} todo={todo} stats={stats} onFocus={handleFocus} />
            )}
          </TabsContent>

          <TabsContent value="table">
            {isLoading ? (
              <LoadingState message="問題データを読み込み中..." />
            ) : (
              <TableView tableData={tableData} onFocus={handleFocus} />
            )}
          </TabsContent>
        </Tabs>
      </main>

      <FocusModal
        problem={focusProblem}
        onClose={() => setFocusProblem(null)}
        onComplete={refresh}
        onSolvedClose={() => problemWindow.current?.close()}
      />

      {justConfirmed && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-lg border bg-card px-4 py-3 shadow-lg text-sm">
          <span className="text-green-600 dark:text-green-400">ACを確認しました。リロードしても大丈夫です。</span>
          <button
            onClick={clearConfirmed}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function LoadingState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
      <span className="animate-pulse">{message}</span>
    </div>
  );
}
