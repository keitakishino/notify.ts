# notify.ts 解説

`notify.ts` の実装を行ごとに説明する。使い方は [README.md](./README.md) を参照。

## 行ごとの解説

### ヘッダコメント（1〜2 行目）

```ts
// Windows（WSL）へのトースト通知。長時間処理の完了や、人の入力待ちを知らせる。
// 通知の失敗は本処理に影響させない。NOTIFY_TS=off で無効化できる。
```

- 用途（完了や入力待ちの通知）と、設計方針（失敗しても本処理に影響させない）、無効化方法を示す。

### import と定数（3〜5 行目）

```ts
import { spawn } from "node:child_process";

const POWERSHELL = "powershell.exe";
```

- `spawn`: 子プロセスを非同期に起動する。完了を待たない通知に向く。
- `powershell.exe`: WSL からは Windows 側の実行ファイルを拡張子付きで呼べる。

### XML エスケープ（7〜9 行目）

```ts
function xmlEscape(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
```

- トーストの中身は XML。タイトルや本文に `<` や `&` が入ると XML が壊れるため、5 文字を実体参照に置き換える。
- **`&` を最初に置換する**のが重要（後にすると `&lt;` の `&` が二重に変換される）。

### notify 関数・実行条件（11〜12 行目）

```ts
export function notify(title: string, body: string): void {
  if (process.env.NOTIFY_TS === "off" || (process.platform !== "win32" && !process.env.WSL_DISTRO_NAME)) return;
```

- 戻り値は `void`。呼び出し側は結果を待たない。
- 次のどちらかなら何もせず終了する。
  - `NOTIFY_TS=off`（明示的な無効化）
  - Windows でも WSL でもない環境（`WSL_DISTRO_NAME` は WSL が設定する変数）

### トースト XML の組み立て（13 行目）

```ts
const xml = `<toast><visual><binding template="ToastText02"><text id="1">${xmlEscape(title)}</text><text id="2">${xmlEscape(body.slice(0, 200))}</text></binding></visual></toast>`;
```

- `ToastText02`: 太字の見出し 1 行と本文の組み合わせのテンプレート。
- `id="1"` がタイトル、`id="2"` が本文。
- 本文は **200 文字で切り詰め**、その後にエスケープする（切ってから escape なので、実体参照の途中で切れない）。

### PowerShell スクリプト（14〜21 行目）

```ts
const script = [
  "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null",
  "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null",
  "$doc = New-Object Windows.Data.Xml.Dom.XmlDocument",
  `$doc.LoadXml('${xml.replace(/'/g, "''")}')`,
  "$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'",
  "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($doc))",
].join("; ");
```

| 行 | 内容 |
|---|---|
| 1 本目 | トースト用の WinRT 型を読み込む（`Out-Null` で出力を捨てる） |
| 2 本目 | XML 用の WinRT 型を読み込む |
| 3 本目 | 空の XML ドキュメントを作る |
| 4 本目 | 組み立てた XML を読み込ませる。PowerShell の単一引用符文字列に入れるため、`'` を `''` に二重化する |
| 5 本目 | 通知の送信元アプリ ID。PowerShell 自身の ID を借りることで、専用アプリを登録せずに通知を出せる |
| 6 本目 | 送信元 ID で通知を作り、トーストを表示する |

- 6 行を `; ` で連結して 1 本のスクリプトにする。

### 起動（22〜29 行目）

```ts
try {
  const child = spawn(
    POWERSHELL,
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    { stdio: "ignore", detached: true },
  );
  child.on("error", () => {});
  child.unref();
} catch {
  // 通知できなくても続行する
}
```

- `-NoProfile`: プロファイルを読まず、起動を速くする。
- `-NonInteractive`: 入力待ちにならないようにする。
- `-EncodedCommand`: スクリプトを **UTF-16LE の base64** で渡す。
  - 引用符やシェルの特殊文字の問題を避けられ、日本語も化けない。
- `stdio: "ignore"`: 入出力を接続しない。
- `detached: true` と `child.unref()`: 親プロセスの終了を妨げず、完了も待たない。
- `child.on("error", () => {})`: `powershell.exe` が見つからないときの error イベントで、親が落ちないようにする。
- `try/catch`: 同期的に例外が出た場合も握りつぶす。

## 設計のポイント

- **本処理を止めない**: 条件で早期 return、`error` を握りつぶし、`catch` で握りつぶす。
- **待たない**: `detached` と `unref` で、通知の完了を待たない。
- **安全に渡す**: XML は escape し、PowerShell には `-EncodedCommand` で渡す。
- **専用の登録が不要**: 送信元 ID に PowerShell の ID を借りる。
