You are creating a pull request for the current branch.

Tasks:
1) Summarize "why" the changes were made and the user impact
2) List acceptance criteria satisfied (AC-1..AC-10 where applicable)
3) Call out risks or follow-ups (e.g., DB name alignment, rate limit tuning)
4) Use gh to create the PR:
   - gh pr create --title "<concise why>" --body "$(cat <<'EOF'
## Summary
- Why:
- Outcome:

## Acceptance Criteria Met
- AC-...

## Notes / Risks
- ...

EOF
)"