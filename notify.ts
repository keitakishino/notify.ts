// Windows（WSL）へのトースト通知。長時間処理の完了や、人の入力待ちを知らせる。
// 通知の失敗は本処理に影響させない。NOTIFY_TS=off で無効化できる。
import { spawn } from "node:child_process";

const POWERSHELL = "powershell.exe";

function xmlEscape(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function notify(title: string, body: string): void {
  if (process.env.NOTIFY_TS === "off" || (process.platform !== "win32" && !process.env.WSL_DISTRO_NAME)) return;
  const xml = `<toast><visual><binding template="ToastText02"><text id="1">${xmlEscape(title)}</text><text id="2">${xmlEscape(body.slice(0, 200))}</text></binding></visual></toast>`;
  const script = [
    "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null",
    "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null",
    "$doc = New-Object Windows.Data.Xml.Dom.XmlDocument",
    `$doc.LoadXml('${xml.replace(/'/g, "''")}')`,
    "$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'",
    "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($doc))",
  ].join("; ");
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
}
