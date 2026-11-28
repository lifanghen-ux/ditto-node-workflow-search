# Automation development experiments: native tool calls and representation adapters

[中文](REPORT.zh-CN.md)

The study targets roughly 40% strict accuracy on composite business tasks. A frozen single-action workflow passed 3/36 tasks; a native tool-call loop passed 11/36. Adding exact references to encoded outputs and structured parameters produced 12/36 in a later comparison. Subsequent summary, instruction, contract-presentation, checklist and calculation candidates did not meet the retention criteria. The final implementation retains the native loop, the two adapters and an explicitly invoked Subject-header helper.

The exact delivered entry has 36 valid grades, with 11 passes: **30.56% strict accuracy**. Implementation and development evaluation are complete; the roughly 40% research target was not reached.

## Tasks and protocol

The fixed development set contains six tasks each from finance, HR, marketing, operations, sales and support. Its public complexity proxy is 24 high and 12 medium tasks, with no simple tasks. Two specialist samples each use six relevant tasks and six unrelated controls from the same pool. Labels are not shown to the model. Task IDs and results are in [the data](development-results.json).

These are development measurements, not held-out benchmark scores. A strict pass requires the official grader's complete success conditions. Tool success and partial credit do not count as passes. Each planned position uses its first valid result; only technical missing evaluations are recovered. One initial single-action failure received a separately labelled derived official zero from its unchanged read-only trajectory, without generating another answer.

Runs use temperature zero, thinking disabled, at most 50 model requests, a 25-minute workflow deadline and a 10-minute request deadline. Model requests and tool actions are counted separately. Historical parent results are reused under recorded identities; comparisons are not contemporaneous randomized trials.

## Workflow changes

![Workflows, with Chinese annotations](figures/workflows.png)

The single-action workflow parses an application-specific text decision, optionally performs one format repair, executes one tool and renders its observation into history. The native workflow uses model tool calls, assistant/tool messages and sequential execution of a proposed batch. A response without tool calls ends the loop. Ditto still supplies inference, context, interaction, observations and sandboxing. This is a change to the experimental workflow and action protocol, not removal of Ditto or a claim about its current main branch.

The change reduces application-level parsing and scheduling constraints, while leaving more action selection to the model. Prompting, protocol, history presentation and batching all changed, so the initial improvement cannot be attributed to one component alone.

The reference adapter saves successful encoded outputs in task-local storage. A reference becomes usable only after its actual receipt appears in a later model request. It preserves multiple drafts and rejects unknown, cross-task and not-yet-visible references. The parameter adapter serializes structured JSON values once before passing them to the original tool. Neither chooses business values, recipients or policies.

The Subject helper encodes an explicit value using RFC 2047 before the complete email is encoded. Two local controlled simulator replays changed only this header representation and changed a rejection to an accepted send; ASCII controls were preserved. This establishes local interface compatibility, not two additional task passes. It does not automatically rewrite emails.

## Measurements and decisions

![Candidate measurements, with Chinese annotations](figures/candidates.png)

| Change | Strict results | Gains / losses | Decision |
| --- | --- | --- | --- |
| Single-action to native loop | 3/36 to 11/36 | 8 / 0 | Retain native starting point |
| Native to reference + parameters | 11/36 to 12/36 | 4 / 3 | Retain representation support; limited score gain |
| Tool observation summary | 12/36 to 6/36 | 0 / 6 | Reject |
| Minimal generic instructions | 12/36 to 11/36 | 4 / 5 | Reject |
| Contracts on demand | 12/36 to 12/36 | 3 / 3 | No quality gain; retain efficiency finding |
| Object checklist | Relevant 3/6 to 2/6; controls 2/6 to 3/6 | Relevant 0 / 1 | Reject |
| Deterministic calculation | Relevant 4/6 to 3/6; controls 1/6 to 1/6 | Relevant 0 / 1 | Reject |
| Exact delivered code | 11/36 (30.56%) | 2 / 3 versus historical combination | Complete; target not reached |

The summary run had 36 valid grades and 491 completed HTTP attempts without model API failures, cancellation or retries. Its six lost passes are a clear negative result for that candidate. Tool-level errors remain part of the observed task trajectories. This finding does not establish that every possible summary design fails.

