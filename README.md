# たかメール

使い捨てメールアドレスと公開SMS番号のビューア。Cloudflare Workers + D1 + Email Routing で動く。

## 構成

- 受信: Email Routing (catch-all) → Worker → D1 に保存
- 表示: 同一Workerが `/api/*` と静的ファイルを配信
- 電話番号: Tiger SMS の公開ページをプロキシ（`src/tiger.js`）
- 1時間で自動削除（Cron Triggers）

## セットアップ

```bash
npm install
npx wrangler d1 create takamail
npx wrangler d1 execute takamail --remote --file=schema.sql
