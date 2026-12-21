// Dumps the resolved Chapter 1 layered prop list (incl. procedurally scattered forest) for the clearance audit.
import { LAYERED_CH1 } from "../src/data/layeredCh1.ts";
import fs from "node:fs";
fs.writeFileSync(process.argv[2] || "/tmp/ch1_props_dump.json", JSON.stringify(LAYERED_CH1.props));
