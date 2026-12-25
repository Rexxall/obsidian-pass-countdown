<p align="right"><a href="README.md">English</a> · <a href="README.zh.md">中文</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-ja-dark.png">
  <img src="assets/readme/hero-ja-light.png" width="100%" alt="Pass Countdown：回数券を、一日も無駄にしない。52 回中残り 45 回の券に、パネルが印刷されている。使用中の券なし、「Getting tight」の警告、使用済み・元が取れる回・期限切れになる回に分かれた穴あきのチケットカード。">
</picture>

<p align="center">1 回ごとに利用日数が決まっていて、期限までに使い始める必要があるパスやサービスに向いています。たとえばプリペイドのデータ通信パス、鉄道の周遊パス、お試し期間などです。</p>

<p align="center"><a href="https://community.obsidian.md/plugins/pass-countdown"><b>Obsidian からインストール</b></a> · <a href="https://rexxall.github.io/#pass-countdown">使い方を見る</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/demo-ja-dark.svg">
  <img src="assets/readme/demo-ja-light.svg" width="100%" alt="Pass Countdown の 3 ステップ：52 回中、残り 45 回。記録画面に、この券の終了時刻と、残りが 44 回になることが表示される。保存すると残り 44 回になり、新しい 7 日間のリングが動き始める。">
</picture>

## 3 ステップで始める

1. 「設定 → コミュニティプラグイン → 閲覧」で **Pass Countdown** をインストールして有効にし、左のリボンにあるチケットのアイコンを押します。
2. パネルで券の名前、総回数、1 回の日数、最終利用開始日（カレンダーで選択）を入力します。購入額を入れると 1 回あたりの金額と何回目で元が取れるかが表示されます。
3. 券を使い始めたら、**「Record activation」** を押し、開始時刻を確認して保存します。

まだ券がない場合は、パネルで **「Load a sample」** を押すと試せます。

**動作環境** Obsidian <!-- DOCS-SYNC:START min -->1.10<!-- DOCS-SYNC:END --> 以降。デスクトップとモバイルに対応しています。**費用** 無料です。アカウントやキーは不要で、ネットワーク通信は行いません。**画面の言語** 英語と中国語です。Obsidian を日本語で使っている場合は英語で表示され、日付も英語の書き方になります。

## その他

<details>
<summary><b>AI エージェントから使う</b></summary>

[`skills/pass-countdown/`](skills/pass-countdown/) に、エージェントから使えるコマンドとファイル形式をまとめています。
このフォルダーを Claude Code の `~/.claude/skills/` または Codex の `~/.codex/skills/` にコピーしてください。
Obsidian デスクトップ版の「設定 → 一般」でコマンドラインインターフェースを有効にしてください。

</details>

<details>
<summary><b>うまく動かないときは</b></summary>

うまく動かないときは、[AI アシスタントに貼る確認用プロンプト](docs/troubleshooting.ja.md)を使うか、プラグイン設定の最後にある **「Report a problem」** から報告してください。

</details>

<details>
<summary><b>初回の使い方</b></summary>

1. **Pass Countdown** をインストールして有効にし、左のリボンにあるチケットのアイコンを押します。
2. 先に試したいときは **「Load a sample」** を押します。まだ自分の券を設定していなければ、購入額付きの架空の 20 回券が入り、カウントダウン、リング、利用ペース、券面カードをまとめて確認できます。設定済みの場合は、その券にサンプルの利用開始記録を 1 件だけ追加します。サンプルは書き出しと通知の対象外で、**「Remove sample」** で削除できます。
3. パネルで券の名前、総回数、1 回の日数、最終利用開始日時（日付と時刻を選択）を入力します。購入額は任意です。あとから **「Settings → Pass Countdown」** でも変更できます。
4. 券を使い始めたら、**「Record activation」** を押し、開始時刻を確認して保存します。

</details>

<details>
<summary><b>機能一覧</b></summary>

<img src="docs/screenshots/record.jpg" width="900" alt="記録ダイアログ：開始時刻、終了時刻、記録後の残り回数、重複の警告">

*保存前に終了時刻、残り回数、現在の券と重なるかを確認できます。*

