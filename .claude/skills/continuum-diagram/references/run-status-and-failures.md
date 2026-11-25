# Continuum Diagram — paid calls, running runs and failures

Reference for the `continuum-diagram` skill. Load it when a mutating call returns `phase: "running"`, times out, loses its `runId` or reports a failure.

## Every mutating call is paid, and it holds the connection

`diagram_request`, `diagram_revise`, `diagram_render`, and `diagram_correct` each spend real model calls — a composition, an image, a reconstruction, a correction. The server runs that work in the background but **holds the call open for it** (about 45 s by default) and returns the finished run when it fits, so there is often nothing to poll and never a reason to call anything twice.

A first image usually takes longer than the wait window. The call then returns `{runId, phase: "running"}` instead of a finished result, and the work **continues regardless**. That is not a failure and not a timeout to retry:

- Call `diagram_status({runId})` with the id you were given. It reports `phase`, which selection and render versions exist, the artifacts available, and — once a render completes — the preview image itself, under the same inline-size rules as `diagram_render`.
- **Never reissue the mutating call.** A second `diagram_render` for one selection is a second image nobody asked for, and some server versions refuse it outright rather than pay for it.
- Poll only while `phase` is `queued` or `running`. A call that already returned a finished phase has nothing further to report; asking again is noise.
- A call that timed out on your side has *not* failed on the server. Recover the run with `diagram_runs` rather than starting a second paid one.
- Send a `requestKey` with every `diagram_request` — a fresh id for each request the person makes — and reuse it only to retry that same request: a retry with the same key returns the run already started, never a second paid run.

`diagram_status` is also how you read a **failure**. It carries `failure.stage`, `failure.exitCode`, and `failure.reason`, plus a fetchable stage log. Say what those report and stop there. A failure is often operational — a stage crashed, a worker restarted — rather than architectural, and the reported reason is the only evidence you have; do not supply an explanation it does not contain.

A completed job is not passing checks, and passing checks are not visual acceptance.
