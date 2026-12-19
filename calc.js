(function () {
  "use strict";

  function byId(id) { return document.getElementById(id); }
  function num(id, fb) {
    var el = byId(id);
    if (!el) return fb || 0;
    var v = parseFloat(el.value);
    return isFinite(v) ? v : (fb || 0);
  }
  function setText(id, val) { var el = byId(id); if (el) el.textContent = val; }
  function fmt(v, d) {
    var dec = typeof d === "number" ? d : 2;
    if (!isFinite(v)) return "0.00";
    if (Math.abs(v) < 0.0000005) v = 0;
    return v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function fmtMoney(v, d) {
    var dec = typeof d === "number" ? d : 2;
    if (!isFinite(v)) return "$0.00";
    var thresh = dec === 4 ? 0.00005 : 0.005;
    if (Math.abs(v) < thresh) v = 0;
    return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function formatNeg(v, suffix) {
    if (!isFinite(v) || Math.abs(v) < 0.05) return "0.0" + (suffix || "");
    return (v < 0 ? "-" : "") + fmt(Math.abs(v), 1) + (suffix || "");
  }

  function initTheme() {
    var stored = null;
    try { stored = localStorage.getItem("tcdb_theme"); } catch (e) {}
    if (stored === "dark" || stored === "light") document.documentElement.setAttribute("data-theme", stored);
    var btn = byId("theme-toggle");
    if (btn) {
      btn.addEventListener("click", function () {
        var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", cur);
        try { localStorage.setItem("tcdb_theme", cur); } catch (e) {}
        btn.textContent = cur === "dark" ? "Light" : "Dark";
      });
      btn.textContent = document.documentElement.getAttribute("data-theme") === "dark" ? "Light" : "Dark";
    }
  }

  function initHubSearch() {
    var input = byId("hub-search");
    if (!input) return;
    var cards = Array.prototype.slice.call(document.querySelectorAll(".tool-card"));
    var sections = Array.prototype.slice.call(document.querySelectorAll(".cat-section"));
    var countEl = byId("hub-count");
    function applyFilter() {
      var q = input.value.trim().toLowerCase();
      var shown = 0;
      cards.forEach(function (card) {
        var hay = (card.getAttribute("data-search") || card.textContent).toLowerCase();
        var match = !q || hay.indexOf(q) !== -1;
        card.classList.toggle("hidden", !match);
        if (match) shown++;
      });
      sections.forEach(function (sec) {
        sec.classList.toggle("hidden", sec.querySelectorAll(".tool-card:not(.hidden)").length === 0);
      });
      if (countEl) countEl.textContent = shown + " / " + cards.length + " calculators";
    }
    input.addEventListener("input", applyFilter);
    applyFilter();
  }

  // 1. Single LLM API Token Cost
  function runApiCost(cfg) {
    var inRate = Math.max(0, num("inp-in-rate", cfg.inRate));
    var outRate = Math.max(0, num("inp-out-rate", cfg.outRate));
    var cacheRate = Math.max(0, num("inp-cache-rate", cfg.cacheRate));
    var inTok = Math.max(0, num("inp-in-tok", cfg.inTok || 2500));
    var outTok = Math.max(0, num("inp-out-tok", cfg.outTok || 600));
    var reqDay = Math.max(0, num("inp-req-day", cfg.reqDay || 500));
    var cachePct = Math.max(0, Math.min(95, num("inp-cache-pct", cfg.cachePct || 30))) / 100;

    var effInRate = inRate * (1 - cachePct) + cacheRate * cachePct;
    var costPerReqUncached = ((inTok / 1e6) * inRate) + ((outTok / 1e6) * outRate);
    var costPerReq = ((inTok / 1e6) * effInRate) + ((outTok / 1e6) * outRate);
    var daily = costPerReq * reqDay;
    var monthly = daily * 30;
    var monthlyUncached = costPerReqUncached * reqDay * 30;
    var monthlySaved = monthlyUncached - monthly;
    var annual = monthly * 12;

    setText("kpi-1", fmtMoney(monthly, 2));
    setText("kpi-2", fmtMoney(costPerReq, 4));
    setText("row-daily", fmtMoney(daily, 2));
    setText("row-annual", fmtMoney(annual, 2));
    setText("row-uncached", fmtMoney(monthlyUncached, 2));
    setText("row-saved", fmtMoney(monthlySaved, 2));
    setText("row-in-m", fmt((inTok * reqDay * 30) / 1e6, 2) + "M tokens/mo");
    setText("row-out-m", fmt((outTok * reqDay * 30) / 1e6, 2) + "M tokens/mo");
  }

  // 2. Router & Caching / Model A vs B Comparison
  function runRouterCompare(cfg) {
    var aIn = Math.max(0, num("inp-a-in", cfg.aIn));
    var aOut = Math.max(0, num("inp-a-out", cfg.aOut));
    var bIn = Math.max(0, num("inp-b-in", cfg.bIn));
    var bOut = Math.max(0, num("inp-b-out", cfg.bOut));
    var inTok = Math.max(0, num("inp-in-tok", cfg.inTok || 3000));
    var outTok = Math.max(0, num("inp-out-tok", cfg.outTok || 700));
    var reqDay = Math.max(0, num("inp-req-day", cfg.reqDay || 1000));
    var fastShare = Math.max(0, Math.min(100, num("inp-fast-share", cfg.fastShare))) / 100;
    var fixedMo = Math.max(0, num("inp-fixed-mo", cfg.fixedMo || 0));

    var reqMo = reqDay * 30;
    var costA = reqMo * (((inTok / 1e6) * aIn) + ((outTok / 1e6) * aOut));
    var unitB = ((inTok / 1e6) * bIn) + ((outTok / 1e6) * bOut);
    var unitA = ((inTok / 1e6) * aIn) + ((outTok / 1e6) * aOut);
    var blended = reqMo * (unitA * (1 - fastShare) + unitB * fastShare) + fixedMo;
    var saved = costA - blended;
    var pct = costA > 0 ? (saved / costA) * 100 : 0;

    setText("kpi-1", fmtMoney(blended, 2));
    setText("kpi-2", fmtMoney(saved, 2));
    setText("row-a-mo", fmtMoney(costA, 2));
    setText("row-b-mo", fmtMoney(blended, 2));
    setText("row-fixed", fmtMoney(fixedMo, 2));
    setText("row-pct", formatNeg(pct, "%"));
    setText("row-annual-save", fmtMoney(saved * 12, 2));
    setText("row-req-mo", fmt(reqMo, 0) + " requests/mo");
  }

  // 3. Agent Loop & RAG Token Burn
  function runAgentRag(cfg) {
    var steps = Math.max(1, Math.round(num("inp-steps", cfg.steps || 6)));
    var baseCtx = Math.max(0, num("inp-base-ctx", cfg.baseCtx || 3000));
    var growth = Math.max(0, num("inp-growth", cfg.growth || 900));
    var outStep = Math.max(0, num("inp-out-step", cfg.outStep || 350));
    var inRate = Math.max(0, num("inp-in-rate", cfg.inRate || 3.00));
    var outRate = Math.max(0, num("inp-out-rate", cfg.outRate || 15.00));
    var runsDay = Math.max(0, num("inp-runs-day", cfg.runsDay || 200));

    var totalInPerRun = 0;
    for (var i = 0; i < steps; i++) totalInPerRun += (baseCtx + i * growth);
    var totalOutPerRun = steps * outStep;
    var costPerRun = ((totalInPerRun / 1e6) * inRate) + ((totalOutPerRun / 1e6) * outRate);
    var naiveFlatIn = steps * baseCtx;
    var bloatPct = naiveFlatIn > 0 ? ((totalInPerRun - naiveFlatIn) / naiveFlatIn) * 100 : 0;
    var monthly = costPerRun * runsDay * 30;

    setText("kpi-1", fmtMoney(costPerRun, 4));
    setText("kpi-2", fmtMoney(monthly, 2));
    setText("row-in-run", fmt(totalInPerRun, 0) + " input tokens");
    setText("row-out-run", fmt(totalOutPerRun, 0) + " output tokens");
    setText("row-per-1k", fmtMoney(costPerRun * 1000, 2));
    setText("row-bloat", formatNeg(bloatPct, "% extra input"));
    setText("row-annual", fmtMoney(monthly * 12, 2));
  }

  // 4. n8n / Zapier / MCP Ops ROI
  function runOpsRoi(cfg) {
    var saasMo = Math.max(0, num("inp-saas-mo", cfg.saasMo || 99));
    var selfMo = Math.max(0, num("inp-self-mo", cfg.selfMo || 12));
    var hoursSavedMo = Math.max(0, num("inp-hours", cfg.hours || 12));
    var hourlyVal = Math.max(0, num("inp-hourly-val", cfg.hourlyVal || 35));
    var setupCost = Math.max(0, num("inp-setup", cfg.setup || 39));
    var opsRunsMo = Math.max(0, num("inp-runs-mo", cfg.runsMo || 25000));

    var cashSavedMo = saasMo - selfMo;
    var timeValMo = hoursSavedMo * hourlyVal;
    var totalValMo = cashSavedMo + timeValMo;
    var paybackDays = cashSavedMo > 0 ? (setupCost / cashSavedMo) * 30 : (totalValMo > 0 ? (setupCost / totalValMo) * 30 : 0);
    var costPer1k = opsRunsMo > 0 ? (selfMo / (opsRunsMo / 1000)) : 0;

    setText("kpi-1", fmtMoney(cashSavedMo, 2));
    setText("kpi-2", fmtMoney(totalValMo, 2));
    setText("row-saas", fmtMoney(saasMo, 2));
    setText("row-self", fmtMoney(selfMo, 2));
    setText("row-annual-cash", fmtMoney(cashSavedMo * 12, 2));
    setText("row-time-val", fmtMoney(timeValMo, 2) + " (" + fmt(hoursSavedMo, 1) + " hrs)");
    setText("row-per-1k", fmtMoney(costPer1k, 2) + " / 1k runs");
    setText("row-payback", paybackDays > 0 ? fmt(paybackDays, 1) + " days" : "N/A");
  }

  function initCalculator() {
    var cfgEl = byId("calc-config");
    if (!cfgEl) return;
    var cfg;
    try { cfg = JSON.parse(cfgEl.textContent); } catch (e) { return; }
    function recompute() {
      if (cfg.mode === "api_cost") runApiCost(cfg);
      else if (cfg.mode === "router_compare") runRouterCompare(cfg);
      else if (cfg.mode === "agent_rag") runAgentRag(cfg);
      else if (cfg.mode === "ops_roi") runOpsRoi(cfg);
    }
    Array.prototype.slice.call(document.querySelectorAll("#calc-form input, #calc-form select")).forEach(function (el) {
      el.addEventListener("input", recompute);
      el.addEventListener("change", recompute);
    });
    recompute();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initHubSearch();
    initCalculator();
  });
})();
