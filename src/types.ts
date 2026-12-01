export type Dir = "A" | "D";

/** 単語に使ったヒント */
export type Hint = "listen" | "answer";

export type Entry = {
	/** 盤面上の番号（横・縦で開始マスが同じなら共通） */
	no: number;
	/** 盤面に入る文字列（カタカナ。小さい文字は大きく直したもの） */
	word: string;
	/** 本来の読み（小さい文字を含む。読み上げに使う） */
	reading: string;
	/** 漢字などの表記（正解後に表示する） */
	label: string;
	/** ヒント */
	clue: string;
	row: number;
	col: number;
	dir: Dir;
};

export type Puzzle = {
	id: string;
	rows: number;
	cols: number;
	entries: Entry[];
	/** 正解の文字。黒マスは null */
	solution: (string | null)[][];
};

export type Level = {
	id: string;
	name: string;
	/** レベルの説明 */
	desc: string;
	/** CSV 本文を動的に読み込む */
	load: () => Promise<string>;
};
