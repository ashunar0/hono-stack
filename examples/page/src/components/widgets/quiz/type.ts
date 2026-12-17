export type QuizProps = {
  question: string;
  choices: string[];
  /** 正解の選択肢の番号。0 から数える。 */
  answer: number;
};

export type ScoreProps = { total: number };
