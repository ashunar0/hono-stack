/** @jsxImportSource hono/jsx */
import { Hono } from "hono";
import { html, raw } from "hono/html";
import type { Mail } from "./types";

const css = `
:root { color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.6; }
body { margin: 0; display: grid; grid-template-columns: 20rem minmax(0, 1fr); min-height: 100vh; }
nav { border-right: 1px solid #8884; }
h1 { font-size: 1rem; margin: 0; padding: 1rem; }
h2 { font-size: 1.25rem; margin: 0; }
ul { list-style: none; margin: 0; padding: 0; }
nav a { display: block; padding: .75rem 1rem; border-top: 1px solid #8884; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
nav a:hover, nav a[aria-current] { background: #8882; }
nav span { display: block; font-size: .875rem; opacity: .7; }
main { padding: 1rem 1.5rem; }
p { margin: .25rem 0 1rem; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
iframe { width: 100%; height: 70vh; border: 1px solid #8884; background: #fff; }
@media (max-width: 40rem) { body { display: block; } nav { border-right: 0; border-bottom: 1px solid #8884; } }
`;

/** 本文の URL をリンクにする。末尾の句読点や括弧は URL に含めない */
const linkify = (text: string) =>
	text.split(/(https?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]*[\w\-~/#=&%])/).map((part, i) =>
		i % 2 === 1 ? (
			<a href={part} target="_blank" rel="noreferrer">
				{part}
			</a>
		) : (
			part
		),
	);

const MailView = ({ mail }: { mail: Mail }) => (
	<article>
		<h2>{mail.subject}</h2>
		<p>宛先: {mail.to}</p>
		{mail.html === undefined ? (
			<pre>{linkify(mail.text)}</pre>
		) : (
			<>
				{/* メールの中のスクリプトは実行せず、リンクだけを新しいタブで開けるようにする */}
				<iframe
					title="HTML の本文"
					sandbox="allow-popups allow-popups-to-escape-sandbox"
					srcdoc={`<base target="_blank">${mail.html}`}
				/>
				<details>
					<summary>プレーンテキスト</summary>
					<pre>{linkify(mail.text)}</pre>
				</details>
			</>
		)}
	</article>
);

/**
 * 送信したメールをブラウザで確認する画面。`app.route("/_mail", mailInbox(mailer))` のように追加する。
 *
 * パスワード再設定のリンクなども表示されるので、**本番環境では追加しない**
 */
export const mailInbox = (mailer: { readonly sent: readonly Mail[] }) =>
	new Hono().get("/", (c) => {
		const { sent } = mailer;
		// リンクはクエリだけで書く。どのパスに追加されても動く
		const id = c.req.query("id");
		const selected = id === undefined ? undefined : sent[Number(id)];
		const notFound = id !== undefined && selected === undefined;

		return c.html(
			html`<!doctype html>${(
				<html lang="ja">
					<head>
						<meta charset="utf-8" />
						<meta name="viewport" content="width=device-width" />
						<title>メール受信箱（開発用）</title>
						<style>{raw(css)}</style>
					</head>
					<body>
						<nav>
							<h1>メール受信箱（開発用）</h1>
							<ul>
								{sent
									.map((mail, i) => (
										<li>
											<a href={`?id=${i}`} aria-current={mail === selected ? "page" : undefined}>
												{mail.subject}
												<span>{mail.to}</span>
											</a>
										</li>
									))
									.reverse()}
							</ul>
						</nav>
						<main>
							{selected ? (
								<MailView mail={selected} />
							) : (
								<p>
									{notFound
										? "メールが見つかりません"
										: sent.length === 0
											? "メールはありません"
											: "メールを選択してください"}
								</p>
							)}
						</main>
					</body>
				</html>
			)}`,
			notFound ? 404 : 200,
		);
	});
