const MARKDOWN_PATH = "./content/notes.md";
const RECIPE_IMAGE_LINKS = [
  "./assets/recipe-by-weight.png",
  "./assets/snack-combos.png",
  "./assets/gi-gl-reference.png",
];

const state = {
  lessons: [],
  filteredLessons: [],
  activeLessonId: null,
  query: "",
};

const els = {
  searchInput: document.getElementById("searchInput"),
  lessonList: document.getElementById("lessonList"),
  resultCount: document.getElementById("resultCount"),
  lessonDetail: document.getElementById("lessonDetail"),
};

init().catch((error) => {
  console.error(error);
  els.resultCount.textContent = "加载失败";
  els.lessonDetail.innerHTML = `
    <div class="placeholder">
      <h2>加载失败</h2>
      <p>${escapeHtml(error.message || "读取课程文件失败。")}</p>
      <p>建议用本地 HTTP 服务打开，而不是直接双击 HTML 文件。</p>
      <p>目标路径：<code>${escapeHtml(MARKDOWN_PATH)}</code></p>
    </div>
  `;
});

async function init() {
  if (window.location.protocol === "file:") {
    throw new Error("检测到 file:// 打开。请改用本地服务器访问（例如 npx serve -l 5173 .）。");
  }

  registerServiceWorker();

  const markdownText = await fetchText(MARKDOWN_PATH);
  const lessons = parseLessons(markdownText);
  state.lessons = lessons;
  state.filteredLessons = lessons;
  state.activeLessonId = lessons[0]?.id ?? null;

  bindEvents();
  renderLessonList();
  renderActiveLesson();
}

async function fetchText(path) {
  const response = await fetch(encodeURI(path));
  if (!response.ok) {
    throw new Error(`Failed to fetch markdown: ${response.status}`);
  }
  return response.text();
}

function bindEvents() {
  els.searchInput.addEventListener("input", () => {
    state.query = els.searchInput.value.trim();
    applyFilter();
    renderLessonList();

    if (!state.filteredLessons.some((lesson) => lesson.id === state.activeLessonId)) {
      state.activeLessonId = state.filteredLessons[0]?.id ?? null;
    }
    renderActiveLesson();
  });
}

function applyFilter() {
  const q = state.query.toLowerCase();
  if (!q) {
    state.filteredLessons = state.lessons;
    return;
  }

  state.filteredLessons = state.lessons.filter((lesson) => {
    return lesson.searchableText.includes(q);
  });
}

function renderLessonList() {
  const lessons = state.filteredLessons;
  els.resultCount.textContent = `共 ${lessons.length} / ${state.lessons.length} 节`;

  if (lessons.length === 0) {
    els.lessonList.innerHTML = `<li class="lesson-item"><button type="button" disabled>没有匹配项</button></li>`;
    return;
  }

  els.lessonList.innerHTML = lessons
    .map((lesson) => {
      const activeClass = lesson.id === state.activeLessonId ? "lesson-item active" : "lesson-item";
      return `
        <li class="${activeClass}">
          <button type="button" data-lesson-id="${lesson.id}">
            ${highlightText(escapeHtml(lesson.title), state.query)}
          </button>
        </li>
      `;
    })
    .join("");

  els.lessonList.querySelectorAll("button[data-lesson-id]").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeLessonId = button.dataset.lessonId;
      renderLessonList();
      renderActiveLesson();
    });
  });
}

function renderActiveLesson() {
  const lesson = state.filteredLessons.find((item) => item.id === state.activeLessonId);
  if (!lesson) {
    els.lessonDetail.innerHTML = `
      <div class="placeholder">
        <h2>暂无内容</h2>
        <p>请尝试调整搜索词。</p>
      </div>
    `;
    return;
  }

  const summaryHtml = renderMarkdown(lesson.summaryMarkdown, state.query);
  const sectionsHtml = lesson.coreSections
    .map(
      (section) => `
      <div class="section-card">
        <h4>${highlightText(escapeHtml(section.title), state.query)}</h4>
        ${renderMarkdown(section.markdown, state.query)}
      </div>
    `
    )
    .join("");

  const keywordHtml = lesson.keywords.length
    ? `
      <ul class="kw-list">
        ${lesson.keywords
          .map(
            (kw) => `
              <li class="kw-item">
                <strong>${highlightText(escapeHtml(kw.term), state.query)}</strong>
                <p>${highlightText(escapeHtml(kw.desc), state.query)}</p>
              </li>
            `
          )
          .join("")}
      </ul>
    `
    : `<p>本节暂无关键词表格。</p>`;

  const recipeLinks = RECIPE_IMAGE_LINKS.map((path) => {
    const fileName = path.split("/").pop();
    return `<a href="${path}" target="_blank" rel="noopener noreferrer">${escapeHtml(fileName)}</a>`;
  }).join("");

  els.lessonDetail.innerHTML = `
    <h2 class="detail-title">${highlightText(escapeHtml(lesson.title), state.query)}</h2>
    <p class="detail-meta">来源：增肌营养课汇总 · 章节 ${lesson.index}</p>

    <section class="section-card">
      <h3>本课在讲什么</h3>
      ${summaryHtml}
    </section>

    <section class="section-card">
      <h3>核心内容（精要）</h3>
      ${sectionsHtml || "<p>本节未解析到核心小节。</p>"}
    </section>

    <section class="section-card">
      <h3>关键词速记</h3>
      ${keywordHtml}
    </section>

    <section class="section-card">
      <h3>食谱图参考</h3>
      <div class="media-links">${recipeLinks}</div>
    </section>
  `;
}

