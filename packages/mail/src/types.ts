export type MailAddress = {
	email: string;
	/** 差出人として表示する名前 */
	name: string;
};

export type Mail = {
	to: string;
	subject: string;
	/** プレーンテキストの本文。HTML を表示できない環境のために、`html` があっても必ず指定する */
	text: string;
	/** HTML の本文。省略すると、プレーンテキストだけのメールになる */
	html?: string;
};

export type Mailer = {
	/** メールを送信する。送信できなかった場合は例外を投げる */
	send: (mail: Mail) => Promise<void>;
};
