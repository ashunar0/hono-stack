export type TestDb = {
	/** データと自動採番を、`TestDb` を作成した時点の状態に戻す */
	reset: () => Promise<void>;
};
