#!/usr/bin/env node
import { run } from './cli.mjs';
try { run(['assets']); } catch (error) { console.error(error.message); process.exitCode=2; }
