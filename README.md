# 🔰 Next AC — AtCoder Progress Tracker

**A〜C問題に集中したい人のための、ノイズレスな AtCoder 進捗ダッシュボード**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-latest-black)](https://ui.shadcn.com/)
[![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?logo=vercel)](https://next-ac-atcoder.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

🔗 **デモサイト**: [https://next-ac-atcoder.vercel.app/](https://next-ac-atcoder.vercel.app/)

## 📖 About

AtCoder の学習を支える [AtCoder Problems](https://kenkoooo.com/atcoder/) は、豊富な統計・分析機能を備えた素晴らしいツールです。
Next AC はその API を活用させていただきながら、競技プログラミングを始めたばかりの人に向けて作った補助的なダッシュボードです。

AtCoder は問題数が多く、いきなり難しい問題に手をつけると、ハードルの高さに萎えてしまいがちです。
Next AC は、**初めて AtCoder に取り組む人が「どこから、どう進めればいいか」が分かり、自分の進捗と成長を追える**ことをコンセプトにしています。

> 「D問題以降は今は関係ない」「どれが次にやるべき問題か分からない」「ACしたのになかなか画面が更新されていない」

そのため、まずは **A〜C問題だけに絞って** 表示します。

- 🚫 **ノイズレス** — D問題以降を完全に排除し、今まさに取り組むべき問題だけを表示
- ✋ **手入力ゼロ** — ユーザーIDなしでも問題一覧を表示。IDを入力すると提出履歴を自動取得・自動分類
- ⚡ **ラグなし** — 「Solved」を押した瞬間にオプティミスティック更新。API の反映遅延を待たず即座に画面へ反映

## ✨ Features

### 📊 Log

ABCのコンテスト × 問題（A/B/C）のマトリックス形式で進捗を一覧表示。
D問題以降を排除した**ノイズレスな進捗マトリックス**で、自分の実力帯が一目でわかります。

### 🗂️ Overview

問題を自動分類して整理表示。手動でのステータス変更は一切不要です。

| カテゴリ | 内容 |
|---|---|
| 🔴 In Progress | 提出したが AC できていない問題 |
| ⚪ Next | 未挑戦の問題（Difficulty 順にソート、A/B/C 各3件） |

### 🎯 集中モード

問題をクリックすると集中モードが起動し、AtCoder の問題ページが別ウィンドウで開きます。
解き終わったら「Solved」ボタンを押すだけ。紙吹雪のアニメーションで達成感を演出します。

### 📈 完了率グラフ

Overview に A・B・C 問題それぞれの AC 完了率をドーナツグラフで表示。

### ⚡ オプティミスティック AC

「Solved」を押した瞬間にローカルで即時 AC 反映。kenkoooo API のインデックス遅延に関わらず、Overview・Log が即座に更新されます。
API が実際に AC を返した時点で自動的にローカル状態をクリーンアップし、確認通知を表示します。

## 🗺️ Roadmap

まだ実装していない、今後の予定です。

- **D問題以降の表示・非表示の切り替え** — 初心者だけでなく、ある程度問題を解いてきた人にも使ってもらえるよう、D問題以降を表示するかどうかを選べるようにする

## 🛠️ Tech Stack

| カテゴリ | 技術 |
|---|---|
| Framework | [Next.js 16](https://nextjs.org/) (App Router) |
| Language | [TypeScript](https://www.typescriptlang.org/) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com/) |
| UI Components | [shadcn/ui](https://ui.shadcn.com/) |
| Animation | [canvas-confetti](https://github.com/catdad/canvas-confetti) |
| Hosting | [Vercel](https://vercel.com/) |

## 🚀 Getting Started

### 必要な環境

- Node.js 20.9 以上
- npm / yarn / pnpm

### セットアップ

```bash
# 1. リポジトリをクローン
git clone https://github.com/AkashiShogo/next-ac.git
cd next-ac

# 2. 依存パッケージをインストール
npm install

# 3. 開発サーバーを起動
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開くと、ユーザーIDなしで問題一覧が表示されます。ヘッダーに AtCoder のユーザーIDを入力すると、自分の進捗が表示されます。

## 🙏 Acknowledgments

Next AC は個人が開発している非公式のサービスです。AtCoder 株式会社および AtCoder Problems とは関係ありません。

本プロジェクトは、[**kenkoooo/AtCoderProblems**](https://github.com/kenkoooo/AtCoderProblems) の公開 API なしには成立しませんでした。

AtCoder Problems は、問題データ・ユーザーの提出履歴・難易度推定など、AtCoder 学習に必要な情報を無償で提供し続けてくださっている、コミュニティにとってかけがえのない存在です。
Next-AC はその恩恵を受けて動いているアプリケーションであり、kenkoooo さんをはじめ、長年にわたってこのプロジェクトを支えてくださっているすべてのコントリビューターの皆さんに、心より感謝申し上げます。

## 📄 License

[MIT](./LICENSE)
