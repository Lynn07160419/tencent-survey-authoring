#!/usr/bin/env node
// 把结构化问卷规格转换成腾讯问卷「批量编辑」面板要粘贴的文本。
// 用法: node make_bulk_text.mjs spec.json
// 输出: JSON，每题一个 bulkText；没有选项的题型 bulkText 为 null。

import fs from "node:fs";

const CHOICE_TYPES = new Set(["single", "multiple", "dropdown", "image_single", "image_multiple"]);
const FREE_TYPES = new Set(["text", "textarea", "nps", "scale", "date"]);

const input = process.argv[2];
if (!input) {
  process.stderr.write("Usage: node make_bulk_text.mjs <spec.json>\n");
  process.exit(2);
}

let spec;
try {
  spec = JSON.parse(fs.readFileSync(input, "utf8"));
} catch (error) {
  process.stderr.write(`Cannot read spec: ${error.message}\n`);
  process.exit(2);
}

const errors = [];
const title = String(spec.title ?? "").trim();
if (!title) errors.push("title is empty");
if (!Array.isArray(spec.questions) || spec.questions.length === 0) {
  errors.push("questions must be a non-empty array");
}

const questions = (spec.questions ?? []).map((q, index) => {
  const type = String(q?.type ?? "single").trim();
  const qTitle = String(q?.title ?? "").trim();
  const rawOptions = Array.isArray(q?.options) ? q.options : [];
  const options = rawOptions.map((o) => String(o ?? "").trim());
  const label = `Q${index + 1}`;

  if (!qTitle) errors.push(`${label}: title is empty`);
  if (!CHOICE_TYPES.has(type) && !FREE_TYPES.has(type)) {
    errors.push(`${label}: unknown type "${type}"`);
  }
  if (CHOICE_TYPES.has(type)) {
    if (options.length < 2) errors.push(`${label}: choice questions need at least 2 options`);
    options.forEach((option, i) => {
      if (!option) errors.push(`${label}: option ${i + 1} is empty`);
      if (/[\r\n]/.test(String(rawOptions[i] ?? ""))) {
        errors.push(`${label}: option ${i + 1} contains a newline (one option per line)`);
      }
    });
    const seen = new Set();
    options.forEach((option, i) => {
      if (seen.has(option)) errors.push(`${label}: duplicate option "${option}" at position ${i + 1}`);
      seen.add(option);
    });
  } else if (options.length > 0) {
    errors.push(`${label}: type "${type}" does not take options`);
  }

  return {
    index: index + 1,
    type,
    title: qTitle,
    required: q?.required !== false,
    bulkText: CHOICE_TYPES.has(type) ? options.join("\n") : null,
    optionCount: options.length,
  };
});

if (errors.length) {
  process.stdout.write(`${JSON.stringify({ ok: false, errors }, null, 2)}\n`);
  process.exit(1);
}

process.stdout.write(
  `${JSON.stringify(
    {
      ok: true,
      title,
      intro: String(spec.intro ?? "").trim(),
      questions,
      usage: "对每个有 bulkText 的题，打开该题的「批量编辑」→ 清空 → 一次性粘贴 bulkText（\\n 表示换行）",
    },
    null,
    2,
  )}\n`,
);
