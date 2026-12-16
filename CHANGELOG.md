# Changelog

## 1.2.4 (2026-12-16)

- Coverage reporting: media_qc_check and pre_publish_qc now list checked vs notChecked items. Incomplete coverage returns verdict review, never pass, so a high score on partial inputs cannot be mistaken for a complete pass.

## 1.2.3 (2026-12-15)
- Tool descriptions now start with the service name ("Creator Toolkit: ...") for directory review requirements (PlayMCP). No behavior change.

## 1.2.2 (2026-12-14)
- 29.97/23.976fps now pass as nominal 30/24 instead of warning.
- Spaceless Korean subtitles chunk by character instead of overflowing one line.
- Hashtags are cleaned and de-duplicated (`#my tag`, repeats, empties).
- Crop boxes use even dimensions so H.264/HEVC encodes do not fail or shift.
- Hook check recognises 너 as direct address, as its rule text already promised.
- Caption QC: millisecond padding, explicit invalid-duration and empty-cue issues, no Infinity CPS.
- True-peak failures now return an FFmpeg loudnorm repair command.
- Platform-rules resource safe-zone bands aligned with the checker; llms-install smoke-test argument fixed (`text`, not `hook`).
- Tests: 12 -> 17.
