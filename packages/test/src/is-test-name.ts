/** `app_test` や `test.db` は true、`latest` のように単語の一部に含むだけなら false */
export const isTestName = (name: string) => /(^|[^a-z])tests?([^a-z]|$)/i.test(name);
