/* ============================================================
   笔墨生香 · 应用主逻辑
   状态管理 / 交互绑定 / 批改流程 / 导出
   ============================================================ */
(function (ZP) {
  "use strict";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var R = ZP.Render;

  var S = {
    grade: "g5",
    /* 与 ZP.GENRES 的四字体裁名保持一致，否则首次打开无按钮高亮 */
    genre: "记叙作文",
    student: "",
    weights: Object.assign({}, ZP.DEFAULT_WEIGHTS),
    demo: true,
    result: ZP.DEMO,
    /* 一份作文可含多张原稿：images=[{dataUrl,width,height,size,name}] */
    images: [],
    image: null,          /* 兼容：= images[0] */
    docs: [],             /* 多份作文队列 */
    activeDoc: 0,
    imgPage: 0,           /* 多页原稿当前页 */
    text: "",
    title: "",
    view: "text",
    zoom: 1,
    busy: false
  };

  R.bind(S);

  /* ---------------- 提示 ---------------- */
  function toast(msg, kind) {
    var wrap = $("#toastWrap");
    var el = document.createElement("div");
    el.className = "toast" + (kind ? " " + kind : "");
    el.innerHTML = "<i></i><span></span>";
    el.querySelector("span").textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add("out");
      setTimeout(function () { el.remove(); }, 240);
    }, kind === "err" ? 5000 : 2600);
  }

  /* ---------------- 演示态清理 ----------------
     一旦涉及真实稿件，绝不能沿用演示分数与批注 */
  function leaveDemo() {
    if (!S.demo) return;
    S.demo = false;
    S.result = null;

    /* 演示姓名不得带入真实稿：仅当用户未自行填写时才清空 */
    var nameInput = $("#studentName");
    if (nameInput && nameInput.value.trim() === ZP.DEMO.student) {
      nameInput.value = "";
      S.student = "";
    }
    /* 清掉演示分数残留，避免真实稿出现别人的成绩 */
    var scoreEl = $("#rScore");
    if (scoreEl) scoreEl.textContent = "—";
    var lvEl = $("#rLevel");
    if (lvEl) { lvEl.textContent = "待批改"; lvEl.className = "level-badge"; }
  }

  /**
   * 换稿时彻底清空上一次批改结果。
   * 真实稿绝不能残留上一份的分数/等级/批注。
   */
  function clearResult() {
    S.result = null;
    /* 内存与存储保持同步：否则刷新后队列里还留着上一份/上一版的结果 */
    var cur = S.docs && S.docs[S.activeDoc];
    if (cur && !S.demo) {
      cur.result = null;
      cur.elapsed = 0;
      saveDocs();
    }
    renderSideCost(null);
    var sc = $("#rScore");
    if (sc) sc.textContent = "—";
    var lv = $("#rLevel");
    if (lv) { lv.textContent = "待批改"; lv.className = "level-badge"; }
    var mn = $("#rName");
    if (mn) mn.textContent = S.student || "未署名";
    var md = $("#rMiniDims");
    if (md) md.innerHTML = "";
  }

  function headTitle(text) {
    var first = ZP.splitParagraphs(text)[0] || "";
    first = first.replace(/^[《「『"']+|[》」』"']+$/g, "").trim();
    if (first.length && first.length <= 24) return first;
    return "我的作文";
  }

  /**
   * 年级/体裁变更后，旧报告的评分口径已不同，标记为「过期」。
   * 只做标记、不清空：原稿、批注、报告全文都留着，用户可重新批改覆盖，
   * 也可切回原年级/体裁直接恢复。
   *
   * 显隐规则（该出现时才出现）：
   * 1) 只有「报告口径 ≠ 当前选择」才显示；两者都按归一后的体裁名比较，
   *    旧名（书信写作）与新名（书信日记）视为同一体裁，不算变更；
   * 2) 报告缺少年级/体裁信息（老历史）时无从比较，不显示；
   * 3) 每次渲染都按当前选择重算，持久化过的旧 stale 标记不再无条件沿用，
   *    切回原口径、重新批改、换稿后提示自然消失。
   */
  function staleReason() {
    var r = S.result;
    if (!r || S.demo) return null;
    /* 原稿被替换的标记由图片流程自己维护，这里不覆盖 */
    if (r.stale && r.stale.reason === "原稿图片") return r.stale;
    if (r.genre && ZP.normGenre(r.genre) !== ZP.normGenre(S.genre)) {
      return { reason: "体裁", at: (r.stale && r.stale.at) || Date.now() };
    }
    if (r.grade && r.grade !== S.grade) {
      return { reason: "年级", at: (r.stale && r.stale.at) || Date.now() };
    }
    return null;
  }

  function invalidateStale(reason) {
    if (S.demo) return;
    if (!S.result) return;

    var was = !!S.result.stale;
    var st = staleReason();
    S.result.stale = st;

    var cur2 = S.docs && S.docs[S.activeDoc];
    if (cur2) { cur2.result = S.result; saveDocs(); }
    paintStaleChip();

    if (st && !was) {
      toast(reason + "已变更，评分口径随之改变，报告仍保留供参考，可重新批改生成新报告。");
    }
  }

  /* 报告头部的「待复核」提示条：每次按「报告口径 vs 当前选择」现算，
     不直接信任持久化的旧标记——切走、切回、重批、换稿都会同步 */
  function paintStaleChip() {
    var chip = $("#staleChip");
    if (!chip) return;
    var st = staleReason();
    /* 现算结果回写，保证导出/队列里的标记与画面一致 */
    if (S.result && !S.demo) S.result.stale = st;
    chip.hidden = !st;
    if (st) {
      chip.textContent = st.reason + "已变更 · 此为变更前的报告，重新批改可更新";
    }
  }

  function refreshPending() {
    R.pending();
    R.emptyReport();
    syncSeg();
  }

  /* ---------------- 左侧：体裁（扁平两列，无分组标题） ---------------- */
  function initGenres() {
    var box = $("#genreChips");
    box.innerHTML = "";
    box.className = "chips genre-grid";
    /* 偶数个时两列刚好排满；奇数时最后一个不拉满整行 */
    var total = 0;
    ZP.GENRE_GROUPS.forEach(function (g) { total += g.items.length; });
    if (total % 2) box.classList.add("is-odd");

    ZP.GENRE_GROUPS.forEach(function (group) {
      group.items.forEach(function (item) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "chip" + (item.id === S.genre ? " active" : "");
        b.innerHTML = '<span class="chip-emoji">' + (item.emoji || "✍️") + "</span>" +
          "<span>" + item.id + "</span>";
        b.dataset.genre = item.id;
        /* 悬停浮层：题型 + 批改要点小字（与年级的 grade-fly 同款交互）。
           原生 title 保留作兜底，浮层出现时视觉上取代它。 */
        if (item.hint) b.title = item.hint;
        var fly = document.createElement("div");
        fly.className = "genre-fly";
        fly.innerHTML =
          "<header><strong>" + item.id + " · 批改要点</strong>" +
          "<i>" + (item.topics || []).slice(0, 3).join(" / ") + "</i></header>" +
          ((item.focus || []).length
            ? "<ul>" + item.focus.map(function (f) { return "<li>" + f + "</li>"; }).join("") + "</ul>"
            : "") +
          (item.hint ? "<p>适用题型：" + item.hint + "</p>" : "");
        b.appendChild(fly);
        /* 浮层用 fixed 定位，按按钮位置贴到侧栏右侧，避免被侧栏裁剪 */
        b.addEventListener("mouseenter", function () {
          var r = b.getBoundingClientRect();
          fly.classList.add("show");
          /* 先显示再量尺寸，钳制进视口：窄窗口时左移/上移，不出界 */
          var w = fly.offsetWidth || 296;
          var h = fly.offsetHeight || 150;
          var left = Math.round(r.right + 10);
          if (left + w > window.innerWidth - 8) left = window.innerWidth - 8 - w;
          if (left < 8) left = 8;
          var top = Math.round(r.top - 6);
          if (top + h > window.innerHeight - 12) top = window.innerHeight - 12 - h;
          fly.style.left = left + "px";
          fly.style.top = Math.max(12, top) + "px";
        });
        b.addEventListener("mouseleave", function () { fly.classList.remove("show"); });
        b.addEventListener("click", function () {
          S.genre = item.id;
          $$(".chip", box).forEach(function (x) {
            x.classList.toggle("active", x.dataset.genre === item.id);
          });
          updateGradeCard();
          if (S.demo) {
            /* 演示样例保持原样，只用于展示；不因切换体裁而被清空 */
            return;
          }
          if (S.result && S.result.meta) $("#rMeta").textContent = S.result.meta;
          invalidateStale("体裁");
        });
        box.appendChild(b);
      });
    });
  }

  /* ---------------- 左侧：年级 ---------------- */
  function initGrades() {
    var sel = $("#gradeSelect"), menu = $("#gradeMenu"), trigger = $("#gradeTrigger");
    sel.innerHTML = "";
    ZP.GRADES.forEach(function (g) {
      var o = document.createElement("option"); o.value = g.id; o.textContent = g.name; sel.appendChild(o);
    });
    sel.value = S.grade;
    renderGradeMenu();

    trigger.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = menu.hidden;
      menu.hidden = !open;
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        renderGradeMenu();
        var r = trigger.getBoundingClientRect();
        var top = Math.min(r.bottom + 5, window.innerHeight - Math.min(360, window.innerHeight - 100) - 12);
        menu.style.left = (r.left) + "px";
        menu.style.top = Math.max(10, top) + "px";
      }
    });
    menu.addEventListener("mouseover", function (e) {
      var item = e.target.closest(".grade-option"); if (!item) return;
      var fly = item.querySelector(".grade-fly"); if (!fly) return;
      var r = item.getBoundingClientRect();
      fly.style.left = Math.min(window.innerWidth - 322, r.right + 8) + "px";
      fly.style.top = Math.max(10, Math.min(window.innerHeight - fly.offsetHeight - 10, r.top - 2)) + "px";
    });
    menu.addEventListener("click", function (e) {
      var item = e.target.closest("[data-grade]"); if (!item) return;
      applyGrade(item.dataset.grade); menu.hidden = true; trigger.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest("#gradePicker")) { menu.hidden = true; trigger.setAttribute("aria-expanded", "false"); }
    });
    sel.addEventListener("change", function () { applyGrade(sel.value); });
  }

  function renderGradeMenu() {
    var menu = $("#gradeMenu"); if (!menu) return;
    menu.innerHTML = ZP.GRADES.map(function (g) {
      return '<button type="button" class="grade-option' + (g.id === S.grade ? " active" : "") + '" data-grade="' + g.id + '">' +
        '<span><b>' + g.name + '</b><em>' + g.words[0] + '–' + g.words[1] + ' 字</em></span>' +
        '<div class="grade-fly"><header><strong>' + g.name + '写作要求</strong><i>' + g.words[0] + '–' + g.words[1] + ' 字</i></header>' +
        '<ul>' + g.reqs.map(function (r) { return '<li>' + r + '</li>'; }).join("") + '</ul>' +
        '<p>' + g.rule + '</p></div></button>';
    }).join("");
  }

  function applyGrade(id) {
    S.grade = id; $("#gradeSelect").value = id;
    updateGradeCard(); renderDims(); renderGradeMenu(); invalidateStale("年级");
  }

  function updateGradeCard() {
    var g = ZP.getGrade(S.grade);
    /* 写作要求只在年级下拉的悬浮卡里展示，左侧不再重复一栏 */
    if ($("#gradeTriggerText")) $("#gradeTriggerText").textContent = g.name;
    if ($("#gradeTriggerMeta")) $("#gradeTriggerMeta").textContent = g.words[0] + "–" + g.words[1] + " 字";
  }

  /* ---------------- 四维权重 ---------------- */
  function renderDims() {
    var box = $("#dims");
    var g = ZP.getGrade(S.grade);
    box.innerHTML = "";
    ZP.DIMS.forEach(function (d) {
      var wrap = document.createElement("div");
      wrap.className = "dim";
      wrap.style.setProperty("--c", d.color);
      wrap.dataset.key = d.key;
      wrap.innerHTML =
        '<div class="dim-head">' +
          '<i class="dim-dot"></i>' +
          '<span class="dim-name">' + d.name + "</span>" +
          '<span class="dim-val">' + S.weights[d.key] + "<small>分</small></span>" +
        "</div>" +
        '<input type="range" class="range" min="5" max="70" step="1" value="' + S.weights[d.key] + '" aria-label="' + d.name + '权重">' +
        '<p class="dim-req">' + (g.dimReq[d.key] || d.desc) + "</p>";
      var input = $(".range", wrap);
      input.style.setProperty("--p", ((S.weights[d.key] - 5) / 65 * 100) + "%");
      input.addEventListener("input", function () { setWeight(d.key, Number(input.value)); });
      box.appendChild(wrap);
    });
    updateWeightDisplay();
  }

  function updateWeightDisplay() {
    var total = ZP.DIMS.reduce(function (s, d) { return s + S.weights[d.key]; }, 0);
    $("#weightTotal").textContent = total;
    $$(".dim", $("#dims")).forEach(function (w) {
      var k = w.dataset.key;
      $(".dim-val", w).innerHTML = S.weights[k] + "<small>分</small>";
      var r = $(".range", w);
      r.value = S.weights[k];
      r.style.setProperty("--p", ((S.weights[k] - 5) / 65 * 100) + "%");
    });
  }

  /**
   * 拖动任意一项，其余三项按原比例此消彼长，合计恒为 100
   */
  function setWeight(key, val) {
    val = Math.max(5, Math.min(70, Math.round(val)));
    var others = ZP.DIMS.map(function (d) { return d.key; }).filter(function (k) { return k !== key; });
    var MIN = 5;
    var remain = 100 - val;

    // 每项保底 MIN，余量按原有「超出保底部分」比例分配
    var baseSum = others.reduce(function (s, k) { return s + MIN; }, 0);
    var extraPool = Math.max(0, remain - baseSum);
    var curExtra = others.reduce(function (s, k) { return s + Math.max(0, S.weights[k] - MIN); }, 0);

    var alloc = {}, used = 0;
    others.forEach(function (k) {
      var share = curExtra > 0 ? Math.max(0, S.weights[k] - MIN) / curExtra : 1 / others.length;
      var raw = MIN + extraPool * share;
      alloc[k] = Math.floor(raw);
      alloc["_" + k] = raw - Math.floor(raw);
      used += alloc[k];
    });

    var left = remain - used;
    var order = others.slice().sort(function (a, b) { return alloc["_" + b] - alloc["_" + a]; });
    var i = 0;
    while (left > 0) {
      alloc[order[i % order.length]] += 1;
      left--; i++;
      if (i > 200) break;
    }

    S.weights[key] = val;
    others.forEach(function (k) { S.weights[k] = Math.max(MIN, alloc[k]); });

    // 兜底：保证严格等于 100
    var total = ZP.DIMS.reduce(function (s, d) { return s + S.weights[d.key]; }, 0);
    if (total !== 100) S.weights[others[0]] += (100 - total);

    updateWeightDisplay();
    scheduleRescore();
  }

  var rescoreTimer = null;
  function scheduleRescore() {
    /* 演示样例保持固定的 66 分，避免总评文字与分数脱节；
       真实批改结果才随权重实时重算 */
    if (!S.result || S.demo) return;
    clearTimeout(rescoreTimer);
    rescoreTimer = setTimeout(rescore, 180);
  }

  function rescore() {
    if (!S.result) return;
    var sum = 0;
    ZP.DIMS.forEach(function (d) {
      var hit = (S.result.dims || []).filter(function (x) { return x.key === d.key; })[0];
      sum += (hit ? hit.score : 0) * S.weights[d.key];
    });
    var score = Math.max(0, Math.min(100, Math.round(sum / 100)));
    var lv = ZP.levelOf(score, S.result.grade || S.grade);

    /* 权重变化本身也必须重渲染：否则报告里的 /30 /25 分母会停留在旧值 */
    var sig = ZP.DIMS.map(function (d) { return S.weights[d.key]; }).join("-") +
      "|" + score + "|" + lv.name;
    if (sig === S.result.__sig) return;

    S.result.score = score;
    S.result.level = lv.name;
    S.result.levelCls = lv.cls;
    S.result.__sig = sig;
    R.report(S.result);
    paintStaleChip();
  }

  /* ---------------- 手风琴 ---------------- */
  function initAccordion() {
    var acc = $("#settingsAcc"), head = $("#accToggle");
    head.addEventListener("click", function () {
      var open = acc.classList.toggle("open");
      head.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        /* 展开后滚动到「能看完整四维」的位置：底部对齐可见区下沿 */
        setTimeout(function () {
          var sc = document.querySelector(".side-scroll");
          if (!sc) return;
          var need = acc.offsetTop + acc.querySelector(".acc-body").scrollHeight;
          var target = Math.max(0, need - sc.clientHeight + 16);
          sc.scrollTo({ top: target, behavior: "smooth" });
        }, 320);
      }
    });
  }

  function initConfigAccordion() {
    var acc = $("#cfgSection"), head = $("#cfgToggle");
    if (!acc || !head) return;
    function openCfg(tab) {
      acc.classList.add("open"); head.setAttribute("aria-expanded", "true");
      if (tab) switchCfgTab(tab);
      setTimeout(function () {
        var sc = document.querySelector(".side-scroll");
        if (sc) sc.scrollTo({ top: Math.max(0, acc.offsetTop - 8), behavior: "smooth" });
      }, 160);
    }
    head.addEventListener("click", function () {
      var open = acc.classList.toggle("open"); head.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) openCfg("api");
    });
    Array.prototype.forEach.call(document.querySelectorAll(".cfg-tabs button"), function (b) {
      b.addEventListener("click", function () { switchCfgTab(b.dataset.cfgTab); });
    });
    var jump = $("#jumpCfg"); if (jump) jump.addEventListener("click", function () { openCfg("api"); });
    window.__openCfg = openCfg;
  }

  function switchCfgTab(id) {
    Array.prototype.forEach.call(document.querySelectorAll(".cfg-tabs button"), function (b) { b.classList.toggle("active", b.dataset.cfgTab === id); });
    Array.prototype.forEach.call(document.querySelectorAll(".cfg-pane"), function (p) { p.classList.toggle("active", p.dataset.cfgPane === id); });
  }

  function openAccordion() {
    var acc = $("#settingsAcc");
    if (!acc.classList.contains("open")) {
      acc.classList.add("open");
      $("#accToggle").setAttribute("aria-expanded", "true");
    }
  }

  /* ---------------- 接口配置 ---------------- */
  function initConfig() {
    ZP.loadConfig();
    var sel = $("#apiProvider");
    sel.innerHTML = "";
    ZP.PROVIDERS.forEach(function (p) {
      var o = document.createElement("option");
      o.value = p.id;
      o.textContent = p.name;
      sel.appendChild(o);
    });

    var cfg = ZP.config;
    sel.value = cfg.provider || "deepseek";
    $("#apiBase").value = cfg.base || "";
    $("#apiModel").value = cfg.model || "";
    $("#apiKey").value = cfg.key || "";
    $("#ocrEndpoint").value = cfg.ocr || "";

    /* 生成参数：温度滑块 + 思考模式 */
    var tempEl = $("#apiTemp");
    if (tempEl) {
      var t = typeof cfg.temperature === "number" ? cfg.temperature : 0.3;
      tempEl.value = t;
      paintTemp(t);
      tempEl.addEventListener("input", function () { paintTemp(parseFloat(tempEl.value)); });
      tempEl.addEventListener("change", function () {
        paintTemp(parseFloat(tempEl.value));
        ZP.saveConfig({ temperature: parseFloat(tempEl.value) });
      });
    }
    paintThink(cfg.noThink !== false);

    sel.addEventListener("change", function () {
      var p = ZP.PROVIDERS.filter(function (x) { return x.id === sel.value; })[0];
      if (p) {
        $("#apiBase").value = p.base;
        $("#apiModel").value = p.model;
        persistApi();
      }
    });

    ["#apiBase", "#apiModel", "#apiKey"].forEach(function (id) {
      $(id).addEventListener("change", persistApi);
      $(id).addEventListener("blur", persistApi);
    });

    $("#ocrEndpoint").addEventListener("change", function () {
      ZP.saveConfig({ ocr: $("#ocrEndpoint").value.trim() });
      updateOcrState();
    });

    /* ---- 图片识别方式：视觉模型直读 / 本地 OCR ---- */
    var presetSel = $("#visionPreset");
    presetSel.innerHTML = "";
    ZP.VISION_MODELS.forEach(function (m) {
      var o = document.createElement("option");
      o.value = m.id;
      o.textContent = m.name;
      presetSel.appendChild(o);
    });

    var savedPreset = ZP.VISION_MODELS.filter(function (m) {
      return (m.base || "") === (cfg.visionBase || "") && (m.model || "") === (cfg.visionModel || "");
    })[0];
    presetSel.value = savedPreset ? savedPreset.id : "same";
    $("#visionModel").value = cfg.visionModel || "";
    $("#visionBase").value = cfg.visionBase || "";
    /* 内置 OCR 上线后一次性切换：老用户此前存的是 "vision"，
       若不迁移就永远走不到内置 OCR，等于这个能力对老用户不存在。
       迁移只做一次，之后用户自己切换的选择会照常保存。 */
    var wantMode = cfg.imageMode;
    if (ZP.hasBuiltinOcr() && !cfg.ocrBuiltinMigrated) {
      if (!wantMode || wantMode === "vision") wantMode = "builtin";
      ZP.saveConfig({ ocrBuiltinMigrated: true });
    }
    /* 没保存过选择时：安装版默认用内置 OCR（无需任何配置），浏览器版退回视觉直读 */
    applyOcrMode(wantMode || (ZP.hasBuiltinOcr() ? "builtin" : "vision"), true);

    function refreshVisionHint() {
      var b = (ZP.config.visionBase || "").trim();
      if (b) {
        $("#visionNote").textContent = "图片将发往：" + b + "（与主接口不同）";
      } else {
        $("#visionNote").textContent = "图片将发往主接口：" + ((ZP.config.base || "").trim() || "未填写") +
          "；模型名留空则用主模型。";
      }
    }

    presetSel.addEventListener("change", function () {
      var m = ZP.VISION_MODELS.filter(function (x) { return x.id === presetSel.value; })[0];
      if (!m) return;
      ZP.saveConfig({ visionBase: m.base || "", visionModel: m.model || "" });
      $("#visionBase").value = m.base || "";
      $("#visionModel").value = m.model || "";
      $("#visionNote").textContent = m.note;
      refreshVisionHint();
      updateVisionState();
    });

    $("#visionModel").addEventListener("change", persistVision);
    $("#visionModel").addEventListener("blur", persistVision);
    $("#visionBase").addEventListener("change", persistVision);
    $("#visionBase").addEventListener("blur", persistVision);

    $("#visionSync").addEventListener("click", function () {
      ZP.saveConfig({ visionBase: "", visionModel: "" });
      $("#visionBase").value = "";
      $("#visionModel").value = ZP.config.model || "";
      presetSel.value = "same";
      refreshVisionHint();
      updateVisionState();
      toast("已让视觉模型沿用主接口地址与模型名。", "ok");
    });

    $("#visionTest").addEventListener("click", testVision);
    refreshVisionHint();

    Array.prototype.forEach.call(document.querySelectorAll("#ocrMode button"), function (b) {
      b.addEventListener("click", function () {
        applyOcrMode(b.dataset.mode);
      });
    });

    $("#keyEye").addEventListener("click", function () {
      var i = $("#apiKey");
      i.type = i.type === "password" ? "text" : "password";
    });

    $("#apiTest").addEventListener("click", testApi);
    $("#ocrTest").addEventListener("click", testOcr);
    $("#cfgHelp").addEventListener("click", function () { openModal("api"); });
    $("#ocrHelp").addEventListener("click", function () { openModal("ocr"); });
    $("#emptyConfig").addEventListener("click", function () { openModal("api"); });

    updateApiState();
    updateOcrState();
    updateVisionState();
  }

  function persistVision() {
    ZP.saveConfig({
      visionModel: $("#visionModel").value.trim(),
      visionBase: $("#visionBase").value.trim()
    });
    var b = (ZP.config.visionBase || "").trim();
    var note = $("#visionNote");
    if (note) {
      note.textContent = b
        ? "图片将发往：" + b + "（与主接口不同）"
        : "图片将发往主接口：" + ((ZP.config.base || "").trim() || "未填写") + "；模型名留空则用主模型。";
    }
    updateVisionState();
  }

  function applyOcrMode(mode, silent) {
    /* 三种识别方式：内置 OCR（随软件启动）/ 视觉模型直读 / 外部 OCR 服务 */
    var m = (mode === "local" || mode === "builtin") ? mode : "vision";
    ZP.saveConfig({ imageMode: m });
    Array.prototype.forEach.call(document.querySelectorAll("#ocrMode button"), function (b) {
      b.classList.toggle("active", b.dataset.mode === m);
    });
    $("#ocrLocalBox").hidden = m !== "local";
    $("#ocrVisionBox").hidden = m !== "vision";
    var builtinBox = $("#ocrBuiltinBox");
    if (builtinBox) builtinBox.hidden = m !== "builtin";
    updateOcrState();
    updateVisionState();
    if (!silent && m === "vision") {
      toast("已切换为视觉模型直读：上传图片后直接批改，无需本地 OCR。", "ok");
    }
    if (!silent && m === "builtin") {
      toast(ZP.hasBuiltinOcr()
        ? "已切换为内置 OCR：随软件启动，无需额外配置。"
        : "当前版本未内置 OCR 引擎，请改用视觉直读或填写外部服务地址。", "ok");
    }
  }

  function updateVisionState() {
    var el = $("#visionState");
    if (!el) return;
    var ok = ZP.hasVision();
    el.textContent = ok ? (ZP.config.visionKey ? "已配置" : "复用主 Key") : "待填写 Key";
    el.className = "cfg-state" + (ok ? " on" : "");
  }

  async function testVision() {
    persistVision();
    var btn = $("#visionTest");
    if (!ZP.hasVision()) { toast("请先填写视觉模型名，以及接口 Key。", "err"); return; }
    btn.disabled = true;
    btn.textContent = "读图中…";
    try {
      /* 用一张带文字的小图验证是否真的看得到图 */
      var cv = document.createElement("canvas");
      cv.width = 420; cv.height = 120;
      var c = cv.getContext("2d");
      c.fillStyle = "#fff"; c.fillRect(0, 0, 420, 120);
      c.fillStyle = "#111"; c.font = "bold 44px sans-serif";
      c.textAlign = "center"; c.fillText("笔墨生香", 210, 78);
      var probe = cv.toDataURL("image/jpeg", 0.9);

      var out = await ZP.chat([
        { role: "user", content: [
          { type: "text", text: "只回复图片里的四个汉字，不要其它任何内容。" },
          { type: "image_url", image_url: { url: probe } }
        ] }
      ], { vision: true, temperature: 0, maxTokens: 30, timeout: 60000, noJsonForVision: true });

      var got = String(out || "").replace(/[\s　]/g, "");
      if (got.indexOf("笔墨生香") >= 0) {
        $("#visionState").textContent = "读图正常";
        $("#visionState").className = "cfg-state on";
        toast("视觉模型可用，能正确读取图片。", "ok");
      } else {
        toast("模型有响应，但未能正确读图（返回：" + got.slice(0, 20) + "）。请换用 VL 模型。", "err");
      }
    } catch (e) {
      $("#visionState").textContent = "不可用";
      $("#visionState").className = "cfg-state bad";
      toast("视觉模型测试失败：" + e.message, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "测试读图";
    }
  }

  /* 温度滑块：实时提示分值，并按区间给出建议 */
  function paintTemp(v) {
    var el = $("#tempVal"), hint = $("#tempHint"), range = $("#apiTemp");
    if (el) el.textContent = (Math.round(v * 100) / 100).toFixed(2);
    if (range) {
      /* 已填充部分用强调色，未填充保持浅灰 */
      var pct = (v / 1) * 100;
      range.style.background = "linear-gradient(90deg,#b9703f 0%," +
        "#b9703f " + pct + "%,#ece5d6 " + pct + "%,#ece5d6 100%)";
    }
    if (hint) {
      var txt;
      if (v <= 0.15) txt = "极稳模式：措辞最统一，但批注容易模板化，建议仅在需要完全可复现时使用。";
      else if (v < 0.5) txt = "批改建议区间：措辞稳定、批注具体，评分一致性好。";
      else txt = "偏高：批注措辞更灵活，但分数与措辞每次可能有波动，不建议用于正式批改。";
      hint.textContent = txt;
      hint.className = "param-hint" + (v >= 0.5 ? " warn" : "");
    }
  }

  /* 思考模式：优先速度 / 优先质量 */
  function paintThink(fast) {
    var box = $("#thinkMode"), val = $("#thinkVal"), hint = $("#thinkHint");
    if (box) {
      Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) {
        b.classList.toggle("active", (b.dataset.think === "fast") === !!fast);
      });
    }
    if (val) val.textContent = fast ? "优先速度" : "优先质量";
    if (hint) {
      hint.textContent = fast
        ? "关闭深度思考，直接产出批改内容。批改速度快约 5–8 倍，适合结构化输出任务。"
        : "让模型先推理再作答。更细致但明显更慢，适合需要深度分析的场景（部分模型不支持该参数时会自动降级）。";
    }
    ZP.saveConfig({ noThink: !!fast });
  }

  function initThinkMode() {
    var box = $("#thinkMode");
    if (!box) return;
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-think]");
      if (!b) return;
      paintThink(b.dataset.think === "fast");
      toast(b.dataset.think === "fast"
        ? "已切换为优先速度：关闭深度思考，批改更快。"
        : "已切换为优先质量：模型会先推理再作答，耗时更长。", "ok");
    });
  }

  function persistApi() {
    ZP.saveConfig({
      provider: $("#apiProvider").value,
      base: $("#apiBase").value.trim(),
      model: $("#apiModel").value.trim(),
      key: $("#apiKey").value.trim()
    });
    updateApiState();
    /* 视觉模型沿用主接口时，提示里的地址要跟着变 */
    if (!(ZP.config.visionBase || "").trim()) {
      var note = $("#visionNote");
      if (note) {
        note.textContent = "图片将发往主接口：" + ((ZP.config.base || "").trim() || "未填写") +
          "；模型名留空则用主模型。";
      }
    }
    updateVisionState();
  }

  function updateApiState() {
    var el = $("#apiState");
    if (ZP.hasKey()) {
      el.textContent = "已配置";
      el.className = "cfg-state on";
    } else {
      el.textContent = "未配置";
      el.className = "cfg-state";
    }
  }

  function updateOcrState() {
    var el = $("#ocrState");
    if (!el) return;
    /* 顶部状态只反映「当前正在用哪种方式」，避免与内层状态互相矛盾 */
    var raw = ZP.config.imageMode;
    var mode = (raw === "local" || raw === "builtin") ? raw : "vision";
    if (mode === "builtin") {
      var has = ZP.hasBuiltinOcr();
      el.textContent = has ? "内置 · 随软件启动" : "未内置";
      el.className = "cfg-state" + (has ? " on" : " bad");
    } else if (mode === "local") {
      var on = !!(ZP.config.ocr || "").trim();
      el.textContent = on ? "外部 OCR" : "未填地址";
      el.className = "cfg-state" + (on ? " on" : " bad");
    } else {
      el.textContent = "视觉直读";
      el.className = "cfg-state on";
    }
  }

  async function testApi() {
    persistApi();
    if (!ZP.hasKey()) { toast("请先填写 API Key。", "err"); return; }
    var btn = $("#apiTest");
    btn.disabled = true;
    btn.textContent = "连接中…";
    try {
      await ZP.chat([{ role: "user", content: "只回复两个字：可用" }],
        { maxTokens: 16, temperature: 0, timeout: 45000 });
      $("#apiState").textContent = "连接正常";
      $("#apiState").className = "cfg-state on";
      toast("接口连接成功，模型可用。", "ok");
    } catch (e) {
      $("#apiState").textContent = "连接失败";
      $("#apiState").className = "cfg-state bad";
      toast(e.message, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "测试连接";
    }
  }

  async function testOcr() {
    ZP.saveConfig({ ocr: $("#ocrEndpoint").value.trim() });
    var btn = $("#ocrTest");
    btn.disabled = true;
    btn.textContent = "检测中…";
    try {
      await ZP.testOCR();
      $("#ocrState").textContent = "已连通";
      $("#ocrState").className = "cfg-state on";
      toast("OCR 服务已就绪。", "ok");
    } catch (e) {
      $("#ocrState").textContent = "未连通";
      $("#ocrState").className = "cfg-state bad";
      toast("OCR 服务未响应：" + e.message, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "测试识别";
    }
  }

  /* ---------------- 图片上传 ---------------- */
  var DZ_HTML = "";

  /* 复原上传区：任何失败/重置路径都回到干净的空状态 */
  function resetDropzone() {
    var inner = $("#dzInner");
    if (!inner) return;
    if (DZ_HTML) inner.innerHTML = DZ_HTML;
    inner.style.display = "";
    inner.hidden = false;
    var prev = $("#dzPreview");
    if (prev) prev.hidden = true;
    var img = $("#previewImg");
    if (img) img.removeAttribute("src");
  }

  function initUpload() {
    var dz = $("#dropzone"), input = $("#fileInput");
    DZ_HTML = $("#dzInner").innerHTML;

    dz.addEventListener("click", function (e) {
      if (e.target.closest("#dzRemove")) return;
      input.click();
    });
    dz.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
    });

    input.addEventListener("change", function () {
      if (input.files && input.files.length) handleFiles(input.files);
      input.value = "";
    });

    /* 只有「从系统里拖进来的文件」才当作上传。
       页面内拖动图片/文字时 dataTransfer.types 里是 "text/uri-list" 之类，
       没有 "Files"；此前不区分，误拖本页图片松手就会触发上传。 */
    function isFileDrag(e) {
      var dt = e.dataTransfer;
      if (!dt) return false;
      var t = dt.types;
      if (!t) return false;
      for (var i = 0; i < t.length; i++) {
        if (t[i] === "Files") return true;
      }
      return false;
    }

    ["dragenter", "dragover"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) {
        if (!isFileDrag(e)) return;      /* 页面内拖动：不拦截，也不高亮 */
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        dz.classList.add("drag");
      });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dz.classList.remove("drag");
      });
    });
    dz.addEventListener("drop", function (e) {
      if (!isFileDrag(e)) return;        /* 关键：非文件拖放直接放行 */
      e.preventDefault();
      dz.classList.remove("drag");
      var fs = e.dataTransfer && e.dataTransfer.files;
      if (fs && fs.length) handleFiles(fs);
    });

    /* 整个画板也接受从系统拖入的文件（同样只认 Files） */
    var stage = $(".stage");
    ["dragover", "dragenter"].forEach(function (ev) {
      stage.addEventListener(ev, function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      });
    });
    stage.addEventListener("drop", function (e) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      var fs = e.dataTransfer && e.dataTransfer.files;
      if (fs && fs.length) handleFiles(fs);
    });

    /* 原稿图、缩略图禁止被浏览器当成拖拽源：
       否则按住图片一拖，松手就把「这张图」当成文件又上传一次 */
    document.addEventListener("dragstart", function (e) {
      var t = e.target;
      if (t && t.tagName === "IMG" && t.closest && t.closest(".stage, .thumb-strip, .dropzone")) {
        e.preventDefault();
      }
    });

    /* 多图模式下由缩略图右上角的 × 单页删除，旧的单图删除按钮已移除 */

    /* 统一空值保护：任一元素缺失都不再中断后续初始化 */
    function on(sel, ev, fn) {
      var el = typeof sel === "string" ? $(sel) : sel;
      if (el) el.addEventListener(ev, fn);
      return el;
    }

    /* 载入演示：入口在报告空状态与画板空状态两处，
       画板空状态会随渲染重建，故用事件委托统一处理 */
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("#demoBtn, [data-demo]");
      if (!t) return;
      e.preventDefault();
      loadDemo();
    });
    on("#resetBtn", "click", resetAll);

    initThumbStrip();
    on("#historyBtn", "click", function () { if (ZP.History) ZP.History.open(); });
    on("#exportHtmlBtn", "click", exportReport);
    on("#exportPdfBtn", "click", exportPdf);
    on("#nextEssayBtn", "click", startNextEssay);
    initDocQueue();
  }

  /* 多图上传：依次压缩并追加，保持拖入顺序 */
  async function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    var imgs = files.filter(function (f) { return /^image\//.test(f.type); });
    if (!imgs.length) { toast("请上传图片文件（JPG / PNG / WEBP）。", "err"); return; }
    if (imgs.length < files.length) toast("已跳过 " + (files.length - imgs.length) + " 个非图片文件。");

    var inner = $("#dzInner");
    inner.innerHTML = '<p class="dz-title">正在压缩 ' + imgs.length + ' 张…</p>' +
      '<p class="dz-sub">长边压缩至 1800px</p>';

    var added = 0, failed = 0;
    for (var i = 0; i < imgs.length; i++) {
      try {
        var img = await ZP.compressImage(imgs[i], { maxSide: 1800, quality: 0.86 });
        S.images.push(img);
        added++;
      } catch (e) { failed++; }
    }

    if (!added) {
      resetDropzone();
      renderThumbs();
      toast(failed ? "图片读取失败，请换一张图片。" : "没有可用图片。", "err");
      return;
    }

    /* 追加图片时不能无条件清空结果：
       若这份作文已经批改过，直接覆盖会让报告凭空消失。
       处理策略：保留旧结果，标记为「过期」，并明确提示重新批改。 */
    var hadResult = !!(S.result && !S.demo);
    /* 先把过期标记打上，后面的渲染才能读到最后的状态 */
    if (hadResult) S.result.stale = { reason: "原稿图片" };

    S.image = S.images[0];
    S.imgPage = 0;
    S.text = "";
    $("#essayText").value = "";
    $("#textCount").textContent = "0 字";
    S.view = "image";
    leaveDemo();

    if (hadResult) {
      /* 保留批改结果，等用户主动点「开始 AI 批改」再覆盖 */
      try { syncCurrentDoc(); saveDocs(); } catch (e) { /* 存不下不影响当前画面 */ }
      paintStaleChip();
    } else {
      clearResult();
    }

    inner.hidden = true;
    $("#dzInner").style.display = "none";
    renderThumbs();

    $("#stageTitle").textContent = S.images.length > 1
      ? "原稿 · 共 " + S.images.length + " 页"
      : (S.images[0].name || "作文原稿");
    if (hadResult) {
      /* 已有报告：只把画板换成新原稿，报告保持不动（标记过期即可） */
      R.imageSheet(S.image.dataUrl, S.image, S.result);
      R.report(S.result);
      $("#sourceChip").innerHTML = "<i></i>原稿已更新 · 待重新批改";
      paintStaleChip();
    } else {
      $("#sourceChip").innerHTML = "<i></i>原稿图片";
      refreshPending();
    }

    syncCurrentDoc();
    saveDocs();
    renderDocQueue();
    if (hadResult) {
      toast("已加入 " + added + " 张图片，原批改结果仍保留；点「开始 AI 批改」可重新生成。", "warn");
    } else {
      toast(added > 1 ? "已载入 " + added + " 张原稿，按顺序合为一份作文。"
                      : "图片已压缩并载入，确认参数后开始批改。", "ok");
    }
  }

  /* 缩略图：点击切换预览、右上角删除 */
  function renderThumbs() {
    var strip = $("#thumbStrip");
    var inner = $("#dzInner");
    if (!strip) return;

    if (!S.images.length) {
      strip.hidden = true;
      strip.innerHTML = "";
      if (inner) { inner.hidden = false; inner.style.display = ""; }
      return;
    }

    strip.hidden = false;
    if (inner) { inner.hidden = true; inner.style.display = "none"; }

    strip.innerHTML = S.images.map(function (im, i) {
      var nm = (im.name || ("第" + (i + 1) + "页")).replace(/^\s+|\s+$/g, "");
      return '<div class="thumb' + (im === S.image ? " active" : "") + '" data-i="' + i + '" title="' + R.esc(nm) + '">' +
        '<span class="thumb-dot"></span>' +
        '<span class="thumb-name">' + R.esc(nm) + "</span>" +
        '<span class="thumb-pg">' + (i + 1) + " / " + S.images.length + "</span>" +
        '<button type="button" class="del" data-del="' + i + '" aria-label="删除第' + (i + 1) + '页">×</button>' +
      "</div>";
    }).join("");
  }

  function initThumbStrip() {
    var strip = $("#thumbStrip");
    if (!strip) return;
    strip.addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]");
      if (del) {
        e.stopPropagation();
        removeImage(Number(del.dataset.del));
        return;
      }
      var th = e.target.closest(".thumb");
      if (!th) return;
      var thIdx = Number(th.dataset.i);
      S.image = S.images[thIdx];
      /* 必须同步当前页号：否则随后用「上一页/下一页」按钮或导出时，
         页号仍停在旧值，会出现跳页、页码错位 */
      S.imgPage = thIdx;
      renderThumbs();
      $("#stageTitle").textContent = S.images.length > 1
        ? "原稿 · 共 " + S.images.length + " 页" : (S.image.name || "作文原稿");
      if (!S.result) refreshPending();
      else if (S.view === "image") R.imageSheet(S.image.dataUrl, S.image, S.result);
    });

  }

  function removeImage(i) {
    if (!S.images[i]) return;
    S.images.splice(i, 1);
    if (!S.images.length) {
      S.image = null;
      renderThumbs();
      clearImage();
      return;
    }
    S.image = S.images[0];
    renderThumbs();
    if (!S.result) refreshPending();
    else toast("已移除一页，报告仍对应移除前的内容，建议重新批改。");
  }

  function clearImage() {
    S.image = null;
    S.view = "text";
    resetDropzone();
    $("#stageTitle").textContent = "等待作文原稿";
    $("#sourceChip").innerHTML = "<i></i>空白画板";
    if (S.demo) {
      S.demo = false;
      S.result = null;
    }
    if (!S.text) {
      S.result = null;
      R.emptyPaper();
      R.emptyReport();
      syncSeg();
    } else {
      refreshPending();
    }
  }

  /* ---------------- 文本输入 ---------------- */
  function initText() {
    var ta = $("#essayText");
    /* 稿源文本默认折叠，避免首屏拥挤 */
    /* 稿源文本折叠：只绑定一次，避免点一下又被第二次切换回来 */
    var st = $("#sourceToggle"), sb = $("#sourceBody");
    if (st && sb) st.addEventListener("click", function () {
      var open = sb.hidden;
      sb.hidden = !open;
      st.setAttribute("aria-expanded", open ? "true" : "false");
      var box = document.querySelector("#inlineSource");
      if (box) box.classList.toggle("open", open);
      var em = st.querySelector("em");
      if (em) em.textContent = open ? "点击收起" : "可选 · 点击展开";
      if (open) ta.focus();
    });
    var timer = null;
    ta.addEventListener("input", function () {
      S.text = ta.value;
      $("#textCount").textContent = ZP.countChars(ta.value) + " 字";
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (!ta.value.trim()) return;
        leaveDemo();
        clearResult();
        S.title = headTitle(ta.value);
        S.view = "text";
        $("#stageTitle").textContent = S.title;
        $("#sourceChip").innerHTML = "<i></i>文本输入";
        R.pending();
        R.emptyReport();
        syncSeg();
        syncCurrentDoc();
        renderDocQueue();
      }, 420);
    });

    $("#clearText").addEventListener("click", function () {
      ta.value = "";
      S.text = "";
      $("#textCount").textContent = "0 字";
      setTimeout(function () { syncCurrentDoc(); renderDocQueue(); }, 0);
      if (!S.image) {
        S.result = null;
        $("#stageTitle").textContent = "等待作文原稿";
        $("#sourceChip").innerHTML = "<i></i>空白画板";
        R.emptyPaper();
        R.emptyReport();
      }
    });
  }

  /* ---------------- 视图切换 / 缩放 / 批注开关 ---------------- */
  function syncSeg() {
    var has = !!(S.image && S.result);
    $("#viewSeg").hidden = !has;
    $("#viewDivider").hidden = !has;
    if (!has) return;
    $$("#viewSeg button").forEach(function (b) {
      b.classList.toggle("active", b.dataset.view === S.view);
    });
  }

  /* 批注微调后的持久化：队列与历史都要跟着更新，刷新后位置不丢 */
  ZP.onAnnotAdjust = function (res) {
    try {
      var cur = S.docs && S.docs[S.activeDoc];
      if (cur && res) cur.result = res;
      saveDocs();
      if (res) ZP.History.patchByDoc(res.docId, { annotations: res.annotations });
    } catch (e) { /* 存不下不影响当前画面 */ }
  };

  /* 左侧功能栏的耗时与用量：批改完成后出现在「开始 AI 批改」上方
     保留分步明细 + 彩色进度条，宽度按 207px 侧栏紧凑排布 */
  /* 批改阶段的最小集合：模型一次返回时，某些阶段没真正跑，
     就按权重把总耗时分配下去，避免出现 0.0s 的空阶段。 */
  var COST_STAGES = ["读图批改", "生成范文"];
  /* 固定两段；识别/OCR 等中间步骤统一并入「读图批改」，不再单独成列 */
  var costStages = COST_STAGES;

  /* trace 里的原始步骤名归并到上面两个阶段：
     续写补全属于批改过程、字数校准属于范文过程，都不单独成行，
     这样「批改中」与「完成后」的卡片结构完全一致，不会忽多忽少 */
  function costStageOf(step) {
    var s = String(step || "");
    if (s.indexOf("范文") >= 0 || s.indexOf("校准") >= 0) return "生成范文";
    return "读图批改";
  }

  /* 把 trace 聚合成固定的两行；缺失的用权重补时长，tokens 只统计真拿到的 */
  function costRowsByStage(trace, extraMs, w) {
    var agg = {};
    (trace || []).forEach(function (x) {
      var name = costStageOf(x.step);
      if (!agg[name]) agg[name] = { step: name, ms: 0, total: 0 };
      agg[name].ms += x.ms || 0;
      agg[name].total += x.total || 0;
    });
    return costStages.map(function (name) {
      var r = agg[name] || { step: name, ms: 0, total: 0 };
      return { step: name, ms: r.ms, total: r.total };
    });
  }

  var paintCostLive = null;   /* 批改中由 startTick 驱动 */

  /* 真正渲染耗时卡：mode = "live"（批改中）| "done"（完成） */
  function paintCost(box, data) {
    var tr = data.rows || [];
    var totalMs = data.totalMs || 0;
    var totalTok = data.totalTok || 0;
    var fmtN = function (n) {
      n = n || 0;
      return n >= 10000 ? (Math.round(n / 100) / 10) + "k" : String(n);
    };
    /* 均速只用真实用量与真实耗时算；含预估时不显示速度，避免出现 4000 t/s 这种虚高值 */
    var realTok = 0, realMs = 0;
    tr.forEach(function (x) {
      if (!x.estimated) { realTok += x.total || 0; realMs += x.ms || 0; }
    });
    var speed = (realTok > 0 && realMs > 200) ? Math.round(realTok / (realMs / 1000)) : 0;

    var maxMs = 1, maxTok = 1;
    tr.forEach(function (x) {
      maxMs = Math.max(maxMs, x.ms || 0);
      maxTok = Math.max(maxTok, x.total || 0);
    });

    /* 时长统一：超过 60 秒按分钟显示（如 2m 14s），不再只给秒数 */
    var fmtDur = function (ms, digits) {
      var sec = (ms || 0) / 1000;
      if (sec < 60) {
        var d = digits === undefined ? 1 : digits;
        return (Math.round(sec * Math.pow(10, d)) / Math.pow(10, d)) + "s";
      }
      var m = Math.floor(sec / 60);
      var rest = Math.round(sec - m * 60);
      if (rest === 60) { m += 1; rest = 0; }
      return m + "m " + rest + "s";
    };

    /* 横向长条布局：每段一列（名称 / 条 / 耗时 · tokens），
       段与段并排而不是上下堆叠，整体呈扁长卡片，更省侧栏纵向空间 */
    var rows = tr.map(function (x) {
      var wMs = Math.max(3, Math.round((x.ms || 0) / maxMs * 100));
      var wTok = Math.max(3, Math.round((x.total || 0) / maxTok * 100));
      var has = !!(x.total || 0);
      /* 状态：有真实数据→完成✓；批改中且尚无真实数据→进行中；否则未开始。
         预估出来的数字不算完成，避免刚开始就整排打勾 */
      var real = has && !x.estimated;
      var state = real ? "done" : (data.live ? "run" : "idle");
      var tokTxt = (!has && data.live)
        ? '<i class="sc-wait">—</i>'
        : (x.estimated ? '<i class="sc-wait">≈</i>' : "") + fmtN(x.total || 0);
      return '<div class="sc-col ' + state + '">' +
        '<span class="sc-name" title="' + R.esc(x.step || "") + '">' +
          '<i class="sc-dot ' + state + '">' + (state === "done" ? "✓" : "") + "</i>" +
          R.esc(x.step || "") +
        "</span>" +
        '<span class="sc-bar">' +
          '<b class="sc-bar-t" style="width:' + wMs + '%"></b>' +
          '<b class="sc-bar-k" style="width:' + wTok + '%"></b>' +
        "</span>" +
        '<span class="sc-meta"><b>' + fmtDur(x.ms, 1) + "</b><i>" + tokTxt + "</i></span>" +
      "</div>";
    }).join("");

    /* 页脚：预估费用 + 均速（均速只在有真实数据时出现） */
    var costYuan = totalTok * 2 / 1000000;
    var costTxt = costYuan >= 0.01 ? costYuan.toFixed(2) : costYuan.toFixed(3);
    var footBits = [];
    if (totalTok) footBits.push('<span class="sc-money">≈ ¥' + costTxt + "</span>");
    if (speed > 0) footBits.push('<span class="sc-spd2">' + fmtN(speed) + " t/s</span>");
    if (data.estimated && totalTok) footBits.push('<span class="sc-hint">含预估</span>');

    box.innerHTML =
      /* 汇总行：左标题，右侧「总耗时 · 总 tokens」一行放下 */
      '<div class="sc-head">' +
        '<span>' + (data.live ? "正在批改" : "本次批改") + "</span>" +
        '<em><b>' + fmtDur(totalMs, 1) + "</b><i>·</i>" +
          ((data.pending || !totalTok)
            ? '<i class="sc-wait">tokens 统计中</i>'
            : (data.estimated ? '<i class="sc-wait">≈</i>' : "") +
              '<b>' + fmtN(totalTok) + "</b>tokens") +
        "</em>" +
      "</div>" +
      (rows ? '<div class="sc-cols">' + rows + "</div>" : "") +
      (footBits.length ? '<div class="sc-foot2">' + footBits.join("") + "</div>" : "");
    box.className = "side-cost" + (data.live ? " live" : "");
    box.hidden = false;
  }

  /* 批改开始：先把卡片摆出来，按阶段权重分配，实时走条 */
  /**
   * 批改中实时卡片。
   * @param startedAt 开始时间
   * @param trace     当前这份的 trace 数组（与 ai.js 写入的同一引用），
   *                  每次刷新都从里面读取已完成的请求与真实 token 用量。
   */
  /**
   * 估算本次请求的输入侧 token 数（提示词 + 图片）。
   * 只用于「点击后立刻有数」的起步显示，收到真实 usage 后即被替换；
   * 中文按约 1.6 字/token 折算，图片按面积的经验值折算。
   */
  function estimatePromptTokens(opt) {
    opt = opt || {};
    var base = 1600;                       /* 系统提示 + JSON 结构说明的固定开销 */
    var textTok = Math.round(ZP.countChars(opt.text || "") / 1.6);
    var imgTok = 0;
    if (opt.vision) {
      var pages = Math.max(1, opt.pages || 1);
      /* 单页视觉输入约 1.1k tokens，多页递减（分辨率会下调） */
      imgTok = Math.round(1100 * pages * (pages === 1 ? 1 : 0.85));
    }
    return base + textTok + imgTok;
  }

  /**
   * @param startedAt 开始时间
   * @param trace     当前这份的 trace 数组（与 ai.js 写入的同一引用）
   * @param seed      可选：{ promptTokens, rate } —— 开始时就能给出的预估基线
   *                  promptTokens 按提示词/图片体积估算，rate 是预估输出速度（tokens/s）
   */
  function startSideCostLive(startedAt, trace, seed) {
    var box = $("#sideCost");
    if (!box) return;
    seed = seed || {};
    costStages = COST_STAGES;

    /* 各阶段权重（仅用于把「尚未完成」的耗时预估分配到各阶段，不代表真实用量） */
    /* 两阶段的耗时占比经验值：批改约占八成，范文约两成 */
    var w = { "读图批改": 0.78, "生成范文": 0.22 };

    paintCostLive = function (elapsed) {
      var tr = Array.isArray(trace) ? trace : [];
      /* 已完成的请求：用真实耗时与真实 tokens */
      var doneMs = 0, doneTok = 0, anyEst = false;
      tr.forEach(function (x) {
        doneMs += x.ms || 0;
        doneTok += x.total || 0;
        if (x.estimated) anyEst = true;
      });

      /* 固定两行：批改 / 范文。
         已有真实数据的阶段用真实值，其余按权重铺时间（tokens 不编造） */
      var rows = costRowsByStage(tr, 0, w);
      var realMs = rows.reduce(function (a, r) { return a + r.ms; }, 0);
      var rest = Math.max(0, elapsed - realMs);
      if (rest > 0) {
        /* 剩余时间均分给还没有真实数据的阶段；都有数据时挂到最后一段（正在跑） */
        var empty = rows.filter(function (r) { return !r.ms; });
        if (empty.length) {
          var per = rest / empty.length;
          empty.forEach(function (r) { r.ms = per; });
        } else {
          rows[rows.length - 1].ms += rest;
        }
      }

      /* 已返回的真实量之外，把「正在生成」的部分按预估速率算进去，
         让 tokens 从点击那一刻就往上涨（数值前带 ≈ 表示含预估） */
      var seedPrompt = seed.promptTokens || 0;
      var rate = seed.rate || 42;                       /* tokens/s，保守值 */
      var liveS = elapsed / 1000;

      /* 已完成请求已包含它们的输入+输出；只对「还在跑的阶段」补预估 */
      var runningRows = rows.filter(function (r) { return !r.total; });
      if (runningRows.length) {
        /* 输出量随耗时增长，按本年级篇幅封顶，避免虚高 */
        var estOut = Math.min(900, Math.max(0, (liveS - (doneMs / 1000)) * rate));
        /* 输入侧：点击瞬间就计入，体现「已经开始算了」 */
        var estIn = doneTok ? 0 : seedPrompt;

        /* 按各阶段的预计规模分配，而不是平均分：
           批改要读完原文并输出批注，占大头；范文只写一篇，占小头。
           读图批改要读完原文并输出批注，占大头；生成范文只写一篇，占小头。 */
        var stageShare = { "读图批改": 0.80, "生成范文": 0.30 };
        var totalShare = runningRows.reduce(function (a, r) { return a + (stageShare[r.step] || 0.6); }, 0) || 1;
        runningRows.forEach(function (r) {
          var k = (stageShare[r.step] || 0.6) / totalShare;
          var t = Math.round(estIn * k + estOut * k);
          if (t > 0) { r.total = t; r.estimated = true; }
        });
      }

      /* 每行标注是否已有真实数据，避免未开始的阶段显示成「0 tokens」 */
      rows.forEach(function (r) { r.started = !!r.total; });

      /* 总 tokens 直接由各行累加：rows 里既有真实值也有预估增量，
         若再加一次 doneTok 就会把真实量算两遍（曾出现 1400 显示成 2800 的问题） */
      var liveTok = 0, anyEst2 = anyEst;
      rows.forEach(function (r) {
        liveTok += r.total || 0;
        if (r.estimated) anyEst2 = true;
      });

      paintCost(box, {
        rows: rows, totalMs: elapsed, totalTok: liveTok, live: true,
        pending: false, estimated: anyEst2
      });
    };
    paintCostLive(Date.now() - (startedAt || Date.now()));
  }

  function stopSideCostLive() { paintCostLive = null; }

  /**
   * 批改没有正常结束（失败 / 用户停止）时，把卡片定格成终态。
   * 目的：卡片不能一直显示「正在批改」，否则用户会以为还在跑。
   * @param kind "failed" | "stopped"
   */
  function settleCostCard(idx, kind, traceRef) {
    var box = $("#sideCost");
    if (!box) return;
    stopSideCostLive();

    /* trace 由调用方传入：此刻 doc.grading 已被 endGrading 清空，不能再从那里取 */
    var doc = S.docs[idx];
    var tr = Array.isArray(traceRef) ? traceRef.slice()
      : ((doc && doc.grading && doc.grading.trace) || []);
    var totalTok = 0, totalMs = 0;
    tr.forEach(function (x) { totalTok += x.total || 0; totalMs += x.ms || 0; });

    var label = kind === "stopped" ? "已停止" : "批改失败";
    var tip = kind === "stopped"
      ? "已停止的部分不会计费"
      : "本次未产生报告，可调整设置后重试";

    /* 保留已完成阶段的明细，让老师知道卡在哪一步 */
    var rows = costRowsByStage(tr, 0, { "读图批改": 0.78, "生成范文": 0.22 });
    rows.forEach(function (r) { r.done = !!r.total; });

    var maxMs = Math.max.apply(null, rows.map(function (r) { return r.ms || 0; }).concat([1]));
    var maxTok = Math.max.apply(null, rows.map(function (r) { return r.total || 0; }).concat([1]));
    var fmtN = function (n) { return n >= 10000 ? (Math.round(n / 100) / 10) + "k" : String(n); };
    var fmtDur2 = function (ms) {
      var s = (ms || 0) / 1000;
      if (s < 60) return (Math.round(s * 10) / 10) + "s";
      var m = Math.floor(s / 60), r2 = Math.round(s - m * 60);
      return m + "m " + r2 + "s";
    };

    box.innerHTML =
      '<div class="sc-head">' +
        '<span class="sc-final ' + kind + '">' + label + "</span>" +
        '<em><b>' + fmtDur2(totalMs) + '</b><i>·</i><b>' + fmtN(totalTok) + "</b>tokens</em>" +
      "</div>" +
      '<div class="sc-cols">' +
        rows.filter(function (r) { return r.ms > 0 || r.total > 0; }).map(function (r) {
          var wMs = Math.max(3, Math.round((r.ms || 0) / maxMs * 100));
          var wTok = Math.max(3, Math.round((r.total || 0) / maxTok * 100));
          var st = r.done ? "done" : "idle";
          return '<div class="sc-col ' + st + '">' +
            '<span class="sc-name"><i class="sc-dot ' + st + '">' + (r.done ? "✓" : "") + "</i>" +
              R.esc(r.step) + "</span>" +
            '<span class="sc-bar">' +
              '<b class="sc-bar-t" style="width:' + wMs + '%"></b>' +
              '<b class="sc-bar-k" style="width:' + wTok + '%"></b>' +
            "</span>" +
            '<span class="sc-meta"><b>' + fmtDur2(r.ms) + "</b><i>" +
              (r.total ? fmtN(r.total) : "—") + "</i></span>" +
          "</div>";
        }).join("") +
      "</div>" +
      '<div class="sc-foot2"><span class="sc-hint">' + tip + "</span></div>";

    box.className = "side-cost final " + kind;
    box.hidden = false;
  }

  /* 用接口返回的真实 trace 渲染定格卡片。
     若某些阶段没有真实计时（模型一次返回），按权重把总耗时补分过去。 */
  function renderSideCost(res) {
    var box = $("#sideCost");
    if (!box) return;
    stopSideCostLive();

    var raw = (res && res.trace) ? res.trace : [];
    costStages = COST_STAGES;
    var totalMs = 0, totalTok = 0, anyEst = false;
    raw.forEach(function (x) {
      totalMs += x.ms || 0;
      totalTok += x.total || 0;
      if (x.estimated) anyEst = true;
    });
    if (!totalMs && res && res.elapsed) totalMs = res.elapsed;
    if (!totalTok && res && res.tokens) totalTok = res.tokens.total || 0;

    if (!raw.length && !(res && res.elapsed)) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }

    /* 完成态与实时态用同一套两行结构：批改 / 范文 */
    var weight = { "读图批改": 0.78, "生成范文": 0.22 };
    var rows = costRowsByStage(raw, 0, weight);

    /* 某个阶段完全没数据（如纯文本批改没有「批改」耗时）时，
       按权重把总耗时拆过去，保证两行都有合理的时长 */
    var zeroTotal = totalMs > 0 && rows.every(function (r) { return !r.ms; });
    if (zeroTotal) {
      rows.forEach(function (r) { r.ms = totalMs * weight[r.step]; });
    } else {
      var onlyOne = rows.filter(function (r) { return r.ms > 0; }).length === 1;
      if (onlyOne && totalMs > 0) {
        var had = rows[0].ms > 0 ? rows[0] : rows[1];
        var other = had === rows[0] ? rows[1] : rows[0];
        var rest = totalMs - had.ms;
        if (rest > 0) other.ms = rest;
      }
    }

    var sumMs = rows.reduce(function (a, b) { return a + (b.ms || 0); }, 0);
    /* 总耗时与各阶段之和对齐 */
    if (totalMs && Math.abs(sumMs - totalMs) > 200) {
      var scale = sumMs > 0 ? totalMs / sumMs : 1;
      rows.forEach(function (r) { r.ms = Math.round(r.ms * scale); });
    }

    /* 任何阶段都不允许是 0.0s */
    rows.forEach(function (r) {
      if (!r.ms || r.ms < 100) r.ms = Math.round(100);
    });

    paintCost(box, {
      rows: rows, totalMs: rows.reduce(function (a, b) { return a + b.ms; }, 0),
      totalTok: totalTok, estimated: anyEst
    });
  }

  ZP.renderSideCost = renderSideCost;

  function initStageTools() {
    /* 一键还原所有手工微调 */
    document.addEventListener("click", function (e) {
      var btn = e.target.closest && e.target.closest("#adjReset");
      if (!btn) return;
      e.stopPropagation();
      if (!S.result || !Array.isArray(S.result.annotations)) return;
      S.result.annotations.forEach(function (a) { if (a) a.adj = {}; });
      ZP.onAnnotAdjust(S.result);
      if (S.image) R.imageSheet(S.image.dataUrl, S.image, S.result);
      toast("已还原到自动排版的位置。", "ok");
    });

    /* 多页原稿翻页：切换图片与当页批注 */
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-pg]");
      if (!btn || btn.disabled) return;
      var total = (S.images && S.images.length) || 1;
      var cur = S.imgPage || 0;
      cur += (btn.dataset.pg === "next" ? 1 : -1);
      cur = Math.max(0, Math.min(total - 1, cur));
      if (cur === S.imgPage) return;
      S.imgPage = cur;
      S.image = S.images[cur];
      R.imageSheet(S.image.dataUrl, S.image, S.result);
      renderThumbs();   /* 缩略图高亮跟随当前页 */
      $("#stageTitle").textContent = "原稿 · 第 " + (cur + 1) + " / " + total + " 页";
    });
    $$("#viewSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        S.view = b.dataset.view;
        if (!S.result) return;
        if (S.view === "image") {
          R.imageSheet(S.image.dataUrl, S.image, S.result);
        } else {
          R.essay(S.result);
        }
        syncSeg();
      });
    });

    var sc = $("#stageScroll");
    $("#annToggle").addEventListener("change", function (e) {
      sc.classList.toggle("annotations-off", !e.target.checked);
    });

    function applyZoom() {
      var paper = $("#paper");
      paper.style.zoom = S.zoom;
      $("#zoomVal").textContent = Math.round(S.zoom * 100) + "%";
    }
    $("#zoomIn").addEventListener("click", function () {
      S.zoom = Math.min(1.3, Math.round((S.zoom + 0.05) * 100) / 100);
      applyZoom();
    });
    $("#zoomOut").addEventListener("click", function () {
      S.zoom = Math.max(0.7, Math.round((S.zoom - 0.05) * 100) / 100);
      applyZoom();
    });
  }

  /* ---------------- Tab ---------------- */
  function initTabs() {
    $$("#tabs .tab").forEach(function (t) {
      t.addEventListener("click", function () {
        $$("#tabs .tab").forEach(function (x) { x.classList.remove("active"); });
        t.classList.add("active");
        $$(".panel").forEach(function (p) {
          p.classList.toggle("active", p.dataset.panel === t.dataset.tab);
        });
      });
    });
  }

  /* ---------------- 批改主流程 ---------------- */
  function initGradeButton() {
    $("#gradeBtn").addEventListener("click", runGrade);
    initRegradeConfirm();
  }

  /* 重复批改确认弹窗：展示当前报告摘要，确认后重入 runGrade */
  function openRegradeConfirm() {
    var r = S.result || {};
    var info = $("#regradeInfo");
    if (info) {
      var bits = [];
      if (r.title) bits.push("《" + r.title + "》");
      if (r.student && r.student !== "未署名") bits.push(r.student);
      if (r.meta) bits.push(r.meta);
      var score = (r.score != null) ? "当前报告：" + r.score + " 分" + (r.level ? " · " + r.level : "") : "当前已有一份批改报告";
      info.textContent = (bits.length ? bits.join(" · ") + "。" : "") + score + "，确定要重新批改吗？";
    }
    $("#regradeModal").hidden = false;
  }

  function initRegradeConfirm() {
    var modal = $("#regradeModal");
    if (!modal) return;
    Array.prototype.forEach.call(modal.querySelectorAll("[data-regrade-close]"), function (el) {
      el.addEventListener("click", function () { modal.hidden = true; });
    });
    $("#regradeConfirm").addEventListener("click", function () {
      modal.hidden = true;
      runGrade._confirmed = true;
      runGrade();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !modal.hidden) modal.hidden = true;
    });
  }

  async function runGrade() {
    var doc = S.docs[S.activeDoc];
    if (!doc) return;
    /* 批改中再次点击 = 停止。
       注意：这里必须自己处理停止，不能再依赖另绑的 click 监听器，
       否则两个处理器都会触发，后者只会弹出「正在批改中」。 */
    if (doc.grading) { stopGrading(); return; }

    /* 已批改过再点批改：先弹窗确认，避免误覆盖当前报告。
       演示样例不拦（本来就是展示用）；确认后带 skipConfirm 重入。 */
    if (S.result && !S.demo && !runGrade._confirmed) {
      openRegradeConfirm();
      return;
    }
    runGrade._confirmed = false;
    var docIndex = S.activeDoc;
    var ctl = new AbortController();

    var useVision = !!(S.image && ZP.config.imageMode !== "local" && ZP.config.imageMode !== "builtin");
    var hasText = !!(S.text || "").trim();

    /* 前置检查：按当前路径给出针对性提示 */
    if (useVision && !hasText) {
      if (!ZP.hasVision()) {
        openAccordion();
        openModal("ocr");
        toast("尚未配置视觉模型，无法读取图片批改。", "err");
        return;
      }
    } else if (!hasText && S.image && ZP.config.imageMode === "builtin") {
      if (!ZP.hasBuiltinOcr()) {
        openAccordion();
        toast("当前版本未内置 OCR 引擎，请改用「视觉直读」或填写外部服务地址。", "err");
        return;
      }
    } else if (!hasText && S.image && ZP.config.imageMode === "local") {
      if (!(ZP.config.ocr || "").trim()) {
        openAccordion();
        toast("外部 OCR 地址为空，请填写或改为「内置 OCR」。", "err");
        return;
      }
    } else if (!hasText && !S.image) {
      toast("请先上传作文图片，或粘贴作文正文。", "err");
      return;
    }

    if (!ZP.hasKey() && !(useVision && ZP.hasVision())) {
      openAccordion();
      openModal("api");
      toast("尚未配置 AI 接口，无法生成真实批改结果。", "err");
      return;
    }

    var text = (S.text || "").trim();
    var res = null;

    var trace = [];
    doc.grading = { ctl: ctl, startedAt: Date.now(), trace: trace };
    doc.cancelRequested = false;
    refreshGradeUI();
    /* 一开批就先把耗时卡摆出来，边跑边算。
       这里给出「预估计数」：点击瞬间就有输入侧的 token（提示词 + 图片），
       之后随耗时按速率增长，收到真实 usage 后自动切换到真实值。 */
    startSideCostLive(doc.grading.startedAt, trace, {
      promptTokens: estimatePromptTokens({
        text: text,
        pages: (S.images && S.images.length) ? S.images.length : (S.image ? 1 : 0),
        vision: useVision && !text
      }),
      vision: useVision && !text,
      rate: 42
    });

    /* ---------- 路径 A：图片 + 视觉模型直读 ---------- */
    if (useVision && !text) {
      try {
        /* 多页原稿：把所有页一起交给模型，而不是只发第一页 */
        var pageUrls = [];
        var srcList = (S.images && S.images.length) ? S.images : [S.image];
        /* 页数越多，单页分辨率越低：1 页 1600px，2–3 页 1280px，4 页以上 1100px */
        var side = srcList.length <= 1 ? 1600 : (srcList.length <= 3 ? 1280 : 1100);
        for (var pi = 0; pi < srcList.length; pi++) {
          pageUrls.push(await ZP.compressForVision(srcList[pi].dataUrl, side));
        }
        var dataUrl = pageUrls.length === 1 ? pageUrls[0] : pageUrls;
        if (pageUrls.length > 1) {
          R.loading(true, "视觉模型正在读 " + pageUrls.length + " 页原稿", "多页一起识别，请稍候", 24);
        }
        res = await ZP.gradeWithVision({
          text: "",
          grade: S.grade,
          genre: S.genre,
          weights: Object.assign({}, S.weights),
          student: S.student || $("#studentName").value.trim() || "未署名",
          title: S.title || "作文批改",
          imageDataUrl: dataUrl,
          pages: srcList.length,
          /* 原图尺寸：模型把坐标输出成像素时按此换算成百分比 */
          imgW: srcList[0].width || 0,
          imgH: srcList[0].height || 0,
          signal: ctl.signal, trace: trace
        }, function (title, pct) {
          R.loading(true, title, "视觉模型直接读取原稿，请稍候", pct);
        });
      } catch (e) {
        R.loading(false);
        /* 视觉路径失败会直接 return，必须在这里先把实时卡片定格，
           否则 paintCostLive 仍按「正在批改」重绘，卡片永远停在批改中 */
        var vAborted = !!(e && e.code === "ABORTED");
        stopSideCostLive();
        settleCostCard(docIndex, vAborted ? "stopped" : "failed", trace);
        endGrading(docIndex);
        handleVisionError(e, doc);
        return;
      }
    }

    /* ---------- 路径 B：图片 + 本地 OCR，或已有文本 ---------- */
    if (!res) {
      if (useVision && !text) {
        // 视觉首次未成功时，再给一次转录机会（部分模型需要更明确的指令）
        try {
          var tr = await ZP.visionTranscribe(await ZP.compressForVision(S.image.dataUrl), function (t, p) {
            R.loading(true, t, "请稍候", p);
          });
          if (tr.degraded) throw new Error("视觉模型未能读出图片文字");
          text = tr.text;
          S.text = text;
          $("#essayText").value = text;
          $("#textCount").textContent = ZP.countChars(text) + " 字";
        } catch (e) {
          R.loading(false);
          var tAborted = !!(e && e.code === "ABORTED");
          stopSideCostLive();
          settleCostCard(docIndex, tAborted ? "stopped" : "failed", trace);
          endGrading(docIndex);
          handleVisionError(e, doc);
          return;
        }
      }

      if (!text && S.image) {
        R.loading(true, "正在识别原稿", "本地 OCR 正在提取文字", 8);
        try {
          text = await ZP.ocrImage(S.image.dataUrl, function (t, p) {
            R.loading(true, t, "请稍候", p);
          });
          /* 记住这次识别的行几何：批改完成后要换算词级坐标 */
          doc.ocrGeo = ZP.lastOcrGeo || null;
          S.text = text;
          $("#essayText").value = text;
          $("#textCount").textContent = ZP.countChars(text) + " 字";
        } catch (e) {
          R.loading(false);
          stopSideCostLive();
          settleCostCard(docIndex, "failed", trace);
          endGrading(docIndex);
          openAccordion();
          openModal("ocr");
          toast("OCR 识别失败：" + e.message, "err");
          return;
        }
      }

      if (!text) {
        stopSideCostLive();
        settleCostCard(docIndex, "failed", trace);
        endGrading(docIndex);
        R.loading(false);
        toast("请先上传作文图片，或粘贴作文正文。", "err");
        return;
      }

      if (!S.title) S.title = headTitle(text);
      R.loading(true, "AI 正在批改", "正在通读全文，定位问题句", 10);

      try {
        res = await ZP.gradeEssay({
          text: text,
          grade: S.grade,
          genre: S.genre,
          weights: Object.assign({}, S.weights),
          student: S.student || $("#studentName").value.trim() || "未署名",
          title: S.title,
          signal: ctl.signal, trace: trace
        }, function (title, pct) {
          R.loading(true, title, "请稍候，生成报告中", pct);
        });
      } catch (e) {
        R.loading(false);
        var emsg2 = e.message || "批改失败，请稍后重试。";
        var isStop = e && e.code === "ABORTED";
        ZP.Notice.push(
          (isStop ? "已停止批改：" : "批改失败：") + (doc.title || "当前作文"),
          emsg2, isStop ? "warn" : "err"
        );
        /* 同样要定格卡片，否则会一直显示「正在批改」 */
        stopSideCostLive();
        settleCostCard(docIndex, isStop ? "stopped" : "failed", trace);
        endGrading(docIndex);
        if (!isStop) showErrorDialog(emsg2);
        else toast("已停止这份的批改。");
        return;
      }
    }

    /* ---------- 落盘 + 渲染 ----------
       关键：批改耗时较长，用户可能已切到别的作文查看。
       结果必须先写回「发起批改的那一份」，再判断是否还在看它；
       否则会把 A 的批改结果画到当前正在查看的 B 上。 */
    try {
      /* 词级定位：把批注的句子/错词换算成扫描件上的真实坐标。
         必须在渲染与存档之前做，否则导出时拿不到坐标。 */
      attachOcrBoxes(res, doc.ocrGeo);

      /* 计时收尾 */
      var elapsed = Date.now() - doc.grading.startedAt;
      res.elapsed = elapsed;
      res.docId = doc.id;
      res.trace = trace.slice();
      res.tokens = (function () {
        var p = 0, c = 0;
        trace.forEach(function (x) { p += x.prompt || 0; c += x.completion || 0; });
        return { prompt: p, completion: c, total: p + c };
      })();

      /* 视觉直读时没有独立正文：用模型返回的段落补出文本，供文本视图与切段使用 */
      if (res.source === "vision" && !ZP.countChars(doc.text || "")) {
        var paras = (res.paragraphs && res.paragraphs.length)
          ? res.paragraphs.map(function (p) { return Array.isArray(p) ? p.map(function (x) { return x.t || ""; }).join("") : String(p); })
          : [];
        var assembled = paras.join("\n");
        if (ZP.countChars(assembled) >= 20) res.text = assembled;
      }

      /* 1) 结果只写到 doc 自己身上，不碰当前编辑状态 */
      doc.result = res;
      doc.elapsed = elapsed;
      if (res.text) doc.text = res.text;
      doc.savedAt = Date.now();

      /* 2) 历史按这份自己的数据存 */
      try { ZP.History.save(res, doc.images || []); } catch (e) { /* 存不进历史不影响本次批改 */ }

      var stillViewing = (S.activeDoc === docIndex && S.docs[S.activeDoc] === doc);

      /* 3) 只有用户仍停在这一份，才刷新画板与报告 */
      if (stillViewing) {
        if (res.text) {
          S.text = res.text;
          $("#essayText").value = res.text;
          $("#textCount").textContent = ZP.countChars(res.text) + " 字";
        }
        S.result = res;
        S.demo = false;
        /* 图片稿 + 有原图：默认停在原稿视图，批注显示在左右留白 */
        S.view = (S.image && res.source === "vision") ? "image" : "text";
        S.imgPage = 0;

        if (S.view === "image") R.imageSheet(S.image.dataUrl, S.image, res);
        else R.essay(res);
        R.report(res);
        paintStaleChip();
        syncSeg();
        showElapsed(elapsed, true);

        $("#stageTitle").textContent = res.title;
        $("#sourceChip").innerHTML = "<i></i>已批改";
        $("#reportSub").textContent = res.source === "vision"
          ? "视觉模型直读 · 无需本地 OCR"
          : "AI 批改完成 · 可逐句查看";
      }

      R.loading(false);
      renderSideCost(stillViewing ? res : (S.result || null));
      saveDocs();
      renderDocQueue();
      refreshGradeUI();

      ZP.Notice.push(
        "批改完成：" + (res.title || "未命名"),
        (res.student || "未署名") + " · " + res.score + " 分 · 用时 " + fmtDuration(elapsed) +
        " · 消耗 " + res.tokens.total + " tokens",
        "ok"
      );

      if (stillViewing) {
        toast("批改完成，共 " + (res.annotations || []).length + " 处批注。", "ok");
        var sc = $("#stageScroll");
        if (sc) sc.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        toast("「" + (res.title || "另一份作文") + "」已在后台批改完成，结果存进了它自己那一份，不会覆盖你正在看的这份。", "ok");
      }
    } catch (e) {
      R.loading(false);
      var aborted = !!(e && e.code === "ABORTED");
      if (aborted) {
        toast("已停止这份的批改，已停止的部分不会计费。");
        ZP.Notice.push("已停止批改", (doc.title || "当前作文") + " · 点击「开始 AI 批改」可重新批改", "warn");
      } else {
        var emsg = e.message || "报告渲染失败。";
        toast(emsg, "err");
        ZP.Notice.push("批改失败：" + (doc.title || "当前作文"), emsg, "err");
      }
      /* ★ 失败/中断时必须把实时卡片停下来并改成终态：
         否则 paintCostLive 会一直按「正在批改」重绘，卡片永远停在批改中 */
      stopSideCostLive();
      settleCostCard(docIndex, aborted ? "stopped" : "failed", trace);
    } finally {
      endGrading(docIndex);
    }
  }

  /* 视觉路径失败：区分配置问题 / 模型不支持图片，给出可执行建议 */
  function handleVisionError(e, docRef) {
    var ttl = (docRef && docRef.title) || S.title || "当前作文";
    if (e && e.code === "ABORTED") {
      R.loading(false);
      toast("已停止这份的批改。");
      ZP.Notice.push("已停止批改", ttl + " · 未产生结果", "warn");
      return;
    }
    var msg = (e && e.message) ? e.message : "视觉模型调用失败";
    ZP.Notice.push("批改失败：" + ttl, msg, "err");
    openAccordion();

    if (!ZP.hasVision()) {
      $("#visionState").textContent = "待填写 Key";
      $("#visionState").className = "cfg-state bad";
      openModal("ocr");
      toast("未配置视觉模型的 Key，图片无法批改。请在「图片识别方式」中填写。", "err");
      return;
    }

    if (ZP.isUnsupportedImageError(msg)) {
      $("#visionState").textContent = "不支持读图";
      $("#visionState").className = "cfg-state bad";
      openModal("ocr");
      toast("当前模型不支持读图，请在「图片识别方式」中换用视觉模型（如 通义千问 VL）。", "err");
      return;
    }

    /* 其余错误：完整展示，便于定位（含接口原文） */
    $("#visionState").textContent = "批改失败";
    $("#visionState").className = "cfg-state bad";
    showErrorDialog(msg);
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { toast("复制失败，请手动选中文字复制。", "err"); }
    ta.remove();
  }

  function showErrorDialog(msg) {
    $("#modalTitle").textContent = "批改失败 · 详情";
    $("#modalSub").textContent = "下面是接口返回的原始错误，可直接复制给技术支持";
    $("#modalBody").innerHTML =
      '<div class="warnbox" style="white-space:pre-wrap;word-break:break-all">' + R.esc(msg) + "</div>" +
      '<div style="margin-top:8px"><button type="button" class="btn-line" id="copyErr">复制错误详情</button></div>' +
      "<h4><span>1</span>常见原因</h4>" +
      "<ul>" +
        "<li><b>输出被截断</b>：作文较长时一次输出放不下，换更强的视觉模型或缩短篇幅。</li>" +
        "<li><b>不支持 response_format</b>：程序已自动去掉该参数重试一次；若仍失败，换模型。</li>" +
        "<li><b>返回不是 JSON</b>：模型没按格式输出，换 VL 模型或降低温度。</li>" +
        "<li><b>413 / 过大</b>：图片太大，重新上传或裁剪。</li>" +
      "</ul>" +
      "<h4><span>2</span>快速排查</h4>" +
      "<p>先点「测试读图」。能通过说明模型可看图；再点一次批改。若仍失败，可把上面的原文发我。</p>";
    $("#modal").hidden = false;

    var btn = $("#copyErr");
    if (btn) {
      btn.addEventListener("click", function () {
        var done = function () { btn.textContent = "已复制"; setTimeout(function () { btn.textContent = "复制错误详情"; }, 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msg).then(done).catch(function () { fallbackCopy(msg, done); });
        } else {
          fallbackCopy(msg, done);
        }
      });
    }
  }

  function fmtClock(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m > 0
      ? m + ":" + String(s).padStart(2, "0")
      : "0:" + String(s).padStart(2, "0");
  }
  function fmtDuration(ms) {
    var total = Math.max(0, Math.round(ms / 1000));
    if (total < 60) return total + " 秒";
    var m = Math.floor(total / 60), s = total % 60;
    return s ? m + " 分 " + s + " 秒" : m + " 分";
  }

  /* 报告头不再显示用时（用户要求移除），耗时统一在左侧「本次批改」卡里展示 */
  function showElapsed() { /* no-op：保留调用点，避免改动多处调用 */ }

  /* ============================================================
     批改状态：按「每份作文」独立记录
     S.docs[i].grading = { ctl, startedAt } —— 同时刻可有多份在批改
     ============================================================ */

  /* 按钮与计时只反映「当前显示的这份」。
     批改中：主按钮原地变身成「停止批改」，不再另起一个按钮。 */
  function refreshGradeUI() {
    var b = $("#gradeBtn");
    var cur = S.docs[S.activeDoc];
    var on = !!(cur && cur.grading);

    b.classList.toggle("loading", on);
    b.classList.toggle("can-stop", on);
    $(".btn-label", b).textContent = on ? "停止批改" : "开始 AI 批改";
    b.title = on ? "点击停止这一份的批改，已产出的部分不会计费" : "";
    b.setAttribute("aria-label", on ? "停止批改" : "开始 AI 批改");

    var btnT = $("#btnTimer");
    if (btnT) btnT.hidden = !on;

    /* 报告头不再占用用时显示，计时统一走左侧「本次批改」卡 */
    if (on && cur.grading.startedAt) {
      startTick(cur.grading.startedAt);
    } else {
      stopTick();
    }

    /* 「已完成」标识与导出按钮：只有真的出了结果才出现。
       除了当前队列项的 result，还要认 S.result —— 从「历史批改」载入时，
       结果写在 S.result 上，并不会回填到 S.docs，只看 cur.result 会导致
       打开历史记录后导出按钮不出现。 */
    var done = !!(S.result || (cur && cur.result));
    var pill = $("#statusPill");
    if (pill) {
      pill.hidden = !done;
      pill.textContent = "已完成";
      pill.className = "status-pill done";
    }
    var tools = $("#exportTools");
    if (tools) tools.hidden = !done;
  }

  /* 结束某一份的批改状态 */
  function endGrading(idx, opts) {
    var d = S.docs[idx];
    if (!d || !d.grading) return 0;
    var elapsed = Date.now() - d.grading.startedAt;
    d.grading = null;
    opts = opts || {};
    if (opts.keepElapsed !== false) d.elapsed = elapsed;
    renderDocQueue();
    refreshGradeUI();
    return elapsed;
  }

  /* 计时：跟随某一份的开始时间 */
  var tickId = null, tickFrom = 0;
  function startTick(from) {
    tickFrom = from;
    clearInterval(tickId);
    var paint = function () {
      var ms = Date.now() - tickFrom;
      var bt = $("#btnTimer");
      if (bt) { bt.hidden = false; bt.textContent = fmtClock(ms); }
      /* 耗时卡边批边跑：总耗时实时增长，各阶段各自计时。
         200ms 刷新一次，tokens 计数才会有「正在累加」的观感 */
      if (paintCostLive) paintCostLive(ms);
    };
    paint();
    tickId = setInterval(paint, 200);
  }
  function stopTick() { clearInterval(tickId); tickId = null; }

  function stopGrading() {
    var cur = S.docs[S.activeDoc];
    if (!cur || !cur.grading) return;
    cur.cancelRequested = true;
    try { cur.grading.ctl.abort(); } catch (e) {}

    /* 兜底：若底层请求没有及时响应 abort（部分代理/FRP 环境会吞掉中断信号），
       界面不能一直卡在「停止批改」。这里立即把按钮与计时复位，
       真实请求晚到或失败时，runGrade 的 finally 仍会收拾干净。 */
    var idx = S.activeDoc;
    var timer = setTimeout(function () {
      var d = S.docs[idx];
      if (!d || !d.grading || !d.cancelRequested) return;
      R.loading(false);
      endGrading(idx);
      renderSideCost(S.result || null);
      toast("已停止这份的批改。");
    }, 1200);

    toast("正在停止这份的批改…");
    return timer;
  }

  /* ---------------- 姓名 ---------------- */
  function initName() {
    var input = $("#studentName");
    var timer = null;
    input.addEventListener("input", function () {
      S.student = input.value.trim();
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (S.result && !S.demo) {
          S.result.student = S.student || "未署名";
          $("#rName").textContent = S.result.student;
        }
        if (S.demo && S.student && S.student !== ZP.DEMO.student) {
          leaveDemo();
          refreshPending();
        }
        /* 姓名是队列里区分多份作文的主要标识，改完立即回写 */
        syncCurrentDoc();
        renderDocQueue();
      }, 380);
    });
  }

  /* ---------------- 演示 / 重置 ---------------- */
  /* 把批注定位到扫描件上的真实坐标（词级）：
     段落文本 + 目标文字 → 行框 → 该行的横向比例。
     成功后写回 a.box 并标记 boxExact，界面与导出都优先用它。 */
  function attachOcrBoxes(res, geo) {
    if (!res || !geo || !geo.map || !geo.lines) return;
    (res.annotations || []).forEach(function (a) {
      if (!a || typeof a.para !== "number") return;
      var sent = String(a.sentence || a.quote || "").trim();
      if (!sent) return;
      /* 错别字只标出真正错的那个词，否则荧光条会横跨整句 */
      var target = sent;
      if (a.type === "red" && ZP.Render && ZP.Render.wordOf) {
        var w = ZP.Render.wordOf(sent, a);
        if (w && w.word && w.word.length < sent.length) target = w.word;
      }
      var box = ZP.ocrWordBox(geo, a.para, target);
      if (!box && target !== sent) box = ZP.ocrWordBox(geo, a.para, sent);
      if (box) { a.box = box; a.boxExact = true; }
    });
  }

  function loadDemo() {
    /* 演示稿单独成一份，不覆盖用户已上传的作文 */
    if (S.docs.length) syncCurrentDoc();
    var demoDoc = newDoc();
    demoDoc.title = ZP.DEMO.title;
    demoDoc.student = ZP.DEMO.student;
    demoDoc.grade = ZP.DEMO.grade;
    demoDoc.genre = ZP.DEMO.genre;
    demoDoc.result = ZP.DEMO;
    demoDoc.images = [];
    demoDoc.text = "";
    S.docs.push(demoDoc);
    S.activeDoc = S.docs.length - 1;

    S.demo = true;
    S.result = ZP.DEMO;
    S.image = null;
    S.text = "";
    S.view = "text";
    S.title = ZP.DEMO.title;
    S.grade = ZP.DEMO.grade;
    S.genre = ZP.DEMO.genre;
    S.student = ZP.DEMO.student;
    S.weights = Object.assign({}, ZP.DEFAULT_WEIGHTS);

    $("#gradeSelect").value = S.grade;
    $("#studentName").value = S.student;
    $("#essayText").value = "";
    $("#textCount").textContent = "0 字";
    resetDropzone();
    $("#stageTitle").textContent = ZP.DEMO.title;
    $("#sourceChip").innerHTML = "<i></i>演示样例";
    $("#reportSub").textContent = "演示样例 · 展示完整报告形态";

    $$(".chip").forEach(function (x) { x.classList.toggle("active", x.dataset.genre === S.genre); });
    updateGradeCard();
    renderDims();
    R.essay(ZP.DEMO);
    R.report(ZP.DEMO);
    syncSeg();
    renderDocQueue();
    /* 演示态有 result，导出按钮与「已完成」标识应与真实批改保持一致，
       否则从演示页无法直接预览导出效果 */
    refreshGradeUI();
    $$("#tabs .tab").forEach(function (t, i) { t.classList.toggle("active", i === 0); });
    $$(".panel").forEach(function (p, i) { p.classList.toggle("active", i === 0); });
  }

  function resetAll() {
    loadDemo();
    $("#studentName").value = "";
    S.student = "";
    S.weights = Object.assign({}, ZP.DEFAULT_WEIGHTS);
    renderDims();
    toast("已恢复到演示状态。");
  }

  /* ---------------- 导出 ---------------- */
  /* ============================================================
     历史恢复 / 添加下一份
     ============================================================ */

  /* 从历史记录恢复：还原报告与年级体裁，图片仅还原封面 */
  function restoreHistory(rec) {
    if (!rec) return;

    S.demo = false;
    S.result = rec.result || rec;
    S.grade = rec.grade || S.grade;
    /* 旧体裁名（书信写作/状物描写等）归一到当前四字名，否则按钮无高亮 */
    S.genre = ZP.normGenre(rec.genre || S.genre);
    S.student = rec.student || "";
    S.title = rec.title || "";

    $("#gradeSelect").value = S.grade;
    $("#studentName").value = S.student;
    Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (x) {
      x.classList.toggle("active", x.dataset.genre === S.genre);
    });
    updateGradeCard();
    renderDims();

    /* 历史记录带原稿：优先还原全部页。
       旧版本的历史只存了第 1 页封面（imageList 为空），
       这时到作文队列里按 docId / 标题+姓名 把整组原稿找回来，
       否则多页作文打开后只剩一页。 */
    var recImgs = Array.isArray(rec.imageList) && rec.imageList.length
      ? rec.imageList.slice()
      : [];
    if (!recImgs.length) {
      var wantPages = Number(rec.pages) || 0;
      var cands = (S.docs || []).filter(function (d) {
        return !!(d.images && d.images.length);
      });
      /* 先按 docId，命中不了再按「标题 + 姓名」兜底 */
      var fromDoc = rec.docId ? cands.filter(function (d) { return d.id === rec.docId; })[0] : null;
      if (!fromDoc) {
        fromDoc = cands.filter(function (d) {
          return (d.title || "") === (rec.title || "") && (d.student || "") === (rec.student || "");
        })[0];
      }
      if (fromDoc && fromDoc.images.length >= Math.max(1, wantPages)) {
        recImgs = fromDoc.images.map(function (im) {
          return {
            dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0,
            size: im.size || 0, name: im.name || ""
          };
        });
        /* 回填进历史，下次打开就不用再找 */
        try { ZP.History.patch(rec.id, { imageList: recImgs }); } catch (e) {}
      }
    }
    if (recImgs.length) {
      S.images = recImgs;
      S.image = S.images[0];
      S.imgPage = 0;
      renderThumbs();
    } else if (rec.thumb) {
      S.images = [{
        dataUrl: rec.thumb,
        width: 0, height: 0, size: 0,
        name: (rec.title || "历史原稿") + "（封面）"
      }];
      S.image = S.images[0];
      renderThumbs();
    } else {
      S.images = [];
      S.image = null;
      $("#thumbStrip").innerHTML = "";
      $("#thumbStrip").hidden = true;
      resetDropzone();
    }

    /* 恢复正文，文本视图仍可逐句定位 */
    if (rec.paragraphs && rec.paragraphs.length) {
      S.text = rec.paragraphs.map(function (p) {
        return Array.isArray(p) ? p.map(function (x) { return x.t || ""; }).join("") : String(p);
      }).join("\n");
    } else {
      S.text = "";
    }
    $("#essayText").value = S.text;
    $("#textCount").textContent = ZP.countChars(S.text) + " 字";

    /* 批改结果存在 rec.result 里，批注在 rec.result.annos。
       早期这里直接把整条历史记录 rec 传给渲染函数，导致批注取不到
       （rec.annotations 是 undefined），表现为「打开历史记录后左右批注全空、
       画板也撑不开高度」。这里统一取结果对象。 */
    var res = rec.result || rec;

    /* 默认显示原稿：有原稿图就停在图片视图（批注画在留白），
       只有纯文字稿才用「识别文本」视图 */
    if (S.image) {
      S.view = "image";
      S.imgPage = 0;
      R.imageSheet(S.image.dataUrl, S.image, res);
    } else {
      S.view = "text";
      R.essay(res);
    }
    R.report(res);
    paintStaleChip();
    syncSeg();

    $("#stageTitle").textContent = rec.title || "历史记录";
    $("#sourceChip").innerHTML = "<i></i>历史记录";
    $("#reportSub").textContent = "历史批改 · " +
      new Date(rec.savedAt || Date.now()).toLocaleString("zh-CN");
    renderSideCost(rec);

    /* 历史记录同样是有结果的报告：必须刷新一次按钮区，
       否则「导出」与「已完成」标识不会出现（只有演示/新批改才走到那里）。 */
    refreshGradeUI();

    var sc = $("#stageScroll");
    if (sc) sc.scrollTo({ top: 0, behavior: "smooth" });
    toast("已载入历史记录：" + (rec.title || "未命名"));
  }

  /* ============================================================
     多份作文队列
     每份独立保存：图片、正文、姓名、年级、体裁、批改结果
     ============================================================ */
  /* ============================================================
     作文队列持久化
     原稿图本来只在内存里，刷新页面就全丢，历史记录也无从找回整组页。
     这里把队列存进 localStorage（体积大时自动降级），刷新后原样恢复。
     ============================================================ */
  var DOCS_KEY = "zhipi.docs.v1";

  function saveDocs() {
    if (S._saving) return true;      /* 防递归：syncCurrentDoc → saveDocs → syncCurrentDoc */
    S._saving = true;
    try {
      var brief = {
        active: S.activeDoc,
        list: (S.docs || []).map(function (d) {
          return {
            id: d.id, savedAt: d.savedAt || 0,
            images: d.images || [],
            text: d.text || "", title: d.title || "",
            student: d.student || "", grade: d.grade || "",
            genre: d.genre || "", result: d.result || null,
            elapsed: d.elapsed || 0
          };
        })
      };
      var payload = JSON.stringify(brief);
      try {
        localStorage.setItem(DOCS_KEY, payload);
        return true;
      } catch (e) {
        /* 空间不够：丢掉原稿大图，只保留文本与结果，至少不丢作文列表 */
        brief.list.forEach(function (d) {
          d.images = (d.images || []).map(function (im) {
            return { dataUrl: "", width: im.width || 0, height: im.height || 0, size: 0, name: im.name || "" };
          });
        });
        localStorage.setItem(DOCS_KEY, JSON.stringify(brief));
        return true;
      }
    } catch (e) {
      return false;
    } finally {
      S._saving = false;
    }
  }

  function loadDocs() {
    try {
      var raw = localStorage.getItem(DOCS_KEY);
      if (!raw) return null;
      var brief = JSON.parse(raw);
      if (!brief || !Array.isArray(brief.list) || !brief.list.length) return null;
      var list = brief.list.map(function (d) {
        var doc = newDoc();
        doc.id = d.id || doc.id;
        doc.savedAt = d.savedAt || 0;
        doc.images = Array.isArray(d.images) ? d.images.filter(function (im) { return im && im.dataUrl; }) : [];
        doc.text = d.text || "";
        doc.title = d.title || "";
        doc.student = d.student || "";
        doc.grade = d.grade || "";
        doc.genre = d.genre || "";
        doc.result = d.result || null;
        doc.elapsed = d.elapsed || 0;
        return doc;
      });
      return { list: list, active: Math.max(0, Math.min(list.length - 1, brief.active || 0)) };
    } catch (e) {
      return null;
    }
  }

  function newDoc() {
    return {
      id: "d" + Date.now() + Math.random().toString(36).slice(2, 6),
      images: [],
      text: "",
      title: "",
      student: "",
      grade: S.grade,
      genre: S.genre,
      result: null,
      savedAt: Date.now()
    };
  }

  /* 把当前编辑区状态写回队列中的当前项 */
  function syncCurrentDoc() {
    var doc = S.docs[S.activeDoc];
    if (!doc) return;
    doc.images = S.images.slice();
    doc.text = S.text;
    doc.title = S.title;
    doc.student = S.student;
    doc.grade = S.grade;
    doc.genre = S.genre;
    doc.result = S.result;
    /* 已有内容才更新排序时间 */
    if (doc.images.length || doc.text.trim() || doc.result) doc.savedAt = Date.now();
    saveDocs();
  }

  /* 从队列项装载到编辑区 */
  function loadDoc(idx) {
    var doc = S.docs[idx];
    if (!doc) return;
    S.activeDoc = idx;

    S.images = (doc.images || []).slice();
    S.image = S.images[0] || null;
    S.imgPage = 0;
    S.text = doc.text || "";
    S.title = doc.title || "";
    S.student = doc.student || "";
    S.grade = doc.grade || S.grade;
    /* 旧体裁名归一，保持按钮高亮与提示词口径一致 */
    S.genre = ZP.normGenre(doc.genre || S.genre);
    S.result = doc.result || null;
    S.demo = false;

    $("#gradeSelect").value = S.grade;
    $("#studentName").value = S.student;
    $("#essayText").value = S.text;
    $("#textCount").textContent = ZP.countChars(S.text) + " 字";
    Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (x) {
      x.classList.toggle("active", x.dataset.genre === S.genre);
    });
    updateGradeCard();
    renderDims();
    renderThumbs();
    renderSideCost(S.result);

    if (S.images.length) {
      $("#dzInner").style.display = "none";
      $("#dzInner").hidden = true;
      $("#thumbStrip").hidden = false;
    } else {
      resetDropzone();
    }

    if (S.result) {
      S.view = S.images.length ? "image" : "text";
      if (S.view === "image") R.imageSheet(S.image.dataUrl, S.image, S.result);
      else R.essay(S.result);
      R.report(S.result);
      paintStaleChip();
      $("#sourceChip").innerHTML = "<i></i>已批改";
      $("#reportSub").textContent = "历史结果 · " + new Date(doc.savedAt).toLocaleString("zh-CN");
    } else {
      if (S.images.length || S.text.trim()) {
        R.pending();
        R.emptyReport();
        $("#sourceChip").innerHTML = "<i></i>" + (S.images.length ? "原稿图片" : "文本输入");
        $("#reportSub").textContent = "等待批改";
      } else {
        R.emptyPaper();
        R.emptyReport();
        $("#sourceChip").innerHTML = "<i></i>空白画板";
        $("#reportSub").textContent = "上传作文照片或粘贴正文后开始批改";
      }
    }

    $("#stageTitle").textContent = S.title || (S.images.length ? "原稿 · 共 " + S.images.length + " 页" : "等待作文原稿");
    syncSeg();
    renderDocQueue();
    refreshGradeUI();
    var sc = $("#stageScroll");
    if (sc) sc.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* 作文列表已在界面移除：多份批改记录统一进「历史批改」。
     保留空实现，是因为队列切换/保存处仍有调用点，去掉会引发引用错误；
     顺带把当前份的编辑状态回写到队列，保证历史与导出拿到的是最新数据。 */
  function renderDocQueue() {
    try { syncCurrentDoc(); } catch (e) { /* 无队列时忽略 */ }
  }

  /* 列表 DOM 已移除：这里只做初始化占位，多份的浏览改由「历史批改」承担 */
  function initDocQueue() { /* no-op */ }

  /* 删除某一份；删完仍保留一份空白，避免界面失去落点 */
  function removeDoc(idx) {
    var doc = S.docs[idx];
    if (!doc) return;
    var name = doc.title || "这份作文";
    if (!confirm("删除「" + name + "」？删除后不可恢复。")) return;

    /* 同步删除历史：按标题+姓名定位该份的历史记录 */
    try {
      var hist = ZP.History.load();
      var hit = hist.filter(function (h) {
        if (h.docId && doc.id) return h.docId === doc.id;
        return (h.title || "") === (doc.title || "") && (h.student || "") === (doc.student || "");
      });
      hit.forEach(function (h) { ZP.History.remove(h.id); });
      if (hit.length) {
        ZP.Notice.push("已删除记录", "「" + name + "」的历史批改记录已同步删除", "info");
      }
    } catch (e) {}

    S.docs.splice(idx, 1);
    if (!S.docs.length) S.docs.push(newDoc());
    saveDocs();

    if (idx === S.activeDoc) {
      S.activeDoc = Math.max(0, Math.min(idx, S.docs.length - 1));
      loadDoc(S.activeDoc);
    } else {
      if (idx < S.activeDoc) S.activeDoc -= 1;
      renderDocQueue();
    }
    toast("已删除「" + name + "」。");
  }

  /* 添加一份新作文：保留已完成的份，切到新的空白份 */
  function addNewDoc() {
    syncCurrentDoc();
    S.docs.push(newDoc());
    S.activeDoc = S.docs.length - 1;

    S.images = [];
    S.image = null;
    S.imgPage = 0;
    S.text = "";
    S.title = "";
    S.student = "";
    S.result = null;
    S.demo = false;
    S.view = "text";

    $("#studentName").value = "";
    $("#essayText").value = "";
    $("#textCount").textContent = "0 字";
    var strip = $("#thumbStrip");
    if (strip) { strip.innerHTML = ""; strip.hidden = true; }
    resetDropzone();

    $("#stageTitle").textContent = "等待作文原稿";
    $("#sourceChip").innerHTML = "<i></i>空白画板";
    $("#reportSub").textContent = "新的一份 · 等待批改";

    clearResult();
    R.emptyPaper();
    R.emptyReport();
    syncSeg();
    renderDocQueue();

    refreshGradeUI();

    var sc = $("#stageScroll");
    if (sc) sc.scrollTo({ top: 0, behavior: "smooth" });
    toast("已新建一份，可继续上传。之前几份都保留在「作文列表」里。", "ok");
  }

  /* 当前份已有内容时才另起一份，否则直接复用，避免产生空条目 */
  function startNextEssay() {
    syncCurrentDoc();
    var cur = S.docs[S.activeDoc];
    var hasContent = cur && ((cur.images && cur.images.length) || (cur.text || "").trim() || cur.result || cur.grading);
    if (hasContent) {
      addNewDoc();
    } else {
      toast("当前这份还是空的，直接上传下一份即可。");
    }
  }

  /* 组装当前报告 HTML：HTML 导出与 PDF 导出共用同一份文档，
     保证两种格式的版式、内容完全一致 */
  function buildReportHtml() {
    var r = S.result;
    /* 雷达图：从画面上取一份位图，保证报告里的图和界面一致 */
    var radar = "";
    try { radar = $("#radar").toDataURL("image/png"); } catch (e) { radar = ""; }

    /* 白板每页一张（含人工微调后的位置）→ 概览 → 思路 → 练笔 → 润色；
       稿源文本批改时没有图片，导出模块自动生成「文本原稿批注页」，
       作文原文不再缺失 */
    return ZP.ReportExport.build(r, {
      images: S.images || [],
      text: S.text || "",
      weights: S.weights,
      radar: radar,
      withBoard: (r.source === "vision") && (S.images || []).length > 0
    });
  }

  function reportBaseName() {
    var r = S.result || {};
    return "笔墨生香报告_" + (r.student || "未署名") + "_" + (r.title || "作文");
  }

  function exportReport() {
    if (!S.result) { toast("暂无批改结果可导出。", "err"); return; }
    var html = buildReportHtml();
    var baseName = reportBaseName();

    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = baseName + ".html";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
    toast("报告已导出为 HTML 文件。", "ok");
  }

  /* ---------------- 一键导出 PDF ----------------
     桌面版：报告 HTML 交给主进程隐藏窗口排版 → printToPDF → 保存框，
     点击即得与 HTML 同版式的 PDF。
     浏览器版：同一份 HTML 放进隐藏 iframe，排版完成后调起打印，
     选「另存为 PDF」即可（浏览器安全限制无法静默写盘）。 */
  var pdfExporting = false;

  function exportPdf() {
    if (!S.result) { toast("暂无批改结果可导出。", "err"); return; }
    if (pdfExporting) return;
    var btn = $("#exportPdfBtn");
    var html = buildReportHtml();
    var baseName = reportBaseName();

    if (window.zhipiDesktop && window.zhipiDesktop.exportPdf) {
      pdfExporting = true;
      if (btn) btn.classList.add("busy");
      /* 主进程会立即弹出保存位置对话框；选完后自动生成，无需其他操作 */
      window.zhipiDesktop.exportPdf({ html: html, baseName: baseName })
        .then(function (ret) {
          if (ret && ret.ok) {
            toast("PDF 已保存：" + ret.filePath, "ok");
          } else if (ret && ret.canceled) {
            /* 用户取消保存，不算错误 */
          } else if (ret && ret.error === "busy") {
            toast("上一份 PDF 还在生成中，请稍候。", "err");
          } else {
            toast("PDF 导出失败：" + ((ret && ret.error) || "未知错误"), "err");
          }
        })
        .catch(function (e) {
          toast("PDF 导出失败：" + (e && e.message || e), "err");
        })
        .finally(function () {
          pdfExporting = false;
          if (btn) btn.classList.remove("busy");
        });
      return;
    }

    /* 浏览器环境：没有系统保存框权限，改为直接下载 PDF 文件——
       用本页 Canvas 逐页绘制不现实，这里复用「打印→另存为 PDF」，
       但先在新窗口完成自动排版，用户只需在打印框点一次保存。 */
    pdfExporting = true;
    if (btn) btn.classList.add("busy");
    var frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    frame.setAttribute("aria-hidden", "true");
    document.body.appendChild(frame);
    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    frame.src = URL.createObjectURL(blob);
    var done = false;
    function cleanup() {
      setTimeout(function () {
        try { URL.revokeObjectURL(frame.src); } catch (e) {}
        frame.remove();
        pdfExporting = false;
        if (btn) btn.classList.remove("busy");
      }, 1500);
    }
    frame.onload = function () {
      try {
        var doc = frame.contentDocument;
        /* blob/srcdoc iframe 会继承主页面的严格 CSP（script-src 'self'），
           报告内联的排版脚本会被拦。这里在父页面（有执行权）对 iframe
           DOM 手动跑一遍同样的排版逻辑，保证打印版式与独立打开一致。 */
        function layoutIn(d) {
          function topIn(el, ref) {
            var y = 0, n = el;
            while (n && n !== ref) { y += n.offsetTop; n = n.offsetParent; }
            return y;
          }
          function stack(cs, H, want) {
            var hs = cs.map(function (c) { return c.offsetHeight; });
            var total = hs.reduce(function (a, b) { return a + b; }, 0);
            var tops = want.slice(), prev = -1e9, i;
            if (total + 10 * (cs.length - 1) <= H) {
              for (i = 0; i < tops.length; i++) {
                if (tops[i] < prev + 14) tops[i] = prev + 14;
                if (tops[i] < 0) tops[i] = 0;
                prev = tops[i] + hs[i];
              }
              var over = prev - H;
              if (over > 0.5) {
                var sh = Math.min(over, tops[0]);
                if (sh > 0) tops = tops.map(function (t) { return t - sh; });
              }
            } else {
              var acc = 0;
              for (i = 0; i < tops.length; i++) { tops[i] = acc; acc += hs[i] + 10; }
            }
            return { tops: tops, need: Math.ceil(tops[tops.length - 1] + hs[hs.length - 1] + 8) };
          }
          [].slice.call(d.querySelectorAll(".eboard")).forEach(function (bd) {
            var isText = bd.classList.contains("text-board");
            var sheet = bd.querySelector(isText ? ".tsheet" : ".esheet");
            if (!sheet) return;
            if (isText) sheet.style.height = "";
            var H = sheet.offsetHeight;
            if (!H) return;
            var maxCol = H;
            [].slice.call(bd.querySelectorAll(".ecol")).forEach(function (col) {
              var cs = [].slice.call(col.querySelectorAll(".ecard"));
              if (!cs.length) return;
              cs.forEach(function (c) { c.style.transform = "none"; c.style.top = "0px"; });
              var want = cs.map(function (c) {
                if (isText) {
                  var no = c.getAttribute("data-tno");
                  var sent = no ? sheet.querySelector('.tsent[data-tno="' + no + '"]') : null;
                  if (sent) return topIn(sent, sheet) + sent.offsetHeight / 2 - c.offsetHeight / 2;
                  return H - c.offsetHeight - 6;
                }
                var p = parseFloat(c.getAttribute("data-top")) || 0;
                return p / 100 * H - c.offsetHeight / 2;
              });
              var r = stack(cs, H, want);
              cs.forEach(function (c, i) { c.style.transform = "none"; c.style.top = Math.round(r.tops[i]) + "px"; });
              var ch = Math.max(H, r.need);
              col.style.height = ch + "px";
              col.style.minHeight = ch + "px";
              if (ch > maxCol) maxCol = ch;
            });
            if (!isText) { sheet.style.minHeight = ""; sheet.style.height = H + "px"; }
            bd.style.minHeight = Math.max(H, maxCol) + "px";
          });
        }
        var t0 = Date.now();
        (function wait() {
          if (done) return;
          var ready = doc && doc.documentElement.getAttribute("data-layout-done") === "1";
          if (!ready && doc && doc.readyState === "complete") {
            /* 内联脚本被 CSP 拦截时兜底：父页面直接排版 */
            try { layoutIn(doc); ready = true; } catch (e2) { /* 继续等 */ }
          }
          if (ready || Date.now() - t0 > 8000) {
            done = true;
            toast("已按报告版式排好，打印对话框中选择「另存为 PDF」即可。");
            frame.contentWindow.focus();
            frame.contentWindow.print();
            cleanup();
          } else { setTimeout(wait, 100); }
        })();
      } catch (e) {
        toast("PDF 导出失败：" + (e && e.message || e), "err");
        cleanup();
      }
    };
  }
  /* ---------------- 弹窗 ---------------- */
  var NL = String.fromCharCode(10);

  var MODAL = {
    api: {
      title: "AI 接口配置说明",
      sub: "接入任意 OpenAI 兼容接口，三步即可开始真实批改",
      body:
        '<h4><span>1</span>选择服务商</h4>' +
        "<p>内置 DeepSeek、通义千问、Kimi、智谱、OpenAI 等预设；选择后地址与模型会自动填好，只需补齐自己的 Key。若使用 Ollama、vLLM 等本地模型，选「自定义 / 本地」，地址填 <code>http://127.0.0.1:11434/v1</code>。</p>" +
        "<h4><span>2</span>填写接口信息</h4>" +
        "<ul><li><b>接口地址</b>：以 <code>/v1</code> 结尾的 Base URL，程序会自动补 <code>/chat/completions</code>。</li>" +
        "<li><b>模型</b>：如 <code>deepseek-chat</code>、<code>qwen-plus</code>、<code>glm-4-flash</code>。</li>" +
        "<li><b>API Key</b>：仅保存在本机浏览器 localStorage，不经任何中间服务器。</li></ul>" +
        "<h4><span>3</span>测试并开始批改</h4>" +
        "<p>点「测试连接」，返回「接口连接成功」即可。批改时会按年级课标要求发送结构化提示词，模型直接返回四维评分、逐句批注、写作思路、小练笔与升格范文。</p>" +
        '<div class="warnbox">提示：浏览器直连第三方接口可能受跨域（CORS）限制。若出现「网络请求失败」，请确认服务商是否允许浏览器直连；本地部署可用 Nginx 反向代理并加上 CORS 头。</div>' +
        "<h4>自建代理示例</h4>" +
        "<pre><span class=\"c\"># nginx.conf</span>\nlocation /v1/ {\n  proxy_pass https://api.deepseek.com/v1/;\n  add_header Access-Control-Allow-Origin *;\n  add_header Access-Control-Allow-Headers *;\n}</pre>"
    },
    ocr: {
      title: "图片批改 · 两种方式",
      sub: "没有本地 OCR 也能用：交给支持视觉的模型直接读图",
      body:
        '<div class="warnbox" style="background:#eef7f2;border-color:#cfe6da;color:#2c7d5f">' +
          "<b>推荐：视觉模型直读。</b>不需要装任何东西，上传作文照片后，模型自己读图、自己批改，批注仍然逐句画线。</div>" +
        "<h4><span>1</span>用视觉模型（无需本地部署）</h4>" +
        "<ul>" +
          "<li>在「图片识别方式」选择 <b>视觉模型直读</b>。</li>" +
          "<li>选一个预设：通义千问 VL、智谱 GLM-4V、GPT-4o、Kimi 视觉版、硅基流动 Qwen2.5-VL。</li>" +
          "<li>填入该模型的接口 Key（与主批改 Key 相同则自动复用）。</li>" +
          "<li>点「测试读图」：会用一张写着「笔墨生香」的小图验证模型是否真能看图，而不是只回文字。</li>" +
        "</ul>" +
        "<pre># 视觉请求示例（OpenAI 兼容协议）" + NL +
        '{' + NL + '  "model": "qwen-vl-max",' + NL + '  "messages": [{' + NL +
        '    "role": "user",' + NL + '    "content": [' + NL +
        '      {"type": "text", "text": "读取并批改这篇作文"},' + NL +
        '      {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,..."}}' + NL +
        '    ]' + NL + '  }]' + NL + '}</pre>' +
        "<h4><span>2</span>用本地 OCR（内网环境）</h4>" +
        "<p>若图片不能出内网，切到 <b>本地 OCR</b>，启动 <code>local_ocr/server.py</code>" +
        "（PaddleOCR），填 <code>http://127.0.0.1:8866</code>，点「测试识别」。部署步骤见 <code>local_ocr/README.md</code>。</p>" +
        '<div class="warnbox">说明：切换后若仍用纯文本模型（如 deepseek-chat）读图，会报“模型不支持图片”，' +
        "此时界面会提示你换用 VL 模型——不会用模板编造批改结果。</div>" +
        "<h4><span>3</span>效果建议</h4>" +
        "<ul>" +
          "<li>拍照尽量正对纸面、光线均匀，避免阴影与倾斜，识别与画线都会更准。</li>" +
          "<li>图片会自动压缩到长边 1600px 再上传，兼顾清晰度与请求体积。</li>" +
          "<li>视觉直读模式下，批注按段落位置估算对齐；若同时填了正文，会改用逐句精确对齐。</li>" +
        "</ul>"
    }
  };

  function openModal(kind) {
    var cfg = MODAL[kind] || MODAL.api;
    $("#modalTitle").textContent = cfg.title;
    $("#modalSub").textContent = cfg.sub;
    $("#modalBody").innerHTML = cfg.body;
    $("#modal").hidden = false;
  }

  function initModal() {
    $$("[data-close]").forEach(function (el) {
      el.addEventListener("click", function () { $("#modal").hidden = true; });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") $("#modal").hidden = true;
    });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    var splash = $("#splash");
    if (splash) setTimeout(function () { splash.classList.add("out"); setTimeout(function () { splash.remove(); }, 700); }, 1250);
    initGenres();
    initGrades();
    initAccordion();
    initConfigAccordion();
    initConfig();
    initThinkMode();
    initUpload();
    initText();
    initStageTools();
    initTabs();
    initGradeButton();
    initName();
    initModal();

    ZP.History.attach({
      toast: toast,
      esc: R.esc,
      fmt: R.fmt,
      onRestore: restoreHistory
    });
    ZP.History.badge();
    ZP.Notice.attach({ esc: R.esc, onErrorDetail: showErrorDialog });
    ZP.Notice.init();

    updateGradeCard();
    renderDims();
    /* 启动即「待批改」：不预置演示作文，避免误以为是真实批改结果。
       只有用户主动点「载入演示作文」才展示演示稿。 */
    S.demo = false;
    S.result = null;
    S.images = [];
    S.image = null;
    S.text = "";
    S.title = "";
    /* 先前会话的作文队列：刷新后原样恢复，历史记录才能找回整组原稿 */
    var restored = loadDocs();
    if (restored && restored.list.length) {
      S.docs = restored.list;
      S.activeDoc = restored.active;
      loadDoc(S.activeDoc);
    } else {
      S.docs = [newDoc()];
      S.activeDoc = 0;
    }
    if (restored && restored.list.length) {
      /* 恢复成功：界面已由 loadDoc 填好，不能再走下面的「清空」分支，
         否则会把刚恢复的分数与批注抹掉（存储里也会被写成 null）。 */
      $("#studentName").value = S.student || "";
      $("#essayText").value = S.text || "";
      $("#textCount").textContent = ZP.countChars(S.text) + " 字";
      if (S.result) {
        R.report(S.result);
        paintStaleChip();
        if (S.view === "image" && S.image) R.imageSheet(S.image.dataUrl, S.image, S.result);
        else if (S.result.paragraphs) R.essay(S.result);
      } else {
        R.emptyReport();
        R.emptyPaper();
      }
      syncSeg();
      renderDocQueue();
    } else {
      $("#studentName").value = "";
      $("#essayText").value = "";
      $("#textCount").textContent = "0 字";
      clearResult();
      R.emptyPaper();
      R.emptyReport();
      syncSeg();
      $("#stageTitle").textContent = "等待作文原稿";
      $("#sourceChip").innerHTML = "<i></i>空白画板";
      $("#reportSub").textContent = "上传作文照片或粘贴正文后开始批改";
      renderDocQueue();
    }

    window.addEventListener("resize", function () {
      if (!S.result) return;
      clearTimeout(window.__zpResize);
      window.__zpResize = setTimeout(function () {
        if (S.view === "image") return;
        R.essay(S.result);
      }, 260);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window.ZP);
