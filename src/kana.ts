// 盤面に入れる文字はカタカナ。日本語クロスワードの慣習に合わせ、
// 小さい文字は大きく書く（シャ→シヤ、ッ→ツ）。長音「ー」はそのまま 1 マス使う。

const SMALL: Record<string, string> = {
	ァ: "ア",
	ィ: "イ",
	ゥ: "ウ",
	ェ: "エ",
	ォ: "オ",
	ッ: "ツ",
	ャ: "ヤ",
	ュ: "ユ",
	ョ: "ヨ",
	ヮ: "ワ",
	ヵ: "カ",
	ヶ: "ケ",
};

/** ひらがな→カタカナ、小書き→大書き。盤面に載せられない文字があれば null */
export function toCells(text: string): string[] | null {
	const out: string[] = [];
	for (const raw of text.normalize("NFKC")) {
		const code = raw.codePointAt(0) as number;
		// ひらがな（ぁ〜ゖ）はカタカナに寄せる
		const ch =
			code >= 0x3041 && code <= 0x3096
				? String.fromCodePoint(code + 0x60)
				: raw;
		const big = SMALL[ch] ?? ch;
		if (!/^[ア-ンヴー]$/.test(big)) return null;
		out.push(big);
	}
	return out;
}

/** 濁点・半濁点をつけ外しする。対応がなければ null */
const DAKU: Record<string, string> = {};
const HANDAKU: Record<string, string> = {};
const pairs = (base: string, to: string, map: Record<string, string>) => {
	[...base].forEach((b, i) => {
		map[b] = to[i] as string;
	});
};
pairs(
	"カキクケコサシスセソタチツテトハヒフヘホウ",
	"ガギグゲゴザジズゼゾダヂヅデドバビブベボヴ",
	DAKU,
);
pairs("ハヒフヘホ", "パピプペポ", HANDAKU);
const UNDAKU = Object.fromEntries(
	[...Object.entries(DAKU), ...Object.entries(HANDAKU)].map(([a, b]) => [b, a]),
);

/**
 * 濁点キー: カ→ガ→カ / ハ→バ→ハ
 * 半濁点キー: ハ→パ→ハ / バ→パ
 */
export function toggleMark(
	ch: string,
	mark: "daku" | "handaku",
): string | null {
	const map = mark === "daku" ? DAKU : HANDAKU;
	if (map[ch]) return map[ch];
	const base = UNDAKU[ch];
	if (!base) return null;
	// 同じ記号を押したら外す。違う記号なら付け替える
	if (map[base] === ch) return base;
	return map[base] ?? null;
}
