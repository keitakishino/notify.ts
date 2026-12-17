# notify.ts

Node.js から Windows のトースト通知を出す、依存ゼロの小さな関数。WSL でも動く。
長時間処理の完了や、人の入力待ちを知らせる用途を想定している。

```ts
import { notify } from "./notify.js";

notify("ビルド完了", "成功しました");
```

- 外部依存なし（`node:child_process` のみ）
- 通知に失敗しても本処理は止めない
- 無効化: 環境変数 `NOTIFY_TS=off`

## 前提

- Node.js で動くこと（ブラウザ上では動かない）
- Windows または WSL で実行すること
- `powershell.exe` に PATH が通っていること（WSL なら通常は通っている）

## 組み込み

1. `notify.ts`（必要なら `wrapper.ts` も）をプロジェクトにコピーする。
2. 通知したい箇所で `notify(title, body)` を呼ぶ。

- 戻り値は `void`。待たないので `await` は不要。
- 本文は 200 文字で切られる。
- JavaScript の場合は型注釈（`: string`、`: void`）を消せば使える。
- `import` の `.js` 拡張子は ESM（NodeNext）の書き方。CommonJS なら `require("./notify")` にする。

## wrapper.ts

`withNotify` は非同期処理（LLM 呼び出しなど）を包み、完了または失敗を通知する。
SDK には依存しないので、Copilot SDK / Claude SDK / `fetch` など何にでも使える。`notify.ts` と同じディレクトリに置く。

```ts
import { withNotify } from "./wrapper.js";

// 完了・失敗のたびに通知
const answer = await withNotify("要約", () => client.run(prompt));

// 30 秒以上かかったときだけ完了を通知
const result = await withNotify("分析", () => client.run(prompt), { minSeconds: 30 });
```

| 結果 | 通知 |
|---|---|
| 成功 | `<label>: 完了` と所要時間（秒）。`minSeconds` 未満なら通知しない |
| 失敗 | `<label>: 失敗` とエラーメッセージ（常に通知） |

- 失敗時は通知のあと必ず再送出する。呼び出し側のエラー処理は変わらない。
- 戻り値は元の関数の戻り値をそのまま返す。

## 動作確認

`notify("test", "hello")` だけを呼ぶファイルを WSL で実行する。
出ないときは `powershell.exe` を手動で実行して切り分ける（失敗は握りつぶされるため）。

## 注意点

- 通知が出るのは Windows または WSL のみ。他の OS では何も起きない（エラーにもならない）。
- 送信元は「Windows PowerShell」と表示される。クリック時の動作やアイコンは変えられない。
  - 自前のアプリ名で出したい場合は、専用の AppUserModelID を登録して `$appId` を差し替える。
- Windows の通知設定や集中モードで抑止されると表示されない。失敗は握りつぶすので検知できない。
- `$appId` の値は Windows 標準の PowerShell の AppUserModelID で、環境固有でも秘匿情報でもない。

## 既存ライブラリとの比較

macOS / Linux 対応やクリック動作、アイコンなどが必要なら `node-notifier` などを検討する。
WSL から Windows への通知だけで足りるなら、この約 30 行で十分。

## 実装の解説

行ごとの説明は [notify.md](./notify.md) を参照。
