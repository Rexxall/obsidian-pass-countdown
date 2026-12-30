<p align="right"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-zh-dark.png">
  <img src="assets/readme/hero-zh-light.png" width="100%" alt="Pass Countdown：多次券，一天也不浪费。一张还剩 45/52 次的票，票面印着面板：当前没有生效的券、“Getting tight”提醒，以及打了孔的票卡，分出已用、回本和会过期的格子。">
</picture>

<p align="center">适合每张能用固定几天、而且都得在最晚激活日之前开始用的套票：预付流量包、周游券（铁路通票）、试用期。</p>

<p align="center"><a href="https://community.obsidian.md/plugins/pass-countdown"><b>在 Obsidian 里安装</b></a> · <a href="https://rexxall.github.io/#pass-countdown">看它怎么用</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/demo-zh-dark.svg">
  <img src="assets/readme/demo-zh-light.svg" width="100%" alt="Pass Countdown 三步：52 次里还剩 45 次；记录窗口先显示这张何时到期、之后还剩 44 次；保存后剩 44 次，新的 7 天圆环开始走。">
</picture>

## 三步上手

1. 在 *设置 → 第三方插件 → 浏览* 里安装并启用 **Pass Countdown** ，点左侧栏的票券图标。
2. 面板会直接问你这套票：名称、总次数、每张几天，最晚激活日在日历上点选。填上买价，就能看到每次摊多少钱、第几次回本。
3. 每次激活后点 **记录激活** ，核对开始时间后保存。

还没有券？在面板里点 **先看示例** 。

**需要** Obsidian <!-- DOCS-SYNC:START min -->1.10<!-- DOCS-SYNC:END --> 或更高，电脑和手机都能用。**花费** 为零：不要账号、不要密钥、不联网。

## 其余内容

<details>
<summary><b>让你的 AI agent 调用</b></summary>

[`skills/pass-countdown/`](skills/pass-countdown/) 说明了 agent 可以调用的命令和读写的文件格式。
把这个文件夹复制到 Claude Code 的 `~/.claude/skills/` 或 Codex 的 `~/.codex/skills/`。
在 Obsidian 桌面版的「设置 → 通用」中启用命令行界面。

</details>

<details>
<summary><b>遇到问题？</b></summary>

遇到问题？[复制一段排查提示词](docs/troubleshooting.zh-CN.md) 给你的 AI 助手，或者点插件设置最下面的 **报告问题** 。

</details>

<details>
<summary><b>第一次使用的完整步骤</b></summary>

1. 安装并启用 **Pass Countdown** ，点左侧栏的票券图标。
2. 想先看看效果，点 **先看示例** 。还没设置自己的券时，会载入一套虚构的 20 次券，带票价，倒计时、圆环、节奏和票面卡都能看到；已经设置好的，只在你的券上加一条示例激活记录。示例不会被导出，也不会提醒；点 **删除示例** 就删掉。
3. 在面板里填这套票（以后也可以在 **设置 → Pass Countdown** 里改）：名称、总次数、每张几天、最晚激活时间（日期和时间直接点选），票价可填可不填。
4. 每次激活后点 **记录激活** ，核对开始时间后保存。

</details>

<details>
<summary><b>全部功能</b></summary>

<img src="docs/screenshots/record.jpg" width="900" alt="记录窗口：开始时间、这张何时到期、之后还剩几次、重叠提醒">

*保存前会显示这张什么时候到期、之后还剩几次，以及会不会和正在用的重叠。*

