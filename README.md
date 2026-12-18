# TypeScript ORM benchmarks

What a TypeScript ORM costs you on one real PostgreSQL round trip, in time and in memory, and which mistakes it catches before you run it.

Every entry runs the same seven-step lifecycle over the same `Company`/`User` schema in its own idiomatic API, measured against hand-written `raw pg` and `bun sql` floors, so what you read is the ORM's cost and not Postgres'. Every tool is also [compiled against the same ordinary mistakes](#type-safety), in its queries and in its entity definitions, and [renamed with its own tooling](#rename-safety), and the same lifecycle is [run on Bun and Node](#runtimes) and [weighed for what it allocates](#memory).

I wrote UQL, so read the tables rather than my summary of them. Clone it and check: that is what the [method](#method) is for.

**[Interactive charts](https://rogerpadilla.github.io/ts-orm-benchmark/chart.html)** · **[Write-up](https://uql-orm.dev/blog/what-orms-really-cost)**

## Results

<!-- bench:env -->
> PostgreSQL 19.0 (Homebrew), Bun 1.4.5, Apple M4 Max, December 2026. Median µs per operation over 1000 rounds, after 250 warmup rounds, interleaved and rotated. Every median is ±5.4% or tighter at 95% confidence.
<!-- /bench:env -->

<!-- bench:versions -->
_Versions: [Drizzle](https://orm.drizzle.team) 0.45.4 · [MikroORM](https://mikro-orm.io) 7.2.15 · [Prisma](https://www.prisma.io) 7.10.1 · [Sequelize](https://sequelize.org) 6.37.8 · [TypeORM](https://typeorm.io) 1.1.4 · [UQL](https://uql-orm.dev) 1.0.3._
<!-- /bench:versions -->

<!-- bench:ranking -->
| # | Entry | Adds µs | Total µs |
| --- | --- | --- | --- |
| ref | _bun sql_ | floor | 2396 |
| ref | _raw pg_ | floor | 2545 |
| 1 | **UQL (bunSql)** | +749 | 3145 |
| 1 | **UQL** | +827 | 3372 |
| 1 | **Drizzle (bunSql)** | +945 | 3341 |
| 1 | **Drizzle** | +1028 | 3573 |
| 4 | TypeORM | +1344 | 3889 |
| 6 | Prisma | +2205 | 4750 |
| 6 | Sequelize | +2250 | 4795 |
| 8 | MikroORM | +3901 | 6446 |
<!-- /bench:ranking -->

Places are by `Adds`, not by total, so a lower total can sit further down when the two floors differ. Entries share a place when their confidence intervals overlap: an equal number is a difference this run cannot resolve, not a tie broken in someone's favour.

<!-- bench:headline -->
Totals only span 2.0x, because every entry pays the same database cost. What the ORM itself adds spans 5x: 749µs for UQL (bunSql), 3901µs for MikroORM.

Each entry is measured against its own driver's floor, so a faster driver is never counted as the ORM's win. Running the same UQL code on Bun SQL instead of `pg` saves 227µs, but only 78µs of that is UQL: the other 149µs is the gap between the two floors, free to anything on that driver.
<!-- /bench:headline -->

### Per step

<!-- bench:steps -->
| Entry (µs) | insert | read | nested | Total, 7 steps |
| --- | --- | --- | --- | --- |
| _[bun sql](https://bun.sh/docs/api/sql)_ | 562 | 506 | 464 | 2396 |
| _[raw pg](https://node-postgres.com)_ | 554 | 569 | 505 | 2545 |
| [UQL (bunSql)](https://uql-orm.dev) | **649** | **630** | **743** | **3145** |
| [UQL](https://uql-orm.dev) | 679 | 702 | 809 | 3372 |
| [Drizzle (bunSql)](https://orm.drizzle.team) | 750 | 653 | 860 | 3341 |
| [Drizzle](https://orm.drizzle.team) | 770 | 708 | 947 | 3573 |
| [TypeORM](https://typeorm.io) | 837 | 894 | 846 | 3889 |
| [Prisma](https://www.prisma.io) | 1814 | 754 | 859 | 4750 |
| [Sequelize](https://sequelize.org) | 800 | 1038 | 1343 | 4795 |
| [MikroORM](https://mikro-orm.io) | 782 | 1918 | 2049 | 6446 |
<!-- /bench:steps -->

<!-- bench:steps-note -->
Columns: insert is INSERT 10 rows, returning ids; read is SELECT with WHERE, SORT, LIMIT 200; nested is SELECT 50 parents with their children. The biggest gap is MikroORM's nested: 2049µs against 743-1343µs for everyone else. The other 4 steps are asserted every round but not published: they are round trips with almost nothing in them, worth 1078-1697µs of each total and separating the field by at most 307µs.
<!-- /bench:steps-note -->

### The nested read, as each entry writes it

Lifted out of [scripts/flows.ts](scripts/flows.ts) at generation time, so what is shown is what ran; the other six steps are in that file.

<details>
<summary>50 parents with their children, in each entry's own API</summary>

<!-- bench:samples -->
```ts
// bun sql
{
  const rows: FlatRow[] = await sql`
    SELECT c.id AS "cId", c.name AS "cName", u.id AS "uId", u.name AS "uName"
    FROM "Company" c LEFT JOIN "User" u ON u."companyId" = c.id
    WHERE c.id <= ${NESTED_LIMIT} ORDER BY c.id
  `;
  return nestFlatRows(rows);
}

// raw pg
nestFlatRows(
  (
    await db.query<FlatRow>(
      `SELECT c.id "cId", c.name "cName", u.id "uId", u.name "uName"
       FROM "${COMPANY_TABLE}" c LEFT JOIN "${USER_TABLE}" u ON u."companyId" = c.id
       WHERE c.id <= $1 ORDER BY c.id`,
      [NESTED_LIMIT],
    )
  ).rows,
)

// Drizzle, Drizzle (bunSql)
db.query.Company.findMany({
  columns: { id: true, name: true },
  with: { users: { columns: { id: true, name: true } } },
  where: (t, { lte }) => lte(t.id, NESTED_LIMIT),
  orderBy: (t, { asc: a }) => a(t.id),
})

// MikroORM
fork().find(
  MikroCompanySchema,
  { id: { $lte: NESTED_LIMIT } },
  { fields: ['id', 'name', 'users.id', 'users.name'], populate: ['users'], orderBy: { id: 'ASC' } },
)

// Prisma
db.company.findMany({
  select: { id: true, name: true, users: { select: { id: true, name: true } } },
  where: { id: { lte: NESTED_LIMIT } },
  orderBy: { id: 'asc' },
})

// Sequelize
SqCompany.findAll({
  attributes: ['id', 'name'],
  include: [{ model: SqUser, as: 'users', attributes: ['id', 'name'] }],
  where: { id: { [Op.lte]: NESTED_LIMIT } },
  order: [['id', 'ASC']],
})

// TypeORM
companies.find({
  select: { id: true, name: true, users: { id: true, name: true } },
  relations: { users: true },
  where: { id: LessThanOrEqual(NESTED_LIMIT) },
  order: { id: 'ASC' },
})

// UQL, UQL (bunSql)
q.findMany(Company, {
  $select: { id: true, name: true },
  $populate: { users: { $select: { id: true, name: true } } },
  $where: { id: { $lte: NESTED_LIMIT } },
  $sort: { id: 1 },
})
```
<!-- /bench:samples -->

</details>

## Type safety

What an ORM costs when you get a name or a type wrong. Ordinary mistakes, written in each tool's own API, each compiled in a copy of its file where it is the only one, to see whether the compiler objects.

### Queries

The mistakes in [type-safety/](type-safety/), against the same model the benchmark runs.

<!-- bench:type-safety-env -->
> Checked with TypeScript 7.1.2, 12 probes per entry.
<!-- /bench:type-safety-env -->

<!-- bench:type-safety -->
| Mistake | [Drizzle](https://orm.drizzle.team) | [MikroORM](https://mikro-orm.io) | [Prisma](https://www.prisma.io) | [Sequelize](https://sequelize.org) | [TypeORM](https://typeorm.io) | [UQL](https://uql-orm.dev) |
| --- | --- | --- | --- | --- | --- | --- |
| Misspelled column in the projection | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Misspelled column in the filter | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| String value against a numeric column | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| Text operator against a numeric column | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ |
| Misspelled column in the sort | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| Sum over a text column | ❌ | ❌ | ✅ | ❌ | ✅ | ✅ |
| Misspelled column inside a loaded relation | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| Misspelled column in inserted data | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Required column left out of inserted data | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| Number written into a text column | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Reading a column the projection left out | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| Reading a misspelled column off a loaded relation | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Caught** | 10 of 12 | 10 of 12 | 11 of 12 | 6 of 12 | 10 of 12 | **12 of 12** |
<!-- /bench:type-safety -->

<!-- bench:type-safety-note -->
UQL misses none; Sequelize misses 6 of the 12 its API can express. Every mistake here is caught by at least one entry. The copy with every mistake corrected compiles clean, so a red mark is a missing check, never a broken file.
<!-- /bench:type-safety-note -->

Prisma's red mark on the first row is the compiler's doing: TypeScript 6.0 stopped reporting excess properties on an object literal checked against a mapped type over an inferred type parameter, and 7 inherits it.

```ts
type Subset<T, U> = { [K in keyof T]: K extends keyof U ? T[K] : never };
declare function findMany<T extends Args>(args: Subset<T, Args>): T;
findMany({ select: { id: true, emial: true } }); // 5.9.3 errors; 6.0.3 and 7.0.2 are silent
```

Counted as missing, not excused: a check the compiler no longer makes protects nobody. Drizzle's `db.query` loses it the same way, which is why its flat probes use `db.select()`, the builder its timed read uses: a misspelling there is a property access, and those are still caught.

### Definitions

The mistakes in [definition-safety/](definition-safety/), made declaring the entities themselves: a `Company`/`User` model with what most schemas need, an enum, defaults, an optimistic lock, a generated column, a foreign key and an index. UQL is scored in both of its forms, decorators on a class and a schema its row is derived from. Prisma's model is not TypeScript, so `prisma validate` checks it, which is what runs before its client is generated.

<!-- bench:definition-safety-env -->
> Checked with TypeScript 7.1.2 and `prisma validate` 7.10.1, 12 probes per entry.
<!-- /bench:definition-safety-env -->

<!-- bench:definition-safety -->
| Mistake | [Drizzle](https://orm.drizzle.team) | [MikroORM](https://mikro-orm.io) | [Prisma](https://www.prisma.io) | [Sequelize](https://sequelize.org) | [TypeORM](https://typeorm.io) | [UQL (decorators)](https://uql-orm.dev) | [UQL (schema)](https://uql-orm.dev) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Misspelled option on a column | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Text length on a numeric column | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Default of the wrong type | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Default outside the column's enum | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Declared type disagreeing with its column | - | - | - | ❌ | ❌ | ✅ | - |
| Nullable column declared always present | - | - | - | ❌ | ❌ | ✅ | - |
| Optimistic lock on a text column | - | ❌ | - | - | ❌ | ✅ | ✅ |
| Generated column reading a misspelled column | ✅ | ❌ | - | - | ❌ | ✅ | ✅ |
| Foreign key naming a missing column | ✅ | - | ✅ | ❌ | ❌ | ✅ | ✅ |
| Foreign key of another type than the key it references | ❌ | - | ✅ | ❌ | ❌ | ✅ | ✅ |
| Inverse side naming a missing relation | ❌ | ✅ | ✅ | - | ❌ | ✅ | ✅ |
| Index on a missing column | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| **Caught** | 7 of 9 | 3 of 8 | **8 of 8** | 1 of 9 | 1 of 12 | **12 of 12** | **10 of 10** |
| **Instantiations** to check the model | 14,897 | 3,304 | - | 18,788 | **43** | 9,323 | 4,543 |
<!-- /bench:definition-safety -->

<!-- bench:definition-safety-note -->
Prisma, UQL (decorators) and UQL (schema) each miss none; TypeORM misses 11 of the 12 its API can express. Every mistake here is caught by at least one entry. The copy with every mistake corrected compiles clean, so a red mark is a missing check, never a broken file.
<!-- /bench:definition-safety-note -->

`-` the API cannot express the mistake: a row type derived from the definition cannot disagree with it, and a relation that owns its column leaves no other member to name or type it. Neither credited nor counted against, so each entry is scored of the mistakes it can make.

## Rename safety

What an ORM costs when you rename a field. Each entry's model and every place that names three of its members are in [rename-safety/](rename-safety/), written the most rename-friendly way its API allows, then renamed with that tool's own rename: TypeScript's language server, or Prisma's for its schema. For TypeORM that way is its decorators, whose inverse side takes a callback where an entity schema takes a string; they need `experimentalDecorators`, which UQL's standard decorators cannot share a project with, so [rename-safety/typeorm/](rename-safety/typeorm/) has its own. A rename takes the column with the field, which is what every entry maps by default; Prisma's server also adds `@map` to keep the old column, and that edit is left out.

[uql-orm.dev/rename-safety](https://uql-orm.dev/rename-safety) shows these files and renames them live, in the same editor tabs as its type-safety page.

<!-- bench:rename-safety-env -->
> Renamed `emailAddress` to `email`, `employerId` to `workplaceId` and `employer` to `workplace`, with TypeScript 7.1.2 and prisma-language-server 31.13.0.
<!-- /bench:rename-safety-env -->

<!-- bench:rename-safety -->
| Mention | [Drizzle](https://orm.drizzle.team) | [MikroORM](https://mikro-orm.io) | [Prisma](https://www.prisma.io) | [Sequelize](https://sequelize.org) | [TypeORM](https://typeorm.io) | [UQL](https://uql-orm.dev) |
| --- | --- | --- | --- | --- | --- | --- |
| **Definitions** |  |  |  |  |  |  |
| Index on the field | ✅ | ⚠️ | ✅ | ❌ | ✅ | ✅ |
| Composite unique index | ✅ | ⚠️ | ✅ | ❌ | ✅ | ✅ |
| Covering index column | - | ⚠️ | - | - | - | ✅ |
| Foreign key of a relation | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| Inverse side of a relation | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| **SQL in definitions** |  |  |  |  |  |  |
| Expression index | ✅ | ⚠️ | - | ❌ | - | ✅ |
| Partial index condition | ✅ | ⚠️ | - | ❌ | ❌ | ✅ |
| Check constraint | ✅ | ⚠️ | - | - | ❌ | ✅ |
| Generated column | ✅ | ❌ | - | - | ❌ | ✅ |
| **Queries** |  |  |  |  |  |  |
| Field in the projection | ✅ | ⚠️ | ❌ | ❌ | ✅ | ✅ |
| Field in the filter | ✅ | ⚠️ | ⚠️ | ✅ | ✅ | ✅ |
| Field in the sort | ✅ | ⚠️ | ⚠️ | ❌ | ✅ | ✅ |
| Field inside a loaded relation | ⚠️ | ⚠️ | ⚠️ | ❌ | ✅ | ✅ |
| Relation loaded by name | ⚠️ | ⚠️ | ⚠️ | ❌ | ✅ | ✅ |
| Field in inserted data | ⚠️ | ✅ | ⚠️ | ✅ | ✅ | ✅ |
| Field in updated data | ⚠️ | ⚠️ | ❌ | ✅ | ✅ | ✅ |
| Foreign key in a grouped count | ✅ | ⚠️ | ⚠️ | ❌ | ❌ | ✅ |
| Field read off the result | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ |
| **Raw SQL in a query** |  |  |  |  |  |  |
| Raw SQL in a filter | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Followed** | 14 | 3 | 4 | 4 | 12 | 19 |
| **Flagged by the compiler** | 4 | 13 | 7 | 0 | 0 | 0 |
| **Silently left behind** | 0 | 3 | 3 | 12 | 5 | 0 |
<!-- /bench:rename-safety -->

<!-- bench:rename-safety-note -->
Drizzle and UQL leave nothing behind silently; Sequelize leaves 12 of the 19. A mention left behind silently still compiles, and breaks when the code runs or the schema migrates.
<!-- /bench:rename-safety-note -->

✅ the rename edited it. ⚠️ it was left behind and the renamed code no longer compiles there. ❌ it was left behind and still compiles, so it breaks at run time or in the next migration. `-` the entry has no way to declare it.

## Runtimes

Same lifecycle, two runtimes, one bundle built by Bun so the runtime is the only variable. Both measure the same entries. The `(bunSql)` rows sit out even on Bun: that client is a Bun API, and three extra entries per round would show up in the tail as if the runtime had caused it.

<!-- bench:runtime-env -->
> Bun 1.4.5, Node 26.13.1, all running the same bundled JavaScript, one at a time against the same database. PostgreSQL 19.0 (Homebrew), Apple M4 Max, December 2026. µs for a whole lifecycle, nearest-rank percentiles over 2000 rounds after 250 warmup, so a p99 is drawn from the 21 slowest rounds.
<!-- /bench:runtime-env -->

<!-- bench:runtimes -->
| Entry (µs) | Bun p50 | Bun p99 | Node p50 | Node p99 |
| --- | --- | --- | --- | --- |
| [raw pg](https://node-postgres.com) | **1827** | **8864** | 4122 | 10059 |
| [UQL](https://uql-orm.dev) | **2388** | **11228** | 5791 | 12784 |
| [Drizzle](https://orm.drizzle.team) | **2460** | **10422** | 6239 | 12803 |
| [TypeORM](https://typeorm.io) | **2569** | **10693** | 6632 | 15114 |
| [Sequelize](https://sequelize.org) | **3166** | **12562** | 8146 | 15502 |
| [Prisma](https://www.prisma.io) | **3170** | **13579** | 8294 | 15444 |
| [MikroORM](https://mikro-orm.io) | **4086** | **15737** | 12645 | 20977 |
<!-- /bench:runtimes -->

<!-- bench:runtime-note -->
On `raw pg`, where the code is identical, the runtimes are 2295µs apart at p50 but 1195µs apart at p99: Bun leads both, and each p99 is 385% on Bun, 144% on Node above its own p50. Switching runtime moves any single entry by at most 8559µs at p50 (MikroORM), where switching ORM on one runtime moves it 1369-6381µs. Both are differences of measured medians, known to ±245µs and ±162µs, so read them as ranges rather than as a ranking. Ranked by what each ORM adds, every runtime agrees: UQL < Drizzle < TypeORM < Sequelize < Prisma < MikroORM.
<!-- /bench:runtime-note -->

## Memory

How much heap each entry allocates to serve one lifecycle. Measured on Node, one process per entry: V8's counter moves on allocation rather than at a collection, where on Bun a hundred thousand fresh objects read as zero bytes. The `(bunSql)` rows sit out for the same reason the runtime table drops them.

<!-- bench:memory-env -->
> PostgreSQL 19.0 (Homebrew), Node 26.13.1, Apple M4 Max, December 2026. Median KB allocated per step over 60 rounds after 60 warmup of a 7-step lifecycle. Rounds a garbage collection ran in are discarded, never corrected, and no entry lost more than 2% of its own (MikroORM).
<!-- /bench:memory-env -->

<!-- bench:memory -->
| Entry | insert | read | nested | Total KB | Adds KB |
| --- | --- | --- | --- | --- | --- |
| _[raw pg](https://node-postgres.com)_ | 14 | 88 | 106 | 242 | floor |
| [UQL](https://uql-orm.dev) | 52 | 113 | 88 | 364 | **+122** |
| [Drizzle](https://orm.drizzle.team) | 135 | 250 | 240 | 748 | +506 |
| [TypeORM](https://typeorm.io) | 125 | 304 | 508 | 1075 | +833 |
| [Prisma](https://www.prisma.io) | 319 | 222 | 379 | 1128 | +886 |
| [Sequelize](https://sequelize.org) | 99 | 417 | 581 | 1288 | +1046 |
| [MikroORM](https://mikro-orm.io) | 67 | 1243 | 1705 | 3252 | +3010 |
<!-- /bench:memory -->

<!-- bench:memory-note -->
Above the floor the field spans 24.7x: 122KB for UQL, 3010KB for MikroORM, and nested opens it widest: MikroORM's 1705KB against UQL's 88KB.

Almost none of it survives: another 60 lifecycles, collected either side, leave every heap smaller than it started, identity maps included. What the table prices is collector pressure, not a resident set that grows.
<!-- /bench:memory-note -->

## Method

- PostgreSQL runs natively, never in a container: a VM between client and server puts its latency into `Adds` instead of cancelling against the floor.
- One connection each, no pooling, and each entry on its own idiomatic API: `.returning()` for Drizzle, `em.find` for MikroORM, `createManyAndReturn` for Prisma, `insertMany` for UQL. A single row is read through each tool's own call for one (`findOneById`, `findUnique`, `findOne`, `findByPk`), and an update or delete by id reports how many rows it reached, with no `RETURNING`: Prisma's `update` and `delete` always return the row, so it alone sends one. MikroORM gets a fresh `em.fork()` per operation, as its [identity-map docs](https://mikro-orm.io/docs/identity-map) call for, so no Unit-of-Work state piles up across the run. Its insert is the one step on `createQueryBuilder`: `em.insertMany` emits the same single `INSERT ... RETURNING "id"` but returns only the first id, so the step could not assert all ten rows through it. Only Prisma needs codegen, and it reaches Postgres through the `pg` adapter like the rest.
- Entity definitions are each ORM's current API: MikroORM 7 keeps its decorators in a separate package this does not install, TypeORM's need `experimentalDecorators`, which UQL's standard decorators cannot share, so UQL declares its columns with its `f` builders. Built once at startup, off the query path.
- Timed and scored through the same API, at `strict`, against the same entities and the same columns. Drizzle reaches its flat reads through `db.select()` and its nested read through `db.query`, in both halves, because those are the APIs its version offers for each job.
- The nested read is one statement for Drizzle, Sequelize, TypeORM and UQL, and two for MikroORM and Prisma, which select the parents and then the children by `IN`. Postgres is local here, so the second round trip is cheap; over a network it would not be, and the split-query entries would lose ground. UQL has Postgres build the children as JSON, so its client reads 50 rows where the floor's join reads 200.
- Entries are interleaved and rotated, one pass each per round, so no entry keeps a favourable position. Warmup is half the run, capped at 250 rounds, and discarded.
- All seven steps assert on the rows they return, every round, though only three are published: a step that quietly does nothing fails instead of winning. CI runs `--verify` on every push.
- Medians per step, never means, so one GC pause cannot decide a number. Percentiles are of the round total, so a p99 is one slow lifecycle rather than seven unrelated slow operations.
- The memory benchmark inverts two of those: a process per entry, since a shared heap cannot be attributed, and no forced collection, since collecting frees compiled code and the rounds after it re-tier.

## What this does not measure

One connection, one machine, one schema, one database. Nothing here speaks to pooling or concurrency, HTTP and SSR, cold start, bundle size, transaction throughput, joins deeper than the nested read's single relation, or any database but PostgreSQL. Nor to migrations, tooling, ecosystem, or how pleasant any of it is to live with. The memory table is allocation per request, not resident set: what an idle process holds it does not measure.

An ORM that places last here can still be the right call on any of those.

## Run it

You need [Bun](https://bun.sh) and a PostgreSQL you can reach. The runtime table also needs Node installed.

```bash
git clone https://github.com/rogerpadilla/ts-orm-benchmark.git
cd ts-orm-benchmark
bun install

export DATABASE_URL=postgres://localhost:5432/postgres
bun run bench
bun run bench.runtimes
bun run bench.memory
bun run bench.types
bun run bench.renames
```

Each rewrites the tables it owns, and none needs the others to have run. Every block they write also lands in `report.json`, for anyone rendering these numbers elsewhere. Run them on an idle machine that cannot sleep, from a terminal in front, so nothing else shares the CPU: `caffeinate -dimsu bun run bench` on macOS.

| Flag | Takes it | Does |
| --- | --- | --- |
| `--iterations <n>` | every benchmark | Measured rounds. Fewer than the default holds the medians, not the p99 |
| `--verify` | every benchmark | Asserts every step or probe and writes nothing; what CI runs |
| `--json <path>` | `bench`, `bench.memory` | Writes the run there and leaves the README alone |
| `--portable` | `bench` | Only the entries every runtime can load |

## Adding an ORM

1. Add it as a `devDependency`
2. Give it the same `Company` and `User` shape in `src/schema.ts`, and a client in `src/clients.ts`
3. Write its seven steps in `scripts/flows.ts`, wire them into `FLOWS`, and add it to `ENTRIES` and `TOOLS` in `scripts/model.ts`. `TOOLS` is where its link, version and probe file name come from
4. Declare its client in `type-safety/clients.ts` and write the query probes of `scripts/probes.ts` in `type-safety/<probe>.ts`, its definition probes in `definition-safety/<probe>.ts`, and its model and the mentions of `scripts/renames.ts` in `rename-safety/<probe>.ts`
5. Run `bun run bench`, `bun run bench.runtimes`, `bun run bench.memory`, `bun run bench.types` and `bun run bench.renames`; the tables regenerate themselves

## License

[MIT](LICENSE.md)
