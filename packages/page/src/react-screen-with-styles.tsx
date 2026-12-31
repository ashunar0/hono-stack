/** @jsxImportSource hono/jsx */
import { ReactScreen as Screen } from "./react-screen/server";
import { screenStyles } from "./styles/runtime";

/**
 * `collectCss: true` のときの ReactScreen。入口の JS が import した CSS を、css を指定しなくても Styles で読み込む。
 * プラグインが、サーバーでだけ元の ReactScreen と差し替える。
 */
export const ReactScreen: typeof Screen = ({ css: _, ...props }) => (
  <>
    {screenStyles(props.src)}
    <Screen {...props} />
  </>
);
