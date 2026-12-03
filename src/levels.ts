import type { Level } from "./types";

// 新しいレベルを足すときは data/ に CSV を置き、ここに追加する
// import() は押下時に別チャンクとして読み込まれる（バンドルには含まれない）
// パスはバンドラが静的に解決できるよう、レベルごとに文字列リテラルで書く
export const LEVELS: Level[] = [
	{
		id: "chugaku",
		name: "中学受験",
		desc: "小学校の範囲",
		load: () =>
			import("./data/chugaku.csv", { with: { type: "text" } }).then(
				(m) => m.default,
			),
	},
	{
		id: "koko",
		name: "高校受験",
		desc: "中学校の範囲",
		load: () =>
			import("./data/koko.csv", { with: { type: "text" } }).then(
				(m) => m.default,
			),
	},
	{
		id: "daigaku",
		name: "大学受験",
		desc: "高校の範囲",
		load: () =>
			import("./data/daigaku.csv", { with: { type: "text" } }).then(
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