- **購入額と損益分岐**（任意）：券の購入額と、券がない場合の 1 回分の料金を入れると（通貨記号は設定で変更でき、初期値は ¥）、1 回ごとに穴が一つ並ぶ券面カードが出ます。使った回は塗りつぶし、元が取れる回に丸、期限までに使い切れない回に斜線を付け、1 回あたり・1 日あたりの金額を表示します。
- **利用開始の記録：** 「N 回分、1 回 D 日間、開始期限あり」というプリペイド券の利用回数を記録します。サービス側で使用済み回数を確認できなくても、パネルで残り回数を計算できます。
- **重複の警告：** 新しい券が現在の券と重なる場合に警告します。期限前にすべて使うためのペースも計算します。
- **終了前の通知：** Obsidian 内の通知と、カレンダー用の .ics 書き出しに対応しています。
- **パネル：** 残り回数、現在の券の残り時間、期限までの日数、利用ペースを表示します。残りを続けて使い切るための次回開始の最終時刻を計算し、間に合わない場合はあと何回使えるかを表示します。
- **ステータスバー：** `47/52 · 3 d 4 h left` のように表示します。
- **カレンダー通知：** 券ごとにイベントと終了前のアラームを含む `.ics` ファイルを書き出します。初期設定は終了 12 時間前、1 時間前、終了時です。Apple カレンダー、Google カレンダー、Outlook に取り込めます。
- **Obsidian 内の通知：** 現在の券の終了が近づいたときと、すべて使い切れる次回開始の最終時刻が近づいたときに、それぞれ 1 回通知します。
- **Bases のカウントダウン表示：** base のビューを **「Countdown」** にすると、ノートごとに日付プロパティまでの残り日数を表示します。締め切り、試験、在留資格の更新日などに使えます。既定では近い日付から並び、過ぎた日付は下に表示します。base で指定した並び順も保持します。開始日のプロパティを選ぶと進捗を表示します。日付プロパティを選んでいない場合は、日付が入っている最初のプロパティを使います。Bases が無効でも、通常の券の機能は使えます。
- **外観**（Settings → Look）：カウントダウンの大きな数字は初期設定でセリフ体です。紙の地色にセリフ体の見出しを合わせた *Journal* の外観にも切り替えられます。
- **Markdown レポート：** 利用開始の全記録を書き出せます。`activated_at` / `expires_at` の frontmatter があるノートからの取り込みと、入力を間違えた記録の編集にも対応しています。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/bases-dark.png">
  <img src="assets/readme/bases-light.png" width="100%" alt="base の Countdown ビュー。ノートごとに残り日数を表示し、鉄道パスには進捗バーがあります。期限を過ぎた図書の返却日は下に表示されています。">
</picture>

<img src="docs/screenshots/note-card.jpg" width="900" alt="週のノートに埋め込まれた回数券カード">

*ノートに `pass-countdown` コードブロックを入れると、同じカウントを表示します。購入額を入れていれば 1 回あたりの金額も出ます。1 分ごとに更新します。*

このプラグインは、日本の povo2.0 の 7 日間データ使い放題 52 回分（2027 年 8 月 24 日までに利用開始）を数えるために作られました。同じ仕組みのジム利用券、回数券、試用期間にも使えます。

</details>

<details>
<summary><b>データの保存先と読み書きする範囲</b></summary>

| 項目 | 内容 |
|---|---|
| Obsidian | 1.10 以降、デスクトップとモバイルに対応します。1.8.7–1.9.x では 1.4.1 を使います。 |
| プラグイン | 無料、MIT ライセンスです。 |
| 通信 | ネットワーク通信は行いません。アカウントやキーは不要です。 |

記録は外部に送信せず、保管庫内のこのプラグインの `data.json` に保存します。レポートと `.ics` は指定した場所に書き出します。必要なら短いラベルだけを保存し、引き換えコード全体は保存しないでください。

- **読み取り：** このプラグインの `data.json` を読みます。データがない初回起動時だけ、旧プラグイン `povo-7day-tracker` の `data.json` があれば読み取ります。取り込みを実行したときは、指定フォルダーのノートの frontmatter を読みます。Bases の Countdown ビューでは、現在の base に含まれるノートの日付と表示用プロパティを読みます。書き出し時は、書き出し先に既にあるファイルを読み、以前の書き出しかどうかを確かめます。
- **書き込み：** このプラグインの `data.json` に保存します。書き出し時は、設定した場所にレポートと `.ics` を保存します。初期設定は `Pass Countdown/report.md` と `Pass Countdown/reminders.ics` です。どちらも保管庫内のパスで、途中のフォルダーがまだなければ先に作成します。**「Insert pass card into the current note」** は、カーソル位置にコードブロックを挿入するか、選択中の内容を置き換えます。
- **書き出し先に同名のファイルがある場合**、ノートの frontmatter に `type: pass-countdown-report` とだけ書かれた行があると、確認なしでファイル全体を上書きします。`BEGIN:VCALENDAR` で始まるファイルに `PRODID:-//Pass Countdown//` で始まる行がある場合も同様です。これらの目印があるファイルには、個人的なメモを残さないでください。どちらにも当てはまらない場合は、*name (2)*、*name (3)* の順に調べ、未使用のファイル名か、目印のあるファイルが見つかったところで保存します。
- **行わない操作：** ネットワーク通信、クリップボードの使用、外部プログラムの実行、保管庫外の読み書きは行いません。

