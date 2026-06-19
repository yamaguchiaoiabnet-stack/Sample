/* ============================================================
   修正依頼 仕分けくん  -  script.js
   ------------------------------------------------------------
   クライアントの修正依頼文を、キーワードをもとに
   「種別・担当・優先度・確認事項」へ自動で仕分けします。
   外部APIやデータ保存は使いません。すべてブラウザ内で完結します。

   ★ 分類ルールを変えたいときは、下の「分類ルール設定」だけを
     編集すれば調整できます。
   ============================================================ */


/* ============================================================
   1. 分類ルール設定（ここを編集すれば分類を調整できます）
   ============================================================ */

/* 種別ごとのキーワード一覧。
   sentence にキーワードが1つでも含まれていれば、その種別と判定します。
   ※ 上から順番にチェックし、最初に一致した種別を採用します。 */
const CLASSIFY_RULES = [
  {
    type: "コーディング修正",
    keywords: [
      "表示崩れ", "スマホ", "SP", "レスポンシブ", "リンク", "フォーム",
      "Googleマップ", "地図", "住所", "ボタンが押せない", "動かない", "表示されない",
    ],
  },
  {
    type: "画像差し替え",
    keywords: ["写真", "画像", "ロゴ", "素材", "差し替え", "変更したい", "新しいもの"],
  },
  {
    type: "デザイン修正",
    keywords: [
      "色", "余白", "レイアウト", "デザイン", "見た目", "印象", "目立たせる",
      "明るい", "暗い", "大きく", "小さく", "ボタン", "ファーストビュー", "メインビジュアル",
    ],
  },
  {
    type: "テキスト修正",
    keywords: [
      "文言", "コピー", "文章", "テキスト", "表記", "誤字",
      "タイトル", "見出し", "キャッチコピー", "説明文",
    ],
  },
  {
    type: "スケジュール",
    keywords: [
      "今週中", "明日", "本日中", "来週", "期限", "納期",
      "初稿", "確認したい", "いつまで",
    ],
  },
  {
    type: "確認事項",
    keywords: ["確認", "相談", "未定", "後ほど", "可能であれば", "検討"],
  },
];

/* 種別ごとの推奨担当者 */
const PERSON_BY_TYPE = {
  "デザイン修正": "デザイナー",
  "テキスト修正": "ディレクター",
  "コーディング修正": "コーダー",
  "画像差し替え": "デザイナー",
  "スケジュール": "ディレクター",
  "確認事項": "ディレクター",
};

/* 優先度「高」と判定するキーワード
   （ユーザー行動に直結／スマホ表示／期限明記 など） */
const HIGH_PRIORITY_KEYWORDS = [
  "フォーム", "リンク", "地図", "Googleマップ", "マップ", "住所",
  "スマホ", "SP", "レスポンシブ", "表示崩れ", "表示されない",
  "ボタンが押せない", "動かない",
  "今週中", "明日", "本日中", "来週", "期限", "納期", "いつまで", "初稿",
];

/* 優先度「低」と判定するキーワード（軽微・後回し可） */
const LOW_PRIORITY_KEYWORDS = [
  "細かい", "できれば", "余裕があれば", "後回し", "軽微", "なるべく",
];

/* 種別名 → CSSクラス名（ラベルの色分け用） */
const TYPE_CLASS = {
  "デザイン修正": "type-design",
  "テキスト修正": "type-text",
  "コーディング修正": "type-coding",
  "画像差し替え": "type-image",
  "スケジュール": "type-schedule",
  "確認事項": "type-note",
};

/* サンプル文章（「サンプル文章を入力」ボタン用） */
const SAMPLE_TEXT =
`TOPページのメインビジュアルですが、もう少し明るい印象にしたいです。
キャッチコピーは「地域に寄り添う歯科医院」へ変更してください。
あと、診療時間の表が少し見づらいので、スマホでも見やすく調整をお願いします。
院長写真は新しいものに差し替えたいです。素材は後ほど送ります。
お問い合わせボタンはもう少し目立たせたいです。
それと、アクセスページのGoogleマップが古い住所のままなので修正してください。
可能であれば、今週中に初稿を確認したいです。`;


