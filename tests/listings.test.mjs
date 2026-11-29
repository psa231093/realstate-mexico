import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { listingSearch, roomGroupFilter } from "../src/lib/property-search.ts";

test("legacy URLs and saved filters normalize without losing selections", () => {
  const filters = listingSearch(new URLSearchParams("q=Polanco&types=CASA,OFICINA&bedrooms=3&bathroomGroups=2,4&priceMin=100&page=5"));
  assert.deepEqual(Object.fromEntries(filters), { search: "Polanco", status: "VENTA",
    type: "CASA,OFICINA", minBedrooms: "3", bathroomGroups: "2,4", minPrice: "100", page: "5" });
  assert.equal(roomGroupFilter("bathrooms", "2,4"), "and(bathrooms.gte.2,bathrooms.lt.3),bathrooms.gte.4");
  assert.equal(roomGroupFilter("bedrooms", "1,5"), "bedrooms.eq.1,bedrooms.gte.5");
  assert.equal(roomGroupFilter("bedrooms", "0,7"), null);
});

test("upgrade a populated schema and exercise listing permissions and publication", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const owner = "10000000-0000-4000-8000-000000000001";
  const buyer = "20000000-0000-4000-8000-000000000002";
  const admin = "30000000-0000-4000-8000-000000000003";
  const draft = "40000000-0000-4000-8000-000000000004";
  const rows = async (sql, args) => (await db.query(sql, args)).rows;
  async function session(role, id = "") {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.exec("set role " + role);
  }
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE TABLE auth.users(id uuid, email text, raw_user_meta_data jsonb, email_confirmed_at timestamptz);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE PUBLICATION supabase_realtime;`);
  const directory = new URL("../supabase/migrations/", import.meta.url);
  const [baseline, ...upgrades] = (await readdir(directory)).sort();
  await db.exec(await readFile(new URL(baseline, directory), "utf8"));
  await db.exec("GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated");
  for (const id of [owner, buyer, admin]) {
    await db.query("insert into auth.users values ($1,$2,$3)", [id, id + "@example.test", {name: "Seller"}]);
  }
  await db.query('update "Profile" set role = $1 where id = $2', ["ADMIN", admin]);
  for (const file of upgrades) await db.exec(await readFile(new URL(file, directory), "utf8"));

  await session("anon");
  assert.deepEqual(Object.keys((await rows('select * from "PublicProfile"'))[0]).sort(), ["avatarUrl","id","name","sellerType"]);
  assert.equal((await rows('select * from "PublicProfile"')).length, 3);
  await assert.rejects(rows('select email from "Profile"'), {code: "42501"});
  await session("authenticated", owner);
  assert.equal((await rows('select * from "Profile"')).length, 1);
  await rows('update "Profile" set phone=$1 where id=$2', ["1234567890",owner]);
  assert.equal((await rows('select phone from "Profile"'))[0].phone, "1234567890");
  for (const privilege of ["UPDATE", "INSERT"]) {
    const [result] = await rows(`select has_column_privilege(current_user, 'public."Profile"', 'role', $1) as allowed`, [privilege]);
    assert.equal(result.allowed, false);
  }
  await assert.rejects(rows("select public.set_profile_role($1,'AGENT')", [buyer]), {code:"42501"});
  await session("authenticated", admin);
  await rows("select public.set_profile_role($1,'AGENT')", [buyer]);
  await assert.rejects(rows("select public.set_profile_role($1,'USER')", [admin]), {code:"42501"});
  await session("authenticated", owner);
  const listing = { title:"Casa",slug:"casa-fixture",description:"Test",type:"CASA",status:"VENTA",
    price:100,street:"Calle",colonia:"Centro",municipality:"Puebla",state:"Puebla",postalCode:"72000",
    contactName:"Listing contact",contactPhone:"2220000000",contactEmail:"listing@example.test",preferredContact:"phone" };
  const publish = photos => rows("select * from publish_listing($1, $2, $3)", [listing,photos,draft]);
  await assert.rejects(publish(["photo-a",null]), {code:"23502"});
  assert.equal((await rows('select id from "Property"')).length, 0);
  const [saved] = await publish(["photo-a","photo-b"]);
  assert.equal(saved.ownerId, owner);
  const [contact] = await rows('select * from "ListingContact"');
  assert.equal(contact.contactName, listing.contactName);
  assert.equal(contact.contactEmail, listing.contactEmail);
  assert.equal(contact.preferredContact, "phone");
  assert.equal((await publish(["photo-a","photo-b"]))[0].id, saved.id);
  assert.deepEqual(await rows('select url from "PropertyImage" order by "order"'), [{url:"photo-a"},{url:"photo-b"}]);
  await rows('update "Property" set active=false where id=$1', [draft]);
  await session("authenticated", buyer);
  assert.equal((await rows('select id from "Property"')).length, 0);
  await session("anon");
  assert.equal((await rows('select id from "Property"')).length, 0);
  await session("authenticated", owner);
  assert.equal((await rows('select id from "Property" where "deletedAt" is null'))[0].id, draft);
  await rows('update "Property" set active=true where id=$1', [draft]);
  await session("anon");
  assert.deepEqual(await rows('select * from "ListingContact"'), []);
  await session("authenticated", buyer);
  assert.deepEqual(await rows('select * from "ListingContact"'), []);
  const [conversation] = await rows('insert into "Conversation" ("propertyId","sellerId","buyerId") values ($1,$2,$3) returning id', [draft,owner,buyer]);
  await rows('insert into "Message" ("conversationId","senderId",content) values ($1,$2,$3)', [conversation.id,buyer,"Me interesa"]);
  assert.deepEqual(await rows('select * from "ListingContact"'), []);
  await db.exec("reset role");
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [buyer]);
  await session("authenticated", buyer);
  assert.equal((await rows('select "contactPhone" from "ListingContact"'))[0].contactPhone, listing.contactPhone);
  await session("authenticated", owner);
  await rows('update "Property" set active=false, "deletedAt"=now() where id=$1', [draft]);
  assert.equal((await rows('select id from "Property" where "deletedAt" is null')).length, 0);
});