- **票价与回本**（可选）：填这套花了多少，愿意的话再填不用它时每次要花多少（货币符号在设置里改，默认 ¥）。票面卡每次一个孔：用过的填满，回本那一次加圈，截止前来不及用的打斜线，并写出每次、每天摊多少钱。
- **记录次数。** 有些预付套餐是“N 次、每次 D 天、某天前必须激活”，却查不到用了几次。每次激活记一笔，面板计算剩余次数。
- **重叠警告：** 新的一张会和正在用的重叠时提醒你，并算出想在期限前全部用完需要的节奏。
- **到期前提醒，** 在 Obsidian 里提醒，也能导出日历提醒（.ics）。
- **面板：** 剩余次数、当前这张还剩多久、离截止还有几天，以及 **节奏：** 想连续用完，最晚什么时候开下一张。会用不完时，最上面先提醒：照现在的速度会剩几次，以及怎样还能用完，或者最多还来得及几次。
- **状态栏：** `47/52 · 剩 3 天 4 小时`。
- **日历提醒。** 导出 `.ics`，每张券一个事件，到期前提醒（默认 12 小时、1 小时和到期时），可导入苹果日历、Google 日历或 Outlook。
- **Obsidian 内提醒，** 当前这张快到期时提醒一次，“最晚开下一张”的时间临近时再提醒一次。
- **Bases 倒计时视图。** 在任意 base 里把视图换成“倒计时”：每篇笔记一张卡，显示离某个日期属性（截止日期、考试、签证续签）还有几天，默认最近的在前，已过的放在下面；也会保留你在 base 里设定的排序。再选一个开始日期属性，就能看到进度；没选日期属性时，自动用第一个存了日期的属性。没开 Bases 时一切照旧。
- **外观**（设置 → 外观）：倒计时的大数字默认用衬线体；也可以换成“手账”外观：纸面底色配衬线标题。
- **Markdown 报告：** 导出每次激活的记录；可以从带 `activated_at` / `expires_at` 的笔记导入，记错时间可以编辑。只写日期、没写时间的，按本机当地那天的 0 点算；没写到期时间的笔记，要先设置好自己的券才能导入。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/bases-dark.png">
  <img src="assets/readme/bases-light.png" width="100%" alt="base 里的倒计时视图：每篇笔记一张卡，显示还剩几天；铁路周游券带进度条，已过期的还书日期放在下面。">
</picture>

<img src="docs/screenshots/note-card.jpg" width="900" alt="周记笔记里的多次券卡片">

*在任意笔记里插入 `pass-countdown` 代码块，就能显示同样的卡片；填了票价，还会显示每次摊多少钱。每分钟更新。*

做这个插件的起因是日本 povo2.0 的 7 天无限流量 52 次券（2027 年 8 月 24 日前激活）。同样形状的东西都能用：会过期的健身次卡、回数券、试用期。

</details>

<details>
<summary><b>数据去哪里、插件会碰什么</b></summary>

| | |
|---|---|
| Obsidian | 1.10 或更高，电脑和手机都能用（1.8.7–1.9.x 使用 1.4.1） |
| 插件本身 | 免费，MIT 许可 |
| 联网 | 不联网。插件不发任何网络请求，不需要账号和密钥。 |

哪儿也不去。记录在库里插件的 `data.json` 里，报告和 `.ics` 文件写在你指定的位置。需要的话只存一个简短标签，不要存完整的兑换码。

- **读：** 自己的 `data.json`；首次启动且没有数据时，读一次它前身旧插件（`povo-7day-tracker`）的 `data.json`（有的话）；运行导入时，读你指定文件夹里笔记的 frontmatter；使用 Bases 倒计时视图时，读当前 base 中笔记的日期及显示属性；导出时，读导出路径上已有的文件，看它是不是之前导出的。
- **写：** 自己的 `data.json`；只在你导出时，按设置里的路径写报告笔记和 `.ics` 文件（默认 `Pass Countdown/report.md` 和 `Pass Countdown/reminders.ics`）。如果 `data.json` 损坏且一直读不出来，下次保存前会先在旁边另存一份 `data-unreadable-<日期>.json`。两个导出路径都在库里；路径里的文件夹还不存在时，会先新建。“在当前笔记插入通行证卡片”命令会在光标处插入代码块，或替换选中的内容。
- **导出时遇到同名文件**，插件只看文件标记。笔记的 frontmatter 中有单独一行 `type: pass-countdown-report`，或文件以 `BEGIN:VCALENDAR` 开头且有一行以 `PRODID:-//Pass Countdown//` 开头，插件就会直接替换整个文件，不再询问。请勿在带有这些标记的文件里保存私人内容。若没有匹配的标记，插件会依次检查 *name (2)*、*name (3)* 等文件名，直到找到空闲的文件名或带有匹配标记的文件。
- **从不：** 联网、用剪贴板、运行其他程序、读写库外的文件。

