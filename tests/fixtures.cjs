const { execFileSync } = require("node:child_process");

const base = "https://weibo.com/test/";
const users = ["海风手记", "云层观察员", "小岛来信", "日落收藏家", "林间散步", "沿岸电台"];
const user = (i) => ({ idstr: String(i + 1000), screen_name: users[i % users.length], avatar_hd: base + "avatar" + i });
const post = (id, text, extra) => ({
  idstr: String(id), text, user: user(id % 6), comments_count: 60, attitudes_count: 128,
  reposts_count: 7, created_at: "2026-01-10T08:00:00Z", ...extra
});
const pictures = (...names) => ({ pic_infos: names.map(name => ({ large: { url: base + name } })) });
const sentence = "沿着石阶向山顶走，每转过一个弯，眼前的海面就又开阔了一点。";
const longText = "<p>第一段，清晨的港口。<br>渔船归来。<br><br>码头渐渐热闹起来。</p>" +
  "<p>第二段，<a href='https://weibo.com/u/12'>@海风手记</a> #海边日记# " +
  "<img alt='[微笑]' src='" + base + "avatar2'>\n这行来自原文。</p><p>" + sentence.repeat(32) + "</p>";
const statuses = [
  post(1, "午后的一阵海风。"),
  post(2, "清晨的港口……", { isLongText: true }),
  post(3, "从山上望向海湾，远处还能看到白色的小帆。", pictures("wide")),
  post(4, "看云。", pictures("portrait")),
  post(5, "长图记录下的旅程。", pictures("tall")),
  post(6, "#海边日记# 日落之后，海面还留着一点光。\n\n沿着海岸往北，风慢慢静了下来。今天最喜欢的是最后一张。", pictures("wide", "portrait", "evening")),
  post(7, "影像测试", { page_info: { media_info: { stream_url_hd: base + "hd.webm", stream_url: base + "sd.webm" } } }),
  post(8, "转发时写下的感想。", { retweeted_status: post(91, "原博第一行\n原博第二行") }),
  post(9, sentence.repeat(15)),
  post(10, "外层正文", { retweeted_status: post(92, "来自山顶的照片。", pictures("portrait")) }),
  post(11, "原始分段……", { isLongText: true }),
  post(12, "甲乙丙", { text_raw: "甲\r\n乙\n\n丙" })
];

function landscape(name) {
  const avatar = name.startsWith("avatar");
  const w = avatar ? 80 : 960;
  const h = avatar ? 80 : name === "tall" ? 9600 : name === "portrait" ? 1440 : 720;
  const id = Number(name.slice(6)) % 6;
  const color = ["#227e84", "#e89359", "#d56253", "#5b72a3", "#869451", "#946e96"][id];
  const sunset = name === "wide";
  const art = avatar
    ? `<rect width="80" height="80" fill="${color}"/><circle cx="40" cy="33" r="14" fill="#fff2d3"/><circle cx="40" cy="79" r="28" fill="#fff2d3"/>`
    : `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sunset ? "#526292" : "#216071"}"/><stop offset=".56" stop-color="#ffc193"/><stop offset="1" stop-color="#e66c5e"/></linearGradient>
      <linearGradient id="sea" x2="0" y2="1"><stop stop-color="#408897"/><stop offset="1" stop-color="#133753"/></linearGradient></defs>
      <rect width="960" height="${h}" fill="url(#sky)"/>
      <circle cx="570" cy="${h * 0.425}" r="86" fill="#fff2ca"/>
      <g transform="translate(0 ${h * 0.57})">
        <path d="M0 0V-112L95 -168 230 -90 280 -110 460 0M960 0V-180L862 -143 796 -94 746 -102 600 0" fill="#575678"/>
        <path d="M0 0V-97L80 -112 220 -62 300 -58 406 0M960 0V-102L810 -80 690 0" fill="#273d5b"/>
        <rect width="960" height="${h}" fill="url(#sea)"/>
        ${Array.from({length: 48}, (_, i) => `<rect x="${550 + Math.sin(i * 7) * (i + 36)}" y="${6 * i}" width="${30 + 50 * Math.abs(Math.cos(i))}" height="2" rx="1" fill="#ffd5a8" opacity="${0.8 - i / 65}"/>`).join("")}
        <path d="M280 115l100 0 -16 12h-69Z" fill="#17324b"/><path d="M331 2v105h-47ZM338 36v71h38Z" fill="#fff3d5"/>
      </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${art}</svg>`;
}

const notes = ["第一张的光线好温柔。", "想在这样的海边坐到天黑。", "喜欢小帆船和远处山脊的层次。", "最后一张很适合做壁纸！", "隔着屏幕都能听见海浪声。", "等一个日出的版本。"];
function comment(id) {
  return { idstr: String(10000 + id), text_raw: notes[id % notes.length], user: user(id + 1),
    ...(id === 0 ? { total_number: 6, comments: [comment(100), comment(101)] } : {}) };
}

function fixtures() {
  const video = execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i",
    "testsrc2=size=320x180:rate=10", "-t", "12", "-c:v", "libvpx", "-deadline", "realtime", "-f", "webm", "-"]);
  return async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    if (request.method() !== "GET") return route.abort();
    if (pathname === "/" || pathname === "/mygroups") {
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html>
        <html lang="zh-CN"><meta charset="utf-8"><style>body{font-family:Microsoft YaHei,sans-serif;background:#edf1f5;margin:28px auto;max-width:1140px}</style>
        <body><div><div><div><div class="vue-recycle-scroller"></div></div></div></div>
        <script>setTimeout(() => fetch("/ajax/feed/friendstimeline"), 300)</script></body></html>` });
    }
    if (pathname === "/ajax/feed/friendstimeline") return route.fulfill({ json: { statuses, max_id: 0 } });
    if (pathname === "/ajax/statuses/longtext") return route.fulfill({ json: { data: searchParams.get("id") === "11"
      ? { longTextContent: "山海<a href='https://weibo.com/u/12'>@云</a>晴", text_raw: "山\n海@云\n晴" }
      : { longTextContent: longText } } });
    if (pathname === "/ajax/statuses/buildComments") {
      const replies = searchParams.get("fetch_level") === "1";
      const start = replies ? 100 : Number(searchParams.get("max_id"));
      const data = Array.from({ length: replies ? 6 : 20 }, (_, i) => comment(start + i));
      return route.fulfill({ json: { ok: 1, data, max_id: start >= 40 ? 0 : start + 20, total_number: replies ? 6 : 60 } });
    }
    if (pathname.endsWith(".webm")) return route.fulfill({ contentType: "video/webm", body: video });
    if (pathname.startsWith("/test/")) return route.fulfill({ contentType: "image/svg+xml", body: landscape(pathname.slice(6)) });
    return route.fulfill({ status: 204 });
  };
}

module.exports = { fixtures };
