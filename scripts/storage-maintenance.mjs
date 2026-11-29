import { appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const managedBuckets = new Set(["property-images", "avatars"]);
const managedName = /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/;

function requireData({ data, error }, operation) {
  if (error) throw new Error(`${operation}: ${error.message}`);
  if (!Array.isArray(data)) throw new Error(`${operation}: unexpected response`);
  return data;
}

export async function maintainStorage(client, { dryRun, warningBytes, report }) {
  const usage = requireData(await client.rpc("storage_usage_report"), "Measure storage");
  const storedBytes = usage.reduce((total, bucket) => total + BigInt(bucket.stored_bytes), 0n);
  const unknownSizes = usage.reduce((total, bucket) => total + BigInt(bucket.unknown_size_count), 0n);
  await report([
    "## Supabase Storage",
    "",
    `Total measured: **${storedBytes} bytes**. Warning threshold: **${warningBytes} bytes**.`,
    `Objects without size metadata: **${unknownSizes}**.`,
    "",
    "| Bucket | Objects | Bytes | Unknown size |",
    "| --- | ---: | ---: | ---: |",
    ...usage.map(bucket => `| ${String(bucket.bucket_id).replace(/[|\r\n]/g, " ")} | ${bucket.object_count} | ${bucket.stored_bytes} | ${bucket.unknown_size_count} |`),
  ].join("\n"));
  if (storedBytes >= warningBytes) console.warn("::warning::Supabase Storage usage reached the configured limit.");
  if (unknownSizes > 0n) console.warn("::warning::Some Storage objects are missing size metadata.");

  const claims = requireData(await client.rpc("claim_orphaned_uploads", { dry_run: dryRun }), "Find orphaned uploads");
  const grouped = new Map();
  for (const { bucket_id, object_name } of claims) {
    if (!managedBuckets.has(bucket_id) || !managedName.test(object_name)) {
      throw new Error("Unexpected cleanup target from Supabase.");
    }
    if (!grouped.has(bucket_id)) grouped.set(bucket_id, new Set());
    grouped.get(bucket_id).add(object_name);
  }
  let deleted = 0;
  if (!dryRun) {
    for (const [bucket, names] of grouped) {
      const removed = requireData(await client.storage.from(bucket).remove([...names]), `Delete orphaned objects in ${bucket}`);
      deleted += removed.length;
    }
  }
  await report(dryRun
    ? `Dry run: ${claims.length} eligible uploads in this batch. No files deleted.`
    : `Cleanup: ${claims.length} eligible uploads in this batch, ${deleted} deletions acknowledged.`);
  return { storedBytes, unknownSizes, candidates: claims.length, deleted };
}

async function main() {
  const { SUPABASE_URL, SUPABASE_STORAGE_MAINTENANCE_KEY, STORAGE_DRY_RUN, GITHUB_STEP_SUMMARY } = process.env;
  const threshold = process.env.STORAGE_WARNING_BYTES || "750000000";
  if (!SUPABASE_URL || !SUPABASE_STORAGE_MAINTENANCE_KEY || !/^[1-9][0-9]*$/.test(threshold)) {
    throw new Error("Set the Supabase URL, maintenance key and a positive storage warning threshold.");
  }
  const url = new URL(SUPABASE_URL);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use an HTTPS Supabase project URL.");
  const client = createClient(url.origin, SUPABASE_STORAGE_MAINTENANCE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await maintainStorage(client, {
    dryRun: STORAGE_DRY_RUN !== "false",
    warningBytes: BigInt(threshold),
    report: async content => {
      console.log(content);
      if (GITHUB_STEP_SUMMARY) await appendFile(GITHUB_STEP_SUMMARY, content + "\n\n");
    },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
