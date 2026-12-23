/** What each tool is asked to get right: the mistakes it should refuse, and the mentions its rename should reach. */

export type Probe = { readonly id: string; readonly what: string };

/** Mistakes in `tools/<tool>/queries.ts`. */
export const QUERY_PROBES = [
  { id: 'select-key', what: 'Misspelled column in the projection' },
  { id: 'where-key', what: 'Misspelled column in the filter' },
  { id: 'where-value', what: 'String value against a numeric column' },
  { id: 'where-operator', what: 'Text operator against a numeric column' },
  { id: 'sort-key', what: 'Misspelled column in the sort' },
  { id: 'sum-column', what: 'Sum over a text column' },
  { id: 'nested-select-key', what: 'Misspelled column inside a loaded relation' },
  { id: 'insert-key', what: 'Misspelled column in inserted data' },
  { id: 'insert-required', what: 'Required column left out of inserted data' },
  { id: 'update-value', what: 'Number written into a text column' },
  { id: 'result-unselected', what: 'Reading a column the projection left out' },
  { id: 'result-nested', what: 'Reading a misspelled column off a loaded relation' },
] as const satisfies readonly Probe[];

/** Mistakes in `tools/<tool>/definitions.ts`. */
export const DEFINITION_PROBES = [
  { id: 'option-key', what: 'Misspelled option on a column' },
  { id: 'option-type', what: 'Text length on a numeric column' },
  { id: 'default-type', what: 'Default of the wrong type' },
  { id: 'default-enum', what: "Default outside the column's enum" },
  { id: 'declared-type', what: 'Declared type disagreeing with its column' },
  { id: 'declared-null', what: 'Nullable column declared always present' },
  { id: 'version-type', what: 'Optimistic lock on a text column' },
  { id: 'generated-key', what: 'Generated column reading a misspelled column' },
  { id: 'foreign-key', what: 'Foreign key naming a missing column' },
  { id: 'foreign-key-type', what: 'Foreign key of another type than the key it references' },
  { id: 'inverse', what: 'Inverse side naming a missing relation' },
  { id: 'index-key', what: 'Index on a missing column' },
] as const satisfies readonly Probe[];

/**
 * The correction every file writes identically, for the probes whose mistake is the same name in every API, so no
 * entry can quietly probe an easier column.
 */
export const SHARED_FIXES: Readonly<Partial<Record<string, string>>> = {
  'select-key': 'emial -> email',
  'where-key': 'createdat -> createdAt',
  'where-value': "'one' -> 1",
  'sort-key': 'idd -> id',
  'sum-column': 'name -> id',
  'nested-select-key': 'nmae -> name',
  'insert-key': 'emails -> email',
  'insert-required': "'New User' } -> 'New User', email: 'new@example.com' }",
  'update-value': "42 -> 'Updated Name'",
  'result-unselected': 'user.email -> user.name',
  'result-nested': '.nmae -> .name',
  'generated-key': 'nmae -> name',
  'index-key': 'emial -> email',
};

export const RENAMES = [
  { from: 'emailAddress', to: 'email', kind: 'field' },
  { from: 'employerId', to: 'workplaceId', kind: 'foreign key' },
  { from: 'employer', to: 'workplace', kind: 'relation' },
] as const;

export const RENAME_GROUPS = {
  definition: 'Definitions',
  sql: 'SQL in definitions',
  query: 'Queries',
  raw: 'Raw SQL in a query',
} as const;

/** Mentions of a renamed member in `tools/<tool>/renames/`. */
export const RENAME_PROBES = [
  { id: 'index', group: 'definition', what: 'Index on the field' },
  { id: 'unique', group: 'definition', what: 'Composite unique index' },
  { id: 'include', group: 'definition', what: 'Covering index column' },
  { id: 'foreign-key', group: 'definition', what: 'Foreign key of a relation' },
  { id: 'inverse', group: 'definition', what: 'Inverse side of a relation' },
  { id: 'expression-index', group: 'sql', what: 'Expression index' },
  { id: 'partial-index', group: 'sql', what: 'Partial index condition' },
  { id: 'check', group: 'sql', what: 'Check constraint' },
  { id: 'generated', group: 'sql', what: 'Generated column' },
  { id: 'select', group: 'query', what: 'Field in the projection' },
  { id: 'filter', group: 'query', what: 'Field in the filter' },
  { id: 'sort', group: 'query', what: 'Field in the sort' },
  { id: 'nested-select', group: 'query', what: 'Field inside a loaded relation' },
  { id: 'relation', group: 'query', what: 'Relation loaded by name' },
  { id: 'insert', group: 'query', what: 'Field in inserted data' },
  { id: 'update', group: 'query', what: 'Field in updated data' },
  { id: 'group', group: 'query', what: 'Foreign key in a grouped count' },
  { id: 'result', group: 'query', what: 'Field read off the result' },
  { id: 'raw-filter', group: 'raw', what: 'Raw SQL in a filter' },
] as const satisfies readonly (Probe & { group: keyof typeof RENAME_GROUPS })[];

/**
 * `followed`: the rename edited every mention. `flagged`: one was left, and the renamed code fails to compile there.
 * `silent`: one was left and it compiles, so it breaks at run time or in a migration.
 */
export type RenameVerdict = 'followed' | 'flagged' | 'silent' | 'n/a';

/** One mention as it was scored, and where: 1-based lines, and the compiler's first error for a flagged one. */
export type RenameMention = {
  verdict: RenameVerdict;
  file: string;
  startLine: number;
  endLine: number;
  message: string | null;
};
