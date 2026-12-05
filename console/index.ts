#!/usr/bin/env node
import "dotenv/config";
import { run } from "./kernel";

const code = await run(process.argv.slice(2));
process.exit(code);
