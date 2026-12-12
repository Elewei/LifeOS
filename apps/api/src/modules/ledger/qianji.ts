import { isRealDay } from "@lifeos/shared";

export interface QianjiEntry {
  externalId: string;
  kind: "expense" | "income";
  /** 元 */
  amount: number;
  category: string;
  memo: string | null;
  day: string;
}

export interface QianjiParse {
  entries: QianjiEntry[];
  skipped: number;
}

/** 解析钱迹导出的 CSV。转账、不计收支、缺金额或日期的行计入 skipped。 */
export function parseQianjiCsv(text: string): QianjiParse {
  const table = parseCsv(text.replace(/^\uFEFF/, ""));
  const headerRow = table[0];
  if (!headerRow || table.length < 2) return { entries: [], skipped: 0 };
  const header = headerRow.map((cell) => cell.trim());
  const col = (name: string) => header.indexOf(name);
  const idx = {
    id: col("ID"),
    time: col("时间"),
    category: col("分类"),
    sub: col("二级分类"),
    type: col("类型"),
    amount: col("金额"),
    memo: col("备注"),
    flag: col("账单标记"),
  };
  if (idx.time < 0 || idx.type < 0 || idx.amount < 0) {
    throw new Error("这不是钱迹导出的 CSV：需要有「时间」「类型」「金额」列");
  }

  const entries: QianjiEntry[] = [];
  let skipped = 0;
  for (const row of table.slice(1)) {
    const type = cell(row, idx.type);
    const flag = cell(row, idx.flag);
    if (type === "转账" || flag.includes("不计收支")) {
      skipped++;
      continue;
    }
    const kind = type === "收入" ? "income" : type === "支出" || type === "报销" ? "expense" : null;
    const day = parseDay(cell(row, idx.time));
    const amount = Number(cell(row, idx.amount).replace(/,/g, ""));
    const category = (cell(row, idx.sub) || cell(row, idx.category) || "其他").slice(0, 20);
    const memo = cell(row, idx.memo).slice(0, 200) || null;
    if (!kind || !day || !Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
      skipped++;
      continue;
    }
    const given = cell(row, idx.id);
    const externalId = (given || `local:${day}|${kind}|${amount}|${category}|${memo ?? ""}`).slice(0, 80);
    entries.push({ externalId, kind, amount, category, memo, day });
  }
  return { entries, skipped };
}

export function toQianjiCsv(rows: { externalId?: string | null; kind: string; cents: number; category: string; memo?: string | null; spentOn: string }[]): string {
  const header = ["ID", "时间", "分类", "二级分类", "类型", "金额", "备注", "账单标记"];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.externalId ?? "",
        row.spentOn,
        row.category,
        "",
        row.kind === "income" ? "收入" : "支出",
        (row.cents / 100).toFixed(2),
        row.memo ?? "",
        "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\n")}\n`;
}

function cell(row: string[], index: number): string {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

function parseDay(raw: string): string | null {
  const matched = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const year = matched?.[1];
  const month = matched?.[2];
  const date = matched?.[3];
  if (!year || !month || !date) return null;
  const day = `${year}-${month.padStart(2, "0")}-${date.padStart(2, "0")}`;
  return isRealDay(day) ? day : null;
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((c) => c.trim()));
}
