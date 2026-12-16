# AGENTS.md

Read README.md, docs/governance.md, relevant Issue/PR, code, tests and applicable publication rules before starting work. GitHub is the durable state. The one-task/owner/branch/PR invariant, read-only default, explicit capability boundaries, exact reviewed head, independent review and human gates remain authoritative. Keep the public project repository-neutral and its examples fictitious.

## Ambitious quality and evidence-based improvement

Aim for first-rate specialist results beyond a merely adequate solution. Think ambitiously: can an approach be 100x faster, can code be halved without regressions, can relevant historical bugs become regression/property tests, or can important implicit invariants be proved or disproved? These are stretch questions, not mandatory metrics.

Prefer simple designs and explicit state-machine invariants. Seek counterexamples, compare alternatives, investigate root causes and verify actual improvements with relevant tests and measurements. Fix and re-verify defects within the settled task contract. Never turn model quality, speed or persistence into expanded capability or weakened stop conditions. Preserve publication safety and repository neutrality; report limitations, unverified claims and remaining decisions. Do not dispatch unnecessary agents or add orchestration for its own sake.

Use the documented verification commands for affected behavior and keep implementation and independent review appropriately separate.

## Mac mini の RDC 接続でブラウザを使う場合（Cua Driver を含む）

全サービス共通。接続・再接続のたびに、URL を開く前に許可されたブラウザの全ウィンドウと既存タブを確認する。対象サービス・アカウント・作業権限が一致するログイン済みタブを優先して再利用する。未保存の入力や他の作業を妨げない。確認できない場合は再確認し、不明のまま新規タブを開かない。
再利用できるタブがないと確認した場合だけ、許可範囲内で新規タブを開く。終了時は今回追加した不要なタブだけを閉じ、既存のログイン済みタブが残っていることを確認する。専用テスト環境の隔離と既存の操作制限を守る。