</details>

<details>
<summary><b>手动安装和设置示例</b></summary>

**在 Obsidian 里：** 设置 → 第三方插件 → 浏览，搜索 **Pass Countdown** 。[PKMer 会自动同步官方目录](https://pkmer.cn/Pkmer-Docs/00-%E5%85%B3%E4%BA%8E/pkmer%E7%A4%BE%E5%8C%BAfaq/)。

**手动：** 从 [最新版本](https://github.com/Rexxall/obsidian-pass-countdown/releases/latest) 下载 `main.js`、`manifest.json`、`styles.css`，放进 `<库>/.obsidian/plugins/pass-countdown/`，重新加载后启用。

**核验下载：** 从 1.4.1 起，Release 附件由 GitHub Actions 构建并附构建来源认证，可以用 `gh attestation verify main.js --repo Rexxall/obsidian-pass-countdown` 核验。

**例子：povo2.0 7 天流量（52 次）。** 在面板里填：52 次，每次 7 天，最晚 2027 年 8 月 24 日 23:59（日本时间）激活。具体条款以你自己的购买记录为准。

</details>

<details>
<summary><b>原理</b></summary>

- 时间按 UTC 保存、按本地时间显示，出差或改系统时区都不会让券错位。
- **截止时间** 默认指最后一次可以*激活*的时刻；截止前刚开的券照样用满整段。如果券也必须在截止前*用完*，在设置里改“截止时间是指”，所有时间会提前一张券的长度。
- *最晚开下一张* = 截止时间 −（剩余次数 − 1）× 每张天数；如果已经记了以后才开始的券，占掉其中一段时间，就再往前提。照目前的速度（从第一张算起，记满三次才推算）会剩下，或者已经来不及全部开完时，最上面出现提醒。

</details>

<details>
<summary><b>已知限制</b></summary>

- 一个库只管一种券。
- 手机上的提醒靠导入 `.ics` 的日历；记了新的激活后要重新导出。
- Obsidian 内的提醒只在 Obsidian 打开时出现。
- 库在几台设备间同步时，各设备的记录会合并：同一条以后改的为准，删掉的不会回来。请在每台设备上都更新插件；还在用 1.7.2 或更早版本的设备，一保存就会抹掉删除标记。如果离线改过，又在 Obsidian 关着时被同步服务换掉了 `data.json`，那些改动仍可能丢失。

</details>

<details>
<summary><b>开发和更新记录</b></summary>

```bash
npm install
npm run build
npm test   # 到期时间、节奏、重叠、.ics、报告转义、导入、编辑、提醒、迁移
```

`styles.css` 由脚本生成：修改 `src/styles/plugin.css` 后运行 `npm run styles`。CI、发布和提 issue 的方式见 [CONTRIBUTING.md](.github/CONTRIBUTING.md)。

**1.8.1：** 会有几张用不完的提醒放到最前面；读不出来的数据文件不会被覆盖。每台设备都要更新插件。

**1.8.0：** 几台设备同步来的记录会合并，不再互相覆盖；只写日期的笔记按本地时间读。每台设备都要更新插件。

**1.7.2：** 从名为 `sample-…` 的笔记导入的记录会保留；重复导入同一篇旧笔记不会多算。

**1.7.1：** 示例票不再和真实记录混在一起，也不会变成你的票；导出不会覆盖你同名的笔记。

**1.7.0：** 在面板里设置套餐，可选的票根卡片显示价格和回本次数，面板里直接选截止日期，日期跟着周围文字的语言写。

**1.6.2：** 面板、卡片和按钮的样式恢复了，1.6.1 丢了大部分界面样式。

**1.6.1：** 设置最下面多了 **报告问题** 和 **功能建议** ，只自动填上插件、Obsidian 和系统的版本。

**1.6.0：** 倒计时数字改用衬线体，新增“手账”外观。

**1.5.0：** Bases“倒计时”视图：每篇笔记一张卡，显示离日期属性还有几天。需要 Obsidian <!-- DOCS-SYNC:START min -->1.10<!-- DOCS-SYNC:END -->。完整记录见 [CHANGELOG.md](CHANGELOG.md)。

</details>

MIT 许可
