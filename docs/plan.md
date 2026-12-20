# 実装計画

1. カード・出し方・順位を通信から独立したTypeScriptモジュールにする。基本対戦が4席で完走するところまで先に検証する。
2. ルール表に沿ってプリセット、階級交換、各特殊効果を段階的に追加し、Vitestで成立・不成立・処理順を確認する。
3. Socket.IOで席認証、ホスト権限、バージョンと操作IDによる重複対策、端末別の状態配信と再接続を実装する。Reactで招待から再戦までの画面をつなぐ。
4. 4ブラウザセッションのPlaywright Testで対戦と通信境界を確認し、WebKitとChromiumのモバイル表示を検証する。READMEに起動・試遊環境への配備手順を記録する。

## スキルと検証ツール

- OpenAI公式キュレーションの `security-best-practices` を文書として適用した。SKILL.mdと使用技術に対応するReact・Expressの参照文書を確認した。追加インストールや付属コードの実行は行わず、防御レビューをリポジトリに記録した。 [OpenAI security-best-practices](https://github.com/openai/skills/blob/main/skills/.curated/security-best-practices/SKILL.md)
- OpenAI公式 `playwright` のSKILL.md、付属ラッパー、npxで取得するCLI、必要なブラウザとNode.jsの条件を確認した。再現可能な4セッションのテストファイルを残すため、ラッパーの代わりに、ロックファイルで固定したPlaywright Testと公式ブラウザバイナリを使用した。 [OpenAI playwright](https://github.com/openai/skills/blob/main/skills/.curated/playwright/SKILL.md) · [Playwright Test](https://playwright.dev/docs/intro)
