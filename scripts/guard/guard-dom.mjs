#!/usr/bin/env node
import { run } from './cli.mjs';
try { run(['dom']); } catch (error) { console.error(error.message); process.exitCode=2; }
