// 各レベルのクロスワードを生成し src/data/<レベル>.csv に追加する。
//
// 1. 単語プール: claude -p に「読み + 表記 + ヒント」を作らせ scripts/pool/<レベル>.json に貯める
//    （座標は LLM が苦手なので任せない）
// 2. 盤面配置: プールから単語を選び、交差するようにローカルで貼り付けて盤面にする
//    （小さい文字は大きく直したマス表記で交差を判定する）
// 3. 検証: 書き出し後に src/csv.ts の parsePuzzles で全問を再検証する
//
// 使い方: bun scripts/generate-puzzles.ts [追加問題数=30] [レベルID...] [--layout-only]
//   --layout-only: LLM を呼ばず、既存プールだけで配置する
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { cellOf, parsePuzzles } from "../src/csv";
import { toCells } from "../src/kana";
import type { Dir } from "../src/types";

const run = promisify(execFile);

const args = process.argv.slice(2);
const LAYOUT_ONLY = args.includes("--layout-only");
const positional = args.filter((a) => !a.startsWith("--"));
const COUNT = Number(positional[0] ?? 30);
const ONLY = positional.slice(1);

/** 盤面の最大サイズ。スマホ縦で 1 マス 40px 以上を保てる横幅に合わせる */
const MAX_COLS = 8;
const MAX_ROWS = 9;
const MIN_WORDS = 6;
const MAX_WORDS = 8;
const ATTEMPTS = 400;
const BATCH = 80;
const MAX_FAILS = 8;
/** カナは英字より種類が多く交差しにくいため、英語版より多めに用意する */
const WORDS_PER_PUZZLE = 8;
/** 1 問の配置に使う候補数 */
const CANDIDATES = 80;
/** 単語の生成に使うモデル。読み・事実の誤りを避けるため haiku より強いものを使う */
const MODEL = "sonnet";

/**
 * themes を持つレベルは、その教科・分野から出題する。
 * 持たないレベルは THEMES から話題を選ぶ
 */
const LEVELS: Record<string, { desc: string; themes?: string[] }> = {
	chugaku: {
		desc: "中学受験（小学校で習う範囲。中学入試の国語・社会・理科で問われることば）",
		themes: [
			"国語: 慣用句",
			"国語: ことわざ",
			"国語: 四字熟語",
			"国語: 対義語・類義語",
			"国語: 漢字の読み",
			"社会: 日本の地理（都道府県・山地・川・平野・特産物）",
			"社会: 日本の歴史（人物・出来事・文化財）",
			"社会: 政治・くらし",
			"理科: 植物・動物・人体",
			"理科: 天気・星・地層",
			"理科: 電気・磁石・てこ・ふりこ",
			"理科: 水溶液・ものの燃え方",
		],
	},
	koko: {
		desc: "高校受験（中学校で習う範囲。高校入試の国語・社会・理科で問われることば）",
		themes: [
			"国語: 慣用句・ことわざ・故事成語",
			"国語: 四字熟語",
			"国語: 文法・古典の基本語",
			"国語: 文学史（作品・作者）",
			"社会: 世界地理・日本地理",
			"社会: 日本史（古代〜近現代）",
			"社会: 公民（政治・経済・憲法）",
			"理科: 生物（細胞・遺伝・生態系）",
			"理科: 化学（物質・化学変化・イオン）",
			"理科: 物理（力・電流・エネルギー）",
			"理科: 地学（天体・気象・地震）",
		],
	},
	daigaku: {
		desc: "大学受験（高校で習う範囲。大学入試の現代文・古文・日本史・世界史・地理・政治経済・理科で問われることば）",
		themes: [
			"現代文: 評論の頻出語",
			"古文: 古語・文学史",
			"漢文: 故事成語・句法",
			"日本史: 人物・制度・出来事",
			"世界史: 人物・王朝・出来事",
			"地理: 地形・気候・産業",
			"政治経済: 制度・経済用語",
			"倫理: 思想家・用語",
			"生物: 細胞・遺伝・生態",
			"化学: 物質・反応",
			"物理: 力学・電磁気・波",
		],
	},
	master: {
		desc: "達人（クイズ好き向けのことば。古語・難読語・雅語・伝統文化の用語・雑学・故事成語など）",
	},
};