/* ============================================================
   2. 画面の要素を取得（HTMLの id と対応）
   ============================================================ */
const requestInput   = document.getElementById("requestInput");
const analyzeBtn     = document.getElementById("analyzeBtn");
const sampleBtn      = document.getElementById("sampleBtn");
const copyMarkdownBtn= document.getElementById("copyMarkdownBtn");
const copyCsvBtn     = document.getElementById("copyCsvBtn");
const resetBtn       = document.getElementById("resetBtn");

const errorMessage   = document.getElementById("errorMessage");
const copyMessage    = document.getElementById("copyMessage");

const summarySection = document.getElementById("summarySection");
const resultSection  = document.getElementById("resultSection");
const resultTableBody= document.getElementById("resultTableBody");

/* 直近の解析結果を保持する配列（コピー機能で使います） */
let lastResults = [];


/* ============================================================
   3. メイン処理：handleAnalyze()
   「整理する」ボタンが押されたときに実行します。
   ============================================================ */
function handleAnalyze() {
  // メッセージをいったんクリア
  clearMessages();

  const text = requestInput.value.trim();

  // 入力が空ならエラーメッセージを出して終了
  if (text === "") {
    errorMessage.textContent = "修正依頼文を入力してください。";
    return;
  }

  // 1) 文章を依頼ごとに分割
  const sentences = splitRequests(text);

  // 2) 各文を解析して、結果オブジェクトの配列を作る
  const items = sentences.map(function (sentence, index) {
    const type = classifyRequest(sentence);
    return {
      no: index + 1,
      content: cleanContent(sentence),   // 表示用の修正内容
      type: type,
      person: assignPerson(type),
      priority: assignPriority(sentence, type),
      note: generateNote(sentence, type),
    };
  });

  // 3) 結果を保存して、表と集計を表示
  lastResults = items;
  renderTable(items);
  renderSummary(items);
}


/* ============================================================
   4. 文章の分割：splitRequests(text)
   改行で分割します。改行がない（1行だけの）場合は句点でも分割します。
   ============================================================ */
function splitRequests(text) {
  // まず改行で分割
  let lines = text.split(/\r?\n/);

  // 中身のある行が1行だけなら、句点（。）でも区切る
  const nonEmpty = lines.filter(function (line) {
    return line.trim() !== "";
  });
  if (nonEmpty.length <= 1) {
    lines = text.split(/[。\n]/);
  }

  // 前後の空白を取り、空行を除外して返す
  return lines
    .map(function (line) { return line.trim(); })
    .filter(function (line) { return line.length > 0; });
}


/* ============================================================
   5. 種別の判定：classifyRequest(sentence)
   CLASSIFY_RULES を上から順に調べ、最初に一致した種別を返します。
   どれにも当てはまらない場合は「確認事項」とします。
   ============================================================ */
function classifyRequest(sentence) {
  for (let i = 0; i < CLASSIFY_RULES.length; i++) {
    const rule = CLASSIFY_RULES[i];
    if (containsAny(sentence, rule.keywords)) {
      return rule.type;
    }
  }
  // 判定できないものは人の確認が必要なので「確認事項」に分類
  return "確認事項";
}


/* ============================================================
   6. 担当者の割り当て：assignPerson(type)
   ============================================================ */
function assignPerson(type) {
  return PERSON_BY_TYPE[type] || "ディレクター";
}


/* ============================================================
   7. 優先度の判定：assignPriority(sentence, type)
   高 → 低 の順に判定し、どちらでもなければ中とします。
   ============================================================ */
function assignPriority(sentence, type) {
  // 高：ユーザー行動に直結／スマホ／期限明記 など
  if (containsAny(sentence, HIGH_PRIORITY_KEYWORDS)) {
    return "高";
  }
  // 低：軽微・後回し可
  if (containsAny(sentence, LOW_PRIORITY_KEYWORDS)) {
    return "低";
  }
  // それ以外（デザイン調整・文言変更・画像差し替え など）は中
  return "中";
}


/* ============================================================
   8. 確認事項の生成：generateNote(sentence, type)
   上から順にチェックし、最初に当てはまった文言を返します。
   何もなければ「なし」を返します。
   ============================================================ */
