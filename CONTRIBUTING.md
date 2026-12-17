# Contributing to WinPathCheck

Bug reports and small reproducible examples are welcome in English or Traditional Chinese.

## Reproduce a difference

1. Choose one shell and one path profile. WinPathCheck adds the baseline automatically.
2. Check whether failure occurs during setup or command execution.
3. Reduce the project to a small offline example. When a launcher fails, try the underlying program directly.
4. Include the environment and the Markdown table. Remove usernames, private paths and credentials from any logs.

## Develop locally

Use Windows with Node.js 24. Run the checks from the repository root.

```powershell
npm.cmd test
npm.cmd run smoke
```

The first command runs the test suite. The second installs a local fixture and runs its JavaScript entry point in fresh copies. Neither needs a package registry.

The optional probes `npm.cmd run demo` and `npm.cmd run probe:npm` can exit 1 when they reproduce an environment-specific difference. Record the shell, profile, failing stage and version when reporting the result.

## Propose a change

Include a regression test for the smallest failing case. Use temporary workspaces and avoid network access in tests. Keep raw command output, account names and absolute paths out of shared reports. Update both README files if the CLI or Action interface changes.
