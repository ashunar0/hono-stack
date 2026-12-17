import { NAME_MAX_LENGTH } from "@/features/profile/schema";

type Props = { name: string | undefined; error?: string };

export function Profile({ name, error }: Props) {
  return (
    <>
      <h1>プロフィール</h1>
      <p>{name ? `ようこそ、${name}さん` : "名前が登録されていません"}</p>

      <form method="post">
        <label>
          名前 <input name="name" value={name} maxlength={NAME_MAX_LENGTH} required />
        </label>{" "}
        <button type="submit">保存</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </>
  );
}