function generateNote(sentence, type) {
  // スマホ表示に関するもの
  if (containsAny(sentence, ["スマホ", "SP", "レスポンシブ"])) {
    return "スマホ表示の確認";
  }
  // 地図・住所に関するもの
  if (containsAny(sentence, ["住所", "地図", "Googleマップ", "マップ"])) {
    return "正しい住所を確認";
  }
  // 素材・画像が必要なもの
  if (type === "画像差し替え" || containsAny(sentence, ["素材", "写真", "画像", "ロゴ"])) {
    return "素材支給の有無を確認";
  }
  // 「目立たせる」などの強調指定
  if (containsAny(sentence, ["目立た", "強調"])) {
    return "希望する強調度合いを確認";
  }
  // 文言変更
  if (type === "テキスト修正") {
    return "変更後の文言が確定しているか確認";
  }
  // デザインの印象調整
  if (type === "デザイン修正") {
    return "参考イメージや希望トーンを確認";
  }
  // フォームや機能に関する修正
  if (containsAny(sentence, ["フォーム", "リンク", "機能"])) {
    return "仕様変更の範囲を確認";
  }
  // 期限があるもの
  if (type === "スケジュール") {
    return "対応スケジュールを確認";
  }
  // 判断しづらい確認事項
  if (type === "確認事項") {
    return "内容の詳細を確認";
  }
  // 不明点がなければ「なし」
  return "なし";
}


/* ============================================================
   9. 結果表の表示：renderTable(items)
   ============================================================ */
function renderTable(items) {
  // いったん中身を空にする
  resultTableBody.innerHTML = "";

  items.forEach(function (item) {
    const row = document.createElement("tr");

    // No
    const tdNo = document.createElement("td");
    tdNo.className = "cell-no";
    tdNo.textContent = item.no;
    row.appendChild(tdNo);

    // 修正内容（textContent を使い、入力をそのまま安全に表示）
    const tdContent = document.createElement("td");
    tdContent.textContent = item.content;
    row.appendChild(tdContent);

    // 種別（ラベル風に表示）
    const tdType = document.createElement("td");
    const typeLabel = document.createElement("span");
    typeLabel.className = "type-label " + (TYPE_CLASS[item.type] || "type-note");
    typeLabel.textContent = item.type;
    tdType.appendChild(typeLabel);
    row.appendChild(tdType);

    // 担当
    const tdPerson = document.createElement("td");
    tdPerson.textContent = item.person;
    row.appendChild(tdPerson);

    // 優先度（色＋文字で表示）
    const tdPriority = document.createElement("td");
    const priLabel = document.createElement("span");
    priLabel.className = "priority " + priorityClass(item.priority);
    priLabel.textContent = item.priority;
    tdPriority.appendChild(priLabel);
    row.appendChild(tdPriority);

    // 確認事項
    const tdNote = document.createElement("td");
    tdNote.textContent = item.note;
    row.appendChild(tdNote);

    resultTableBody.appendChild(row);
  });

  // 結果エリアを表示
  resultSection.hidden = false;
}


/* ============================================================
   10. 集計の表示：renderSummary(items)
   ============================================================ */
function renderSummary(items) {
  // 各種別の件数を数える
  const total  = items.length;
  const design = countByType(items, "デザイン修正");
  const text   = countByType(items, "テキスト修正");
  const coding = countByType(items, "コーディング修正");
  const image  = countByType(items, "画像差し替え");

  // 確認事項の件数 = 確認事項（メモ）が「なし」以外のタスク数
  const noteCount = items.filter(function (item) {
    return item.note !== "なし";
  }).length;

  document.getElementById("sumTotal").textContent  = total;
  document.getElementById("sumDesign").textContent = design;
  document.getElementById("sumText").textContent   = text;
  document.getElementById("sumCoding").textContent = coding;
  document.getElementById("sumImage").textContent  = image;
  document.getElementById("sumNote").textContent   = noteCount;

  // 集計エリアを表示
  summarySection.hidden = false;
}


/* ============================================================
   11. Markdownでコピー：copyMarkdown()
   ============================================================ */
