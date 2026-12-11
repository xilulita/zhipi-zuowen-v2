/* ============================================================
   笔墨生香 · 基础配置
   年级写作要求、字数区间、四维评分模型、接口服务商
   ============================================================ */
window.ZP = window.ZP || {};

(function (ZP) {
  "use strict";

  ZP.DIMS = [
    {
      key: "content",
      name: "内容立意",
      short: "内容",
      color: "#a8452f",
      desc: "主题是否明确、立意是否深刻、素材是否贴合题意",
      hint: "看选材是否真实具体、中心是否清楚"
    },
    {
      key: "structure",
      name: "结构逻辑",
      short: "结构",
      color: "#c07a33",
      desc: "段落安排是否合理、层次是否清晰、详略是否得当",
      hint: "看开头结尾、段落衔接与详略处理"
    },
    {
      key: "language",
      name: "语言表达",
      short: "语言",
      color: "#6e7f4b",
      desc: "用词是否准确生动、句式是否流畅、修辞运用水平",
      hint: "看用词、句式变化与修辞手法"
    },
    {
      key: "norm",
      name: "规范书写",
      short: "规范",
      color: "#8a6b7d",
      desc: "错别字、病句、标点与书写规范",
      hint: "看错别字、病句、标点与格式"
    }
  ];

  /* 每个年级：字数区间、写作要求、四维侧重、一类/二类文分数线 */
  ZP.GRADES = [
    {
      id: "g3", name: "三年级", words: [300, 350],
      reqs: ["围绕一个意思写，把话说清楚", "学习分段，一段写一个内容", "语句通顺，标点基本正确"],
      dimReq: {
        content: "写清一件事或一个人，中心不跑偏",
        structure: "会分段，有开头和结尾",
        language: "用词准确，句子完整通顺",
        norm: "少写错别字，标点占格正确"
      },
      level: { first: 85, second: 70 },
      rule: "以“写清楚”为第一标准：一件事交代完整，时间地点人物清楚，允许语言朴素；不要求复杂的结构与修辞。"
    },
    {
      id: "g4", name: "四年级", words: [350, 450],
      reqs: ["按一定顺序写，条理比较清楚", "把过程写具体，不只写结果", "尝试运用比喻、拟人等修辞"],
      dimReq: {
        content: "选材贴近生活，中心比较明确",
        structure: "按事情发展顺序写，详略略有区分",
        language: "语句通顺，能有一两处生动表达",
        norm: "错别字少，标点使用基本规范"
      },
      level: { first: 85, second: 70 },
      rule: "重点看“写具体”：是否有过程描写与细节，能否按顺序组织材料，语言通顺即可，不苛求立意深刻。"
    },
    {
      id: "g5", name: "五年级", words: [450, 550],
      reqs: ["内容具体，感情真实，有自己的感受", "分段表述，层次清楚，详略得当", "语句通顺，用词准确，尝试多种修辞", "书写规范，标点正确，错别字少"],
      dimReq: {
        content: "中心明确，选材具体，有真实感受",
        structure: "段落清晰，有详有略，首尾呼应",
        language: "用词准确生动，有细节与修辞意识",
        norm: "错别字控制在 2 处以内，标点规范"
      },
      level: { first: 85, second: 72 },
      rule: "五年级按“内容具体 + 感情真实 + 分段清楚”三条硬线评：只写概括不写细节的，内容分不超过 70%；详略平均用力的，结构分不超过 75%。"
    },
    {
      id: "g6", name: "六年级", words: [550, 650],
      reqs: ["围绕中心选择材料，主次分明", "写出真情实感，能打动人", "语言有表现力，修辞自然不堆砌", "结构完整，过渡自然，首尾照应"],
      dimReq: {
        content: "立意清楚，材料典型，情感真挚",
        structure: "结构完整，过渡自然，详略分明",
        language: "表达有表现力，句式有变化",
        norm: "书写工整，错别字与标点错误极少"
      },
      level: { first: 85, second: 72 },
      rule: "六年级要求“有详有略 + 有真情”：平均分段、材料堆砌的扣结构分；空喊口号、无具体事例的扣内容分。"
    },
    {
      id: "g7", name: "七年级", words: [650, 750],
      reqs: ["中心明确，能从材料中提炼感受", "结构完整，注意伏笔与照应", "描写方法多样，细节服务主题", "语言通顺，标点与书写规范"],
      dimReq: {
        content: "立意较明确，材料与中心关联紧",
        structure: "线索清楚，有伏笔照应",
        language: "描写手法多样，语言有节奏",
        norm: "行款格式规范，错别字极少"
      },
      level: { first: 85, second: 72 },
      rule: "七年级起关注“写法自觉”：是否运用人物描写、环境描写服务于中心；只叙事不描写、只抒情不落地的，语言分受限。"
    },
    {
      id: "g8", name: "八年级", words: [750, 850],
      reqs: ["立意有思考，能写出自己的判断", "结构有设计，详略服务于表达意图", "语言有个人风格，修辞恰当", "卷面整洁，规范书写"],
      dimReq: {
        content: "立意有深度，材料有开掘",
        structure: "结构有设计感，节奏有变化",
        language: "语言有感染力，表达方式灵活",
        norm: "卷面整洁，无明显语病与错别字"
      },
      level: { first: 85, second: 72 },
      rule: "八年级要求“有思考”：停留在叙事表面的，内容分不超过 80%；结构套路化（三段式无变化）的，结构分不超过 78%。"
    },
    {
      id: "g9", name: "九年级", words: [850, 950],
      reqs: ["立意深刻，能由事及理", "结构严谨，线索清晰，收束有力", "语言凝练有文采，表达有分寸", "书写规范，卷面整洁"],
      dimReq: {
        content: "立意深刻，材料典型且有开掘",
        structure: "结构严谨，线索与照应讲究",
        language: "语言凝练，有文采而不浮华",
        norm: "全程规范，卷面干净"
      },
      level: { first: 85, second: 72 },
      rule: "九年级按考场一类文标准：要求由事及理、有思辨；仅叙述完整而无升华的，内容分不超过 78%。"
    }
  ];

  /* ============================================================
     作文体裁（统一四字，扁平排列）
     ------------------------------------------------------------
     体裁之间不再分组，界面直接两列平铺；每个四字名括号里是
     对应的作文题型，供提示词与旧记录映射使用（见 GENRE_ALIAS）。
     「表扬书信」已并入「书信日记」——书信类都是书信格式，
     区别只在内容侧重点；日记也归入本项（同为应用文格式批改）。
     focus：该体裁的批改要点短句，悬停浮层与提示词共用。
     ============================================================ */
  ZP.GENRE_GROUPS = [
    {
      name: "体裁",
      items: [
        { id: "记叙作文", emoji: "📖", hint: "写事、写人、写活动",
          topics: ["记叙文", "写人"],
          focus: ["一件事有起因、经过、结果，经过写具体", "写人抓动作、语言、神态等至少两处细节", "避免流水账与空泛抒情"] },
        { id: "写景游记", emoji: "🌿", hint: "写景、游记、校园或家乡风景",
          topics: ["写景", "游记"],
          focus: ["按远近、时间或移步换景的顺序组织", "调动色、声、味、触多种感官", "游记有行踪线索，景中有人、有情"] },
        { id: "状物说明", emoji: "🪶", hint: "写动物、植物、物品；说明文（介绍一种事物）",
          topics: ["状物", "说明文"],
          focus: ["外形与特点写具体，整体到局部有顺序", "说明文看说明方法：列数字、作比较、打比方", "抓住区别于同类的特征，寄托情感或联想"] },
        { id: "想象作文", emoji: "✨", hint: "童话、科幻、假如……、故事新编",
          topics: ["想象作文", "童话"],
          focus: ["想象新奇而自洽，设定贯穿全文", "有完整的情节与冲突，不是片段堆砌", "想象有现实根基，能读出思考"] },
        { id: "书信日记", emoji: "✉️", hint: "给××的一封信、表扬信、感谢信、日记、观察日记",
          topics: ["书信", "表扬信", "感谢信", "日记", "观察日记"],
          focus: ["书信六要素：称呼、问候、正文、祝语、署名、日期", "日记首行写日期、星期、天气，第一人称写真情", "表扬/感谢信把事迹写具体，评价基于事实"] },
        { id: "演讲发言", emoji: "🎤", hint: "演讲稿、国旗下讲话、发言稿",
          topics: ["演讲稿", "发言稿"],
          focus: ["称呼、开场、主体、结尾号召齐全", "观点鲜明，事例支撑，口语化有对象感", "排比、设问增强感染力，考虑现场听众"] },
        { id: "读后有感", emoji: "💭", hint: "读后感、观后感",
          topics: ["读后感", "观后感"],
          focus: ["引原文准确、点到为止，不大量复述", "重点在「感」：自己的观点与真实体会", "联系自身经历或现实，不空喊口号"] },
        { id: "议论说理", emoji: "⚖️", hint: "议论、说理、观点表达",
          topics: ["议论文"],
          focus: ["论点、论据、论证三要素齐全", "论据典型且能支撑观点，不罗列事例", "有分析与推理，不是观点加例子拼凑"] }
      ]
    }
  ];

  /* 旧名称 → 四字名（历史记录、已存报告仍按旧串匹配） */
  ZP.GENRE_ALIAS = {
    "记叙文": "记叙作文",
    "写人": "记叙作文",
    "写景": "写景游记",
    "游记": "写景游记",
    "状物": "状物说明",
    "状物描写": "状物说明",
    "说明文": "状物说明",
    "想象作文": "想象作文",
    "童话": "想象作文",
    "书信": "书信日记",
    "书信写作": "书信日记",
    "表扬信": "书信日记",
    "表扬书信": "书信日记",
    "感谢信": "书信日记",
    "日记": "书信日记",
    "观察日记": "书信日记",
    "演讲稿": "演讲发言",
    "发言稿": "演讲发言",
    "读后感": "读后有感",
    "观后感": "读后有感",
    "议论文": "议论说理"
  };

  /* 兼容旧接口：扁平列表 */
  ZP.GENRES = (function () {
    var out = [];
    ZP.GENRE_GROUPS.forEach(function (g) {
      g.items.forEach(function (it) { out.push(it.id); });
    });
    return out;
  })();

  /* 把任意旧/新体裁名归一到当前的四字名 */
  ZP.normGenre = function (id) {
    var k = String(id || "").trim();
    if (!k) return ZP.GENRES[0];
    if (ZP.GENRES.indexOf(k) >= 0) return k;
    return ZP.GENRE_ALIAS[k] || k;
  };

  /* 查体裁的图标与提示（支持旧名） */
  ZP.genreMeta = function (id) {
    var want = ZP.normGenre(id);
    for (var i = 0; i < ZP.GENRE_GROUPS.length; i++) {
      var items = ZP.GENRE_GROUPS[i].items;
      for (var j = 0; j < items.length; j++) {
        if (items[j].id === want) return items[j];
      }
    }
    return { id: want, emoji: "✍️", hint: "", topics: [] };
  };

  /* 该体裁对应的具体题型（用于提示词补充说明） */
  ZP.genreTopic = function (id) {
    var m = ZP.genreMeta(id);
    return m && m.topics ? m.topics[0] : ZP.normGenre(id);
  };

  /* 应用文体裁的逐行版式：书信的称呼顶格、敬礼顶格、署名日期右对齐，
     日记的首行日期顶格；其余段落仍是首行缩进两格。
     界面与导出共用这一份判定，避免两边各写一套、改一边漏一边。
     返回 [{ text, cls }]，cls 可为 "noind"（顶格）/ "sign"（右下角）/
     "salute-from"（「此致」与「敬礼」之间不留段距），可为空。 */
  ZP.appliedFormat = function (genre, paras) {
    var list = (paras || []).map(function (t) {
      return { text: String(t == null ? "" : t), cls: "" };
    });
    if (!list.length) return list;

    var g = ZP.normGenre(genre);
    /* 判形时去掉 <m1>~<m4> 标记与所有空白（含全角空格），渲染仍用原文 */
    var plain = function (s) {
      return String(s || "").replace(/<[^>]+>/g, "").replace(/[\s\u3000]+/g, "").trim();
    };
    var DATE_HEAD = /^(\d{4}\s*[年.\-\/]\s*\d{1,2}\s*[月.\-\/]\s*\d{1,2}\s*日|\d{1,2}\s*月\s*\d{1,2}\s*日)/;
    var WEEK = /(星期|周[一二三四五六日天]|礼拜)/;
    var WEATHER = /(晴|阴|多云|雨|雪|风|雾|霾)/;

    /* 书信日记是同一体裁，先按首行分家：首行是日期 → 日记 */
    var isDiary = false;
    for (var d = 0; d < Math.min(2, list.length); d++) {
      var dp = plain(list[d].text);
      if (DATE_HEAD.test(dp) && (WEEK.test(dp) || WEATHER.test(dp) || dp.length <= 26)) {
        list[d].cls = "noind";
        isDiary = true;
        break;
      }
    }
    if (isDiary) return list;

    if (g === "书信日记" || g === "演讲发言") {
      /* 称呼：首行以冒号收尾（「亲爱的妈妈：」「尊敬的老师、亲爱的同学们：」）→ 顶格 */
      var head = plain(list[0].text);
      var colon = head.slice(-1);
      if (head && (colon === "：" || colon === ":") && head.length <= 48) {
        list[0].cls = "noind";
      }
      /* 祝语：「此致」空两格（默认就是这样），「敬礼！」顶格 */
      list.forEach(function (it, i) {
        var p = plain(it.text);
        if (/^(敬礼|此致敬礼)/.test(p)) it.cls = "noind";
        else if (/^此致[。！]?$/.test(p)) it.cls = "salute-from";
      });
    }

    /* 书信的署名与日期在右下角：末尾是日期，上一行若是短署名一并右对齐 */
    if (g === "书信日记") {
      var last = list.length - 1;
      if (DATE_HEAD.test(plain(list[last].text))) {
        list[last].cls = "sign";
        var prev = last - 1;
        if (prev > 0) {
          var pp = plain(list[prev].text);
          /* 署名通常是一行短句，没有句末标点 */
          if (pp && pp.length <= 26 && !/[。！？；，]/.test(pp)) list[prev].cls = "sign";
        }
      }
    }

    return list;
  };

  ZP.DEFAULT_WEIGHTS = { content: 30, structure: 25, language: 25, norm: 20 };

  ZP.PROVIDERS = [
    { id: "deepseek", name: "DeepSeek", base: "https://api.deepseek.com/v1", model: "deepseek-chat", vision: "" },
    { id: "dashscope", name: "通义千问", base: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus", vision: "qwen-vl-max" },
    { id: "moonshot", name: "Kimi 月之暗面", base: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k", vision: "moonshot-v1-8k-vision-preview" },
    { id: "zhipu", name: "智谱 GLM", base: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash", vision: "glm-4v-plus" },
    { id: "openai", name: "OpenAI", base: "https://api.openai.com/v1", model: "gpt-4o-mini", vision: "gpt-4o-mini" },
    { id: "doubao", name: "豆包（火山方舟）", base: "https://ark.cn-beijing.volces.com/api/v3", model: "doubao-seed-2-1-pro-260915", vision: "doubao-seed-2-1-pro-260915" },
    { id: "custom", name: "自定义 / 本地", base: "http://127.0.0.1:11434/v1", model: "qwen2.5:7b", vision: "" }
  ];

  /* 视觉模型预设：用于「无本地 OCR 时直接读图批改」 */
  ZP.VISION_MODELS = [
    { id: "doubao", name: "豆包（火山方舟）", base: "https://ark.cn-beijing.volces.com/api/v3", model: "doubao-seed-2-1-pro-260915", note: "与主接口一致时地址可留空；模型名可填 doubao-seed-2-1-pro-260915" },
    { id: "same", name: "同主接口（推荐）", base: "", model: "", note: "直接复用上面 AI 批改接口的地址与 Key，只改模型名" },
    { id: "qwen", name: "通义千问 VL", base: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-vl-max", note: "中文卷面识别最稳，推荐首选" },
    { id: "glm", name: "智谱 GLM-4V", base: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4v-plus", note: "中文手写兼容好，国内直连" },
    { id: "openai", name: "OpenAI GPT-4o", base: "https://api.openai.com/v1", model: "gpt-4o-mini", note: "综合能力强，需可访问的服务地址" },
    { id: "moonshot", name: "Kimi 视觉版", base: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k-vision-preview", note: "长图支持好" },
    { id: "siliconflow", name: "硅基流动 Qwen2.5-VL", base: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-VL-72B-Instruct", note: "国内多模态聚合平台，单价低" },
    { id: "custom", name: "自定义视觉模型", base: "", model: "", note: "填任意兼容 OpenAI 视觉协议的模型" }
  ];

  ZP.getGrade = function (id) {
    return ZP.GRADES.find(function (g) { return g.id === id; }) || ZP.GRADES[2];
  };

  ZP.countChars = function (text) {
    if (!text) return 0;
    return (text.replace(/\s/g, "") || "").length;
  };

  ZP.levelOf = function (score, grade) {
    var g = ZP.getGrade(grade);
    var cut = g.level || { first: 85, second: 72 };
    if (score >= cut.first) return { name: "一类文", cls: "l1" };
    if (score >= cut.second) return { name: "二类文", cls: "l2" };
    return { name: "三类文", cls: "l3" };
  };

  ZP.gradeWordLabel = function (id) {
    var g = ZP.getGrade(id);
    return g.words[0] + "–" + g.words[1] + " 字";
  };

  /* ============================================================
     润色稿「重点描写方法」配色
     ------------------------------------------------------------
     教学上只区分四类改写手法，颜色固定，界面与导出共用同一份定义，
     保证「屏幕上看到的颜色」与「导出文件里的颜色」完全一致。
     模型在润色稿里用 <m1>…</m1> <m2>…</m2> … 标注对应片段。
     ============================================================ */
  ZP.TECH_MARKS = [
    { key: "m1", name: "动作 / 细节描写", color: "#b3541e", bg: "rgba(214,138,74,.18)" },
    { key: "m2", name: "感官描写",       color: "#1f6f8b", bg: "rgba(76,158,182,.16)" },
    { key: "m3", name: "修辞手法",       color: "#7a4fa8", bg: "rgba(139,110,192,.16)" },
    { key: "m4", name: "议论改叙述 / 点题", color: "#2f7d5c", bg: "rgba(72,150,116,.16)" }
  ];

  ZP.techMarkOf = function (key) {
    for (var i = 0; i < ZP.TECH_MARKS.length; i++) {
      if (ZP.TECH_MARKS[i].key === key) return ZP.TECH_MARKS[i];
    }
    return null;
  };

  /* 去掉 <m1>…</m4> 标记，只留文字：字数统计与导出必须用这个口径 */
  ZP.stripTechMarks = function (text) {
    return String(text == null ? "" : text).replace(/<\/?(?:m1|m2|m3|m4)>/g, "");
  };

  /* 把 <m1>…</m1> 这类标记转成可渲染的 HTML。
     escFn 负责文本转义（不转义标签），未知标签一律当纯文本输出，防止注入。 */
  ZP.paintTechMarks = function (text, escFn, wrap) {
    var raw = String(text == null ? "" : text);
    var keys = ZP.TECH_MARKS.map(function (t) { return t.key; }).join("|");
    var safe = escFn(raw);
    var re = new RegExp("&lt;(" + keys + ")&gt;([\\s\\S]*?)&lt;/\\1&gt;", "g");
    return safe
      .replace(re, function (all, k, inner) { return wrap(k, inner); })
      .replace(/&lt;\/?(?:m1|m2|m3|m4)&gt;/g, "");
  };
})(window.ZP);
