// Shared by the extension popup and the in-page drawer, in isolated worlds.
const ReboReading = (() => {
  "use strict";

  const fields = [
    ["width", "详情窗口宽度", 73, 50, 98, 1, "%"],
    ["height", "详情窗口高度", 88, 50, 98, 1, "%"],
    ["media", "图片区域比例", 60, 40, 75, 1, "%"],
    ["font", "正文字号", 16, 12, 24, 1, "px"],
    ["line", "正文行高", 1.7, 1.2, 2.2, 0.1, ""],
    ["gap", "段落间距", 12, 0, 32, 1, "px"],
    ["unified", "正文评论统一滚动", true],
    ["preserve", "保留原始换行", true],
    ["smart", "智能分段", false],
    ["enlarge", "图片自适应放大", true]
  ];
  const defaults = Object.fromEntries(fields.map(([key, , value]) => [key, value]));
  const storageKey = (key) => `reboWide.${key}`;

  function normalize(value, [, , initial, min, max, step]) {
    if (typeof initial === "boolean") return typeof value === "boolean" ? value : initial;
    if (!Number.isFinite(value)) return initial;
    const bounded = Math.min(max, Math.max(min, value));
    return Number((Math.round(bounded / step) * step).toFixed(1));
  }

  async function mount(panel, apply = () => {}, prefix = "") {
    const stored = await chrome.storage.local.get(fields.map(([key]) => storageKey(key)));
    const values = { ...defaults };
    const controls = new Map();
    const rows = fields.map(([key, label, initial, min, max, step, unit]) => {
      if (typeof initial === "boolean") {
        return `<label class="${prefix}setting">
          <strong>${label}</strong>
          <span class="${prefix}switch">
            <input type="checkbox" data-reading="${key}">
            <span class="${prefix}switch-track" aria-hidden="true"></span>
          </span>
        </label>`;
      }
      const attrs = `min="${min}" max="${max}" step="${step}" data-reading="${key}"`;
      return `<div class="${prefix}setting rebo-range">
        <strong>${label}</strong>
        <input type="range" ${attrs} aria-label="${label}">
        <input type="number" ${attrs} aria-label="${label}数值">
        <span>${unit}</span>
      </div>`;
    });
    // Only static extension labels and numeric bounds enter this template.
    panel.innerHTML = `<div class="rebo-reading-heading">
      <strong>阅读增强</strong>
      <button type="button" data-reading-reset>恢复默认设置</button>
    </div>${rows.join("")}`;

    function render(field, next) {
      const key = field[0];
      values[key] = normalize(next, field);
      for (const input of controls.get(key)) {
        if (input.type === "checkbox") input.checked = values[key];
        else if (input.valueAsNumber !== values[key]) input.value = String(values[key]);
      }
    }

    function save(entries) {
      const patch = {};
      for (const [key, value] of Object.entries(entries)) patch[storageKey(key)] = value;
      chrome.storage.local.set(patch).catch(() => {
        panel.querySelector("[data-reading-reset]").textContent = "保存失败，请刷新";
      });
    }

    for (const field of fields) {
      const key = field[0];
      const inputs = [...panel.querySelectorAll(`[data-reading="${key}"]`)];
      controls.set(key, inputs);
      render(field, stored[storageKey(key)]);
      for (const input of inputs) {
        const update = () => {
          const next = input.type === "checkbox" ? input.checked : input.valueAsNumber;
          render(field, next);
          apply(values);
          save({ [key]: values[key] });
        };
        input.addEventListener("change", update);
        if (input.type === "range") {
          let frame = 0;
          input.addEventListener("input", () => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
              frame = 0;
              update();
            });
          });
        }
      }
    }
    panel.querySelector("[data-reading-reset]").addEventListener("click", () => {
      for (const field of fields) render(field, defaults[field[0]]);
      apply(values);
      save(defaults);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      let changed = false;
      for (const field of fields) {
        const change = changes[storageKey(field[0])];
        if (!change || values[field[0]] === change.newValue) continue;
        render(field, change.newValue);
        changed = true;
      }
      if (changed) apply(values);
    });
    apply(values);
  }

  return { defaults, mount };
})();
