# @ashunar0/hono-stack-mail

メールの送信。送信方法（Cloudflare、SMTP、テスト用のメモリ）を、アプリのコードを変えずに切り替えられる。

## インストール

```sh
pnpm add "github:ashunar0/hono-stack#<タグ>&path:/packages/mail"
pnpm add nodemailer   # SMTP で送信する場合だけ
```

## 使い方

起動時やリクエストの最初に `Mailer` を作り、メールを送信する関数に渡す。

```ts
import type { Mailer } from "@ashunar0/hono-stack-mail";

export const approveUser = async (mailer: Mailer, email: string) => {
  await mailer.send({ to: email, subject: "承認されました", text: "ログインできるようになりました。" });
};
```

### Cloudflare

Cloudflare Email Sending の `send_email` バインディングを渡す。`from` のドメインは、Email Sending で有効にしておく。

```ts
import { cloudflareMailer } from "@ashunar0/hono-stack-mail";

const mailer = cloudflareMailer(env.EMAIL, { from: { email: "noreply@example.com", name: "サービス名" } });
```

### SMTP（Node.js）

```ts
import { smtpMailer } from "@ashunar0/hono-stack-mail/smtp";

const mailer = smtpMailer({ host: "smtp.example.com", user, pass, from: "noreply@example.com" });
```

- `port` のデフォルトは 587。465 の場合は、接続の開始時から TLS を使う
- `user` と `pass` を指定した場合は TLS が必須。サーバーが対応していなければ、パスワードを送らずに例外を投げる
- nodemailer が Worker のバンドルに含まれないように、エントリーポイントを分けている

### テスト

```ts
import { memoryMailer } from "@ashunar0/hono-stack-mail";

const mailer = memoryMailer();
await approveUser(mailer, "a@example.com");
expect(mailer.sent).toHaveLength(1);
```

## メールの項目

| 項目 | 説明 |
|---|---|
| `to` | 宛先のメールアドレス |
| `subject` | 件名 |
| `text` | プレーンテキストの本文（必須） |
| `html` | HTML の本文。省略すると、プレーンテキストだけのメールになる |

送信に失敗すると、`send` は例外を投げる。

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト（SMTP は、手元で起動したサーバーに実際に送信する）
```