Contracts on demand returned the same search overview and allowed a read-only lookup of the original full contract. It was used 74 times. In the valid 36-task sources, input plus output tokens fell from 12,973,147 to 8,523,958, a 34.3% reduction; responses numbered 609 and 604 respectively. Cached tokens are included within input, not added again. See [the usage table](data/token-usage.json). Three tasks improved and three regressed. The checklist and calculation tools were used 80 and 48 times respectively; neither improved its relevant group. Calling a correct helper does not guarantee correct policy, data or action selection. Unsupported candidates were not combined.

The three regressions in the reference/parameter comparison received a bounded four-arm, two-repeat investigation. They did not show an invariant combined-adapter failure. All repeat outcomes remain separate; no best-of result replaced the original comparison.

## Operational findings and remaining failures

Official strict scores are distinct from business qualification. Historical headcount runs received strict passes despite a confirmed conflict between a private-channel requirement and the actual public channel. The final entry's run was separately checked and also posted to the public channel, so this condition remains unsatisfied. Missing evidence, policy-source selection, field mapping and omitted actions remain outside the adapters' guarantees.

Early missing grades were amplified by shared gate failures, short leases, excessive monitoring and lost terminal snapshots. Request-rate limits, exhausted subscription windows, connection faults, long streaming timeouts and simulator email errors were separate causes. Later work isolated tasks, retained partial/final snapshots, checked admission before world creation and paced requests. Failed technical attempts are retained separately from valid zeroes.

Concurrency and request pacing must be tuned independently. Six tasks with approximately 1.5-second request pacing sustained useful throughput; more workers alone do not remove a slower pacing bottleneck. A local queue can execute the fixed protocol without per-request chat intervention. Coordination is needed at round boundaries and material failures.

## Final code evaluation

The final entry adds an explicit Subject tool and imports the delivered implementation. All 36 planned tasks have valid grades: 16 existing results were preserved and 20 were completed through the official DeepSeek API. Both cohorts retain the Flash model generation, temperature zero, thinking disabled and the frozen budgets. The data identifies the two cohorts; this is not a claim that all 36 tasks ran on the official API.

| Domain (six tasks each) | Historical reference + parameters | Final entry |
| --- | ---: | ---: |
| Finance | 1 | 1 |
| HR | 3 | 3 |
| Marketing | 1 | 1 |
| Operations | 2 | 3 |
| Sales | 3 | 2 |
| Support | 2 | 1 |
| Total | 12/36 | 11/36 |

Payroll bonus processing and Monday email updates gained passes; PTO alerts, Reamaze messaging and lead qualification lost passes. The net loss of one does not support an accuracy improvement from the extracted entry. Provider cohorts and timing also differ, so these flips do not isolate a causal Subject-helper effect.

The first valid sources contain 630 model requests. The Subject tool was called 37 times; all 40 reference-based send arguments matched the corresponding encoded outputs. This demonstrates mechanism use and byte preservation, not business compliance of every send. The final headcount trajectory also confirms the private-channel policy conflict despite its strict pass.

The official 20-task continuation took about 16 minutes 55 seconds from its first to last event, including one ten-minute request timeout and recovery of only that missing evaluation. Nineteen valid results were preserved. [Final per-task data](data/final-results.csv) includes source hashes and cohort identities; raw technical attempts remain private.

## Delivered implementation

The standalone reference requires the checked, patched Ditto 0.1.2 runtime. A batch exceeding 20 actions is rejected before any execution, with feedback for each action. It is not advertised as a replacement for the repository's current 0.1.5 CLI. The caller supplies its provider and official task world, enforces the HTTP/time budgets and saves snapshots and grades. Thinking must be disabled by the provider configuration and verified in actual requests.

The reference accepts a caller-supplied provider and does not embed model credentials or host-specific configuration. The clean branch is built from the team base without changing the research worktree. Nine module tests and the full-range diff check pass. The package includes examples, tests, the runtime patch, negative results and per-task measurements.

The evidence supports retaining native tool calls and exact representation transfer. It has not yet established 40% accuracy on this development set. The exact delivered entry passed 11/36. This handoff ends with that complete development measurement; no additional held-out campaign is planned.