function parseLessons(markdownText) {
  const lines = markdownText.replace(/\r/g, "").split("\n");
  const lessons = [];
  let current = null;

  for (const line of lines) {
    const lessonMatch = line.match(/^##\s+(课时\d+\s+.+)$/);
    if (lessonMatch) {
      if (current) {
        lessons.push(finalizeLesson(current, lessons.length + 1));
      }
      current = {
        title: lessonMatch[1].trim(),
        lines: [],
      };
      continue;
    }
    if (current) {
      current.lines.push(line);
    }
  }

  if (current) {
    lessons.push(finalizeLesson(current, lessons.length + 1));
  }

  return lessons;
}

function finalizeLesson(rawLesson, index) {
  const lines = rawLesson.lines;
  const summaryStart = findLineIndex(lines, /^###\s+本课在讲什么/);
  const coreStart = findLineIndex(lines, /^###\s+核心内容（精要）/);
  const keywordStart = findLineIndex(lines, /^###\s+关键词速记/);

  const summaryMarkdown = sliceByHeading(lines, summaryStart, coreStart);
  const coreLines = sliceLines(lines, coreStart + 1, keywordStart);
  const coreSections = parseCoreSections(coreLines.join("\n"));
  const keywordLines = keywordStart >= 0 ? lines.slice(keywordStart + 1) : [];
  const keywords = parseKeywordTable(keywordLines);

  const rawText = [rawLesson.title, summaryMarkdown, coreLines.join("\n"), keywordLines.join("\n")]
    .join("\n")
    .toLowerCase();

  return {
    id: `lesson-${index}`,
    index,
    title: rawLesson.title,
    summaryMarkdown,
    coreSections,
    keywords,
    searchableText: rawText,
  };
}

function findLineIndex(lines, pattern) {
  return lines.findIndex((line) => pattern.test(line));
}

function sliceLines(lines, startInclusive, endExclusive) {
  if (startInclusive < 0) return [];
  const end = endExclusive >= 0 ? endExclusive : lines.length;
  return lines.slice(startInclusive, end);
}

function sliceByHeading(lines, startIndex, endIndex) {
  if (startIndex < 0) return "";
  return sliceLines(lines, startIndex + 1, endIndex).join("\n").trim();
}

function parseCoreSections(markdown) {
  const lines = markdown.split("\n");
  const sections = [];
  let current = null;

  for (const line of lines) {
    const sectionMatch = line.match(/^####\s+(.+)$/);
    if (sectionMatch) {
      if (current) {
        sections.push({
          title: current.title,
          markdown: current.lines.join("\n").trim(),
        });
      }
      current = { title: sectionMatch[1].trim(), lines: [] };
      continue;
    }
    if (current) {
      current.lines.push(line);
    }
  }

  if (current) {
    sections.push({
      title: current.title,
      markdown: current.lines.join("\n").trim(),
    });
  }

  return sections;
}

function parseKeywordTable(lines) {
  const tableLines = [];
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      tableLines.push(line);
      continue;
    }
    if (tableLines.length > 0 && !line.trim()) {
      break;
    }
  }

  if (tableLines.length < 2) return [];

  const rows = tableLines
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));

  if (rows.length < 3) return [];

  const result = [];
  for (let i = 2; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row[0]) continue;
    result.push({ term: row[0], desc: row[1] || "" });
  }
  return result;
}

function renderMarkdown(markdown, query) {
  if (!markdown) return "<p>暂无内容。</p>";

  const lines = markdown.replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0;
  let inList = false;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      i += 1;
      continue;
    }

    if (trimmed.startsWith("|")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      const tableChunk = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableChunk.push(lines[i].trim());
        i += 1;
      }
      out.push(renderTable(tableChunk, query));
      continue;
    }

    if (trimmed.startsWith("- ")) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${renderInline(trimmed.slice(2), query)}</li>`);
      i += 1;
      continue;
    }

    if (inList) {
      out.push("</ul>");
      inList = false;
    }

    if (trimmed.startsWith("> ")) {
      out.push(`<blockquote>${renderInline(trimmed.slice(2), query)}</blockquote>`);
      i += 1;
      continue;
    }

    out.push(`<p>${renderInline(trimmed, query)}</p>`);
    i += 1;
  }

  if (inList) out.push("</ul>");
  return out.join("\n");
}

function renderTable(lines, query) {
  if (lines.length < 2) return "";
  const rows = lines.map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));

  if (rows.length < 2) return "";

  const head = rows[0]
    .map((cell) => `<th>${renderInline(cell, query)}</th>`)
    .join("");
  const bodyRows = rows
    .slice(2)
    .map((row) => `<tr>${row.map((cell) => `<td>${renderInline(cell, query)}</td>`).join("")}</tr>`)
    .join("");

  return `<table><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

function renderInline(text, query) {
  let output = escapeHtml(text);
  output = output.replace(/`([^`]+)`/g, "<code>$1</code>");
  output = output.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return highlightText(output, query);
}

function highlightText(htmlText, query) {
  const q = (query || "").trim();
  if (!q) return htmlText;
  const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escapedQuery, "gi");
  return htmlText.replace(regex, (match) => `<mark>${match}</mark>`);
}

function escapeHtml(input) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("SW register failed:", error);
    });
  });
}