const THEMES = [
	"学校",
	"家族",
	"旅行",
	"食べ物",
	"スポーツ",
	"天気",
	"買い物",
	"健康",
	"仕事",
	"科学",
	"環境",
	"歴史",
	"音楽",
	"動物",
	"技術",
	"経済",
	"芸術",
	"趣味",
	"交通",
	"感情",
	"自然",
	"文化",
	"医療",
	"教育",
];

/** word は読み（カタカナ）、cells は盤面に入るマス表記（小さい文字を大きく直したもの） */
type Word = { word: string; label: string; clue: string };
type Cand = Word & { cells: string };
type Placed = {
	word: string;
	label: string;
	clue: string;
	cells: string;
	row: number;
	col: number;
	dir: Dir;
};

const shuffle = <T>(arr: T[]): T[] => [...arr].sort(() => Math.random() - 0.5);
const esc = (s: string) =>
	/[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;

// ---------- 単語プール ----------

function extractWords(out: string): Word[] {
	const m = out.match(/\[[\s\S]*\]/);
	if (!m) throw new Error("JSON配列なし");
	const arr: unknown = JSON.parse(m[0]);
	if (!Array.isArray(arr)) throw new Error("配列ではない");
	const words: Word[] = [];
	for (const x of arr) {
		const w = typeof x?.word === "string" ? x.word.trim() : "";
		const l = typeof x?.label === "string" ? x.label.trim() : "";
		const c = typeof x?.clue === "string" ? x.clue.trim() : "";
		const cells = toCells(w);
		// 盤面に載る 2〜7 マスのカタカナのみ。ヒントに答えが含まれるものは捨てる
		if (!cells || cells.length < 2 || cells.length > 7 || !c) continue;
		if (c.includes(w) || (l && c.includes(l))) continue;
		words.push({ word: w, label: l || w, clue: c });
	}
	return words;
}

async function generateWords(level: string, known: Word[]): Promise<Word[]> {
	const subjects = LEVELS[level]?.themes;
	const scope = subjects
		? `- 出題範囲: ${shuffle(subjects).slice(0, 5).join("、")}（各範囲から偏りなく。受験で実際に問われる語に限る）
- 人物・地名・作品名・用語・外来語も入れ、漢字熟語ばかりにしない`
		: `- 和語・漢語・外来語・固有名詞を偏りなく混ぜる。漢字熟語ばかりにしない
- 話題の例: ${shuffle(THEMES).slice(0, 5).join("、")}（これ以外も混ぜて多様に）`;
	const examples = shuffle(known)
		.slice(0, 12)
		.map((x) => x.label)
		.join("、");
	const prompt = `日本語クロスワードの答えになることばと、そのヒントを${BATCH}個作成せよ。
難易度: ${LEVELS[level]?.desc}
- word: ことばの読みをカタカナで（2〜7文字。小さい文字「ャ」「ッ」や長音「ー」はそのまま書く）。読みは辞書どおり正確に
- label: ことばの一般的な表記（漢字・ひらがな・カタカナ）。例: 図書館、ひまわり、ピアノ
- clue: 答えを当てるためのヒント（25文字以内）。答えの語やその一部の漢字を含めない。カタカナ語を和訳しただけ、和語を英訳しただけのヒントは不可
${scope}
- 事実として正確なことばとヒントだけを出す。自信のないものは出さない
- 既存のことばと被らないこと。既存例: ${examples || "なし"}
- 出力は JSON 配列のみ。説明・コードフェンス不要。形式: [{"word":"トショカン","label":"図書館","clue":"本を借りて読める公共施設"}]`;
	const { stdout } = await run(
		"claude",
		["-p", prompt, "--model", MODEL, "--tools", ""],
		{
			maxBuffer: 10 * 1024 * 1024,
			timeout: 600_000,
		},
	);
	return extractWords(stdout);
}

function loadPool(level: string): Word[] {
	const file = new URL(`./pool/${level}.json`, import.meta.url);
	return existsSync(file)
		? (JSON.parse(readFileSync(file, "utf8")) as Word[])
		: [];
}

function savePool(level: string, pool: Word[]) {
	writeFileSync(
		new URL(`./pool/${level}.json`, import.meta.url),
		`${JSON.stringify(pool, null, "\t")}\n`,
	);
}

async function fillPool(level: string, need: number): Promise<Word[]> {
	const pool = loadPool(level);
	const seen = new Set(pool.map((x) => x.word));
	let fails = 0;
	while (!LAYOUT_ONLY && pool.length < need && fails < MAX_FAILS) {
		try {
			const got = await generateWords(level, pool);
			let added = 0;
			for (const x of got) {
				if (seen.has(x.word)) continue;
				seen.add(x.word);
				pool.push(x);
				added++;
			}
			savePool(level, pool);
			console.log(
				`${level}: 単語 +${added} (生成${got.length}) → ${pool.length}/${need}`,
			);
			if (added === 0) fails++;
		} catch (e) {
			fails++;
			console.error(
				`${level}: 単語生成失敗 ${fails}/${MAX_FAILS}: ${String(e).slice(0, 200)}`,
			);
		}
	}
	return pool;
}

// ---------- 盤面配置 ----------

/**
 * 配置を検証して交差数を返す。不正なら null。
 * - 交差マスの文字が一致する
 * - 盤面が MAX_COLS x MAX_ROWS に収まる
 * - 2 文字以上の連続は、宣言された単語と完全に一致する（意図しない隣接を禁止）
 */
export function evaluate(entries: Placed[]): number | null {
	const grid = new Map<string, string>();
	let crossings = 0;
	for (const e of entries) {
		for (let i = 0; i < e.cells.length; i++) {
			const { row, col } = cellOf(e, i);
			const k = `${row},${col}`;
			const cur = grid.get(k);
			if (cur !== undefined) {
				if (cur !== e.cells[i]) return null;
				crossings++;
			}
			grid.set(k, e.cells[i] as string);
		}
	}
	const pts = [...grid.keys()].map(
		(k) => k.split(",").map(Number) as [number, number],
	);
	const rs = pts.map((p) => p[0]);
	const cs = pts.map((p) => p[1]);
	const r0 = Math.min(...rs);
	const c0 = Math.min(...cs);
	const rows = Math.max(...rs) - r0 + 1;
	const cols = Math.max(...cs) - c0 + 1;
	if (rows > MAX_ROWS || cols > MAX_COLS) return null;

	const declared = new Set(
		entries.map((e) => `${e.dir}:${e.row}:${e.col}:${e.cells.length}`),
	);
	const has = (r: number, c: number) => grid.has(`${r},${c}`);
	// 各単語は連続マスの全体でなければならない。
	// 別の単語が同じ列/行で重なる（例: TIRED と RED）と、連続マスは宣言済みでも片方が埋もれる
	for (const e of entries) {
		const before = cellOf(e, -1);
		const after = cellOf(e, e.cells.length);
		if (has(before.row, before.col) || has(after.row, after.col)) return null;
	}
	// start は負の座標があり得るため、番兵に -1 を使わず null で「連続中でない」を表す
	for (let r = r0; r < r0 + rows; r++) {
		let start: number | null = null;
		for (let c = c0; c <= c0 + cols; c++) {
			if (has(r, c) && start === null) start = c;
			if (!has(r, c) && start !== null) {
				if (c - start >= 2 && !declared.has(`A:${r}:${start}:${c - start}`))
					return null;
				start = null;
			}
		}
	}
	for (let c = c0; c < c0 + cols; c++) {
		let start: number | null = null;
		for (let r = r0; r <= r0 + rows; r++) {
			if (has(r, c) && start === null) start = r;
			if (!has(r, c) && start !== null) {
				if (r - start >= 2 && !declared.has(`D:${start}:${c}:${r - start}`))
					return null;
				start = null;
			}
		}
	}
	return crossings;
}

/** 既存の配置に word を交差させる全候補 */
function candidates(placed: Placed[], w: Cand): Placed[] {
	const out: Placed[] = [];
	for (const p of placed) {
		for (let pi = 0; pi < p.cells.length; pi++) {
			for (let wi = 0; wi < w.cells.length; wi++) {
				if (p.cells[pi] !== w.cells[wi]) continue;
				const at = cellOf(p, pi);
				const dir: Dir = p.dir === "A" ? "D" : "A";
				out.push(
					dir === "A"
						? { ...w, row: at.row, col: at.col - wi, dir }
						: { ...w, row: at.row - wi, col: at.col, dir },
				);
			}
		}
	}
	return out;
}

/** 1 問ぶんの配置を貪欲法で試す。pool は使用回数の少ない順に渡す */
function layoutOnce(
	pool: Cand[],
): { entries: Placed[]; crossings: number } | null {
	const seed = pool[
		Math.floor(Math.random() * Math.min(12, pool.length))
	] as Cand;
	const placed: Placed[] = [{ ...seed, row: 0, col: 0, dir: "A" }];
	let crossings = 0;
	for (const w of shuffle(pool)) {
		if (placed.length >= MAX_WORDS) break;
		if (placed.some((p) => p.cells === w.cells)) continue;
		let best: Placed | null = null;
		let bestX = 0;
		for (const cand of shuffle(candidates(placed, w))) {
			const x = evaluate([...placed, cand]);
			if (x === null) continue;
			// x は盤面全体の交差数。増分が大きい（＝コンパクト）配置を優先する
			if (x > bestX || best === null) {
				best = cand;
				bestX = x;
			}
		}
		if (best) {
			placed.push(best);
			crossings = bestX;
		}
	}
	return placed.length >= MIN_WORDS ? { entries: placed, crossings } : null;
}

function layoutPuzzle(pool: Cand[]): Placed[] | null {
	let best: { entries: Placed[]; crossings: number } | null = null;
	for (let i = 0; i < ATTEMPTS; i++) {
		const r = layoutOnce(pool);
		if (!r) continue;
		if (
			!best ||
			r.entries.length > best.entries.length ||
			(r.entries.length === best.entries.length && r.crossings > best.crossings)
		) {
			best = r;
		}
	}
	return best?.entries ?? null;
}

// ---------- CSV 出力 ----------

async function fill(level: string): Promise<number> {
	const file = new URL(`../src/data/${level}.csv`, import.meta.url);
	const header = "id,word,label,clue,row,col,dir\n";
	let text = existsSync(file) ? readFileSync(file, "utf8") : header;
	if (!text.endsWith("\n")) text += "\n";

	const existing = existsSync(file) ? parsePuzzles(text) : [];
	const uses = new Map<string, number>();
	for (const p of existing) {
		for (const e of p.entries)
			uses.set(e.reading, (uses.get(e.reading) ?? 0) + 1);
	}

	const pool: Cand[] = (await fillPool(level, COUNT * WORDS_PER_PUZZLE)).map(
		(w) => ({ ...w, cells: (toCells(w.word) as string[]).join("") }),
	);
	if (pool.length < MAX_WORDS) {
		console.error(`${level}: プールが少なすぎる (${pool.length})`);
		return 0;
	}

	let added = 0;
	let next = existing.length + 1;
	let misses = 0;
	while (added < COUNT && misses < 20) {
		// 使用回数の少ない単語を優先（同数内はランダム）
		const sorted = shuffle(pool).sort(
			(a, b) => (uses.get(a.word) ?? 0) - (uses.get(b.word) ?? 0),
		);
		const entries = layoutPuzzle(sorted.slice(0, CANDIDATES));
		if (!entries) {
			misses++;
			continue;
		}
		const r0 = Math.min(...entries.map((e) => e.row));
		const c0 = Math.min(...entries.map((e) => e.col));
		const id = `${level}-${String(next++).padStart(3, "0")}`;
		for (const e of entries.sort((a, b) => a.row - b.row || a.col - b.col)) {
			text += `${id},${e.word},${esc(e.label)},${esc(e.clue)},${e.row - r0},${e.col - c0},${e.dir}\n`;
			uses.set(e.word, (uses.get(e.word) ?? 0) + 1);
		}
		added++;
	}

	// 書き出す前に全問を再検証（失敗したらファイルは更新しない）
	parsePuzzles(text);
	writeFileSync(file, text);
	console.log(`${level}: 問題 +${added} → ${existing.length + added}`);
	return added;
}

if (import.meta.main) {
	const targets = Object.keys(LEVELS).filter(
		(g) => ONLY.length === 0 || ONLY.includes(g),
	);
	const results = await Promise.all(
		targets.map(async (g) => [g, await fill(g)] as const),
	);
	process.exit(results.every(([, n]) => n >= COUNT) ? 0 : 1);
}
