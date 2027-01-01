# Deploying and undoing V4

Nothing has been pushed or deployed. Each step needs Arvind's approval.

1. Settle the open questions with Arvind.
2. Push `feat/portfolio-v4-engineering-in-motion` to `old-origin` and review the Vercel preview, also on a real phone.
3. Merge to `main` on `old-origin`. Vercel then deploys arvind-dev.in.
4. Check `/`, `/projects/staffly`, `/contact`, `/resume.pdf` and `/3d`.

To undo: promote the previous deployment in Vercel, then revert the merge on `main`. There is no database or setting to restore.
The version before V4 is `fc42604`.