</details>

<details>
<summary><b>手動インストールと設定例</b></summary>

**Obsidian から：** 「設定 → コミュニティプラグイン → 閲覧」で **Pass Countdown** を検索します。[PKMer は公式ディレクトリを自動同期します](https://pkmer.cn/Pkmer-Docs/00-%E5%85%B3%E4%BA%8E/pkmer%E7%A4%BE%E5%8C%BAfaq/)。

**手動：** [最新リリース](https://github.com/Rexxall/obsidian-pass-countdown/releases/latest)から `main.js`、`manifest.json`、`styles.css` をダウンロードし、`<vault>/.obsidian/plugins/pass-countdown/` に置きます。Obsidian を再読み込みして有効にします。

**ダウンロードの検証：** 1.4.1 以降は、GitHub Actions で配布ファイルをビルドし、署名付きのビルド来歴証明を付けています。`gh attestation verify main.js --repo Rexxall/obsidian-pass-countdown` で検証できます。

**設定例：povo2.0 の 7 日間データ 52 回分。** パネルに 52 回、1 回 7 日間、最終利用開始日時 2027 年 8 月 24 日 23:59（日本時間）と入力します。実際の条件は自分の購入記録で確認してください。

</details>

<details>
<summary><b>計算の仕組み</b></summary>

- 時刻は UTC で保存し、端末の現地時刻で表示します。移動やシステムのタイムゾーン変更で券の有効期間は変わりません。
- **期限** は、初期設定では利用開始できる最終時刻です。期限直前に開始した券も、設定した日数だけ使えます。期限までに使い終える必要がある場合は、設定の **「The deadline is」** を変更します。開始できる時刻が、券 1 回分の日数だけ早まります。
- *次回開始の最終時刻* = 期限 −（残り回数 − 1）× 1 回の日数です。すべての券を期限までに開始できないときは、利用ペースがオレンジ色になります。

</details>

<details>
<summary><b>制限</b></summary>

- 一つの保管庫で管理できる券の種類は一つです。
- スマートフォンへの通知は、`.ics` を取り込んだカレンダーから届きます。新しい利用開始を記録したら、再度書き出してください。
- Obsidian 内の通知は、Obsidian が開いている間だけ表示します。

</details>

<details>
<summary><b>開発と変更履歴</b></summary>

```bash
npm install
npm run build
npm test   # 終了時刻、ペース、重複、.ics、レポートのエスケープ、取り込み、編集、通知、移行
```

`styles.css` は生成ファイルです。`styles/plugin.css` を編集し、`npm run styles` を実行します。CI、リリース、不具合報告については [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。

**1.7.2：** `sample-…` という名前のノートから取り込んだ記録が消えなくなりました。同じ古いノートをもう一度取り込んでも、記録は増えません。

**1.7.1：** サンプルのパスが実際の記録と混ざったり、自分のパスになったりしません。書き出しは同じ名前の自分のノートを上書きしません。

**1.7.0：** パネルでパスを設定、価格と元が取れる回数を示すチケットカード（任意）、パネルから期限を選択、日付は周りの文章の言語で表示。

**1.6.2：** パネル、カード、ボタンのスタイルが元に戻りました。1.6.1 ではインターフェースのスタイルの大半が抜けていました。

**1.6.1：** 設定の最後に *Report a problem* と *Suggest a feature* を追加しました。自動で入るのはプラグイン、Obsidian、OS のバージョンだけです。

**1.6.0：** カウントダウンの数字をセリフ体にし、*Journal* の外観を追加しました。

**1.5.0：** Bases 用の Countdown ビューを追加しました。ノートごとに日付プロパティまでの残り日数を表示します。Obsidian <!-- DOCS-SYNC:START min -->1.10<!-- DOCS-SYNC:END --> が必要です。全履歴は [CHANGELOG.md](CHANGELOG.md) を参照してください。

</details>

MIT ライセンス
