import type { Level } from "./types";

// 新しいレベルを足すときは data/ に CSV を置き、ここに追加する
// import() は押下時に別チャンクとして読み込まれる（バンドルには含まれない）
// パスはバンドラが静的に解決できるよう、レベルごとに文字列リテラルで書く
export const LEVELS: Level[] = [
	{
		id: "easy",
		name: "やさしい",
		desc: "身近なことば",
		load: () =>
			import("./data/easy.csv", { with: { type: "text" } }).then(
				(m) => m.default,
			),
	},
	{
		id: "normal",
		name: "ふつう",
		desc: "大人の一般常識",
		load: () =>
			import("./data/normal.csv", { with: { type: "text" } }).then(
				(m) => m.default,
			),
	},
	{
		id: "hard",
		name: "むずかしい",
		desc: "四字熟語・慣用句・時事",
		load: () =>
			import("./data/hard.csv", { with: { type: "text" } }).then(
				(m) => m.default,
			),
	},
	{
		id: "master",
		name: "達人",
		desc: "古語・難読語・雑学",
		load: () =>
			import("./data/master.csv", { with: { type: "text" } }).then(
				(m) => m.default,
			),
	},
];
