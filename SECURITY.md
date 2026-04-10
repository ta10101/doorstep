# Security policy

## Reporting

If you believe you have found a security vulnerability, please **do not** open a public issue. Contact the maintainers privately with enough detail to reproduce and assess impact.

## CI and secrets

Workflows and scripts in this repository must **not** echo secrets, API keys, or tokens in logs. Use repository secrets / environment variables and mask outputs where your platform supports it.

## Scope

This project is experimental software (Holochain mutual-aid tooling). Treat deployments as **low-trust** until you have reviewed configuration, networking, and access control for your environment.
