import type { SupportedLanguage } from "@/lib/samples";
import type { PracticeAnswerType } from "@/server/validation/schemas";

export type GradeReason =
  | "EXACT_MATCH"
  | "SEMANTIC_MATCH"
  | "UNFINISHED_FORM"
  | "WRONG_VALUE"
  | "ROUNDED_DECIMAL"
  | "EMPTY_INPUT"
  | "INPUT_TOO_LONG"
  | "DIVISION_BY_ZERO"
  | "INVALID_SYNTAX"
  | "UNPARSEABLE_NATURAL_LANGUAGE";

export interface GradeResult {
  correct: boolean;
  tier: "deterministic" | "gemini_fallback";
  reason: GradeReason;
  normalised?: string;
  feedback?: string;
}

const MAX_ANSWER_LENGTH = 96;
const HOSTILE_CHARS_RE = /[;{}[\]'"`$\\<>_@#]/;
const ALLOWED_MATH_WORDS = new Set(["sqrt", "sin", "cos", "tan", "pi"]);

// Exact Rational using BigInt
export interface Rational {
  num: bigint;
  den: bigint;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function makeRational(num: bigint, den: bigint): Rational {
  if (den === 0n) {
    throw new Error("DIVISION_BY_ZERO");
  }
  const sign = den < 0n ? -1n : 1n;
  const n = num * sign;
  const d = den * sign;
  const g = gcdBigInt(n, d);
  return { num: n / g, den: d / g };
}

function addRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

function subRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

function mulRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.num, a.den * b.den);
}

function divRat(a: Rational, b: Rational): Rational {
  if (b.num === 0n) throw new Error("DIVISION_BY_ZERO");
  return makeRational(a.num * b.den, a.den * b.num);
}

function powRat(base: Rational, exp: number): Rational {
  if (!Number.isInteger(exp) || Math.abs(exp) > 24) {
    throw new Error("INVALID_SYNTAX");
  }
  if (exp === 0) return { num: 1n, den: 1n };
  if (exp < 0) {
    return powRat(divRat({ num: 1n, den: 1n }, base), -exp);
  }
  let res: Rational = { num: 1n, den: 1n };
  for (let i = 0; i < exp; i++) {
    res = mulRat(res, base);
  }
  return res;
}

export function formatRational(r: Rational): string {
  return r.den === 1n ? r.num.toString() : `${r.num.toString()}/${r.den.toString()}`;
}

export function normalizeDigitsAndOperators(raw: string): string {
  let out = "";
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    // Devanagari digits ० (0x0966) .. ९ (0x096F)
    if (code >= 0x0966 && code <= 0x096f) {
      out += String(code - 0x0966);
    } else {
      out += ch;
    }
  }
  return out
    .replace(/[−–—]/g, "-")
    .replace(/[×⋅]/g, "*")
    .replace(/[÷⁄]/g, "/")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/√\s*([0-9a-zA-Z]+)/g, "sqrt($1)")
    .trim();
}

