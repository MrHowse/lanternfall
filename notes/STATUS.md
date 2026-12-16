# Where the work stands (16 December 2026)

Working notes, not part of the game. Main and `claude/loving-hopper-67p73u` are both at the
commit that added this folder (round ten plus the bot scroll pass, on top of 37f6f68).

## Shipped, in order

| What | Commit | Checks |
|---|---|---|
| Round 9 (24 fixes) | 2b42edb | 81/81 tests; balance guard PASS 9.2% |
| Round ten (pack and fight; water and the Remnants; the phone) | 06dfbd2 | 81/81 tests; GitHub guard PASS 10.0% (8.3-12.0%), 0 stuck, 0.53 ms |
| Bot scroll pass (`BOT_SCROLLS.dead=0`) merged onto round ten | 37f6f68 | 81/81 tests; local guard PASS 9.0% (7.4-10.9%), 0 stuck, 0.61 ms; GitHub guard dispatched on main |

The merge of the scroll pass needed one test fix: `tools/test-walkroad.mjs` no longer compares
the Warden's health (it is the Warden's memory of the Chronicle; wk-0 now reaches depth 15).

## Decisions taken without the owner (all reversible; details in roadmap.md, Parked)

1. Oil running dry more often: no change, finding recorded (round ten, ways item 4).
2. Phone 4c: the last button row of the Character sheet and Help stays in view (option C).
3. The Hungering Blade: no change; slower growth, option (b), parked.
4. Round ten's ladder: Grisk's small band dropped (Grisk's depth-4 kills 12, gate under 10);
   pack 22 (14.9%) and 21 (14.4%) over the band, so the pack stays 18 with teaching only.
5. The scroll pass ships with the four dead scrolls off. Its +2.5 points on the old base broke
   the plan's +-1.5 rule; on round ten's base it reads -1 point (unpaired, within chance).

## Open for the owner (roadmap.md, Parked)

- **The veteran gap after round ten:** +2.6 points (95% +0.1 to +5.1) against a +2 budget;
  the guard calls it "not a verdict yet". Options: accept, split by batch, or `WARDEN_DEEDS.hp`.
- **A bigger pack:** 22 places is +4.9 points over 18 (p<0.001); worth a harder Warden?
- **The four dead scrolls:** option (b), `BOT_SCROLLS.dead=1` plus a measured Warden-health item.
- **Archivist tuning:** 3.5% for the bot against the Wanderer's 10.0%.

## Not verified

- iOS Safari (only Chromium's iPhone 15 emulation was used).
- The GitHub guard on 37f6f68 (dispatched; the local run of the same tree passed).

## Resuming

- Tests: `node tools/test-all.mjs --jobs 2`, last line "N/N test files passed".
- Balance: `node tools/balance-guard.mjs 1000 --jobs 2` (about an hour on two cores), or the
  `balance.yml` workflow on GitHub.
- The folders here hold the judged plans, the measurement logs (every command, result and
  decision) and the small analysis scripts. The scripts import from a scratch path that no
  longer exists; point their imports at a copy of the Wilson and sign-test helpers to rerun them.
  The sim JSON files were not kept: every run is deterministic, so the commands in the logs
  reproduce them exactly on the commits named there.
- Old backup branches `r10-work` and `scrolls-work` on GitHub are fully contained in main and
  can be deleted.
