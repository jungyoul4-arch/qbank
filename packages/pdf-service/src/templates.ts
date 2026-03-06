import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const css = readFileSync(resolve(__dirname, "styles/pdf.css"), "utf-8");
const worksheetTpl = readFileSync(resolve(__dirname, "templates/worksheet.html"), "utf-8");
const solutionTpl = readFileSync(resolve(__dirname, "templates/solution.html"), "utf-8");
const answerKeyTpl = readFileSync(resolve(__dirname, "templates/answer-key.html"), "utf-8");

const typeLabels: Record<string, string> = {
  test1: "Test 1",
  test2: "Test 2",
  homework: "과제물",
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type PdfItem = {
  question_id: number;
  sort_order: number;
  points: number;
  custom_note_above: string | null;
  custom_note_below: string | null;
  content_text: string | null;
  content_image_key: string | null;
  answer: string | null;
  solution_text: string | null;
  solution_image_key: string | null;
  question_type: string;
  unit_name: string;
};

export type PdfInput = {
  title: string;
  worksheet_type: string;
  subject: string;
  sub_subject: string | null;
  grade: number | null;
  teacher_name: string;
  items: PdfItem[];
  image_base_url?: string;
  format?: "A4" | "B4";
};

function replaceCommon(tpl: string, input: PdfInput): string {
  const date = new Date().toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return tpl
    .replace("{{CSS}}", css)
    .replace(/\{\{TITLE\}\}/g, escapeHtml(input.title))
    .replace(/\{\{WORKSHEET_TYPE\}\}/g, typeLabels[input.worksheet_type] ?? input.worksheet_type)
    .replace(/\{\{SUBJECT\}\}/g, escapeHtml(input.subject))
    .replace(/\{\{SUB_SUBJECT\}\}/g, input.sub_subject ? ` · ${escapeHtml(input.sub_subject)}` : "")
    .replace(/\{\{TEACHER_NAME\}\}/g, escapeHtml(input.teacher_name))
    .replace(/\{\{DATE\}\}/g, date)
    .replace(/\{\{GRADE\}\}/g, input.grade ? ` | ${input.grade}학년` : "");
}

function imageTag(key: string | null, baseUrl: string): string {
  if (!key) return "";
  return `<img src="${baseUrl}/${key}" style="max-width:100%;height:auto;" />`;
}

export function buildWorksheetHtml(input: PdfInput): string {
  const baseUrl = input.image_base_url ?? "";

  let itemsHtml = "";
  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i];
    const num = i + 1;

    // Custom note above
    if (item.custom_note_above) {
      itemsHtml += `<div class="custom-note">${escapeHtml(item.custom_note_above)}</div>\n`;
    }

    itemsHtml += `<div class="question-block">\n`;
    itemsHtml += `  <div class="question-number">${num}번`;
    if (item.points > 0) {
      itemsHtml += `<span class="question-points">[${item.points}점]</span>`;
    }
    itemsHtml += `</div>\n`;

    // Content
    itemsHtml += `  <div class="question-content">\n`;
    if (item.content_text) {
      itemsHtml += `    <p>${escapeHtml(item.content_text)}</p>\n`;
    }
    if (item.content_image_key) {
      itemsHtml += `    ${imageTag(item.content_image_key, baseUrl)}\n`;
    }
    itemsHtml += `  </div>\n`;
    itemsHtml += `</div>\n`;

    // Custom note below
    if (item.custom_note_below) {
      itemsHtml += `<div class="custom-note custom-note-below">${escapeHtml(item.custom_note_below)}</div>\n`;
    }
  }

  return replaceCommon(worksheetTpl, input).replace("{{ITEMS}}", itemsHtml);
}

export function buildSolutionHtml(input: PdfInput): string {
  const baseUrl = input.image_base_url ?? "";

  let solutionsHtml = "";
  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i];
    const num = i + 1;

    solutionsHtml += `<div class="solution-block">\n`;
    solutionsHtml += `  <div class="question-number">${num}번</div>\n`;

    // Answer
    if (item.answer) {
      solutionsHtml += `  <div class="solution-answer">정답: ${escapeHtml(item.answer)}</div>\n`;
    }

    // Solution
    if (item.solution_text) {
      solutionsHtml += `  <div class="solution-text"><p>${escapeHtml(item.solution_text)}</p></div>\n`;
    }
    if (item.solution_image_key) {
      solutionsHtml += `  <div class="solution-text">${imageTag(item.solution_image_key, baseUrl)}</div>\n`;
    }
    if (!item.solution_text && !item.solution_image_key) {
      solutionsHtml += `  <div class="no-solution">해설이 등록되지 않았습니다</div>\n`;
    }

    solutionsHtml += `</div>\n`;
  }

  return replaceCommon(solutionTpl, input).replace("{{SOLUTIONS}}", solutionsHtml);
}

export function buildAnswerKeyHtml(input: PdfInput): string {
  let answersHtml = "";
  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i];
    const num = i + 1;
    const ans = item.answer ? escapeHtml(item.answer) : "-";

    answersHtml += `<div class="answer-cell">
      <span class="num">${num}.</span>
      <span class="ans">${ans}</span>
    </div>\n`;
  }

  return replaceCommon(answerKeyTpl, input).replace("{{ANSWERS}}", answersHtml);
}