function containsNaturalLanguageWords(normalized: string): boolean {
  // Devanagari letters (excluding digits already converted)
  if (/[\u0900-\u0965\u0970-\u097F]/.test(normalized)) {
    return true;
  }
  // Multi-letter ASCII words not in math function whitelist
  const words = normalized.match(/[a-zA-Z]{2,}/g) ?? [];
  for (const w of words) {
    if (!ALLOWED_MATH_WORDS.has(w.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function isTerminatingDenominator(den: bigint): boolean {
  let d = den < 0n ? -den : den;
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  return d === 1n;
}

// Preprocess mixed numbers like "1 1/10" -> "(1 + 1/10)", ratios "3:4" -> "3/4", percentages "75%" -> "(75/100)"
function preprocessRationalString(expr: string): string {
  let s = expr.replace(/^[a-zA-Z]\s*=\s*/, "").trim();
  // Mixed number: optional leading sign, whole digits, space(s), numerator/denominator
  s = s.replace(
    /(^|[+(,-]\s*)([+-]?)(\d+)\s+(\d+)\s*\/\s*(\d+)/g,
    (_m, prefix: string, sign: string, whole: string, num: string, den: string) => {
      const op = sign === "-" ? "-" : "";
      return `${prefix}${op}(${whole} + ${num}/${den})`;
    },
  );
  // Ratio a:b -> (a)/(b)
  if (/^\s*\d+\s*:\s*\d+\s*$/.test(s)) {
    s = s.replace(":", "/");
  }
  // Percentage n% -> (n/100)
  s = s.replace(/(\d+(?:\.\d+)?)\s*%/g, "($1/100)");
  return s;
}

export function evaluateExactRational(rawExpr: string): Rational {
  const s = preprocessRationalString(rawExpr);
  if (!/^[0-9+\-*/^().\s]+$/.test(s)) {
    throw new Error("INVALID_SYNTAX");
  }

  type Tok =
    | { kind: "num"; val: Rational }
    | { kind: "op"; val: "+" | "-" | "*" | "/" | "^" }
    | { kind: "paren"; val: "(" | ")" };

  const tokens: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dots = 0;
      while (i < s.length && /[0-9.]/.test(s[i]!)) {
        if (s[i] === ".") dots += 1;
        numStr += s[i]!;
        i += 1;
      }
      if (dots > 1 || numStr === ".") throw new Error("INVALID_SYNTAX");
      if (dots === 1) {
        const [intPart = "0", fracPart = ""] = numStr.split(".");
        const scale = 10n ** BigInt(fracPart.length);
        const combined = BigInt((intPart || "0") + fracPart);
        tokens.push({ kind: "num", val: makeRational(combined, scale) });
      } else {
        tokens.push({ kind: "num", val: { num: BigInt(numStr), den: 1n } });
      }
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ kind: "op", val: ch });
      i += 1;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push({ kind: "paren", val: ch });
      i += 1;
      continue;
    }
    throw new Error("INVALID_SYNTAX");
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): Rational => {
    let left = parseTerm();
    while (peek()?.kind === "op" && (peek()!.val === "+" || peek()!.val === "-")) {
      const op = consume()!.val;
      const right = parseTerm();
      left = op === "+" ? addRat(left, right) : subRat(left, right);
    }
    return left;
  };

  const parseTerm = (): Rational => {
    let left = parsePower();
    while (peek()?.kind === "op" && (peek()!.val === "*" || peek()!.val === "/")) {
      const op = consume()!.val;
      const right = parsePower();
      left = op === "*" ? mulRat(left, right) : divRat(left, right);
    }
    return left;
  };

  const parsePower = (): Rational => {
    const base = parseUnary();
    if (peek()?.kind === "op" && peek()!.val === "^") {
      consume();
      const exp = parseUnary();
      if (exp.den !== 1n) throw new Error("INVALID_SYNTAX");
      return powRat(base, Number(exp.num));
    }
    return base;
  };

  const parseUnary = (): Rational => {
    const t = peek();
    if (t?.kind === "op" && (t.val === "+" || t.val === "-")) {
      consume();
      const inner = parseUnary();
      return t.val === "-" ? { num: -inner.num, den: inner.den } : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): Rational => {
    const t = consume();
    if (!t) throw new Error("INVALID_SYNTAX");
    if (t.kind === "num") return t.val;
    if (t.kind === "paren" && t.val === "(") {
      const val = parseExpr();
      const close = consume();
      if (!close || close.kind !== "paren" || close.val !== ")") {
        throw new Error("INVALID_SYNTAX");
      }
      return val;
    }
    throw new Error("INVALID_SYNTAX");
  };

  const result = parseExpr();
  if (pos !== tokens.length) throw new Error("INVALID_SYNTAX");
  return result;
}

// Multivariate Polynomial over Rationals: key = sorted "a^2*x^1", "" for constant
type Poly = Map<string, Rational>;

function cleanPoly(p: Poly): Poly {
  const out: Poly = new Map();
  for (const [k, v] of p.entries()) {
    if (v.num !== 0n) {
      out.set(k, v);
    }
  }
  return out;
}

function addPoly(a: Poly, b: Poly, sign: 1 | -1 = 1): Poly {
  const out: Poly = new Map(a);
  for (const [k, v] of b.entries()) {
    const scaled = sign === 1 ? v : { num: -v.num, den: v.den };
    const prev = out.get(k) ?? { num: 0n, den: 1n };
    out.set(k, addRat(prev, scaled));
  }
  return cleanPoly(out);
}

function mergeMonomialKeys(k1: string, k2: string): string {
  const powers = new Map<string, number>();
  for (const part of [k1, k2]) {
    if (!part) continue;
    for (const seg of part.split("*")) {
      const [v = "", pStr = "1"] = seg.split("^");
      powers.set(v, (powers.get(v) ?? 0) + Number(pStr));
    }
  }
  return [...powers.entries()]
    .filter(([, exp]) => exp !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([v, exp]) => `${v}^${exp}`)
    .join("*");
}

function mulPoly(a: Poly, b: Poly): Poly {
  const out: Poly = new Map();
  for (const [k1, v1] of a.entries()) {
    for (const [k2, v2] of b.entries()) {
      const key = mergeMonomialKeys(k1, k2);
      const prod = mulRat(v1, v2);
      const prev = out.get(key) ?? { num: 0n, den: 1n };
      out.set(key, addRat(prev, prod));
    }
  }
  return cleanPoly(out);
}

function powPoly(base: Poly, exp: number): Poly {
  if (!Number.isInteger(exp) || exp < 0 || exp > 12) {
    throw new Error("INVALID_SYNTAX");
  }
  let res: Poly = new Map([["", { num: 1n, den: 1n }]]);
  for (let i = 0; i < exp; i++) {
    res = mulPoly(res, base);
  }
  return res;
}

function evaluatePolynomial(rawExpr: string): Poly {
  const stripped = rawExpr.replace(/^[a-zA-Z]\s*=\s*/, "").trim();
  if (!/^[0-9a-zA-Z+\-*/^().\s]+$/.test(stripped)) {
    throw new Error("INVALID_SYNTAX");
  }

  type PTok =
    | { kind: "num"; val: Rational }
    | { kind: "var"; name: string }
    | { kind: "op"; val: "+" | "-" | "*" | "/" | "^" }
    | { kind: "paren"; val: "(" | ")" };

  const rawTokens: PTok[] = [];
  let i = 0;
  while (i < stripped.length) {
    const ch = stripped[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dots = 0;
      while (i < stripped.length && /[0-9.]/.test(stripped[i]!)) {
        if (stripped[i] === ".") dots += 1;
        numStr += stripped[i]!;
        i += 1;
      }
      if (dots > 1 || numStr === ".") throw new Error("INVALID_SYNTAX");
      if (dots === 1) {
        const [intPart = "0", fracPart = ""] = numStr.split(".");
        const scale = 10n ** BigInt(fracPart.length);
        rawTokens.push({
          kind: "num",
          val: makeRational(BigInt((intPart || "0") + fracPart), scale),
        });
      } else {
        rawTokens.push({ kind: "num", val: { num: BigInt(numStr), den: 1n } });
      }
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      // Each single letter is an algebraic variable (e.g., 2ab -> 2 * a * b)
      rawTokens.push({ kind: "var", name: ch.toLowerCase() });
      i += 1;
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      rawTokens.push({ kind: "op", val: ch });
      i += 1;
      continue;
    }
    if (ch === "(" || ch === ")") {
      rawTokens.push({ kind: "paren", val: ch });
      i += 1;
      continue;
    }
    throw new Error("INVALID_SYNTAX");
  }

  // Insert implicit multiplication: e.g. 6x, 2ab, (x+3)(x+3), 2(x+1)
  const tokens: PTok[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const cur = rawTokens[idx]!;
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevEndsAtom =
        prev.kind === "num" ||
        prev.kind === "var" ||
        (prev.kind === "paren" && prev.val === ")");
      const curStartsAtom =
        cur.kind === "var" || (cur.kind === "paren" && cur.val === "(");
      if (prevEndsAtom && curStartsAtom) {
        tokens.push({ kind: "op", val: "*" });
      }
    }
    tokens.push(cur);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const consumeOp = (allowed: ReadonlyArray<"+" | "-" | "*" | "/" | "^">) => {
    const t = tokens[pos];
    if (t && t.kind === "op" && allowed.includes(t.val)) {
      pos += 1;
      return t.val;
    }
    return null;
  };

  const parseExpr = (): Poly => {
    let left = parseTerm();
    let op: "+" | "-" | "*" | "/" | "^" | null;
    while ((op = consumeOp(["+", "-"])) !== null) {
      const right = parseTerm();
      left = addPoly(left, right, op === "+" ? 1 : -1);
    }
    return left;
  };

  const parseTerm = (): Poly => {
    let left = parsePower();
    let op: "+" | "-" | "*" | "/" | "^" | null;
    while ((op = consumeOp(["*", "/"])) !== null) {
      const right = parsePower();
      if (op === "*") {
        left = mulPoly(left, right);
      } else {
        // Division only by nonzero constant polynomial
        if (right.size === 0) throw new Error("DIVISION_BY_ZERO");
        if (right.size !== 1 || !right.has("")) throw new Error("INVALID_SYNTAX");
        const divisor = right.get("")!;
        const inv: Poly = new Map([["", divRat({ num: 1n, den: 1n }, divisor)]]);
        left = mulPoly(left, inv);
      }
    }
    return left;
  };

  const parsePower = (): Poly => {
    const base = parseUnary();
    if (consumeOp(["^"]) !== null) {
      const expPoly = parseUnary();
      if (expPoly.size === 0) return new Map([["", { num: 1n, den: 1n }]]);
      if (expPoly.size !== 1 || !expPoly.has("")) throw new Error("INVALID_SYNTAX");
      const expRat = expPoly.get("")!;
      if (expRat.den !== 1n) throw new Error("INVALID_SYNTAX");
      return powPoly(base, Number(expRat.num));
    }
    return base;
  };

  const parseUnary = (): Poly => {
    const t = peek();
    if (t?.kind === "op" && (t.val === "+" || t.val === "-")) {
      consume();
      const inner = parseUnary();
      return t.val === "-" ? addPoly(new Map(), inner, -1) : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): Poly => {
    const t = consume();
    if (!t) throw new Error("INVALID_SYNTAX");
    if (t.kind === "num") {
      return cleanPoly(new Map([["", t.val]]));
    }
    if (t.kind === "var") {
      return new Map([[`${t.name}^1`, { num: 1n, den: 1n }]]);
    }
    if (t.kind === "paren" && t.val === "(") {
      const val = parseExpr();
      const close = consume();
      if (!close || close.kind !== "paren" || close.val !== ")") {
        throw new Error("INVALID_SYNTAX");
      }
      return val;
    }
    throw new Error("INVALID_SYNTAX");
  };

  const res = parseExpr();
  if (pos !== tokens.length) throw new Error("INVALID_SYNTAX");
  return res;
}

function serializePoly(p: Poly): string {
  if (p.size === 0) return "0";
  return [...p.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${formatRational(v)}*${k || "1"}`)
    .join(" + ");
}

// Safe real-valued surd/trig expression evaluator (supports sqrt, pi, +, -, *, /, ^)
function evaluateRealExpression(rawExpr: string): number {
  const s = rawExpr.replace(/^[a-zA-Z]\s*=\s*/, "").trim();
  type RTok =
    | { kind: "num"; val: number }
    | { kind: "fn"; name: "sqrt" }
    | { kind: "op"; val: "+" | "-" | "*" | "/" | "^" }
    | { kind: "paren"; val: "(" | ")" };

  const rawTokens: RTok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < s.length && /[0-9.]/.test(s[i]!)) {
        numStr += s[i]!;
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error("INVALID_SYNTAX");
      rawTokens.push({ kind: "num", val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let word = "";
      while (i < s.length && /[a-zA-Z]/.test(s[i]!)) {
        word += s[i]!;
        i += 1;
      }
      const lower = word.toLowerCase();
      if (lower === "sqrt") {
        rawTokens.push({ kind: "fn", name: "sqrt" });
      } else if (lower === "pi") {
        rawTokens.push({ kind: "num", val: Math.PI });
      } else {
        throw new Error("INVALID_SYNTAX");
      }
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      rawTokens.push({ kind: "op", val: ch });
      i += 1;
      continue;
    }
    if (ch === "(" || ch === ")") {
      rawTokens.push({ kind: "paren", val: ch });
      i += 1;
      continue;
    }
    throw new Error("INVALID_SYNTAX");
  }

  // Implicit multiplication: 2sqrt(3) -> 2 * sqrt(3)
  const tokens: RTok[] = [];
  for (const cur of rawTokens) {
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevAtom = prev.kind === "num" || (prev.kind === "paren" && prev.val === ")");
      const curAtom = cur.kind === "fn" || (cur.kind === "paren" && cur.val === "(");
      if (prevAtom && curAtom) {
        tokens.push({ kind: "op", val: "*" });
      }
    }
    tokens.push(cur);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const consumeRealOp = (allowed: ReadonlyArray<"+" | "-" | "*" | "/" | "^">) => {
    const t = tokens[pos];
    if (t && t.kind === "op" && allowed.includes(t.val)) {
      pos += 1;
      return t.val;
    }
    return null;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    let op: "+" | "-" | "*" | "/" | "^" | null;
    while ((op = consumeRealOp(["+", "-"])) !== null) {
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    let op: "+" | "-" | "*" | "/" | "^" | null;
    while ((op = consumeRealOp(["*", "/"])) !== null) {
      const right = parsePower();
      if (op === "/") {
        if (Math.abs(right) < 1e-15) throw new Error("DIVISION_BY_ZERO");
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (consumeRealOp(["^"]) !== null) {
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    const t = peek();
    if (t?.kind === "op" && (t.val === "+" || t.val === "-")) {
      consume();
      const inner = parseUnary();
      return t.val === "-" ? -inner : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const t = consume();
    if (!t) throw new Error("INVALID_SYNTAX");
    if (t.kind === "num") return t.val;
    if (t.kind === "fn" && t.name === "sqrt") {
      const val = parsePrimary();
      if (val < 0) throw new Error("INVALID_SYNTAX");
      return Math.sqrt(val);
    }
    if (t.kind === "paren" && t.val === "(") {
      const val = parseExpr();
      const close = consume();
      if (!close || close.kind !== "paren" || close.val !== ")") {
        throw new Error("INVALID_SYNTAX");
      }
      return val;
    }
    throw new Error("INVALID_SYNTAX");
  };

  const result = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(result)) {
    throw new Error("INVALID_SYNTAX");
  }
  return result;
}

export function gradeMathAnswer(
  studentInput: string,
  canonicalAnswer: string,
  answerType: PracticeAnswerType = "rational",
): GradeResult {
  const trimmed = studentInput.trim();
  if (!trimmed) {
    return { correct: false, tier: "deterministic", reason: "EMPTY_INPUT" };
  }
  if (trimmed.length > MAX_ANSWER_LENGTH) {
    return { correct: false, tier: "deterministic", reason: "INPUT_TOO_LONG" };
  }
  if (HOSTILE_CHARS_RE.test(trimmed)) {
    return { correct: false, tier: "deterministic", reason: "INVALID_SYNTAX" };
  }

  const normStudent = normalizeDigitsAndOperators(trimmed);
  const normExpected = normalizeDigitsAndOperators(canonicalAnswer);

  if (containsNaturalLanguageWords(normStudent)) {
    return {
      correct: false,
      tier: "deterministic",
      reason: "UNPARSEABLE_NATURAL_LANGUAGE",
    };
  }

  try {
    if (answerType === "roots") {
      const parseRootSet = (str: string): string[] => {
        const parts = str
          .split(",")
          .map((p) => p.replace(/^[a-zA-Z]\s*=\s*/, "").trim())
          .filter(Boolean);
        if (parts.length === 0) throw new Error("INVALID_SYNTAX");
        const vals = parts.map((p) => {
          try {
            return formatRational(evaluateExactRational(p));
          } catch (e) {
            if (e instanceof Error && e.message === "DIVISION_BY_ZERO") throw e;
            return evaluateRealExpression(p).toFixed(9);
          }
        });
        return [...new Set(vals)].sort();
      };

      const studentSet = parseRootSet(normStudent);
      const expectedSet = parseRootSet(normExpected);
      const match =
        studentSet.length === expectedSet.length &&
        studentSet.every((v, idx) => v === expectedSet[idx]);

      return {
        correct: match,
        tier: "deterministic",
        reason: match ? "EXACT_MATCH" : "WRONG_VALUE",
        normalised: studentSet.join(", "),
      };
    }

    if (answerType === "algebraic") {
      const studentPoly = serializePoly(evaluatePolynomial(normStudent));
      const expectedPoly = serializePoly(evaluatePolynomial(normExpected));
      const match = studentPoly === expectedPoly;
      return {
        correct: match,
        tier: "deterministic",
        reason: match ? "EXACT_MATCH" : "WRONG_VALUE",
        normalised: normStudent,
      };
    }

    if (answerType === "trig_exact") {
      const sv = evaluateRealExpression(normStudent);
      const ev = evaluateRealExpression(normExpected);
      const match = Math.abs(sv - ev) < 1e-9;
      return {
        correct: match,
        tier: "deterministic",
        reason: match ? "EXACT_MATCH" : "WRONG_VALUE",
        normalised: normStudent,
      };
    }

    // Default: "rational" (with fallback to surd/algebraic if canonical uses sqrt or variables)
    if (/sqrt/.test(normExpected) || /sqrt/.test(normStudent)) {
      const sv = evaluateRealExpression(normStudent);
      const ev = evaluateRealExpression(normExpected);
      const match = Math.abs(sv - ev) < 1e-9;
      return {
        correct: match,
        tier: "deterministic",
        reason: match ? "EXACT_MATCH" : "WRONG_VALUE",
      };
    }

    const sr = evaluateExactRational(normStudent);
    const er = evaluateExactRational(normExpected);
    const exactMatch = sr.num === er.num && sr.den === er.den;

    if (exactMatch) {
      return {
        correct: true,
        tier: "deterministic",
        reason: "EXACT_MATCH",
        normalised: formatRational(sr),
      };
    }

    // Check rounded decimal approximation against non-terminating rational
    if (normStudent.includes(".") && !isTerminatingDenominator(er.den)) {
      const approxDiff = Math.abs(Number(sr.num) / Number(sr.den) - Number(er.num) / Number(er.den));
      if (approxDiff < 0.015) {
        return {
          correct: false,
          tier: "deterministic",
          reason: "ROUNDED_DECIMAL",
          feedback: "Write the exact fraction instead of a rounded decimal!",
        };
      }
    }

    return {
      correct: false,
      tier: "deterministic",
      reason: "WRONG_VALUE",
      normalised: formatRational(sr),
    };
  } catch (err) {
    if (err instanceof Error && err.message === "DIVISION_BY_ZERO") {
      return { correct: false, tier: "deterministic", reason: "DIVISION_BY_ZERO" };
    }
    return { correct: false, tier: "deterministic", reason: "INVALID_SYNTAX" };
  }
}

// Offline deterministic word-number translator used when GEMINI_API_KEY is absent
const MULTILINGUAL_NUMBER_WORDS: Record<string, string> = {
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  half: "1/2",
  third: "1/3",
  thirds: "/3",
  fourth: "1/4",
  fourths: "/4",
  fifth: "1/5",
  fifths: "/5",
  sixth: "1/6",
  sixths: "/6",
  twelfth: "1/12",
  twelfths: "/12",
  // Hindi & Marathi common number words
  एक: "1",
  दो: "2",
  दोन: "2",
  तीन: "3",
  चार: "4",
  पाँच: "5",
  पाच: "5",
  छह: "6",
  सहा: "6",
  सात: "7",
  आठ: "8",
  नौ: "9",
  नऊ: "9",
  दस: "10",
  दहा: "10",
  ग्यारह: "11",
  अकरा: "11",
  बारह: "12",
  बारा: "12",
};

export function offlineWordEquivalenceHeuristic(
  studentAnswer: string,
  canonicalAnswer: string,
  answerType: PracticeAnswerType,
): { equivalent: boolean; explanation: string } {
  let text = normalizeDigitsAndOperators(studentAnswer.toLowerCase());
  text = text
    .replace(/\b(x|y)\s+(is|equals|are)\b/g, "")
    .replace(/\b(and|or)\b/g, ",")
    .replace(/(आणि|और|व)/g, ",")
    .replace(/(बटा|छेद|over|by)/g, "/");

  for (const [word, replacement] of Object.entries(MULTILINGUAL_NUMBER_WORDS)) {
    text = text.replace(new RegExp(word, "gi"), replacement);
  }
  text = text.replace(/\s+\/\s*/g, "/").trim();

  const recheck = gradeMathAnswer(text, canonicalAnswer, answerType);
  return {
    equivalent: recheck.correct,
    explanation: recheck.correct
      ? "Matched natural-language mathematical expression."
      : "Does not match expected canonical value.",
  };
}

export type SemanticEquivalenceChecker = (params: {
  problem: string;
  studentAnswer: string;
  canonicalAnswer: string;
  answerType: PracticeAnswerType;
  language: SupportedLanguage;
}) => Promise<{ equivalent: boolean; explanation: string }>;

export async function gradeAnswerWithHybridFallback(params: {
  problem: string;
  studentAnswer: string;
  canonicalAnswer: string;
  answerType: PracticeAnswerType;
  language: SupportedLanguage;
  semanticChecker: SemanticEquivalenceChecker;
}): Promise<GradeResult> {
  const tier1 = gradeMathAnswer(
    params.studentAnswer,
    params.canonicalAnswer,
    params.answerType,
  );

  if (tier1.reason !== "UNPARSEABLE_NATURAL_LANGUAGE") {
    return tier1;
  }

  const semantic = await params.semanticChecker({
    problem: params.problem,
    studentAnswer: params.studentAnswer,
    canonicalAnswer: params.canonicalAnswer,
    answerType: params.answerType,
    language: params.language,
  });

  return {
    correct: semantic.equivalent,
    tier: "gemini_fallback",
    reason: semantic.equivalent ? "SEMANTIC_MATCH" : "WRONG_VALUE",
    feedback: semantic.explanation,
  };
}
