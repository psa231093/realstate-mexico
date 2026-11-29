import test from "node:test";
import assert from "node:assert/strict";
import { maintainStorage } from "../scripts/storage-maintenance.mjs";

const objectName = "10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002.webp";

function fixture({ bucket = "avatars", removeError } = {}) {
  const calls = [];
  const reports = [];
  const client = {
    async rpc(name, params) {
      calls.push([name, params]);
      return { data: name === "storage_usage_report"
        ? [{ bucket_id: "another-bucket", object_count: 3, stored_bytes: 800, unknown_size_count: 0 }]
        : [{ bucket_id: bucket, object_name: objectName }] };
    },
    storage: {
      from(bucketId) {
        return {
          async remove(paths) {
            calls.push([bucketId, paths]);
            return removeError ? { error: { message: removeError } } : { data: paths };
          },
        };
      },
    },
  };
  const run = dryRun => maintainStorage(client, {
    dryRun, warningBytes: 1000n, report: async content => reports.push(content),
  });
  return { run, calls, reports };
}

test("dry-run reports all buckets and never deletes candidates", async () => {
  const { run, calls, reports } = fixture();
  assert.deepEqual(await run(true), { storedBytes: 800n, unknownSizes: 0n, candidates: 1, deleted: 0 });
  assert.deepEqual(calls, [["storage_usage_report", undefined], ["claim_orphaned_uploads", { dry_run: true }]]);
  assert.match(reports[0], /another-bucket/);
  assert.match(reports[1], /No files deleted/);
});

test("cleanup uses the Storage API and fails visibly on deletion errors", async () => {
  const { run, calls } = fixture();
  assert.equal((await run(false)).deleted, 1);
  assert.deepEqual(calls.at(-1), ["avatars", [objectName]]);
  await assert.rejects(fixture({ removeError: "unavailable" }).run(false), /Delete orphaned objects/);
});

test("worker refuses to delete files outside the app's managed buckets", async () => {
  const { run, calls } = fixture({ bucket: "another-bucket" });
  await assert.rejects(run(false), /Unexpected cleanup target/);
  assert.equal(calls.length, 2);
});