function copyMarkdown() {
  clearMessages();
  if (lastResults.length === 0) {
    errorMessage.textContent = "先に「整理する」を押してください。";
    return;
  }

  let md = "| No | 修正内容 | 種別 | 担当 | 優先度 | 確認事項 |\n";
  md += "|---:|---|---|---|---|---|\n";

  lastResults.forEach(function (item) {
    md += "| " + item.no +
          " | " + item.content +
          " | " + item.type +
          " | " + item.person +
          " | " + item.priority +
          " | " + item.note + " |\n";
  });

  copyText(md, "Markdown形式でコピーしました");
}


/* ============================================================
   12. CSVでコピー：copyCsv()
   ============================================================ */
function copyCsv() {
  clearMessages();
  if (lastResults.length === 0) {
    errorMessage.textContent = "先に「整理する」を押してください。";
    return;
  }

  let csv = "No,修正内容,種別,担当,優先度,確認事項\n";

  lastResults.forEach(function (item) {
    const row = [
      item.no,
      item.content,
      item.type,
      item.person,
      item.priority,
      item.note,
    ].map(escapeCsv).join(",");
    csv += row + "\n";
  });

  copyText(csv, "CSV形式でコピーしました");
}


/* ============================================================
   13. リセット：resetApp()
   入力欄・結果表・集計・メッセージをすべて消します。
   ============================================================ */
function resetApp() {
  requestInput.value = "";
  resultTableBody.innerHTML = "";
  lastResults = [];
  resultSection.hidden = true;
  summarySection.hidden = true;
  clearMessages();
  requestInput.focus();
}


/* ============================================================
   14. 補助関数（小さな便利関数たち）
   ============================================================ */

/* 文章にキーワードのいずれかが含まれるか調べる */
function containsAny(sentence, keywords) {
  return keywords.some(function (keyword) {
    return sentence.indexOf(keyword) !== -1;
  });
}

/* 表示用に修正内容を軽く整える（末尾の句点を取り除く程度） */
function cleanContent(sentence) {
  return sentence.replace(/[。.\s]+$/, "");
}

/* 指定した種別の件数を数える */
function countByType(items, type) {
  return items.filter(function (item) {
    return item.type === type;
  }).length;
}

/* 優先度に対応するCSSクラス名を返す */
function priorityClass(priority) {
  if (priority === "高") return "priority-high";
  if (priority === "低") return "priority-low";
  return "priority-mid";
}

/* CSV用に値をエスケープする（カンマ・改行・引用符を含む場合） */
function escapeCsv(value) {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/* メッセージ表示をすべて消す */
function clearMessages() {
  errorMessage.textContent = "";
  copyMessage.textContent = "";
}

/* テキストをクリップボードにコピーする（完了メッセージ付き）。
   新しいClipboard APIを使い、使えない環境では従来方式で代替します。 */
function copyText(text, successMessage) {
  // モダンブラウザ向け
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      function () { copyMessage.textContent = successMessage; },
      function () { fallbackCopy(text, successMessage); }
    );
  } else {
    fallbackCopy(text, successMessage);
  }
}

/* 従来方式のコピー（file:// で開いた場合などの代替） */
function fallbackCopy(text, successMessage) {
  const temp = document.createElement("textarea");
  temp.value = text;
  temp.style.position = "fixed";
  temp.style.left = "-9999px";
  document.body.appendChild(temp);
  temp.select();
  try {
    document.execCommand("copy");
    copyMessage.textContent = successMessage;
  } catch (e) {
    errorMessage.textContent = "コピーに失敗しました。手動でコピーしてください。";
  }
  document.body.removeChild(temp);
}


/* ============================================================
   15. ボタンとイベントの結びつけ
   ============================================================ */
analyzeBtn.addEventListener("click", handleAnalyze);

sampleBtn.addEventListener("click", function () {
  requestInput.value = SAMPLE_TEXT;
  clearMessages();
  requestInput.focus();
});

copyMarkdownBtn.addEventListener("click", copyMarkdown);
copyCsvBtn.addEventListener("click", copyCsv);
resetBtn.addEventListener("click", resetApp);
