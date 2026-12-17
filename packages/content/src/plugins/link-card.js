/*
 * 元: ashunar0-site-hono（ashunar0/ashunar0-site-hono）の src/infrastructure/markdown/link-card.ts
 *
 * 段落に URL だけが単独で置かれているとき、リンクカードに差し替える。
 * 文中に混ざったリンクはそのまま（本文の流れを切りたくない場所まで箱にしない）。
 *
 * Zenn と同じ判定にしてある。カード化したくなければ [テキスト](url) と書けばよい。
 */

/**
 * リンクカードに出す中身。image はサムネイル、favicon は favicon の画像の URL。
 * @typedef {{ url: string; title: string; description?: string; image?: string; host: string; favicon: string }} LinkPreview
 */

/**
 * @typedef {object} LinkCardOptions
 * @property {(url: string) => Promise<LinkPreview | undefined>} previewLink
 *   URL だけの段落に出すカードの中身。undefined なら普通のリンクのまま残す。
 * @property {LinkCardClassNames} [classNames]
 *   出力する HTML の class 名。省略すると link-card と tweet-embed。
 */

/**
 * card はカードの a の class。中の要素は `${card}__text` のように、これに __ を付けた名前になる。
 * tweet は X の埋め込みを包む div の class。
 * @typedef {{ card?: string; tweet?: string }} LinkCardClassNames
 */

/**
 * mdast の必要な部分だけ。unified の型を引くほどの構造ではない。
 * @typedef {{ type: string; url?: string; value?: string; children?: Node[] }} Node
 */

/** @param {string} text */
function escapeHtml(text) {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

/**
 * 段落が「裸の URL 一つ」だけで出来ているか。
 * 表示文字列が URL と違う（= 自分で文言を付けた）ものは対象外にする。
 * @param {Node} node
 * @returns {string | undefined}
 */
function bareUrlOf(node) {
	if (node.type !== "paragraph" || node.children?.length !== 1) return;

	const [child] = node.children;
	if (child.type !== "link" || !child.url) return;
	if (!/^https?:\/\//.test(child.url)) return;

	const label = child.children?.map((c) => c.value ?? "").join("") ?? "";
	if (label !== child.url) return;

	return child.url;
}

/**
 * X の投稿 URL なら ID を返す。
 * 同じ x.com でもプロフィールや検索結果は埋め込めないので、/status/ を持つものだけ拾う。
 * @param {string} url
 * @returns {string | undefined}
 */
function tweetIdOf(url) {
	try {
		const { host, pathname } = new URL(url);
		if (!/^(?:www\.)?(?:x|twitter)\.com$/.test(host)) return;

		return pathname.match(/^\/[^/]+\/status(?:es)?\/(\d+)/)?.[1];
	} catch {
		return;
	}
}

/*
 * 投稿の中身は X が配信する iframe が持つので、こちらは URL を置くだけでよい。
 * 差し替えるのはブラウザで読む platform.twitter.com/widgets.js。
 *
 * 素の blockquote のままでも普通のリンクとして読めるので、
 * スクリプトが落ちてもリンク切れにはならない。
 */
/**
 * @param {string} url
 * @param {string} tweetClass
 */
function renderTweet(url, tweetClass) {
	return `<div class="${escapeHtml(tweetClass)}" data-tweet-url="${escapeHtml(url)}">
  <blockquote class="twitter-tweet"><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></blockquote>
</div>`;
}

/**
 * @param {LinkPreview} preview
 * @param {string} cardClass
 */
function renderCard(preview, cardClass) {
	const { url, title, description, image, host, favicon } = preview;
	const c = escapeHtml(cardClass);

	// 画像は相手のサーバーから読むので、遅延読み込みと参照元の秘匿だけ付けておく
	const thumbnail = image
		? `<div class="${c}__image"><img src="${escapeHtml(image)}" alt="" loading="lazy" referrerpolicy="no-referrer" /></div>`
		: "";

	const summary = description
		? `<p class="${c}__description">${escapeHtml(description)}</p>`
		: "";

	return `<a class="${c}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
  <div class="${c}__text">
    <p class="${c}__title">${escapeHtml(title)}</p>
    ${summary}
    <p class="${c}__host"><img src="${escapeHtml(favicon)}" alt="" loading="lazy" /><span>${escapeHtml(host)}</span></p>
  </div>
  ${thumbnail}
</a>`;
}

/**
 * URL だけの段落をリンクカード（既定は a.link-card）に、X の投稿の URL を埋め込み（既定は div.tweet-embed）にする。
 * 見た目の CSS と、X の埋め込みを動かす widgets.js は使う側で読み込む。
 *
 * @param {LinkCardOptions} options
 */
export function remarkLinkCard({ previewLink, classNames = {} }) {
	const { card = "link-card", tweet = "tweet-embed" } = classNames;
	/** @param {Node} tree */
	return async (tree) => {
		/** @type {{ node: Node; url: string }[]} */
		const targets = [];

		// 裸の URL は本文直下にしか現れないので、根の子だけ見れば足りる
		for (const node of tree.children ?? []) {
			const url = bareUrlOf(node);
			if (!url) continue;

			// X の投稿は OGP を取りにいかない。ログインしていない相手には中身を返さないうえ、
			// そもそも埋め込みに必要なのは URL だけ。
			if (tweetIdOf(url)) {
				node.type = "html";
				node.value = renderTweet(url, tweet);
				delete node.children;
				continue;
			}

			targets.push({ node, url });
		}

		if (targets.length === 0) return;

		// 記事内のリンクをまとめて取りにいく。1 本ずつ待つとビルドが伸びる
		const previews = await Promise.all(targets.map(({ url }) => previewLink(url)));

		targets.forEach(({ node }, i) => {
			const preview = previews[i];

			// 取れなかったものは段落のまま残す（普通のリンクとして読める）
			if (!preview) return;

			node.type = "html";
			node.value = renderCard(preview, card);
			delete node.children;
		});
	};
}
