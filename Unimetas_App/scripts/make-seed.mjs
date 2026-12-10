// Genera supabase/seed.sql a partir de src/services/seedData.js
import { writeFileSync } from "node:fs";
import { seedSql } from "../src/services/seedData.js";
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), seedSql());
console.log("supabase/seed.sql generado");
